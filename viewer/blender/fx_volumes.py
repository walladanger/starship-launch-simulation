"""Put the game's flame, smoke and deluge water into a Blender scene.

`capture.mjs vdb` writes the voxel grids; this turns them into OpenVDB volumes
with Cycles materials and moves the rocket stages to the matching pose.

From render.py:      --fx renders/fx [--fx-frame 0]
Inside Blender:      import fx_volumes; fx_volumes.load("renders/fx")
A folder holding several frames becomes an animation (one VDB per frame).
"""
import glob
import json
import os

import bpy
import numpy as np
from mathutils import Matrix

try:
    import openvdb as vdb
except ImportError:  # Blender 4.3 and older
    import pyopenvdb as vdb

# three.js (y up) -> Blender (z up): (x, y, z) -> (x, -z, y)
AXES = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))


def _grid(folder, g):
    nx, ny, nz = g["dim"]
    a = np.fromfile(os.path.join(folder, g["file"]), dtype=np.float16)
    a = a.reshape(ny, nz, nx, g["channels"]).astype(np.float32)
    # [y][z][x] -> [x][-z][y]
    a = a.transpose(2, 1, 0, 3)[:, ::-1, :, :]
    lo, hi = g["lo"], g["hi"]
    size = [(hi[0] - lo[0]) / nx, (hi[2] - lo[2]) / nz, (hi[1] - lo[1]) / ny]
    origin = [lo[0] + size[0] / 2, -hi[2] + size[1] / 2, lo[1] + size[2] / 2]
    return np.ascontiguousarray(a), size, origin


def _write(path, a, size, origin, names):
    xf = vdb.createLinearTransform(
        [[size[0], 0, 0, 0], [0, size[1], 0, 0], [0, 0, size[2], 0], [*origin, 1]]
    )
    out = []
    for name, data, tol in names(a):
        g = vdb.FloatGrid() if data.ndim == 3 else vdb.Vec3SGrid()
        g.copyFromArray(np.ascontiguousarray(data), tolerance=tol)
        g.name = name
        g.transform = xf
        g.gridClass = vdb.GridClass.FOG_VOLUME
        out.append(g)
    vdb.write(path, grids=out)


def write_bricks(folder, g, path, names):
    """Fine voxels kept as cubes of 32 (viewer/fx/bricks.js): one grid a channel."""
    n, ch = 32, g["channels"]
    a = np.fromfile(os.path.join(folder, g["file"]), dtype=np.uint8).reshape(-1, n, n, n, ch)
    # a cube is [y][z][x]; Blender wants [x][-z][y]
    a = a.transpose(0, 3, 2, 1, 4)[:, :, ::-1]
    (nx, ny, nz), lo, hi = g["dim"], g["lo"], g["hi"]
    size = [(hi[0] - lo[0]) / nx, (hi[2] - lo[2]) / nz, (hi[1] - lo[1]) / ny]
    origin = [lo[0] + size[0] / 2, -hi[2] + size[1] / 2, lo[1] + size[2] / 2]
    xf = vdb.createLinearTransform(
        [[size[0], 0, 0, 0], [0, size[1], 0, 0], [0, 0, size[2], 0], [*origin, 1]]
    )
    out = []
    for c, name in enumerate(names):
        grid = vdb.FloatGrid()
        for cube, (x, y, z) in zip(a[..., c], g["bricks"]):
            if cube.any():
                grid.copyFromArray(np.ascontiguousarray(cube, dtype=np.float32) * (g["scale"][c] / 255), ijk=(x, nz - z - n, y), tolerance=1e-4)
        grid.name = name
        grid.transform = xf
        grid.gridClass = vdb.GridClass.FOG_VOLUME
        out.append(grid)
    vdb.write(path, grids=out)


def _attr(nt, name):
    n = nt.nodes.new("ShaderNodeAttribute")
    n.attribute_name = name
    return n


