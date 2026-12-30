"""Pull house-sized buildings out of the USGS 2023 laser scan -> viewer/assets/site/houses.json

Covers Boca Chica Village (north of the factory), which changed little between
the 2023 scan and the 2025 photo.  Each entry is [x, z, width, depth, yaw deg, height].
"""
import json
from pathlib import Path

import cv2
import numpy as np
from scipy import ndimage

from lidar import points

AREA = (-3030, 560, -2330, 1335)  # x0, z0, x1, z1
RES = 0.5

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
