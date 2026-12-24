"""Put the game's flame and smoke into a Blender scene.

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


def smoke_material(extinction=0.2):
    m, nt, vol = _material("LaunchCloud")
    dens, dirt = _attr(nt, "density"), _attr(nt, "dirt")
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    frac = _math(nt, "DIVIDE", dirt.outputs["Fac"], _math(nt, "MAXIMUM", dens.outputs["Fac"], 0.001))
    nt.links.new(frac, mix.inputs["Factor"])
    mix.inputs["A"].default_value = (0.95, 0.955, 0.96, 1)
    mix.inputs["B"].default_value = (0.60, 0.485, 0.36, 1)
    nt.links.new(mix.outputs["Result"], vol.inputs["Color"])
    nt.links.new(_math(nt, "MULTIPLY", dens.outputs["Fac"], extinction), vol.inputs["Density"])
    vol.inputs["Anisotropy"].default_value = 0.35
    return m


def flame_material(name, strength=5.0):
    m, nt, vol = _material(name)
    fire = _attr(nt, "fire")
    nt.links.new(fire.outputs["Color"], vol.inputs["Emission Color"])
    vol.inputs["Emission Strength"].default_value = strength
    nt.links.new(_attr(nt, "soot").outputs["Fac"], vol.inputs["Density"])
    vol.inputs["Color"].default_value = (0.08, 0.06, 0.05, 1)
    return m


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


def load(folder, frame=None, flame_strength=5.0):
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
            a, size, origin = _grid(folder, g)
            path = os.path.join(folder, os.path.splitext(g["file"])[0] + ".vdb")
            if name == "cloud":
                _write(path, a, size, origin, lambda a: (("density", a[..., 0], 0.002), ("dirt", a[..., 1], 0.002)))
            else:
                _write(path, a, size, origin, lambda a: (("fire", a[..., :3], (0.001,) * 3), ("soot", a[..., 3], 1e-5)))
            v = bpy.data.volumes.new(f"{name}_{fr:04d}")
            v.filepath = path
            o = bpy.data.objects.new(v.name, v)
            bpy.context.scene.collection.objects.link(o)
            if name not in made:
                made[name] = smoke_material() if name == "cloud" else flame_material(name, flame_strength)
            v.materials.append(made[name])
            if name != "cloud":
                o.matrix_world = pose["ship" if name == "plumeShip" else "booster"]
            if animated:  # each volume is visible for its own frame only
                for k, hide in ((fr - 1, True), (fr, False), (fr + 1, True)):
                    o.hide_render = o.hide_viewport = hide
                    o.keyframe_insert("hide_render", frame=k)
                    o.keyframe_insert("hide_viewport", frame=k)
    if animated:
        s = bpy.context.scene
        s.frame_start, s.frame_end = 1, len(files)
        s.render.fps = int(round(meta["fps"]))
    print(f"[fx] loaded {len(files)} frame(s) from {folder}")
    return made