def _math(nt, op, a, b):
    n = nt.nodes.new("ShaderNodeMath")
    n.operation = op
    for i, v in enumerate((a, b)):
        if isinstance(v, (int, float)):
            n.inputs[i].default_value = v
        else:
            nt.links.new(v, n.inputs[i])
    return n.outputs[0]


def _material(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    vol = nt.nodes.new("ShaderNodeVolumePrincipled")
    vol.inputs["Density Attribute"].default_value = ""
    nt.links.new(vol.outputs["Volume"], out.inputs["Volume"])
    return m, nt, vol


def smoke_material(extinction=0.2, fire=(1.0, 0.45, 0.14), fire_strength=22.0, steam=(0.97, 0.972, 0.975), dust=(0.80, 0.72, 0.62)):
    m, nt, vol = _material("LaunchCloud")
    dens, dirt = _attr(nt, "density"), _attr(nt, "dirt")
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    frac = _math(nt, "DIVIDE", dirt.outputs["Fac"], _math(nt, "MAXIMUM", dens.outputs["Fac"], 0.001))
    nt.links.new(frac, mix.inputs["Factor"])
    mix.inputs["A"].default_value = (*steam, 1)
    mix.inputs["B"].default_value = (*dust, 1)  # lighter than in the game: Cycles bounces light many times
    nt.links.new(mix.outputs["Result"], vol.inputs["Color"])
    nt.links.new(_math(nt, "MULTIPLY", dens.outputs["Fac"], extinction), vol.inputs["Density"])
    vol.inputs["Anisotropy"].default_value = 0.35
    # exhaust burning across the pad, inside the smoke
    peak = max(max(fire), 1e-6)
    vol.inputs["Emission Color"].default_value = (*(c / peak for c in fire), 1)
    nt.links.new(_math(nt, "MULTIPLY", _attr(nt, "fire").outputs["Fac"], fire_strength), vol.inputs["Emission Strength"])
    return m


def flame_material(name, strength=5.0):
    m, nt, vol = _material(name)
    fire = _attr(nt, "fire")
    nt.links.new(fire.outputs["Color"], vol.inputs["Emission Color"])
    vol.inputs["Emission Strength"].default_value = strength
    nt.links.new(_attr(nt, "soot").outputs["Fac"], vol.inputs["Density"])
    vol.inputs["Color"].default_value = (0.08, 0.06, 0.05, 1)
    return m


def water_material():
    m = bpy.data.materials.new("DelugeWater")
    m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    b.inputs["Base Color"].default_value = (0.80, 0.92, 0.97, 1)
    b.inputs["Roughness"].default_value = 0.06
    b.inputs["IOR"].default_value = 1.33
    b.inputs["Transmission Weight"].default_value = 0.85
    return m


def _water(rows, name, mat):
    """Deluge droplets as one mesh: a stretched octahedron along each path."""
    d = np.asarray(rows, dtype=np.float32)
    # three.js (x, y, z) -> Blender (x, -z, y)
    p = np.stack([d[:, 0], -d[:, 2], d[:, 1]], 1)
    v = np.stack([d[:, 3], -d[:, 5], d[:, 4]], 1)
    sp = np.linalg.norm(v, axis=1, keepdims=True) + 1e-6
    along = v / sp
    ref = np.where(np.abs(along[:, 2:3]) > 0.9, [[1.0, 0.0, 0.0]], [[0.0, 0.0, 1.0]])
    s1 = np.cross(along, ref)
    s1 /= np.linalg.norm(s1, axis=1, keepdims=True)
    s2 = np.cross(along, s1)
    w = d[:, 6:7] * np.where(d[:, 7:8] > 0.5, 0.22, 0.5)
    half = d[:, 6:7] * 0.4 + sp * np.where(d[:, 7:8] > 0.5, 0.05, 0.014)
    verts = np.stack([p + along * half, p + s1 * w, p + s2 * w, p - s1 * w, p - s2 * w, p - along * half], 1)
    f = np.array([[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 1], [5, 2, 1], [5, 3, 2], [5, 4, 3], [5, 1, 4]])
    faces = (f[None] + 6 * np.arange(len(d))[:, None, None]).reshape(-1, 3)
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts.reshape(-1, 3).tolist(), [], faces.tolist())
    me.polygons.foreach_set("use_smooth", [True] * len(faces))
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def _only_on(o, fr):
    """Show an object for its own frame of the animation only."""
    for k, hide in ((fr - 1, True), (fr, False), (fr + 1, True)):
        o.hide_render = o.hide_viewport = hide
        o.keyframe_insert("hide_render", frame=k)
        o.keyframe_insert("hide_viewport", frame=k)


