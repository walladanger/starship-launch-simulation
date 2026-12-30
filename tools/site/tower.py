"""Cut the launch tower out of the textured Rocket diorama for viewer/tower.js.

    python -I tools/site/tower.py rocket.glb viewer/assets/tower

The diorama is one rigid mesh (rocket, mount and tower welded into one object).
This splits it into loose pieces, keeps the tower, and writes the moving parts
apart: fixed structure, carriage, two chopsticks and the quick-disconnect arm.
Needs bpy, numpy and Pillow.  Output frame: metres, Y up, tower axis at the
origin, +Z toward the launch mount; moving parts are relative to their hinge.
"""
import io
import json
import struct
import sys

import bpy
import numpy as np
from PIL import Image

src, out = sys.argv[1:3]
SCALE = 148.0 / (244.6 + 1.7)       # tower roof to 148 m (USGS lidar)
AXIS_Y, BASE_Z = 28.45, -1.7        # tower axis and foot in the diorama
CARRIAGE_DROP = 18.3                # parks the arm tops at the 96 m catch level
ARM_HINGE = (9.2, 11.4)             # |x|, y of the chopstick hinges
QD_HINGE = (-10.3, 14.9)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
ob = next(o for o in bpy.data.objects if o.type == 'MESH')
me = ob.data
M = np.array(ob.matrix_world)
co = np.empty(len(me.vertices) * 3)
me.vertices.foreach_get('co', co)
co = co.reshape(-1, 3) @ M[:3, :3].T + M[:3, 3]
me.calc_loop_triangles()
nt = len(me.loop_triangles)
tv = np.empty(nt * 3, int); me.loop_triangles.foreach_get('vertices', tv)
tl = np.empty(nt * 3, int); me.loop_triangles.foreach_get('loops', tl)
uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv)
uv = uv.reshape(-1, 2)[tl]
nr = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', nr)
nr = nr.reshape(-1, 3)[tl] @ np.linalg.inv(M[:3, :3])
ln = np.linalg.norm(nr, axis=1, keepdims=True)
nr = np.where(ln > 1e-6, nr / np.maximum(ln, 1e-6), (0, 0, 1))
pos = co[tv]

# loose pieces: union-find over position-welded vertices
_, weld = np.unique(np.round(pos, 3), axis=0, return_inverse=True)
weld = weld.ravel()
par = np.arange(weld.max() + 1)


def root(a):
    while par[a] != a:
        par[a] = par[par[a]]
        a = par[a]
    return a


for a, b, c in weld.reshape(-1, 3):
    r = root(a)
    par[root(b)] = r
    par[root(c)] = r
lab = np.array([root(a) for a in weld[::3]])

parts = {k: [] for k in ('fixed', 'carriage', 'armL', 'armR', 'qd')}
tp = pos.reshape(-1, 3, 3)
for k in np.unique(lab):
    t = np.where(lab == k)[0]
    mn, mx = tp[t].min((0, 1)), tp[t].max((0, 1))
    c, d = (mn + mx) / 2, mx - mn
    on_rocket = np.hypot(c[0] + 0.2, c[1] + 25.5) < 13
    if 161 < mn[2] and mx[2] < 189.5 and mx[1] < 14 and abs(c[0]) > 3 and c[1] < 9 and d[1] > .1 \
            and not (mn[1] > 5 and d[0] < 10 and d[1] < 1 and mn[2] < 163):
        if d.max() < 3.2:
            continue                # two drums and a box that float beside one arm
        parts['armL' if c[0] < 0 else 'armR'].append(t)
    elif 161 < mn[2] and mx[2] < 189.5 and (d[0] > 25 or mx[1] < 14):
        parts['carriage'].append(t)
    elif 115 < mn[2] and mx[2] < 130 and mx[1] < 19.5 and mn[1] < 15 and d[2] < 9.5:
        if d[0] > 15:
            # the claw ring is a solid disc hidden inside the diorama's rocket:
            # keep its rim only, open on the far side
            fn = np.cross(tp[t, 1] - tp[t, 0], tp[t, 2] - tp[t, 0])
            fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-9)
            t = t[(np.abs(fn[:, 2]) < .7) & (tp[t].mean(1)[:, 1] > -28)]
        elif c[1] < -28:
            continue                # pads that sat on the removed far side
        parts['qd'].append(t)
    elif on_rocket or mx[1] < -2 or c[1] < -2:
        continue                    # the rocket and its launch mount
    elif 183 < mn[2] and mx[2] < 237.1 and 2.2 < mn[1] and mx[1] < 8.5 and np.abs((mn[0], mx[0])).max() < 2.16:
        continue                    # the crane hook, its cables and trolley: the arms do the lifting
    else:
        parts['fixed'].append(t)

