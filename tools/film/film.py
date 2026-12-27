"""Render frames of the launch film with Blender Cycles, using the flight, camera,
sun, smoke and flame that tools/film/bake.mjs exported.

render.mjs runs this; by hand:

  blender -b --factory-startup --python-exit-code 1 --python tools/film/film.py -- \
      --glb scene.glb --fx fx --out frames --size 1920x1080 --samples 128
  --card 'RTX 3090:1'  only the second card of that name, so two cards can share the frames
  --part 0/2      every second frame, starting with the first
  --only 000456   one frame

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
EXPOSURE = float(opt("exposure", "-0.25"))
AXES = fx_volumes.AXES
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
    air.inputs["Color"].default_value = (0.50, 0.60, 0.74, 1)
    air.inputs["Strength"].default_value = float(opt("haze-light", "0.75"))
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
cy.use_denoising = True
cy.denoiser = "OPENIMAGEDENOISE"  # steadier between frames than OptiX's
cy.denoising_input_passes = "RGB_ALBEDO_NORMAL"
cy.max_bounces = 12
cy.diffuse_bounces = 3
cy.glossy_bounces = 4
cy.volume_bounces = int(opt("volume-bounces", "8"))  # steam is white only if light scatters on inside it
cy.transparent_max_bounces = 16
cy.sample_clamp_indirect = 6.0
scene.render.use_persistent_data = True
scene.render.resolution_x, scene.render.resolution_y = W, H
scene.render.resolution_percentage = 100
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


def clouds(sky_colour):
    """Fair-weather clouds painted on the sky, for shots that look up from near
    the ground. They have no depth: a camera that climbs needs real ones."""
    def node(kind, **values):
        n = nt.nodes.new(kind)
        for k, v in values.items():
            n.inputs[k].default_value = v
        return n

    link = nt.links.new
    at = nt.nodes.new("ShaderNodeSeparateXYZ")
    link(nt.nodes.new("ShaderNodeTexCoord").outputs["Generated"], at.inputs[0])
    up = fx_volumes._math(nt, "MAXIMUM", at.outputs["Z"], 0.004)
    flat = nt.nodes.new("ShaderNodeCombineXYZ")  # where the view meets the cloud base
    link(fx_volumes._math(nt, "DIVIDE", at.outputs["X"], up), flat.inputs[0])
    link(fx_volumes._math(nt, "DIVIDE", at.outputs["Y"], up), flat.inputs[1])
    # thickness shows as height near the horizon, so a second look a little lower gives the shaded base
    def cover(lift):
        flat2 = nt.nodes.new("ShaderNodeCombineXYZ")
        high = fx_volumes._math(nt, "ADD", up, lift)
        link(fx_volumes._math(nt, "DIVIDE", at.outputs["X"], high), flat2.inputs[0])
        link(fx_volumes._math(nt, "DIVIDE", at.outputs["Y"], high), flat2.inputs[1])
        n = node("ShaderNodeTexNoise", Scale=float(opt("cloud-size", "0.55")), Detail=9.0, Roughness=0.56)
        link(flat2.outputs[0], n.inputs["Vector"])
        r = node("ShaderNodeMapRange", **{"From Min": float(opt("cloud-cover", "0.52")), "From Max": float(opt("cloud-cover", "0.52")) + 0.1})
        r.interpolation_type = "SMOOTHSTEP"
        link(n.outputs["Fac"], r.inputs["Value"])
        return r.outputs["Result"]

    here, above = cover(0.0), cover(0.02)
    shade = node("ShaderNodeMix")
    shade.data_type = "RGBA"
    lit, base = float(opt("cloud-light", "11")), float(opt("cloud-light", "11")) * 0.42
    shade.inputs["A"].default_value = (lit, lit * 0.95, lit * 0.88, 1)
    shade.inputs["B"].default_value = (base * 0.95, base, base * 1.1, 1)
    link(above, shade.inputs["Factor"])
    fade = node("ShaderNodeMapRange", **{"From Min": 0.015, "From Max": 0.12, "To Max": 0.92})  # lost in the haze at the horizon
    link(at.outputs["Z"], fade.inputs["Value"])
    mix = node("ShaderNodeMix")
    mix.data_type = "RGBA"
    link(fx_volumes._math(nt, "MULTIPLY", here, fade.outputs["Result"]), mix.inputs["Factor"])
    link(sky_colour, mix.inputs["A"])
    link(shade.outputs["Result"], mix.inputs["B"])
    return mix.outputs["Result"]


nt.links.new(clouds(sky.outputs[0]) if "--clear" not in argv else sky.outputs[0], bg.inputs["Color"])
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
    fx_volumes.load(FX, frame=i, extinction=float(opt("smoke", "0.6")), flame_strength=float(opt("flame", "14")))
    with open(f, encoding="utf-8") as h:
        view(json.load(h)["view"])
    b = time.time()
    scene.render.filepath = path + ".part.png"
    bpy.ops.render.render(write_still=True)
    os.replace(path + ".part.png", path)
    print(f"[film] {n}  prepared {b - a:.1f} s, rendered {time.time() - b:.1f} s", flush=True)
print("[film] DONE", flush=True)
