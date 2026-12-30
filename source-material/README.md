# Source material

Everything the Starbase site and the launch were built from, in one place. The files
themselves stay on this PC (several GB, ignored by git); this index and
`checksums.txt` are kept with the project. To fetch the public files again:
`python tools/site/save_sources.py` (needs `tools/site/requirements.txt`).

Collected 30 December 2026.

## official-documents

| file | from | used for |
|---|---|---|
| `FAA_2025-04_Final_Tiered_Environmental_Assessment.pdf` | FAA, https://www.faa.gov/media/94346 | names and places of the yards (Figure 1, launch area layout), 15 ft highway wall, water store, truck traffic |
| `FAA_2023-11_Written_Reevaluation_deluge.pdf` | FAA, https://www.faa.gov/media/72816 | when the water starts, how far the launch cloud reaches |
| `FAA_2021-09_Draft_Programmatic_Environmental_Assessment.pdf` | FAA, [link](https://www.faa.gov/sites/faa.gov/files/space/stakeholder_engagement/spacex_starship/Draft_PEA_for_SpaceX_Starship_Super_Heavy_at_Boca_Chica.pdf) | read as a check on building, crane and tower heights and staff numbers; no size was taken from it |
| `TCEQ_WQ0005462000_Technical_Package.pdf` | Texas Commission on Environmental Quality, [link](https://www.tceq.texas.gov/downloads/permitting/wastewater/title-iv/tpdes/wq0005462000-spaceexplorationtechnologiescorp-starbaselaunchpadsite-cameron-tpdes-technicalpackage.pdf) | size and build of the water basins |
| `TCEQ_2024-1821-IWD_Application_backup.pdf`, `TCEQ_2024-1821-IWD_Information_backup.pdf` | same, docket 2024-1821-IWD ([1](https://www.tceq.texas.gov/downloads/agency/decisions/agendas/backup/2024/2024-1821-iwd-appr.pdf), [2](https://www.tceq.texas.gov/downloads/agency/decisions/agendas/backup/2024/2024-1821-iwd-info.pdf)) | cross-check of the same |
| `EPA_CWA-06-2024-1768_Consent_Agreement.pdf` | US EPA, [link](https://www.epa.gov/system/files/documents/2024-09/spacex_cafo_cwa-06-2024-1768_txu09110_090624_.pdf) | read; gives no dimensions |
| `figures/` | pages of the papers above saved as pictures | tracing the layout |

## aerial-photos-noaa

NOAA National Geodetic Survey, 2025 pre-event photos, bucket `noaa-eri-pds`.
`original-tiles/` holds the untouched files for the launch site, the ridges, the
factory and 6 km round them. `tile-addresses.json` lists the address of every tile,
the 25 km surround too; those are not copied, being far more. `unedited-game-frame/`
is each ground picture as it was before anything was painted out.

## laser-survey-usgs

US Geological Survey 3D Elevation Program, Lower Rio Grande 2023. The three 1 m ground
height files, and `ridges-west-laser-points.npz`: the laser points of the beach ridges
(game x and z, height above sea level, class; points on water left out), where the
bushes come from. All points: bucket `usgs-lidar-public`, `TX_LowerRioGrande_2_D22`.

## satellite-sentinel2

Copernicus Sentinel-2, 21 November 2024, cut to the two outer ground pictures. It
fills in where NOAA did not fly. Contains modified Copernicus Sentinel data 2024.

## The rest

| folder | what |
|---|---|
| `your-pictures/` | pictures Warwick sent in, by date |
| `reference-photos-from-downloads/` | launch photos found in the Downloads folder, copied from there. Which of them earlier work used is not recorded, nor who took them |
| `site-tracing/` | aerial photo cut up under a metre grid, and the scripts used to trace it. The result is `viewer/assets/site/yard.json` |
| `launch-footage/` | `nasaspaceflight-pad2-top-deck-deluge-2026-04-12.mp4`: the water test, engines off, from [NASASpaceflight on Facebook](https://www.facebook.com/NASASpaceflight/videos/948112747810351/); size and shape of the water fans. `warwick-video-*.mp4`: the four launch videos Warwick sent on 30 December 2026; vapour, sound and camera angles. Watched only, nothing copied into the game |
| `models/` | copy of the launch tower CAD file supplied for the project |
| `flight-data/` | Flight 15 speed and height, read off a chart (`tools/flight15`) |

## Not here

- US Army Corps of Engineers drawings, permit SWG-2012-00381: the site refuses
  downloads. Try in a browser: [August 2025 figures](https://www.swg.usace.army.mil/Portals/26/docs/regulatory/PN%20August/SWG-2012-00381_20250819_PN%20Figures.pdf),
  [February notice](https://www.swg.usace.army.mil/Portals/26/docs/regulatory/PN%20Feb/PN_2012-00381_V3.pdf?ver=GBLBVfnoP3UTmTrf-xsCvw%3D%3D).
- The downloaded model the tower was cut from, and `raptor.blend`: not on this PC under
  any name searched for. Their source and licence are not known.
- The Flight 15 chart picture; only the readings were kept. Event times came from
  https://thespaceroad.com/launches/starship-flight-15/ and
  https://en.wikipedia.org/wiki/Starship_flight_test_5.
- NASA planet pictures: only the game's copies, in `viewer/assets/earth/`.