origin = {
    'fixed': (0, AXIS_Y, BASE_Z), 'carriage': (0, AXIS_Y, BASE_Z),
    'armL': (-ARM_HINGE[0], ARM_HINGE[1], 162.0), 'armR': (ARM_HINGE[0], ARM_HINGE[1], 162.0),
    'qd': (*QD_HINGE, 116.0),
}
blob, head = b'', {}
for k, ts in parts.items():
    t = np.concatenate(ts)
    idx = (t[:, None] * 3 + np.arange(3)).ravel()
    p = (pos[idx] - origin[k]) * SCALE
    v = np.hstack([p[:, [0, 2, 1]] * (1, 1, -1), nr[idx][:, [0, 2, 1]] * (1, 1, -1), uv[idx]])
    v, inv = np.unique(np.round(v, 4), axis=0, return_inverse=True)
    lo, hi = v[:, :3].min(0), v[:, :3].max(0)
    q = np.round((v[:, :3] - lo) / (hi - lo) * 65535).astype('<u2')
    n8 = np.round(v[:, 3:6] * 127).astype('i1')
    u16 = np.round(np.clip(v[:, 6:], 0, 1) * 65535).astype('<u2')
    o = np.array(origin[k], float)
    at = [(o[0]) * SCALE, (o[2] - BASE_Z) * SCALE, (AXIS_Y - o[1]) * SCALE]
    if k in ('carriage', 'armL', 'armR'):
        at[1] -= CARRIAGE_DROP
    off = len(blob)
    # u16 xyz, u16 uv, then i8 normals, then u16/u32 index, each 4-byte aligned
    chunks = [q.tobytes(), u16.tobytes(), n8.tobytes(), inv.ravel().astype('<u4').tobytes()]
    offs = []
    for c in chunks:
        blob += b'\0' * (-len(blob) % 4)
        offs.append(len(blob))
        blob += c
    head[k] = dict(verts=len(v), index=len(idx), at=[round(x, 4) for x in at],
                   lo=lo.round(5).tolist(), hi=hi.round(5).tolist(), off=offs)
    print(k, len(ts), 'pieces', len(t), 'tris', len(v), 'verts', 'at', head[k]['at'], lo.round(1), hi.round(1))
hj = json.dumps(head).encode()
hj += b' ' * (-(len(hj) + 4) % 4)
open(f'{out}/tower.bin', 'wb').write(struct.pack('<I', len(hj)) + hj + blob)

# textures: lift the images straight out of the GLB, shrink them for the page
d = open(src, 'rb').read()
jl = struct.unpack('<I', d[12:16])[0]
g = json.loads(d[20:20 + jl])
bin0 = 20 + jl + 8
for im in g['images']:
    bv = g['bufferViews'][im['bufferView']]
    raw = d[bin0 + bv.get('byteOffset', 0):][:bv['byteLength']]
    kind = 'color' if 'BaseColor' in im['name'] else 'normal' if 'Normal' in im['name'] else 'orm'
    size, q = {'color': (2048, 84), 'normal': (2048, 84), 'orm': (1024, 84)}[kind]
    Image.open(io.BytesIO(raw)).convert('RGB').resize((size, size), Image.LANCZOS).save(
        f'{out}/tower_{kind}.jpg', quality=q, subsampling=0 if kind == 'normal' else 2)
