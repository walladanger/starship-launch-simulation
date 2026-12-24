"""Read NOAA aerial photos and USGS elevation straight from their public buckets."""
import os
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import rasterio
from rasterio.warp import Resampling, reproject

from frame import CRS, game_to_lonlat, grid_transform

os.environ.setdefault("GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR")
NOAA = "https://noaa-eri-pds.s3.amazonaws.com/{y}_Pre_Event/GC{yy}01a_OB_N_RGB/GC{yy}01a_OB_N_{t}.tif"
USGS = ("https://prd-tnm.s3.amazonaws.com/StagedProducts/Elevation/1m/Projects/"
        "TX_LowerRioGrande_D22/TIFF/USGS_1M_14_{t}_TX_LowerRioGrande_D22.tif")


def _dms(v):
    s = round(abs(v) * 3600)
    return s // 3600, s % 3600 // 60, s % 60


def noaa_tiles(x0, z0, size):
    """Tile names are the west/north corner in deg-min-sec on a 45 arc-second grid."""
    ll = [game_to_lonlat(x, z) for x in (x0, x0 + size) for z in (z0, z0 + size)]
    lo, la = [p[0] for p in ll], [p[1] for p in ll]
    step = 0.0125
    out = []
    i0, i1 = int(np.floor(min(lo) / step)), int(np.floor(max(lo) / step))
    j0, j1 = int(np.floor(min(la) / step)), int(np.floor(max(la) / step))
    for i in range(i0, i1 + 1):
        for j in range(j0, j1 + 1):
            d, m, s = _dms(i * step)
            e, n, t = _dms((j + 1) * step)
            out.append(f"C{d:03d}{m:02d}{s:02d}w{e:02d}{n:02d}{t:02d}n")
    return out


def photo(year, x0, z0, size, px):
    """RGB uint8 (px, px, 3) in the game frame and a validity mask."""
    res = size / px
    tr = grid_transform(x0, z0, res)
    how = Resampling.cubic if res < 0.45 else Resampling.average

    def one(t):
        d = np.zeros((3, px, px), np.uint8)
        try:
            with rasterio.open(NOAA.format(y=year, yy=year % 100, t=t)) as s:
                reproject(rasterio.band(s, [1, 2, 3]), d, dst_transform=tr, dst_crs=CRS, resampling=how)
        except rasterio.errors.RasterioIOError as e:
            if "404" not in str(e) and "not exist" not in str(e):
                raise
        return d

    out = np.zeros((3, px, px), np.uint8)
    with ThreadPoolExecutor(12) as ex:
        for d in ex.map(one, noaa_tiles(x0, z0, size)):
            m = out.max(0) == 0
            out[:, m] = d[:, m]
    return out.transpose(1, 2, 0), out.max(0) > 0


def heights(x0, z0, size, cells):
    """NAVD88 heights at (cells+1)^2 vertices; NaN where the survey has no data."""
    res = size / cells
    n = cells + 1
    out = np.full((n, n), np.nan, np.float32)
    for t in ("x67y287", "x67y288", "x68y288"):
        d = np.full((n, n), np.nan, np.float32)
        with rasterio.open("/vsicurl/" + USGS.format(t=t)) as s:
            reproject(rasterio.band(s, 1), d, dst_transform=grid_transform(x0, z0, res, True), dst_crs=CRS,
                      src_nodata=s.nodata, dst_nodata=np.nan,
                      resampling=Resampling.average if res > 1.5 else Resampling.bilinear)
        m = np.isnan(out)
        out[m] = d[m]
    return out
