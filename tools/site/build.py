"""Build viewer/assets/site: ground photos (JPEG) + height fields (int16 cm).

  pip install -r tools/site/requirements.txt
  python tools/site/build.py [near prod mid far shrubs]

Sources (all fetched from public buckets, nothing to download by hand):
  NOAA NGS pre-event aerial photos 2025, 0.27 m    - ground colour
  USGS 3DEP 1 m elevation, Lower Rio Grande 2023   - terrain height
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
    [(-510, -74), (-503, -86), (-480, -80), (-452, -67), (-404, -34), (-392, -12), (-400, -4), (-412, -8), (-470, -38), (-492, -57), (-508, -67)],  # its shadow
    [(-394, -78), (-384, -78), (-312, -6), (-316, 2), (-326, 0), (-344, -20)],  # orange crane
    [(-424, -76), (-412, -76), (-344, -28), (-332, -14), (-350, -14), (-410, -58)],  # its shadow
    [(-212, -16), (-180, -4), (-182, 2), (-214, -10)],  # light mast shadow
]


# Things baked into the photo as flat smears: tanks, pipes, parked cars, trailers,
# diggers, and their shadows.  farm.js and padworks.js stand real tanks, walls and
# sheds there, and the highway is closed and cleared for a launch, so inside these
# outlines everything that is not bare ground is painted out.
# Each group: how bright bare ground is, how colourful, how rough, then outlines;
# "lines" are rows of cars as (points, width), "gone" is always painted out
# (flat roofs pass for paving).
CLEAR = [
    dict(  # concrete and packed gravel of the two pads
        lum=(150, 208), sat=42, edge=3.2,
        areas=[
            [(-204, -133), (73, -133), (73, -62), (-204, -58)],  # tank farm
            [(43, -143), (62, -143), (62, -130), (43, -130)],  # tube trailers
            [(-34, -52), (39, -52), (39, -17), (-34, -17)],  # cars in front of the berm
            [(-129, 22), (-106, 12), (-106, 2), (-50, 2), (-50, 36), (-88, 35), (-104, 38), (-122, 42), (-129, 35)],  # water farm
            [(76, -140), (102, -140), (108, -90), (76, -86)],  # power bay
            # pad 2 yard, from the road wall to the far fence
            [(-488, -111), (-476, -115), (-440, -129), (-405, -140), (-380, -144.5), (-350, -148), (-294, -149.5), (-282, -151),
             (-250, -151), (-248, -153), (-243, -156), (-238, -151), (-135, -152), (-73, -152), (-73, -128), (-204, -128),
             (-204, -40), (-233, -37), (-331, 43), (-383, 97), (-468, -68), (-489, -104)],
            [(-73, -152), (72, -152), (72, -128), (-73, -128)],  # behind the tank farm
            [(-112, -62), (-70, -62), (-66, -36), (-112, -36)],
            [(-177, -10), (-158, -9), (-158, -1), (-134, 3), (-134, 11), (-165, 11), (-177, 4)],  # cars, west lot
            [(-152, -16), (-139, -16), (-139, -7), (-152, -7)],
            [(-125, -5), (-112, -5), (-112, 6), (-125, 6)],
            [(-222, -60), (-165, -60), (-165, -41), (-222, -40)],
        ],
        gone=[
            [(-470, -118), (-452, -122), (-452, -103), (-470, -101)],  # containers along the wall
            [(-452, -122), (-412, -133), (-412, -124), (-450, -114)],
            [(-438, -107), (-420, -107), (-420, -101), (-438, -101)],
            [(-416, -124), (-389, -124), (-389, -88), (-416, -88)],
            [(-404, -141), (-374, -143), (-374, -133), (-404, -133)],
            [(-485, -104), (-476, -104), (-440, -66), (-446, -58), (-466, -58)],
            [(-364, -100), (-340, -100), (-340, -58), (-402, -58), (-402, -76), (-364, -76)],
            [(-342, -144), (-294, -144), (-294, -126), (-342, -126)],
            [(-282, -147), (-249, -147), (-249, -128), (-282, -128)],
            [(-182, -147), (-131, -147), (-131, -131), (-182, -131)],
            [(-229, -149), (-200, -149), (-200, -139), (-229, -139)],
        ],
    ),
    dict(  # the highway itself
        lum=(150, 212), sat=32, edge=4.5,
        lines=[([(-470, -122), (-461, -122)], 6), ([(-492, -118), (-484, -118)], 6), ([(-136, -153.5), (-122, -153.5)], 5),
               ([(-627, 2), (-619, -6)], 6), ([(-249, -155), (-242, -151)], 6),
               ([(197, -155), (207, -155)], 5), ([(213, -154.2), (216, -154.2)], 4), ([(247, -155.2), (250, -155.2)], 4),
               ([(-29.5, -168), (-29.5, -165)], 6), ([(-7.5, -167.5), (-7.5, -164.5)], 6), ([(77, -146.5), (80, -146.5)], 7),
               ([(341, -172), (343, -169)], 7)],
        gone=[[(194, -158), (209, -158), (209, -152), (194, -152)], [(-250, -157), (-240, -157), (-240, -148), (-250, -148)]],
    ),
    dict(  # bare soil beside the highway bend, where visitors park
        lum=(128, 187), sat=44, edge=4.5,
        areas=[[(-568, -88), (-560, -88), (-560, -79), (-570, -79)],
               [(-509, -127), (-497, -133), (-489, -141), (-483, -141), (-481, -126), (-492, -120.5), (-509, -118)]],
        lines=[([(-606, -31), (-590, -46), (-572, -66), (-555, -85), (-530, -103), (-505, -120), (-478, -130)], 12)],
    ),
    dict(  # paler soil along the straight; the road is no source for it
        lum=(128, 203), sat=44, edge=4.5,
        areas=[[(-276, -184), (-251, -184), (-251, -173), (-276, -173)],
               [(-219, -184), (-208, -184), (-208, -174), (-219, -174)],
               [(-146, -186), (-124, -186), (-124, -160.5), (-150, -160.5)],
               [(-363, -181), (-340, -181), (-340, -170), (-363, -170)],
               [(-390, -175), (-380, -175), (-380, -163), (-390, -163)]],
        lines=[([(-358, -166), (-200, -166)], 11), ([(-202, -166), (-182, -166)], 11)],
        gone=[[(-400, -159.5), (60, -159.5), (60, -146), (-400, -146)], [(-372, -180), (-360, -180), (-360, -159), (-372, -159)]],
    ),
    dict(  # Starhopper's lot: pale concrete, with the vehicle lying flat across it
        lum=(178, 224), sat=26, edge=3.0,
        areas=[[(-392, -213), (-388, -221), (-361, -228.5), (-354, -227), (-346, -207), (-341.5, -184.5), (-383, -181.5), (-391, -199)]],
        gone=[[(-393, -222), (-377, -224), (-376, -208), (-376, -187), (-386, -187), (-393, -205)],
              [(-368, -207), (-344, -209), (-342, -184), (-362, -184), (-368, -196)]],
    ),
]


def outline_mask(shape, x0, z0, res, areas=(), lines=()):
    m = np.zeros(shape, np.uint8)
    px = lambda pts: np.int32([((x - x0) / res, (z - z0) / res) for x, z in pts])
    for poly in areas:
        cv2.fillPoly(m, [px(poly)], 255)
    for pts, width in lines:
        cv2.polylines(m, [px(pts)], False, 255, round(width / res))
    return m


def clear_ground(img, x0, z0, res):
    for group in CLEAR:
        img = clear_group(img, x0, z0, res, group)
    return img


def clear_group(img, x0, z0, res, group):
    m = outline_mask(img.shape[:2], x0, z0, res, group.get("areas", ()), group.get("lines", ()))
    gone = outline_mask(img.shape[:2], x0, z0, res, group.get("gone", ()))
    ys, xs = np.nonzero(m)
    y0, y1, a0, a1 = max(ys.min() - 200, 0), ys.max() + 200, max(xs.min() - 200, 0), xs.max() + 200
    f = img[y0:y1, a0:a1].astype(np.float32)
    m, gone = m[y0:y1, a0:a1], gone[y0:y1, a0:a1]
    lum = f.mean(2)
    sat = f.max(2) - f.min(2)
    edge = cv2.GaussianBlur(np.abs(lum - cv2.GaussianBlur(lum, (0, 0), 3)), (0, 0), 3)
    # bare ground is evenly lit, nearly grey and smooth; tanks are lighter still
    good = (lum > group["lum"][0]) & (lum < group["lum"][1]) & (sat < group["sat"]) & (edge < group["edge"])
    good = cv2.erode(good.astype(np.uint8), np.ones((7, 7)))
    good = cv2.morphologyEx(good, cv2.MORPH_OPEN, np.ones((15, 15)))
    good[gone > 0] = 0
    good = good.astype(np.float32)
    fill, weight = np.zeros_like(f), np.zeros_like(lum)
    for sigma in (10, 40, 150):  # nearest ground first, wider only where there is none
        w = cv2.GaussianBlur(good, (0, 0), sigma)
        c = cv2.GaussianBlur(f * good[..., None], (0, 0), sigma) / np.maximum(w, 1e-4)[..., None]
        t = np.clip(w / 0.12, 0, 1) * (1 - weight)
        fill += c * t[..., None]
        weight += t
    fill /= np.maximum(weight, 1e-4)[..., None]
    rng = np.random.default_rng(11)
    grain = np.zeros_like(lum)
    for sigma, amp in ((0.7, 2.6), (2.5, 2.0), (9, 2.2), (40, 2.6)):
        n = cv2.GaussianBlur(rng.standard_normal(lum.shape).astype(np.float32), (0, 0), sigma)
        grain += amp * n / n.std()
    bad = cv2.dilate((good < 0.5).astype(np.uint8), np.ones((5, 5))).astype(np.float32) * (m > 0)
    a = cv2.GaussianBlur(bad, (0, 0), 2.5)[..., None]
    out = img.copy()
    out[y0:y1, a0:a1] = np.clip(f * (1 - a) + (fill + grain[..., None]) * a, 0, 255)
    return out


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
    w = np.clip((off + 10) / 50, 0, 1)
    h = h * (1 - w) + SEA_Y * w
    np.round(h * 100).astype("<i2").tofile(OUT / f"{name}.bin")
    print(name, "heights", h.min().round(2), h.max().round(2), "no-data", nan.mean().round(3))
    return h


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


def build(name):
    x0, z0, size, px, _ = TIERS[name]
    img, ok = photo(YEAR, x0, z0, size, px)
    if ok.mean() < 0.999:
        img = fill_gaps(img, ok, name)
    if name == "near":
        img = clear_ground(retouch(img, x0, z0, size / px), x0, z0, size / px)
    cv2.imwrite(str(OUT / f"{name}.jpg"), img[..., ::-1], [cv2.IMWRITE_JPEG_QUALITY, 84, cv2.IMWRITE_JPEG_PROGRESSIVE, 1])
    h = save_heights(name)
    if name == "near":
        shrubs(img, h)
    print(name, "photo", img.shape, f"{(OUT / f'{name}.jpg').stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    names = [a for a in sys.argv[1:] if a in TIERS] or list(TIERS)
    for n in names:
        build(n)
    meta = {k: dict(x0=v[0], z0=v[1], size=v[2], px=v[3], cells=v[4]) for k, v in TIERS.items()}
    (OUT / "tiers.json").write_text(json.dumps(meta, indent=1) + "\n")
