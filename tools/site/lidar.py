"""Laser-scan points from the USGS public bucket, in the game frame."""
import io
from concurrent.futures import ThreadPoolExecutor

import laspy
import numpy as np
import requests
from pyproj import Transformer

from frame import CRS, en_to_game, game_to_en

URL = "https://usgs-lidar-public.s3.amazonaws.com/TX_LowerRioGrande_2_D22/"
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
