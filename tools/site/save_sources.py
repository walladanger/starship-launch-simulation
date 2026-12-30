"""Keep a copy of everything the site was built from -> source-material/

    python tools/site/save_sources.py [photos] [survey] [views] [papers] [index]

No names: all of them.  Files already there are kept, so it can be run again after
an interruption.  The 25 km surround would be tens of gigabytes of photo tiles, so
only its assembled picture and the address of every tile are kept.
"""
import hashlib
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np
import requests

import build
from fetch import NOAA, USGS, noaa_tiles, photo
from frame import TIERS

OUT = Path(__file__).parents[2] / "source-material"
YEAR = build.YEAR
http = requests.Session()
http.mount("https://", requests.adapters.HTTPAdapter(pool_maxsize=8, max_retries=requests.adapters.Retry(5, backoff_factor=1)))
# the ones that can be fetched again; name -> address
PAPERS = {
    "FAA_2025-04_Final_Tiered_Environmental_Assessment.pdf": "https://www.faa.gov/media/94346",
    "FAA_2023-11_Written_Reevaluation_deluge.pdf": "https://www.faa.gov/media/72816",
    "FAA_2021-09_Draft_Programmatic_Environmental_Assessment.pdf": "https://www.faa.gov/sites/faa.gov/files/space/stakeholder_engagement/spacex_starship/Draft_PEA_for_SpaceX_Starship_Super_Heavy_at_Boca_Chica.pdf",
    "TCEQ_WQ0005462000_Technical_Package.pdf": "https://www.tceq.texas.gov/downloads/permitting/wastewater/title-iv/tpdes/wq0005462000-spaceexplorationtechnologiescorp-starbaselaunchpadsite-cameron-tpdes-technicalpackage.pdf",
    "TCEQ_2024-1821-IWD_Application_backup.pdf": "https://www.tceq.texas.gov/downloads/agency/decisions/agendas/backup/2024/2024-1821-iwd-appr.pdf",
    "TCEQ_2024-1821-IWD_Information_backup.pdf": "https://www.tceq.texas.gov/downloads/agency/decisions/agendas/backup/2024/2024-1821-iwd-info.pdf",
    "EPA_CWA-06-2024-1768_Consent_Agreement.pdf": "https://www.epa.gov/system/files/documents/2024-09/spacex_cafo_cwa-06-2024-1768_txu09110_090624_.pdf",
}


def get(url, path, magic=b""):
    """Download once; a half-finished file never takes the real name."""
    if path.exists():
        return "kept"
    path.parent.mkdir(parents=True, exist_ok=True)
    part = path.with_suffix(path.suffix + ".part")
    with http.get(url, stream=True, timeout=60, headers={"User-Agent": "Mozilla/5.0"}) as r:
        if r.status_code == 404:
            return "not flown"
        r.raise_for_status()
        with open(part, "wb") as f:
            for b in r.iter_content(1 << 20):
                f.write(b)
        want = int(r.headers.get("content-length", 0))
    if (want and "content-encoding" not in r.headers and part.stat().st_size != want) or not part.read_bytes()[:8].startswith(magic):
        part.unlink()
        raise IOError(f"incomplete or not the expected kind of file: {url}")
    part.replace(path)
    return "saved"


def many(jobs, workers=6):
    def one(j):
        try:
            return j[1].name, get(*j)
        except Exception as e:  # report every failure at the end, keep going
            return j[1].name, f"FAILED {e}"
    with ThreadPoolExecutor(workers) as ex:
        r = list(ex.map(one, jobs))
    count = {}
    for name, s in r:
        count[s.split()[0]] = count.get(s.split()[0], 0) + 1
        if s.startswith("FAILED"):
            print("  ", name, s[:200])
    print("  ", count, flush=True)


def photos():
    tiles = {n: noaa_tiles(*TIERS[n][:3]) for n in TIERS}
    d = OUT / "aerial-photos-noaa"
    d.mkdir(parents=True, exist_ok=True)
    (d / "tile-addresses.json").write_text(json.dumps({n: [NOAA.format(y=YEAR, yy=YEAR % 100, t=t) for t in v] for n, v in tiles.items()}, indent=1))
    want = sorted(set(tiles["near"] + tiles["prod"] + tiles["mid"]))
    print("photo tiles", len(want), flush=True)
    many([(NOAA.format(y=YEAR, yy=YEAR % 100, t=t), d / "original-tiles" / f"GC{YEAR % 100}01a_OB_N_{t}.tif", b"") for t in want])


def views():
    """The photo in the game's own frame, before anything is painted out."""
    d = OUT / "aerial-photos-noaa" / "unedited-game-frame"
    d.mkdir(parents=True, exist_ok=True)
    for n, (x0, z0, size, px, _) in TIERS.items():
        p = d / f"{n}.png"
        if not p.exists():
            cv2.imwrite(str(p), photo(YEAR, x0, z0, size, px)[0][..., ::-1])
        s = OUT / "satellite-sentinel2" / f"{n}.png"
        if n in ("mid", "far") and not s.exists():
            s.parent.mkdir(exist_ok=True)
            cv2.imwrite(str(s), build.sentinel(x0, z0, size, px)[..., ::-1])
        print("  view", n, flush=True)


def survey():
    d = OUT / "laser-survey-usgs"
    print("survey tiles", flush=True)
    many([(USGS.format(t=t), d / Path(USGS.format(t=t)).name, b"II") for t in ("x67y287", "x67y288", "x68y288")], 3)


def papers():
    print("papers", flush=True)
    many([(u, OUT / "official-documents" / n, b"%PDF") for n, u in PAPERS.items()])


def index():
    rows = []
    for p in sorted(OUT.rglob("*")):
        if p.is_file() and p.name not in ("README.md", "checksums.txt") and p.suffix != ".part":
            h = hashlib.sha256()
            with open(p, "rb") as f:
                while b := f.read(1 << 22):
                    h.update(b)
            rows.append(f"{h.hexdigest()}  {p.stat().st_size:>11}  {p.relative_to(OUT).as_posix()}")
    (OUT / "checksums.txt").write_text("\n".join(rows) + "\n", encoding="utf8")
    print(len(rows), "files listed")


if __name__ == "__main__":
    for step in sys.argv[1:] or ["papers", "survey", "views", "photos", "index"]:
        {"photos": photos, "survey": survey, "views": views, "papers": papers, "index": index}[step]()
