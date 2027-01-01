"""Shared georeference for the Starbase site data.

Game frame: origin at the OLM-1 mount centre, +X along the FAA site plan's
"right" (compass heading 103.44 deg, roughly downrange), +Z along the plan's
"down", Y up, metres.  Y = 0 is the pad concrete, 2.40 m above NAVD88 zero.

The mount centre comes from a circle fit to the stacked booster in the USGS
2023 lidar.  Heading and scale come from registering the FAA site plan to the
NOAA 2023 photo; the plan's own mount symbol then lands within one plan pixel
(0.37 m) of the lidar mount.
"""
import math

from affine import Affine
from pyproj import Transformer

LAT0, LON0 = 25.99616, -97.15447  # projection centre, NOT the mount
CRS = f"+proj=tmerc +lat_0={LAT0} +lon_0={LON0} +k=1 +x_0=0 +y_0=0 +datum=WGS84 +units=m"
OLM_E, OLM_N = 6.675, -2.345  # mount centre in CRS
THETA = math.radians(13.437)
C, S = math.cos(THETA), math.sin(THETA)
PAD_NAVD88 = 2.40

_ll = Transformer.from_crs(CRS, "EPSG:4326", always_xy=True)


def game_to_en(x, z):
    return C * x - S * z + OLM_E, -(S * x + C * z) + OLM_N


def en_to_game(e, n):
    e, s = e - OLM_E, -(n - OLM_N)
    return C * e + S * s, -S * e + C * s


def game_to_lonlat(x, z):
    return _ll.transform(*game_to_en(x, z))


def grid_transform(x0, z0, res, centre=False):
    """Affine (col, row) -> CRS for a raster whose top-left corner is (x0, z0).

    centre=True places pixel CENTRES on x0 + i*res (height-field vertices)."""
    o = -0.5 * res if centre else 0.0
    e, n = game_to_en(x0 + o, z0 + o)
    return Affine(C * res, -S * res, e, -S * res, -C * res, n)


# name: (x0, z0, size m, texture px, height cells)
TIERS = {
    "near": (-642, -512, 1024, 4096, 512),
    "west": (-1896, -200, 1264, 4096, 632),
    "south": (-642, 502, 1280, 4096, 640),
    "prod": (-3700, 1130, 1400, 4096, 350),
    "mid": (-4796, -2600, 6144, 4096, 256),
    "far": (-14000, -12000, 24576, 2048, 256),
}
