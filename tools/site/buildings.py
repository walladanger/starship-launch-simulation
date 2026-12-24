"""Pull house-sized buildings out of the USGS 2023 laser scan -> viewer/assets/site/houses.json

Covers Boca Chica Village (north of the factory), which changed little between
the 2023 scan and the 2025 photo.  Each entry is [x, z, width, depth, yaw deg, height].
"""
import io
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import laspy
import numpy as np
import requests
from pyproj import Transformer
from scipy import ndimage

from frame import CRS, en_to_game, game_to_en

URL = "https://usgs-lidar-public.s3.amazonaws.com/TX_LowerRioGrande_2_D22/"
AREA = (-3030, 560, -2330, 1335)  # x0, z0, x1, z1
RES = 0.5
http = requests.Session()
http.mount("https://", requests.adapters.HTTPAdapter(pool_maxsize=24, max_retries=4))


def points(x0, z0, x1, z1):
    en = np.array([game_to_en(x, z) for x in (x0, x1) for z in (z0, z1)])
    X, Y = Transformer.from_crs(CRS, "EPSG:3857", always_xy=True).transform(en[:, 0], en[:, 1])
    q = min(X), min(Y), max(X), max(Y)
    b = http.get(URL + "ept.json").json()["bounds"]

    def walk(key):
        keep, more = [], []
        for k, n in http.get(URL + f"ept-hierarchy/{key}.json").json().items():
            d, x, y, _ = map(int, k.split("-"))
            w = (b[3] - b[0]) / 2**d
            if b[0] + x * w > q[2] or b[0] + (x + 1) * w < q[0] or b[1] + y * w > q[3] or b[1] + (y + 1) * w < q[1]:
                continue
            (more if n == -1 and k != key else keep).append(k)
        return keep, more

    def read(k):
        las = laspy.read(io.BytesIO(http.get(URL + f"ept-data/{k}.laz").content))
        x, y = np.asarray(las.x), np.asarray(las.y)
        m = (x >= q[0]) & (x <= q[2]) & (y >= q[1]) & (y <= q[3])
        return np.c_[x[m], y[m], np.asarray(las.z)[m], np.asarray(las.classification)[m]]

    keys, todo = [], ["0-0-0-0"]
    with ThreadPoolExecutor(24) as ex:
        while todo:
            r = list(ex.map(walk, todo))
            keys += [k for a, _ in r for k in a]
            todo = [k for _, a in r for k in a]
        p = np.vstack(list(ex.map(read, sorted(set(keys)))))
    e, n = Transformer.from_crs("EPSG:3857", CRS, always_xy=True).transform(p[:, 0], p[:, 1])
    x, z = en_to_game(e, n)
    return x, z, p[:, 2], p[:, 3].astype(int)


x, z, h, c = points(*AREA)
ix, iz = ((x - AREA[0]) / RES).astype(int), ((z - AREA[1]) / RES).astype(int)
W, H = int((AREA[2] - AREA[0]) / RES), int((AREA[3] - AREA[1]) / RES)
ok = (ix >= 0) & (iz >= 0) & (ix < W) & (iz < H)
roof = np.zeros((H, W), bool)
b = ok & (c == 6)
roof[iz[b], ix[b]] = True
top = np.full((H, W), -99.0)
np.maximum.at(top, (iz[b], ix[b]), h[b])
g = ok & (c == 2)
gnd = float(np.median(h[g]))
lab, n = ndimage.label(ndimage.binary_opening(ndimage.binary_closing(roof, iterations=2), iterations=2))
out = []
for i in range(1, n + 1):
    zz, xx = np.nonzero(lab == i)
    if len(xx) * RES * RES < 25:
        continue
    (cx, cz), (w, d), yaw = cv2.minAreaRect(np.c_[xx, zz].astype(np.float32))
    fill = len(xx) / max(w * d, 1)
    t = top[zz, xx]
    t = float(np.median(t[t > -90])) - gnd
    if fill < 0.55 or t < 2 or t > 30:
        continue
    k = np.sqrt(fill)  # shrink L-shapes to their true area
    out.append([round(v, 1) for v in (AREA[0] + cx * RES, AREA[1] + cz * RES, w * RES * k, d * RES * k, yaw, t)])
dst = Path(__file__).resolve().parents[2] / "viewer" / "assets" / "site" / "houses.json"
dst.write_text("[\n" + ",\n".join(json.dumps(o) for o in out) + "\n]\n")
print(len(out), "buildings, ground", gnd, "median height", np.median([o[5] for o in out]))
