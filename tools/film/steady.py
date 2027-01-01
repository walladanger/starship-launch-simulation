"""Take the flicker out of finished frames. Blender leaves a little blotchy noise
in the smoke, different in every frame. This follows how the picture moves from
frame to frame and averages each frame with its neighbours along that movement.
What is not the same thing in the neighbour (flame, a cut) is left alone.

render.mjs runs this; by hand:

  blender -b --factory-startup --python-exit-code 1 --python tools/film/steady.py -- \
      --in frames --out steady --first 432 --last 455 [--reach 3] [--part 0/2]
"""
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor

import numpy as np


def box(a, r):
    """Mean over a square of 2r+1 pixels, edges repeated."""
    for ax in (0, 1):
        n = a.shape[ax]
        pad = [(r + 1, r) if i == ax else (0, 0) for i in range(a.ndim)]
        c = np.cumsum(np.pad(a, pad, mode="edge"), axis=ax, dtype=np.float64)
        a = ((np.take(c, range(2 * r + 1, n + 2 * r + 1), ax) - np.take(c, range(n), ax)) / (2 * r + 1)).astype(np.float32)
    return a


def half(a):
    """Half the size, for finding large movements first."""
    h, w = a.shape[0] // 2 * 2, a.shape[1] // 2 * 2
    return (a[0:h:2, 0:w:2] + a[1:h:2, 0:w:2] + a[0:h:2, 1:w:2] + a[1:h:2, 1:w:2]) / 4


def sample(a, flow, sharp=False):
    """The picture `a` looked up at every pixel moved by `flow` (x, y)."""
    h, w = a.shape[:2]
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    x, y = np.clip(x + flow[..., 0], 0, w - 1), np.clip(y + flow[..., 1], 0, h - 1)
    ix, iy = np.floor(x).astype(np.int32), np.floor(y).astype(np.int32)
    fx, fy = x - ix, y - iy
    if sharp:  # Catmull-Rom keeps fine detail where a plain blend would soften it
        def w4(f):
            return ((-f + 2 * f**2 - f**3) / 2, (2 - 5 * f**2 + 3 * f**3) / 2, (f + 4 * f**2 - 3 * f**3) / 2, (f**3 - f**2) / 2)
        at, wx, wy = (-1, 0, 1, 2), w4(fx), w4(fy)
    else:
        at, wx, wy = (0, 1), (1 - fx, fx), (1 - fy, fy)
    out = 0
    ext = (..., None) if a.ndim == 3 else (...,)
    for j, v in zip(at, wy):
        row = np.clip(iy + j, 0, h - 1)
        for i, u in zip(at, wx):
            out = out + a[row, np.clip(ix + i, 0, w - 1)] * (u * v)[ext]
    return out


def grow(flow, shape):
    """A movement found at half size, for the full-size picture."""
    up = np.repeat(np.repeat(flow, 2, 0), 2, 1) * 2
    return np.pad(up, [(0, shape[0] - up.shape[0]), (0, shape[1] - up.shape[1]), (0, 0)], mode="edge")


def motion(a, b, r=6, turns=3):
    """Where each pixel of `a` has gone in `b` (Lucas and Kanade, coarse to fine)."""
    if min(a.shape) > 700:  # neighbours move together: half size finds the same, much sooner
        return box(grow(motion(half(a), half(b), r, turns), a.shape), 1)
    pyr = [(a, b)]
    while min(pyr[-1][0].shape) > 40 and len(pyr) < 6:
        pyr.append((half(pyr[-1][0]), half(pyr[-1][1])))
    flow = np.zeros((*pyr[-1][0].shape, 2), np.float32)
    for a, b in reversed(pyr):
        if flow.shape[:2] != a.shape:
            flow = grow(flow, a.shape)
        gy, gx = np.gradient(a)
        xx, yy, xy = box(gx * gx, r) + 1e-5, box(gy * gy, r) + 1e-5, box(gx * gy, r)
        det = xx * yy - xy * xy
        for _ in range(turns):
            d = a - sample(b, flow)
            p, q = box(gx * d, r), box(gy * d, r)
            step = np.stack([(yy * p - xy * q) / det, (xx * q - xy * p) / det], -1)
            flow = box(flow + np.clip(step, -2, 2), 2)
    return flow


def grey(a):
    return a @ np.float32([0.3, 0.55, 0.15])


def steady(frames, i, reach=3, noise=0.035):
    """frames[i] averaged with up to `reach` frames on either side. `frames` maps a
    number to a picture of 0..1, as shown on screen."""
    me = frames[i]
    g = grey(me)

    def seen_in(k):
        if k not in frames:
            return None
        moved = sample(frames[k], motion(g, grey(frames[k])), sharp=True)
        # the same thing seen again differs only by the noise
        off = box(np.abs(moved - me).max(-1), 2)
        return moved, np.exp(-((off / (2.5 * noise)) ** 2)).astype(np.float32)

    total, weight = me.copy(), np.ones(g.shape, np.float32)
    with ThreadPoolExecutor(2 * reach) as pool:
        found = {k: pool.submit(seen_in, i + k) for k in range(-reach, reach + 1) if k}
        for side in (-1, 1):
            for k in range(1, reach + 1):
                got = found[side * k].result()
                if got is None or got[1].mean() < 0.25:  # the end, or a cut to another camera
                    break
                total += got[0] * got[1][..., None]
                weight += got[1]
    return np.clip(total / weight[..., None], 0, 1)


def main():
    import bpy

    argv = sys.argv[sys.argv.index("--") + 1:]

    def opt(name, default=None):
        return argv[argv.index("--" + name) + 1] if "--" + name in argv else default

    src, out = os.path.abspath(opt("in")), os.path.abspath(opt("out"))
    first, last, reach = int(opt("first")), int(opt("last")), int(opt("reach", "3"))
    part, parts = (int(v) for v in opt("part", "0/1").split("/"))
    os.makedirs(out, exist_ok=True)
    s = bpy.context.scene
    s.render.image_settings.file_format, s.render.image_settings.color_mode, s.render.image_settings.color_depth = "PNG", "RGB", "16"
    s.view_settings.view_transform, s.view_settings.look = "Raw", "None"  # the pictures are finished: no second look on top

    def load(n):
        img = bpy.data.images.load(os.path.join(src, f"f{n:06d}.png"))
        img.colorspace_settings.name = "Non-Color"
        w, h = img.size
        px = np.empty(w * h * 4, np.float32)
        img.pixels.foreach_get(px)
        bpy.data.images.remove(img)
        return px.reshape(h, w, 4)[..., :3].copy()

    def save(a, path):
        h, w = a.shape[:2]
        img = bpy.data.images.new("steady", w, h, float_buffer=True, is_data=True)
        px = np.ones((h, w, 4), np.float32)
        px[..., :3] = a
        img.pixels.foreach_set(px.ravel())
        img.save_render(path + ".part.png", scene=s)
        os.replace(path + ".part.png", path)
        bpy.data.images.remove(img)

    numbers = range(first, last + 1)
    share = numbers[len(numbers) * part // parts: len(numbers) * (part + 1) // parts]
    held = {}
    for n in share:
        path = os.path.join(out, f"f{n:06d}.png")
        if os.path.exists(path):
            continue
        t = time.time()
        for k in [k for k in held if k < n - reach]:
            del held[k]
        for k in range(max(first, n - reach), min(last, n + reach) + 1):
            if k not in held:
                held[k] = load(k)
        save(steady(held, n, reach), path)
        print(f"[steady] {n:06d}  {time.time() - t:.1f} s", flush=True)
    print("[steady] DONE", flush=True)


if __name__ == "__main__":
    main()
