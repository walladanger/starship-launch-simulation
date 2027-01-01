"""Build viewer/assets/site: ground photos (JPEG) + height fields (int16 cm).

  pip install -r tools/site/requirements.txt
  python tools/site/build.py [near west south prod mid far]

Sources (all fetched from public buckets, nothing to download by hand):
  NOAA NGS pre-event aerial photos 2025, 0.27 m    - ground colour
  USGS 3DEP 1 m elevation, Lower Rio Grande 2023   - terrain height
  USGS 3DEP laser points, Lower Rio Grande 2023    - bushes on the ridges (west)
  Copernicus Sentinel-2, 21 Nov 2024, 10 m         - only where NOAA has no photo
"""
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np
import rasterio
from rasterio.warp import Resampling, reproject
from scipy import ndimage

from fetch import heights, photo
from frame import CRS, PAD_NAVD88, TIERS, grid_transform
from lidar import points

OUT = Path(__file__).resolve().parents[2] / "viewer" / "assets" / "site"
YEAR = 2025
DEEP = (0x5F, 0x7A, 0x72)
SEA_Y = -PAD_NAVD88
S2 = "/vsicurl/https://sentinel-cogs.s3.us-west-2.amazonaws.com/sentinel-s2-l2a-cogs/14/R/{t}/2024/11/S2B_14R{t}_20241121_0_L2A/TCI.tif"

# Tall things lie down in an aerial photo.  These outlines (game metres) cover
# the towers, cranes, launch mount and their shadows; the game draws the real
# ones in 3D, so the photo underneath is patched back to bare ground.
RETOUCH = [
    [(-74, -61), (-46, -61), (-24, -14), (-22, 20), (-36, 24), (-52, 14)],  # tower 1
    [(-158, -61), (-126, -61), (-76, -40), (-70, -24), (-46, -6), (-46, 14), (-64, 4), (-154, -47)],  # its shadow
    [(-50, -44), (-10, -44), (-14, -30), (-24, -14), (-46, -14)],  # tower 1 arms
    [(-32, -24), (6, -24), (34, -18), (34, 12), (16, 22), (0, 30), (-34, 30)],  # launch mount 1
    [(-446, -86), (-424, -86), (-376, -30), (-358, -20), (-358, -4), (-384, -2), (-404, -16), (-448, -62)],  # tower 2
    [(-509, -76), (-503, -85), (-488, -82), (-470, -71), (-450, -66), (-404, -34), (-392, -12), (-400, -4), (-412, -8), (-458, -46), (-486, -60), (-500, -70)],  # its shadow
    [(-394, -78), (-384, -78), (-312, -6), (-316, 2), (-326, 0), (-344, -20)],  # orange crane
    [(-424, -76), (-412, -76), (-344, -28), (-332, -14), (-350, -14), (-410, -58)],  # its shadow
    [(-212, -16), (-180, -4), (-182, 2), (-214, -10)],  # light mast shadow
]


# Working yards: tanks, pipes, parked cars and their shadows are baked into the
# photo as flat smears.  farm.js and padworks.js stand real ones there, so inside
# these outlines everything that is not bare paving is painted out.
YARDS = [
    [(-204, -133), (73, -133), (73, -62), (-204, -58)],  # tank farm
    [(43, -143), (62, -143), (62, -130), (43, -130)],  # tube trailers
    [(-34, -52), (39, -52), (39, -17), (-34, -17)],  # cars in front of the berm
    [(-129, 22), (-106, 12), (-106, 2), (-50, 2), (-50, 36), (-88, 35), (-104, 38), (-122, 42), (-129, 35)],  # water farm
    [(-350, -126), (-204, -126), (-204, -44), (-350, -44)],  # pad 2 yard
    [(76, -140), (102, -140), (108, -90), (76, -86)],  # power bay
]


# Vehicles, machines and works, traced one by one: viewer/yard stands the 3D one
# where each of these is painted out.
YARD = json.loads((OUT / "yard.json").read_text())
SIZE = {"pickup": (6.2, 2.3), "suv": (5.1, 2.2), "sedan": (4.8, 2.0), "van": (6.0, 2.3)}
SHADOW = (-0.88, -0.39)  # metres of shadow per metre of height, when the photo was taken


def rect(x, z, deg, length, width):
    c, s = np.cos(np.radians(deg)), np.sin(np.radians(deg))
    return [(x + u * c - v * s, z + u * s + v * c) for u, v in
            ((-length / 2, -width / 2), (length / 2, -width / 2), (length / 2, width / 2), (-length / 2, width / 2))]


