"""Raptor engine body for the game, cut out of raptor.blend.

    python tools/vehicle/raptor.py path/to/raptor.blend viewer/assets/raptor/raptor.bin

Needs `pip install bpy numpy`. Writes two levels of detail (close, far) of
everything above the throat; the bells are turned in viewer/vehicle/engines.js.
Output frame: metres, Y up, nozzle exit plane at y=0, exit radius 0.62.
File: u32 header length, JSON header, then per level
u16 position xyz, i8 normal xyz, u8 tone (index into TONES), u32 indices.
"""
import json
import struct
import sys

import bpy  # first: it provides bmesh and mathutils
import bmesh
import numpy as np
from mathutils import Matrix

EXIT_Z, THROAT_Z, SRC_R = -1.0, 1.2, 0.999  # source units: exit plane, throat, exit radius
K = 0.62 / SRC_R
LEVELS = {"close": 0.24, "far": 0.1}


def tone(name, me):
    """0 steel, 1 dark casting, 2 pipe, 3 harness, 4 brass."""
    c = np.array([v.co for v in me.vertices])
    size = c.max(0) - c.min(0)
    n = sum(map(ord, name))
    if size.max() < 0.16:
        return 4 if n % 5 == 0 else 1
    if "Curve" in name or "Bezier" in name or "Path" in name:
        return 3 if n % 3 == 0 else 2
    return 1 if n % 4 == 0 else 0


def main(src, out):
    bpy.ops.wm.open_mainfile(filepath=src, use_scripts=False, load_ui=False)
    dg = bpy.context.evaluated_depsgraph_get()
    to_game = Matrix.Scale(K, 4) @ Matrix.Translation((0, 0, -EXIT_Z))
    parts = []
    for o in bpy.data.objects:
        if o.type != "MESH" or o.hide_render:
            continue
        me = bpy.data.meshes.new_from_object(o.evaluated_get(dg))
        me.transform(to_game @ o.matrix_world)
        if o.matrix_world.determinant() < 0:
            me.flip_normals()
        if o.name == "Cylinder.001":  # chamber and bell in one: keep the chamber
            b = bmesh.new()
            b.from_mesh(me)
            bmesh.ops.bisect_plane(b, geom=b.verts[:] + b.edges[:] + b.faces[:], plane_co=(0, 0, (THROAT_Z - EXIT_Z) * K),
                                   plane_no=(0, 0, 1), clear_inner=True)
            b.to_mesh(me)
        if len(me.polygons):
            parts.append((o.name, me))
    zs = [v.co.z for _, m in parts for v in m.vertices]
    print("parts", len(parts), "height", min(zs), max(zs))

    scene = bpy.data.scenes.new("out")
    bpy.context.window.scene = scene
    head, blob = {}, b""
    for level, ratio in LEVELS.items():
        P, N, T = [], [], []
        for name, me in parts:
            zz = [v.co.z for v in me.vertices]
            if level == "far" and (max(zz) - min(zz) < 0.5 or not name.startswith("Cylinder") or max(zz) > 4.5):
                continue
            o = bpy.data.objects.new(name, me.copy())
            scene.collection.objects.link(o)
            d = o.modifiers.new("d", "DECIMATE")
            d.ratio = ratio
            m = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get()))
            m.calc_loop_triangles()
            if not len(m.loop_triangles):
                continue
            m.set_sharp_from_angle(angle=0.65)
            co = np.array([v.co for v in m.vertices])
            cn = np.array([c.vector for c in m.corner_normals])
            li = np.array([t.loops for t in m.loop_triangles]).ravel()
            vi = np.array([t.vertices for t in m.loop_triangles]).ravel()
            P.append(co[vi])
            N.append(cn[li])
            T.append(np.full(len(vi), tone(name, m)))
        # Blender z-up to game y-up
        swap = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1)
        P, N, T = swap(np.concatenate(P)), swap(np.concatenate(N)), np.concatenate(T)
        lo, hi = P.min(0), P.max(0)
        q = np.round((P - lo) / (hi - lo) * 65535).astype("<u2")
        n = np.round(np.clip(N, -1, 1) * 127).astype("i1")
        key = np.concatenate([q.astype("i4"), n.astype("i4"), T[:, None]], 1)
        uniq, idx = np.unique(key, axis=0, return_inverse=True)
        idx = idx.ravel().astype("<u4")
        off = []
        for arr in (uniq[:, :3].astype("<u2"), uniq[:, 3:6].astype("i1"), uniq[:, 6].astype("u1"), idx):
            blob += b"\0" * (-len(blob) % 4)
            off.append(len(blob))
            blob += arr.tobytes()
        head[level] = dict(verts=len(uniq), index=len(idx), lo=lo.tolist(), hi=hi.tolist(), off=off)
        print(level, len(idx) // 3, "triangles", len(uniq), "verts")
    h = json.dumps(head).encode()
    h += b" " * (-len(h) % 4)
    open(out, "wb").write(struct.pack("<I", len(h)) + h + blob)


main(*sys.argv[-2:])
