"""Render frames of the launch film with Blender Cycles, using the flight, camera,
sun, smoke and flame that tools/film/bake.mjs exported.

render.mjs runs this; by hand:

  blender -b --factory-startup --python-exit-code 1 --python tools/film/film.py -- \
      --glb scene.glb --fx fx --out frames --size 1920x1080 --samples 128
  --card 'RTX 3090:1'  only the second card of that name, so two cards can share the frames
  --part 0/2      every second frame, starting with the first
  --only 000456   one frame
  --clouds DIR    the clouds bakeSky saved; without it the sky is clear
  --crop 0.3,0.2,0.6,0.5   only this part of the picture (left, bottom, right, top), for trying a look

Finished pictures are kept, so the same command resumes. The scene is loaded
once; each frame then moves the stages and camera and swaps the smoke.
"""
import glob
import json
import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.append(os.path.join(HERE, "..", "..", "viewer", "blender"))  # last: its render.py would hide a Blender module
import fx_volumes  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []


def opt(name, default=None):
    return argv[argv.index("--" + name) + 1] if "--" + name in argv else default


GLB, FX, OUT = opt("glb"), os.path.abspath(opt("fx")), os.path.abspath(opt("out", "frames"))
W, H = (int(v) for v in opt("size", "1920x1080").split("x"))
SAMPLES = int(opt("samples", "128"))
PART, PARTS = (int(v) for v in opt("part", "0/1").split("/"))
ONLY = [v for v in opt("only", "").split(",") if v]
EXPOSURE = float(opt("exposure", "-0.45"))
AXES = fx_volumes.AXES
HAZE, HAZE_LIGHT = (0.50, 0.60, 0.74), float(opt("haze-light", "0.75"))
os.makedirs(OUT, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
t0 = time.time()
bpy.ops.import_scene.gltf(filepath=os.path.abspath(GLB))
scene = bpy.context.scene
print(f"[film] scene loaded in {time.time() - t0:.0f} s", flush=True)

# the export holds both tile versions; the real ones are used at every distance
for o in bpy.data.objects:
    if o.name.startswith("tileShell"):
        o.hide_render = True
for m in bpy.data.materials:
    m.use_backface_culling = False



def haze(m, far=float(opt("haze", "26000"))):
    """Fade a surface into the horizon with distance, as the air does. Only what
    the camera sees directly changes, so light bouncing around is not affected."""
    if not m.use_nodes:
        return
    nt = m.node_tree
    out = next((n for n in nt.nodes if n.type == "OUTPUT_MATERIAL" and n.is_active_output), None)
    if not out or not out.inputs["Surface"].links:
        return
    math_ = fx_volumes._math
    path = nt.nodes.new("ShaderNodeLightPath")
    clear = math_(nt, "EXPONENT", math_(nt, "DIVIDE", path.outputs["Ray Length"], -far), 0)
    air = nt.nodes.new("ShaderNodeEmission")
    air.inputs["Color"].default_value = (*HAZE, 1)
    air.inputs["Strength"].default_value = HAZE_LIGHT
    mix = nt.nodes.new("ShaderNodeMixShader")
    nt.links.new(math_(nt, "MULTIPLY", math_(nt, "SUBTRACT", 1.0, clear), path.outputs["Is Camera Ray"]), mix.inputs[0])
    nt.links.new(out.inputs["Surface"].links[0].from_socket, mix.inputs[1])
    nt.links.new(air.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs["Surface"])


for m in bpy.data.materials:
    haze(m)

# ---------------------------------------------------------------- renderer
scene.render.engine = "CYCLES"
cy = scene.cycles


def use_cards():
    prefs = bpy.context.preferences.addons["cycles"].preferences
    for kind in ("OPTIX", "HIP", "ONEAPI", "METAL", "CUDA"):
        try:
            prefs.compute_device_type = kind
            prefs.refresh_devices()
        except Exception:
            continue
        cards = [d for d in prefs.devices if d.type == kind]
        if not cards:
            continue
        name, _, k = opt("card", ":").partition(":")
        fits = [d for d in cards if name in d.name]
        if k and int(k) >= len(fits):
            raise SystemExit(f"[film] no card {name}:{k} among {[d.name for d in cards]}")
        for d in prefs.devices:
            d.use = d in (fits if not k else [fits[int(k)]])
        print("[film] graphics cards:", ", ".join(d.name for d in cards if d.use), f"({kind})", flush=True)
        return True
    print("[film] no graphics card found: using the processor, which is slow", flush=True)
    return False


GPU = "--cpu" not in argv and use_cards()
cy.device = "GPU" if GPU else "CPU"
cy.samples = SAMPLES
cy.use_adaptive_sampling = True
cy.adaptive_threshold = float(opt("noise", "0.02"))
cy.use_denoising = "--raw" not in argv
cy.denoiser = "OPENIMAGEDENOISE"  # steadier between frames than OptiX's
cy.denoising_input_passes = "RGB_ALBEDO_NORMAL"
cy.max_bounces = max(12, int(opt("volume-bounces", "40")))
cy.diffuse_bounces = 3
cy.glossy_bounces = 4
cy.volume_bounces = int(opt("volume-bounces", "40"))  # steam is white only if light scatters on inside it
# marching in steps looks the same here and is many times faster with a sky full of clouds
cy.volume_biased = "--exact" not in argv
cy.transparent_max_bounces = 16
cy.sample_clamp_indirect = 6.0
scene.render.use_persistent_data = True
scene.render.resolution_x, scene.render.resolution_y = W, H
scene.render.resolution_percentage = 100
if opt("crop"):
    scene.render.use_border = scene.render.use_crop_to_border = True
    scene.render.border_min_x, scene.render.border_min_y, scene.render.border_max_x, scene.render.border_max_y = (float(v) for v in opt("crop").split(","))
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
scene.render.image_settings.color_depth = "16"
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = opt("look", "AgX - Medium High Contrast")
scene.view_settings.exposure = EXPOSURE

# ---------------------------------------------------------------- sky: one sun for everything
world = bpy.data.worlds.new("Sky")
scene.world = world
world.use_nodes = True
nt = world.node_tree
nt.nodes.clear()
sky = nt.nodes.new("ShaderNodeTexSky")
sky.sky_type = "MULTIPLE_SCATTERING"
sky.sun_disc = False
bg = nt.nodes.new("ShaderNodeBackground")
bg.inputs["Strength"].default_value = float(opt("sky", "0.075"))


SKY = os.path.abspath(opt("clouds")) if opt("clouds") else None
CLOUDS = json.load(open(os.path.join(SKY, "sky.json"), encoding="utf-8")) if SKY else None
drift = []  # called with each frame's camera and wind


def high_clouds(sky_colour, g):
    """The simulation's thin high cloud, a sheet some 9 km up: look where each
    line of sight meets it."""
    link, math_ = nt.links.new, fx_volumes._math
    n = g["size"]
    a = np.fromfile(os.path.join(SKY, g["file"]), dtype=np.uint8).astype(np.float32) / 255
    img = bpy.data.images.new("HighCloud", n, n, float_buffer=False, is_data=True)
    px = np.ones((n * n, 4), dtype=np.float32)
    px[:, :3] = a.reshape(n, n)[::-1].reshape(-1, 1)  # rows run towards +Z, which is -Y here
    img.pixels.foreach_set(px.ravel())
    img.pack()
    at = nt.nodes.new("ShaderNodeSeparateXYZ")
    link(nt.nodes.new("ShaderNodeTexCoord").outputs["Generated"], at.inputs[0])
    up = math_(nt, "MAXIMUM", at.outputs["Z"], 0.02)
    rise, x0, y0 = (nt.nodes.new("ShaderNodeValue") for _ in range(3))
    spot = nt.nodes.new("ShaderNodeCombineXYZ")
    for i, (axis, start) in enumerate((("X", x0), ("Y", y0))):
        link(math_(nt, "ADD", math_(nt, "MULTIPLY", math_(nt, "DIVIDE", at.outputs[axis], up), rise.outputs[0]), start.outputs[0]), spot.inputs[i])
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image, tex.extension, tex.interpolation = img, "MIRROR", "Cubic"
    link(spot.outputs[0], tex.inputs["Vector"])

    def move(eye, wind):
        rise.outputs[0].default_value = max(g["height"] - eye.z, 0.0) / (2 * g["half"])
        dx, dz = (1000 * (wind[i] - CLOUDS["wind"][i]) for i in (2, 3))
        x0.outputs[0].default_value = (eye.x + dx - g["at"][0]) / (2 * g["half"]) + 0.5
        y0.outputs[0].default_value = (eye.y - dz + g["at"][1]) / (2 * g["half"]) + 0.5

    drift.append(move)
    # seen at a slant there is more of it in the way; near the horizon the air hides it
    deep = math_(nt, "MULTIPLY", tex.outputs["Color"], math_(nt, "MINIMUM", math_(nt, "DIVIDE", 1.1, up), 3.3))
    fade = nt.nodes.new("ShaderNodeMapRange")
    fade.inputs["From Min"].default_value, fade.inputs["From Max"].default_value = 0.0, 0.12
    link(at.outputs["Z"], fade.inputs["Value"])
    share = math_(nt, "MULTIPLY", math_(nt, "SUBTRACT", 1.0, math_(nt, "EXPONENT", math_(nt, "MULTIPLY", deep, -1.0), 0)), fade.outputs["Result"])
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    lit = float(opt("high-light", "13"))
    mix.inputs["B"].default_value = (lit, lit * 0.97, lit * 0.93, 1)
    link(share, mix.inputs["Factor"])
    link(sky_colour, mix.inputs["A"])
    return mix.outputs["Result"]


def low_clouds():
    """The simulation's puffy clouds as true volumes, fading into the haze with distance."""
    m, mt, vol = fx_volumes._material("SkyCloud")
    link, math_ = mt.links.new, fx_volumes._math
    eye = mt.nodes.new("ShaderNodeCombineXYZ")
    far = mt.nodes.new("ShaderNodeVectorMath")
    far.operation = "DISTANCE"
    link(mt.nodes.new("ShaderNodeNewGeometry").outputs["Position"], far.inputs[0])
    link(eye.outputs[0], far.inputs[1])
    clear = math_(mt, "EXPONENT", math_(mt, "DIVIDE", far.outputs["Value"], -float(opt("haze", "26000"))), 0)
    dens = math_(mt, "MULTIPLY", fx_volumes._attr(mt, "density").outputs["Fac"], CLOUDS["extinction"] / 1000 * float(opt("cloud-density", "4")))
    link(dens, vol.inputs["Density"])
    # the haze lies between cloud and camera: light bouncing about inside keeps its strength
    seen = mt.nodes.new("ShaderNodeLightPath").outputs["Is Camera Ray"]
    lost = math_(mt, "MULTIPLY", math_(mt, "SUBTRACT", 1.0, clear), seen)
    white = mt.nodes.new("ShaderNodeCombineXYZ")
    for i in range(3):
        link(math_(mt, "MULTIPLY", math_(mt, "SUBTRACT", 1.0, lost), 0.995), white.inputs[i])
    link(white.outputs[0], vol.inputs["Color"])
    vol.inputs["Anisotropy"].default_value = float(opt("cloud-aniso", "0"))
    vol.inputs["Emission Color"].default_value = (*HAZE, 1)
    link(math_(mt, "MULTIPLY", math_(mt, "MULTIPLY", lost, dens), HAZE_LIGHT), vol.inputs["Emission Strength"])
    made = []
    for g in CLOUDS["grids"]:
        path = os.path.join(SKY, g["name"] + ".vdb")
        if not os.path.exists(path):
            fx_volumes.write_bricks(SKY, g, f"{path}.{PART}.vdb", ("density",))
            os.replace(f"{path}.{PART}.vdb", path)  # another Blender may be making the same file
        v = bpy.data.volumes.new(g["name"])
        v.filepath = path
        v.materials.append(m)
        o = bpy.data.objects.new(g["name"], v)
        scene.collection.objects.link(o)
        made.append(o)

    def move(at, wind):
        for i in range(3):
            eye.inputs[i].default_value = at[i]
        dx, dz = (1000 * (wind[i] - CLOUDS["wind"][i]) for i in (0, 1))
        for o in made:
            o.location = (-dx, dz, 0)

    drift.append(move)




def deeper(sky_colour):
    """A deeper blue behind the picture, as a camera set for white steam sees it.
    The light the sky throws on things stays as it was."""
    tint = nt.nodes.new("ShaderNodeMix")
    tint.data_type, tint.blend_type = "RGBA", "MULTIPLY"
    nt.links.new(nt.nodes.new("ShaderNodeLightPath").outputs["Is Camera Ray"], tint.inputs["Factor"])
    nt.links.new(sky_colour, tint.inputs["A"])
    tint.inputs["B"].default_value = (*(float(v) for v in opt("sky-tint", "0.58,0.72,0.88").split(",")), 1)
    return tint.outputs["Result"]


blue = deeper(sky.outputs[0])
nt.links.new(high_clouds(blue, CLOUDS["cirrus"]) if CLOUDS and CLOUDS["cirrus"] else blue, bg.inputs["Color"])
if CLOUDS:
    low_clouds()
nt.links.new(bg.outputs[0], nt.nodes.new("ShaderNodeOutputWorld").inputs["Surface"])
sun = bpy.data.objects.new("Sun", bpy.data.lights.new("Sun", "SUN"))
sun.data.energy = float(opt("sun", "12"))
sun.data.angle = math.radians(0.53)
scene.collection.objects.link(sun)

cam = bpy.data.objects.new("Film", bpy.data.cameras.new("Film"))
cam.data.sensor_fit = "VERTICAL"
cam.data.clip_start, cam.data.clip_end = 0.5, 2.0e6
scene.collection.objects.link(cam)
scene.camera = cam


def view(v):
    e = v["matrix"]  # column-major; both programs look down -Z with Y up
    cam.matrix_world = AXES @ Matrix([[e[c * 4 + r] for c in range(4)] for r in range(4)])
    cam.data.angle = math.radians(v["fov"])
    d = Vector((v["sun"][0], -v["sun"][2], v["sun"][1])).normalized()
    sun.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    sky.sun_elevation = math.asin(d.z)
    sky.sun_rotation = math.atan2(d.x, d.y)
    sky.altitude = min(max(cam.matrix_world.translation.z, 1.0), 59000.0)
    for move in drift:
        move(cam.matrix_world.translation, v["wind"])
    c = v["sunColor"]
    sun.data.color = [(x / max(c)) ** 0.6 for x in c]  # AgX keeps more of the warmth than the game's tone curve


# ---------------------------------------------------------------- frames
files = sorted(glob.glob(os.path.join(FX, "frame_*.json")))
base = {k: set(getattr(bpy.data, k)) for k in ("objects", "volumes", "meshes", "materials")}
for i, f in enumerate(files):
    n = os.path.basename(f)[6:-5]
    if (ONLY and n not in ONLY) or i % PARTS != PART:
        continue
    path = os.path.join(OUT, f"f{n}.png")
    if os.path.exists(path):
        continue
    a = time.time()
    # last frame's smoke, flame and water go before this one's come in
    for kind in ("objects", "volumes", "meshes", "materials"):
        data = getattr(bpy.data, kind)
        for x in [x for x in data if x not in base[kind]]:
            data.remove(x)
    fx_volumes.load(FX, frame=i, extinction=float(opt("smoke", "1.4")), flame_strength=float(opt("flame", "14")),
                    dust=tuple(float(v) for v in opt("dust", "0.93,0.89,0.80").split(",")), steam=tuple(float(v) for v in opt("steam", "0.98,0.982,0.985").split(",")))
    with open(f, encoding="utf-8") as h:
        view(json.load(h)["view"])
    b = time.time()
    cy.seed = int(n)  # noise of its own in every frame, so that steady.py can average it away
    scene.render.filepath = path + ".part.png"
    bpy.ops.render.render(write_still=True)
    os.replace(path + ".part.png", path)
    print(f"[film] {n}  prepared {b - a:.1f} s, rendered {time.time() - b:.1f} s", flush=True)
print("[film] DONE", flush=True)