def yard_mask(shape, x0, z0, res):
    """Everything traced in yard.json, with a margin and its shadow."""
    m = np.zeros(shape, np.uint8)
    items = [(x, z, deg, *SIZE[kind]) for group in YARD["vehicles"].values() for x, z, deg, kind, _ in group]
    items += YARD["gone"] + YARD["blobs"] + [(x, z, 0, 0.9, 0.9) for x, z in YARD["barrels"]]
    for x, z, deg, length, width in items:
        tall = min(1.9, 0.9 * width)
        a = np.array(rect(x, z, deg, length + 0.9, width + 0.9))
        b = a + np.array(SHADOW) * tall
        hull = cv2.convexHull(np.float32(np.r_[a, b])).reshape(-1, 2)
        cv2.fillPoly(m, [np.int32((hull - (x0, z0)) / res)], 255)
    return m


def erase(img, x0, z0, res):
    """Paint the traced objects back to the ground around them: colour from the
    surroundings, plus grit as rough as the ring of ground next to each one."""
    m = yard_mask(img.shape[:2], x0, z0, res)
    k = 4
    h, w = m.shape
    small = cv2.resize(img, (w // k, h // k), interpolation=cv2.INTER_AREA)
    sm = (cv2.resize(m, (w // k, h // k), interpolation=cv2.INTER_AREA) > 0).astype(np.uint8)
    sm = cv2.dilate(sm, np.ones((3, 3)))
    road = np.zeros_like(sm)  # the verge takes no colour from the road, nor the road from the verge
    line = np.int32([((x - x0) / res / k, (z - z0) / res / k) for x, z in YARD["highwayWest"] + YARD["road"]])
    cv2.polylines(road, [line], False, 1, int(10.6 / res / k))
    verge = cv2.inpaint(small, sm | cv2.dilate(road, np.ones((3, 3))), 5, cv2.INPAINT_TELEA)
    low = np.where(road[..., None] > 0, cv2.inpaint(small, sm | (1 - road), 5, cv2.INPAINT_TELEA), verge)
    low = cv2.resize(low, (w, h), interpolation=cv2.INTER_CUBIC).astype(np.float32)
    f = img.astype(np.float32)
    keep = (m == 0).astype(np.float32)
    rng = np.random.default_rng(23)
    out = low.copy()
    for sigma in (0.8, 2.5, 7):  # one band of roughness at a time
        band = (cv2.GaussianBlur(f, (0, 0), sigma) - cv2.GaussianBlur(f, (0, 0), sigma * 2.2)).mean(2)
        near = cv2.GaussianBlur(keep, (0, 0), 14)
        rough = np.sqrt(cv2.GaussianBlur(np.minimum(band ** 2, 60) * keep, (0, 0), 14) / np.maximum(near, 1e-3))
        n = cv2.GaussianBlur(rng.standard_normal((h, w)).astype(np.float32), (0, 0), sigma)
        out += (n / n.std() * rough)[..., None]
    a = cv2.GaussianBlur(cv2.dilate(m, np.ones((3, 3))), (0, 0), 1.6).astype(np.float32)[..., None] / 255
    return np.clip(f * (1 - a) + out * a, 0, 255).astype(np.uint8)


def clear_yards(img, x0, z0, res, polys, lum_range=(150, 208), max_sat=42, max_edge=3.2, open_px=15):
    m = np.zeros(img.shape[:2], np.uint8)
    for poly in polys:
        cv2.fillPoly(m, [np.int32([((x - x0) / res, (z - z0) / res) for x, z in poly])], 255)
    ys, xs = np.nonzero(m)
    y0, y1, a0, a1 = max(ys.min() - 200, 0), ys.max() + 200, max(xs.min() - 200, 0), xs.max() + 200
    f = img[y0:y1, a0:a1].astype(np.float32)
    m = m[y0:y1, a0:a1]
    lum = f.mean(2)
    sat = f.max(2) - f.min(2)
    edge = cv2.GaussianBlur(np.abs(lum - cv2.GaussianBlur(lum, (0, 0), 3)), (0, 0), 3)
    # paving here is light, nearly grey and smooth; tanks are lighter still
    good = (lum > lum_range[0]) & (lum < lum_range[1]) & (sat < max_sat) & (edge < max_edge)
    good &= cv2.dilate(yard_mask(img.shape[:2], x0, z0, res)[y0:y1, a0:a1], np.ones((5, 5))) == 0
    good = cv2.erode(good.astype(np.uint8), np.ones((7, 7)))
    good = cv2.morphologyEx(good, cv2.MORPH_OPEN, np.ones((open_px, open_px))).astype(np.float32)
    fill, weight = np.zeros_like(f), np.zeros_like(lum)
    for sigma in (4, 12, 40, 150):  # nearest paving first, wider only where there is none
        w = cv2.GaussianBlur(good, (0, 0), sigma)
        c = cv2.GaussianBlur(f * good[..., None], (0, 0), sigma) / np.maximum(w, 1e-4)[..., None]
        t = np.clip(w / 0.12, 0, 1) * (1 - weight)
        fill += c * t[..., None]
        weight += t
    fill /= np.maximum(weight, 1e-4)[..., None]
    # a bright tarp or a deep shadow must not tint the ground round it: take the
    # hue from far around and keep the brightness close to it as well
    w = cv2.GaussianBlur(good, (0, 0), 120)
    wide = cv2.GaussianBlur(f * good[..., None], (0, 0), 120) / np.maximum(w, 1e-4)[..., None]
    wl = wide.mean(2)
    fill = wide * ((wl + np.clip(fill.mean(2) - wl, -9, 9)) / np.maximum(wl, 1))[..., None]
    rng = np.random.default_rng(11)
    grain = np.zeros_like(lum)
    for sigma, amp in ((0.7, 2.2), (2.5, 1.4), (9, 1.2), (40, 1.2)):
        n = cv2.GaussianBlur(rng.standard_normal(lum.shape).astype(np.float32), (0, 0), sigma)
        grain += amp * n / n.std()
    bad = cv2.dilate((good < 0.5).astype(np.uint8), np.ones((5, 5))).astype(np.float32) * (m > 0)
    a = cv2.GaussianBlur(bad, (0, 0), 2.5)[..., None]
    out = img.copy()
    out[y0:y1, a0:a1] = np.clip(f * (1 - a) + (fill + grain[..., None]) * a, 0, 255)
    return out


def spline(pts, step=0.5):
    """Catmull-Rom curve through the points, a point every `step` metres."""
    p = np.array([pts[0], *pts, pts[-1]], float)
    out = []
    for a, b, c, d in zip(p, p[1:], p[2:], p[3:]):
        t = np.linspace(0, 1, max(2, int(np.hypot(*(c - b)) / step)), endpoint=False)[:, None]
        out.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3))
    return np.concatenate(out)


def worked_ground(img, x0, z0, res):
    """Signs of use on the repainted yards: tyre tracks on the haul roads, damp
    and dusty patches, and joints where the photo shows poured slabs."""
    h, w = img.shape[:2]
    rng = np.random.default_rng(41)
    zone = np.zeros((h, w), np.uint8)
    px = lambda pts: np.int32(np.round((np.asarray(pts) - (x0, z0)) / res * 16))
    for poly in YARD["clear"]:
        cv2.fillPoly(zone, [px(poly)], 255, shift=4)
    gain = np.zeros((h, w), np.float32)

    def stroke(pts, width_m, amount):
        layer = np.zeros((h, w), np.uint8)
        cv2.polylines(layer, [px(pts)], False, 255, max(1, int(round(width_m / res))), cv2.LINE_AA, 4)
        return layer.astype(np.float32) / 255 * amount

    for pts in [v for k, v in YARD["routes"].items() if k != "note"] + YARD["tracks"]:
        line = spline(pts)
        d = np.gradient(line, axis=0)
        n = np.c_[-d[:, 1], d[:, 0]] / np.maximum(np.hypot(*d.T), 1e-6)[:, None]
        gain += cv2.GaussianBlur(stroke(line, 7, 5.0), (0, 0), 6)  # packed, paler middle
        for _ in range(16):
            a = rng.integers(0, len(line) // 2)
            b = rng.integers(a + len(line) // 4, len(line) + 1)
            sway = np.cumsum(rng.normal(0, 0.012, len(line)))
            off = rng.normal(0, 2.4) + sway - sway.mean()
            gauge = rng.choice([1.7, 2.1, 2.6])
            amount = rng.uniform(-11, -4) if rng.random() < 0.7 else rng.uniform(3, 7)
            for side in (-0.5, 0.5):
                gain += stroke((line + n * (off + side * gauge)[:, None])[a:b], 0.3, amount)
    ys, xs = np.nonzero(zone[::8, ::8])
    for i in rng.choice(len(ys), 150, replace=False):  # turning circles
        cx, cz = xs[i] * 8 * res + x0, ys[i] * 8 * res + z0
        r, t0 = rng.uniform(5, 14), rng.uniform(0, 6.28)
        t = np.linspace(t0, t0 + rng.uniform(0.7, 2.2), 40)
        for dr in (0, 1.9):
            gain += stroke(np.c_[cx + (r + dr) * np.cos(t), cz + (r + dr) * np.sin(t)], 0.28, rng.uniform(-8, 4))
    for sigma, amp in ((60, 4.0), (22, 3.2)):  # damp and dusty patches
        n = cv2.GaussianBlur(rng.standard_normal((h // 4, w // 4)).astype(np.float32), (0, 0), sigma / 4)
        gain += amp * cv2.resize(n / n.std(), (w, h), interpolation=cv2.INTER_LINEAR)
    for i in rng.choice(len(ys), 70, replace=False):  # wet spots and oil
        c = np.float32([xs[i] * 8, ys[i] * 8])
        r = rng.uniform(3, 14)
        t = np.linspace(0, 2 * np.pi, 18, endpoint=False)
        blob = c + np.c_[np.cos(t), 0.6 * np.sin(t)] * (r * rng.uniform(0.6, 1.3, 18))[:, None]
        layer = np.zeros((h, w), np.uint8)
        cv2.fillPoly(layer, [np.int32(blob)], 255)
        gain += cv2.GaussianBlur(layer, (0, 0), 1.6).astype(np.float32) / 255 * rng.uniform(-24, -8)
    for s in YARD["slabs"]:
        area = np.zeros((h, w), np.uint8)
        cv2.fillPoly(area, [px(s["poly"])], 255, shift=4)
        c = np.mean(s["poly"], 0)
        u = np.array([np.cos(np.radians(s["deg"])), np.sin(np.radians(s["deg"]))])
        v = np.array([-u[1], u[0]])
        joints = np.zeros((h, w), np.float32)
        for a, b in ((u, v), (v, u)):
            for k in np.arange(-120, 120, s["bay"]):
                joints = np.minimum(joints, stroke([c + a * k - b * 130, c + a * k + b * 130], 0.2, rng.uniform(-11, -6)))
        gain += joints * (area > 0)
    soft = cv2.GaussianBlur(zone, (0, 0), 3).astype(np.float32) / 255
    return np.clip(img + (gain * soft)[..., None] * np.float32([1.0, 1.0, 0.97]), 0, 255).astype(np.uint8)


def coast_x(z):
    """Approximate waterline, traced from the photo."""
    return np.interp(z, [-12000, -2600, -164, 2886, 12576], [-3230, -407, 322, 1348, 4600])


def grid(name, n, centre):
    x0, z0, size, *_ = TIERS[name]
    t = (np.arange(n) + (0.5 if centre else 0)) * size / (n if centre else n - 1)
    return np.meshgrid(x0 + t, z0 + t)


def retouch(img, x0, z0, res):
    m = np.zeros(img.shape[:2], np.uint8)
    for poly in RETOUCH:
        cv2.fillPoly(m, [np.int32([((x - x0) / res, (z - z0) / res) for x, z in poly])], 255)
    k = 16
    h, w = m.shape
    soft = cv2.GaussianBlur(cv2.dilate(m, np.ones((9, 9))), (0, 0), 4).astype(np.float32)[..., None] / 255
    small = cv2.resize(img, (w // k, h // k), interpolation=cv2.INTER_AREA)
    sm = (cv2.resize(m, (w // k, h // k), interpolation=cv2.INTER_AREA) > 0).astype(np.uint8)
    sm = cv2.dilate(sm, np.ones((3, 3)))
    low = cv2.resize(cv2.GaussianBlur(cv2.inpaint(small, sm, 4, cv2.INPAINT_TELEA), (0, 0), 3), (w, h), interpolation=cv2.INTER_CUBIC)
    rng = np.random.default_rng(3)
    hf = np.zeros((h, w), np.float32)  # invented grit: a copied patch repeats visibly
    for sigma, amp in ((0.7, 3.0), (2.5, 2.4), (9, 2.2), (40, 2.5)):
        n = cv2.GaussianBlur(rng.standard_normal((h, w)).astype(np.float32), (0, 0), sigma)
        hf += amp * n / n.std()
    fill = low.astype(np.float32) + hf[..., None]
    return np.clip(img * (1 - soft) + fill * soft, 0, 255).astype(np.uint8)


def sentinel(x0, z0, size, px):
    out = np.zeros((3, px, px), np.uint8)
    for t in ("PP", "QP"):
        d = np.zeros_like(out)
        with rasterio.open(S2.format(t=t)) as s:
            reproject(rasterio.band(s, [1, 2, 3]), d, dst_transform=grid_transform(x0, z0, size / px), dst_crs=CRS,
                      resampling=Resampling.bilinear)
        m = out.max(0) == 0
        out[:, m] = d[:, m]
    return out.transpose(1, 2, 0)


def fill_gaps(img, ok, name):
    """Sentinel-2 where NOAA did not fly, colour-matched and feathered in."""
    x0, z0, size, px, _ = TIERS[name]
    s = sentinel(x0, z0, size, px).astype(np.float32)
    X, Z = grid(name, px, True)
    sea = X > coast_x(Z)
    good = ndimage.binary_erosion(ok, iterations=6) & (s.max(2) > 0)
    adj = s.copy()
    for zone in (sea, ~sea):
        a, b = s[zone & good], img[zone & good].astype(np.float32)
        gain = b.std(0) / np.maximum(a.std(0), 1)
        adj[zone] = (s[zone] - a.mean(0)) * np.clip(gain, 0.4, 1.6) + b.mean(0)
    w = np.clip(ndimage.distance_transform_edt(ok) / (px * 0.012), 0, 1)[..., None]
    empty = s.max(2) == 0
    adj[empty] = np.median(adj[sea & ~empty], 0)
    out = img * w + adj * (1 - w)
    # open water: settle to the flat sea colour terrain.js uses past the photo
    k = np.clip((X - coast_x(Z) - 700) / 2500, 0, 1)[..., None]
    return np.clip(out * (1 - k) + np.float32(DEEP) * k, 0, 255).astype(np.uint8)


def save_heights(name):
    x0, z0, size, _, cells = TIERS[name]
    h = heights(x0, z0, size, cells) - PAD_NAVD88
    X, Z = grid(name, cells + 1, False)
    off = X - coast_x(Z)
    nan = np.isnan(h)
    if nan.any():
        idx = ndimage.distance_transform_edt(nan, return_distances=False, return_indices=True)
        h = np.where(nan, np.minimum(h[tuple(idx)], 0.5 - PAD_NAVD88), h)
    if name == "near":
        h = level_yards(h)
    w = np.clip((off + 10) / 50, 0, 1)
    h = h * (1 - w) + SEA_Y * w
    np.round(h * 100).astype("<i2").tofile(OUT / f"{name}.bin")
    print(name, "heights", h.min().round(2), h.max().round(2), "no-data", nan.mean().round(3))
    return h


def level_yards(h):
    """Take spoil heaps and dug holes out of the working yards: the scan is from
    2023, two years older than the photo, and the ground was graded since."""
    x0, z0, size, _, cells = TIERS["near"]
    step = size / cells
    m = np.zeros(h.shape, np.uint8)
    for poly in YARD["clear"]:
        cv2.fillPoly(m, [np.int32([((x - x0) / step, (z - z0) / step) for x, z in poly])], 1)
    inner = cv2.erode(m, np.ones((3, 3)))
    idx = ndimage.distance_transform_edt(inner == 0, return_distances=False, return_indices=True)
    f = h[tuple(idx)].astype(np.float32)  # the yard's own edge heights carried outwards
    disc = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * int(24 / step) + 1,) * 2)
    f = cv2.morphologyEx(cv2.morphologyEx(cv2.medianBlur(f, 5), cv2.MORPH_OPEN, disc), cv2.MORPH_CLOSE, disc)
    f = cv2.GaussianBlur(f, (0, 0), 5 / step)
    a = np.clip(cv2.distanceTransform(m, cv2.DIST_L2, 5) * step / 7, 0, 1)
    return h * (1 - a) + f * a


def shrubs(img, h):
    """Low plants where the photo is dark and vegetated, for close-up relief."""
    x0, z0, size, px, cells = TIERS["near"]
    res = size / px
    f = cv2.GaussianBlur(img, (0, 0), 2).astype(np.float32)
    X, Z = grid("near", px, True)
    lum = f.mean(2)
    green = f[..., 1] - 0.5 * (f[..., 0] + f[..., 2])
    ok = (lum < 118) & (green > 1.0) & (X < coast_x(Z) - 40)
    ok &= ~((X > -480) & (X < 190) & (Z > -185) & (Z < 105))
    rng = np.random.default_rng(7)
    ys, xs = np.nonzero(ok)
    pick = rng.choice(len(ys), min(6000, len(ys)), replace=False)
    out = np.c_[x0 + (xs[pick] + 0.5) * res, z0 + (ys[pick] + 0.5) * res]
    np.round(out * 10).astype("<i2").tofile(OUT / "shrubs.bin")
    print("shrubs", len(out), "from", ok.mean().round(3))


def brush(img):
    """Every bush the laser scan saw standing on the ridges west of the pads:
    x, z (decimetres), height, half width (centimetres), then its photo colour."""
    x0, z0, size, px, _ = TIERS["west"]
    n = size  # one-metre cells
    x, z, h, c = points(x0, z0, x0 + size, z0 + size)
    ix, iz = np.floor(x - x0).astype(int), np.floor(z - z0).astype(int)
    ok = (ix >= 0) & (iz >= 0) & (ix < n) & (iz < n)
    ix, iz, h, c = ix[ok], iz[ok], h[ok], c[ok]
    i = iz * n + ix
    soil = (c == 2) | (c == 9)
    w = np.bincount(i[soil], minlength=n * n)
    g = np.where(w, np.bincount(i[soil], h[soil], minlength=n * n) / np.maximum(w, 1), np.nan).reshape(n, n)
    g = g[tuple(ndimage.distance_transform_edt(np.isnan(g), return_distances=False, return_indices=True))]
    plant = np.isin(c, (3, 4, 5))  # low, medium and high vegetation, as the surveyors sorted them
    top = np.zeros(n * n, np.float32)
    np.maximum.at(top, i[plant], (h - g.ravel()[i])[plant])
    top = np.where(top < 7, top, 0).reshape(n, n)  # higher ones are poles and birds
    road = np.zeros((n, n), np.uint8)
    cv2.polylines(road, [np.int32([(a - x0, b - z0) for a, b in YARD["highwayWest"] + YARD["road"]])], False, 1, 15)
    top[road > 0] = 0
    peak = (top > 0.55) & (top == ndimage.maximum_filter(top, 3))
    r, q = np.nonzero(peak)
    tall = top[r, q]
    wide = np.clip(np.sqrt(ndimage.uniform_filter((top > 0.4).astype(np.float32), 5)[r, q] * 25 / np.pi), 0.6, 2.2)
    res = size / px
    soft = cv2.GaussianBlur(img, (0, 0), 1.5)
    rgb = soft[((r + 0.5) / res).astype(int), ((q + 0.5) / res).astype(int)]
    rng = np.random.default_rng(29)
    j = rng.uniform(-0.35, 0.35, (2, len(r)))
    out = np.c_[(x0 + q + 0.5 + j[0]) * 10, (z0 + r + 0.5 + j[1]) * 10, tall * 100, np.minimum(wide, 0.5 + tall * 0.9) * 100, rgb]
    np.round(out).astype("<i2").tofile(OUT / "brush.bin")
    print("brush", len(out), "tallest", tall.max().round(2), "middle", np.median(tall).round(2))


def build(name):
    x0, z0, size, px, _ = TIERS[name]
    img, ok = photo(YEAR, x0, z0, size, px)
    if ok.mean() < 0.999:
        img = fill_gaps(img, ok, name)
    if name == "near":
        frame = (x0, z0, size / px)
        img = clear_yards(erase(retouch(img, *frame), *frame), *frame, YARDS)
        # dirt and limestone yards: keep every patch of real ground, tan ones too
        img = clear_yards(img, *frame, YARD["clear"], (140, 216), 58, 4.6, 7)
        img = worked_ground(img, *frame)
    if name == "west":
        img = erase(img, x0, z0, size / px)
    cv2.imwrite(str(OUT / f"{name}.jpg"), img[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, 84, cv2.IMWRITE_JPEG_PROGRESSIVE, 1])
    h = save_heights(name)
    if name == "near":
        shrubs(img, h)
    if name == "west":
        brush(img)
    print(name, "photo", img.shape, f"{(OUT / f'{name}.jpg').stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    names = [a for a in sys.argv[1:] if a in TIERS] or list(TIERS)
    for n in names:
        build(n)
    meta = {k: dict(x0=v[0], z0=v[1], size=v[2], px=v[3], cells=v[4]) for k, v in TIERS.items()}
    (OUT / "tiers.json").write_text(json.dumps(meta, indent=1) + "\n")