def _pose(meta, frame=None):
    out = {}
    for key, node in (("booster", "Booster"), ("ship", "Ship")):
        e = meta["stages"][key]
        three = Matrix([[e[c * 4 + r] for c in range(4)] for r in range(4)])
        mw = AXES @ three @ AXES.inverted()
        out[key] = mw
        o = bpy.data.objects.get(node)
        if o:
            o.rotation_mode = "QUATERNION"
            o.matrix_world = mw
            if frame is not None:
                for p in ("location", "rotation_quaternion"):
                    o.keyframe_insert(p, frame=frame)
        else:
            print(f"[fx] no object named {node}: re-export the GLB to pose it")
    return out


def load(folder, frame=None, flame_strength=5.0, extinction=0.2, **look):
    """frame=None loads every baked frame as an animation; a number, just that one."""
    folder = os.path.abspath(folder)
    files = sorted(glob.glob(os.path.join(folder, "frame_*.json")))
    if frame is not None:
        files = [files[frame]]
    if not files:
        raise FileNotFoundError(f"no frame_*.json in {folder}")

    # the GLB's stand-in flame cones and smoke puffs are replaced by the volumes
    for o in bpy.data.objects:
        p = o
        while p:
            if p.name.split(".")[0] in ("Plume", "PadSmoke", "LaunchFX"):
                o.hide_render = True
                o["fx_replaced"] = True  # render.py must not bring it back
                break
            p = p.parent

    animated = len(files) > 1
    made = {}
    for i, f in enumerate(files):
        with open(f, encoding="utf-8") as h:
            meta = json.load(h)
        fr = i + 1
        pose = _pose(meta, fr if animated else None)
        seen = set()
        for g in meta["grids"]:
            name = g["name"]
            seen.add(name)
            path = os.path.join(folder, os.path.splitext(g["file"])[0] + ".vdb")
            if "bricks" in g:
                write_bricks(folder, g, path, ("density", "dirt", "fire"))
            else:
                a, size, origin = _grid(folder, g)
            if "bricks" in g:
                pass
            elif name == "cloud":
                _write(path, a, size, origin, lambda a: (
                    ("density", a[..., 0], 0.002), ("dirt", a[..., 1], 0.002), ("fire", a[..., 2], 0.002)))
            else:
                _write(path, a, size, origin, lambda a: (("fire", a[..., :3], (0.001,) * 3), ("soot", a[..., 3], 1e-5)))
            v = bpy.data.volumes.new(f"{name}_{fr:04d}")
            v.filepath = path
            o = bpy.data.objects.new(v.name, v)
            bpy.context.scene.collection.objects.link(o)
            if name not in made:
                made[name] = smoke_material(extinction, fire=meta.get("fire", (1.0, 0.45, 0.14)), **look) if name == "cloud" else flame_material(name, flame_strength)
            v.materials.append(made[name])
            if name != "cloud":
                o.matrix_world = pose["ship" if name == "plumeShip" else "booster"]
            if animated:  # each volume is visible for its own frame only
                _only_on(o, fr)
        if meta.get("water"):
            if "water" not in made:
                made["water"] = water_material()
            o = _water(meta["water"], f"water_{fr:04d}", made["water"])
            if animated:
                _only_on(o, fr)
    if animated:
        s = bpy.context.scene
        s.frame_start, s.frame_end = 1, len(files)
        s.render.fps = int(round(meta["fps"]))
    print(f"[fx] loaded {len(files)} frame(s) from {folder}")
    return made


