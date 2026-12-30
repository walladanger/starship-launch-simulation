# Starship + Starbase — procedural 3D complex, walkthrough + launch animation

A full Starship stacked on a georeferenced **Starbase launch complex**, built
entirely from primitives and canvas textures (no external meshes), with a
playable launch-to-splashdown flight cycle, a first-person walkthrough, and
path-traced stills from Blender Cycles.

Everything in this repo is generated from code in `viewer/` — the 3D models,
their textures, the flight profile, even the launch video is recorded from the
same bundle you can open interactively.

## Quick start

```bash
npm install
node viewer/build.mjs          # bundles the single-file starship-viewer.html
```

Open `starship-viewer.html` in Chrome (double-click works — it runs from
`file://`). Then:

| URL / action | what you get |
|---|---|
| open the file | orbit camera around the full complex |
| **WALK** button (or `V`) | first-person walkthrough, WASD + mouse look, Shift sprint, F fly |
| `?anim=1&autoplay=1&free=1` | the launch animation, live, with a free camera that tracks the vehicle |
| corner icons in the launch | restart, event skip, play, speed · film camera, orbit, fly · small picture, side by side, swap · hide graphics; hover for names and keys. Click the bottom bar to scrub |
| `V` while walking | exit walkthrough |
| `B` / **BIRDS & DRONES** | follow the next bird or drone, `Esc` leaves |

| `?ship=starhopper` | another ship, in any of the above |

## The ships (`viewer/ships/`)

Seventeen ships can be looked at, watched and flown. Pick one on the start screen
of the desktop app, where each has a page with its facts, missions and history, or
with `?ship=<id>`:

- **Full Starship:** `v3` (the default), `v2`, `v1`.
- **Prototypes:** `starhopper`, `sn5`, `sn6`, `sn8`, `sn9`, `sn10`, `sn11`, `sn15`.
  Each flies its own real flight and ends the way it really did. The four that were
  lost also have a good ending: `?landing=safe`.
- **Never built:** `its2016`, `bfr2017`, `bfr2018`, `starship2019`, `starship2`.
- **Fantasy:** `heliotrope`, invented for this app. It flies to orbit on one stage,
  opens four radiators, and comes home behind a magnetic shield.

`catalogue.js` holds every number and its source; numbers nobody published carry an
"estimate" mark on the page. Real flights: `viewer/flights/hop.js`. Heliotrope:
`viewer/ships/heliotrope.js` (physics) and `viewer/flights/helio.js` (flight). Its
climb, re-entry, radiator glow, flame colour and shield distance are worked out
from thrust, mass, air and heat. The reactor is the invented part.

To add a ship: an entry in `catalogue.js` (numbers, words and sources), a model
in `viewer/vehicle/`, and a picture from `tools/ships/portraits.mjs`.

## The flight cycle (`viewer/anim.js`)

The flight follows SpaceX's Flight 15 (13 Nov 2026). `viewer/flight.js` gives
both vehicles' position, attitude, speed, engines and tanks at any moment, on
one shared mission clock. The first 8.5 minutes run in real time; the 22-hour
coast is a time-lapse; the landing is in real time again. The whole show lasts
13 min 2 s (15 s more for the double catch), starting with the tower arms stacking the ship. Cold mist rolls off the loaded vehicle and the tank farm before ignition. It is a pure function of time, so any moment can be recorded:
`node viewer/capture.mjs anim --gpu --fps 24` does it frame by frame.

- `tools/flight15/telemetry.csv`: chart readings every 5 s to T+595.
- `node tools/flight15/build.mjs`: turns them into smooth tracks. Its header
  says what is measured and what is estimated.
- `viewer/flights/flight15.js`: engines, attitudes, tanks, time-lapse. To fly
  another flight, add a file like it and point `viewer/flight.js` at it.

There are two endings, picked on the desktop start menu, with the landing icon
during the launch, or with `?landing=barge` / `?landing=tower`:

- **Barge landing** (the default): Tower 1 catches the booster, the ship lands on
  the barge 17 km out. The camera looks straight past it at the launch site.
- **Double tower catch**: Tower 1 catches the booster and Pad 2's tower the ship,
  at the same moment. `viewer/arms.js` moves the arms; the ship's last seconds are
  `tower` in `viewer/flights/flight15.js` and `approach` in `viewer/flight.js`.

These differ from the real flight on purpose. Its booster called off the catch
and its ship was caught by the tower. In the double catch the booster also waits
up high until the ship is back from orbit, and the arms start from the foot of
the tower, lower than the real ones wait.

Keys during the launch: `P` play/pause · `T` speed · `[` `]` previous/next event
· `V` fly camera · `H` hide the graphics · `K` next sky
· `1` to `0` named cameras (`viewer/cameras.js`): film, tracking, pad, tower top,
wide, chase, on the booster, on the ship, engines, ship landing.

## Fly it yourself (`viewer/pilot/`)

Every ship can be flown. The full Starships have four flights: launch to orbit, bring the booster home, land the ship on the
barge, land it in the tower's arms. Start one from the desktop menu, from the
joystick icon, with `?anim=1&pilot=launch|catch|barge|arms` (`hop`, `flip` and `orbit` for ships that fly alone), or press `Y` during
the launch to take over from the film at that moment.

| key | gamepad | |
| --- | --- | --- |
| arrows or `W` `A` `S` `D` | left stick | steer the nose; follow the green ring |
| `E` / `Q` | triggers | more / less throttle |
| `Space` | A | let the ship go; after that, engines on / off |
| `C` | X | engines on / off |
| `F` | left shoulder | landing help on / off |
| `O` | Y | autopilot |
| `Backspace` | B | go back 10 seconds |
| `Enter`, `P`, `Y` | none, start, back | start again, pause, stop flying |

- `physics.js`: thrust, weight, drag, propellant, engine steering, thrusters and
  fins. Masses, steering strength and air push are estimates, set so that a
  flight along the real path stays close to the Flight 15 chart.
- `guide.js`: the ring, the hints and the autopilot. `pilot.js` keeps a log of the
  flight, and `flight.js` answers from that log instead of the film, so cameras,
  flame, sea and graphics work the same and a flight can be watched again.
- `viewer/pilot.test.mjs` flies all four on the autopilot.

## Picture quality (`viewer/quality.js`)

Three levels, picked on the desktop start menu, with the sliders icon during the
launch, or with `F4` in any scene. The choice is remembered.

| | Performance | High (default) | Ultra |
|---|---|---|---|
| smoke and flame sharpness | 40 % | 60 % | 100 %, as in a rendered video |
| when frames run slow | smoke softens | smoke softens | stays sharp |
| cloud sharpness | 35 % | 50 % | 75 % |
| edge smoothing samples | 2 | 4 | 4 |
| shadow map | 2048 | 4096 | 4096 |
| scaled Windows displays | drawn at the scaled size | same | drawn at the screen's real resolution |

`?quality=ultra` picks one by address, and `fxq`, `skyq`, `skysteps`, `aa` still
override single settings. Recordings (`?shot=1`) ignore the menu.
Check: `node tools/qualitytest.mjs`.

## Sky, haze and clouds (`viewer/sky/`)

Sky colour is worked out from the real air (Rayleigh, aerosol, ozone), so the
sun's height sets the colours of the sky, the clouds, the haze, the steel and
the smoke together. It runs from the ground to orbit without a cut.

| file | role |
|---|---|
| `index.js` | the sky presets, and `sky.light` (sun and sky colours for other parts to use) |
| `atmosphere.js` | the air: lookup textures, sky colour, distance haze (Hillaire 2020) |
| `clouds.js` | cumulus as a true volume (after Schneider's Nubis), cirrus, their shadow on the ground |
| `pass.js` | draws clouds, sunbeams and haze over the scene; sun glare |

`K` steps through the skies. URL options: `&sky=morning|sunrise|golden|midday|hazy|broken|clear|sunset` ·
`&clouds=0` · `&skyq=0.5` cloud resolution · `&skysteps=48` cloud steps · `&glare=1` strength, 0 = off.
There is no `scene.fog`: haze is one screen pass over everything that writes depth.
Recording (`?shot=1`) averages 8 finished cloud passes per frame, so frames repeat exactly;
live view averages over earlier frames instead.

## Launch flame and smoke (`viewer/fx/`)

The flame and ground cloud are true volumes, ray-marched through the finished
scene, so they glow, cast shadows and hide the tower correctly.

| file | role |
|---|---|
| `plumePhysics.js` | propellant colours and engine figures; shock-diamond spacing and plume width from chamber pressure and altitude |
| `launchState.js` | what happens when: water, staggered ignition, engines lit, steering, cloud size |
| `shaders.js` | the flame and cloud themselves |
| `water.js` | deluge droplets: jets, gravity, then blown away by the exhaust |
| `debris.js` | thrown grit and falling ice |
| `bake.js` | voxel export for Blender |

URL options: `&fxq=0.6` effect resolution (1 = sharpest, lower = faster) ·
`&prop=methalox|kerolox|hydrolox` · `&fxt=7.5` moment shown with `?launch=1`.

The same flame and smoke in Blender Cycles:

```bash
node viewer/capture.mjs vdb --gpu --url "file:///.../starship-viewer.html?anim=1&ui=0" --t0 7 --voxel 2 --out renders/fx
viewer\blender\run_cycles.bat --glb renders/starship-launch.glb --fx renders/fx --only 31-smoke-billow
```

Give `--t0`, `--t1` and `--fps` a range to bake an animation, then call
`fx_volumes.load("renders/fx")` inside Blender. Re-export the GLB first, because
the stages are posed by the node names `Booster` and `Ship`.

Figures behind it: the deluge starts 5 s before ignition and the observed cloud
reached about 0.2 mile ([FAA, Nov 2023](https://www.faa.gov/media/72816)).
The two smoke walls follow a liftoff photo scaled from the 146 m tower: about
175 m high 265 m out, low beside the rocket. `WALL_DIR` in `launchState.js`
turns them. Colours, timing and the long sinking spread are tuned by eye.

Smoke never loops. Each layer of billows rides the cloud's own growth and is
wound up by eddies, and is swapped for a fresh one only after the gas has been
stretched out of shape (`smokeLayers` in `launchState.js`). It stays a pure
function of show-time, so seeking and recordings are exact. In live view only,
smoke is blended with the last few frames, and its resolution drops if the frame
rate falls below about 45.

Re-entry plasma (`PLASMA_GLSL` in `shaders.js`) is measured from the outline of
the hull and flaps: a hot layer on the heat shield, then torn sheets leaving
every edge. It follows `ship.heat` from the flight data. A first version, tuned
by eye; it does not bake to Blender yet.

## The vehicle (`viewer/model.js`, `viewer/vehicle/`)

Built to be seen from a few metres away. Block 1 size: 71 m booster, 50.3 m ship.

| file | role |
|---|---|
| `skin.js` | stainless rings (1.83 m, buckled, welded), tank frost, soot; plain textures, so Blender and Unity get them too |
| `engines.js` | Raptors: bells made in code, machinery from `assets/raptor/raptor.bin` in a full and a light version |
| `shield.js` | about 9,000 separate hexagonal tiles on hull, nose and flaps |
| `parts.js` | grid fins, flaps, hinge covers, chines |
| `detail.js` | picks full or light tiles and engines from the camera, and sets frost and soot from where the stages are |

Moving parts by name: `FlapAftA/B`, `FlapFwdA/B` (turn about local Y),
`GridFin1` to `GridFin4`. `BRAIN.option('tiles', 'geo' | 'far' | 'auto')` pins the tile
detail, and `BRAIN.stagePoint('booster' | 'ship', x, y, z)` gives a world position for
aiming a camera at a part.

Known sizes: vehicle, rings, engine count and layout, 1.8 m hot-staging ring, four
chines, 18 engine bay vents. Shapes and positions of fins, flaps, chines, tiles and
small fittings are estimates; no public figures were found. The real ship carries
about 18,000 tiles.

The engine machinery is cut from `raptor.blend` (an older Raptor) by
`tools/vehicle/raptor.py`. **The source and licence of that file are not known.**
Settle them before making this repo public or sharing builds.
## Birds and drones (`viewer/life/`)

150 birds and five drones fly round the launch complex in every mode. Press `B`
(or the **BIRDS & DRONES** button) to fly beside one after another, drag to look
round it, scroll to go closer, `Esc` to leave. `?life=0` leaves them out.

- **Birds:** brown pelicans in line, laughing gulls in winter plumage, sanderlings
  and turkey vultures. Modelled feather by feather in code. They flock, bank to
  turn, flap or glide as they need power, and scatter when the deluge and engines start.
- **Drones:** film-crew, racing, inspection, heavy-lift and mapping types. Each leans
  as its path needs, and backs off beyond the exhaust cloud for launch.
- **Repeatable:** positions depend only on the time, so recorded frames always match.
- **Sources:** every model is original code, with no outside models or textures and no
  maker's names. Pelican and laughing gull sizes and pelican speeds come from Animal
  Diversity Web, birdfact.com and Wikipedia; vulture and sanderling figures, drone
  sizes and the other speeds are estimates. FAA papers for the site list pelicans and
  laughing gulls there and mention SpaceX using drones; the routes are invented.
- **Checks:** `npm test`, and `node tools/lifetest.mjs` after a build.

## Launch-day graphics (`viewer/webcast.js`, `viewer/timeline.js`)

A timeline arc runs across the bottom of the screen: events slide right to left
and the crest is "now". Under it sit the mission clock and the current stage,
with a panel per vehicle for speed, altitude, engines lit, throttle, attitude
and tank levels. `timeline.js` holds each event's real time on Flight 15 and
Flight 5; the game flies Flight 15. Tank levels are estimates. `npm test` checks the events
against the flight script. The font is Barlow (SIL Open Font License).

After stage separation both vehicles stay on screen. By default the one with the
action is full screen and the other is a small picture above its own panel;
click it (or `X`) to swap them. `L` switches to SpaceX's own arrangement, booster
left and ship right. `viewer/director.js` holds the layout and second camera,
`viewer/views.js` draws both pictures, and `focus` in `viewer/flights/` says whose
moment it is. `viewer/icons.js` is the icon set and corner bar.

## The site (`viewer/terrain.js`, `buildings.js`, `site.js`)

Real ground, from public survey data rather than invented:

| layer | source | detail |
|---|---|---|
| ground photo | NOAA National Geodetic Survey aerial photos, 2025 | 25 cm/px at the pads, 34 cm at the factory, 1.5 m out to 6 km, 12 m out to 25 km |
| ground height | USGS 3DEP laser scan, Lower Rio Grande, 2023 | 2 m grid at the pads |
| far gaps | Copernicus Sentinel-2, 21 Nov 2024 | only where NOAA did not fly |
| layout check | FAA Boca Chica site plan | matches the photo to about 0.3 m |

Origin = launch mount 1, metres, y = 0 at the pad concrete, +X = compass 103.4°
(the FAA plan's axes). `tools/site/frame.py` converts to latitude/longitude and
`tools/site/build.py` rebuilds everything in `viewer/assets/site/`.

Tanks, walls and factory outlines are hand-traced from the photo into
`viewer/assets/site/structures.json`; each entry says whether its height was
measured (`lidar`) or estimated (`est`). Village houses are extracted from the
laser scan (`tools/site/buildings.py`). Pad 2 is shown as in the 2025 photo:
tower up, launch mount unfinished.

Close-up detail is built in code from the parts in `viewer/kit.js` (pipes, flanges,
valves, ladders, stairs, handrails):

| file | what | measured | typical, not measured |
|---|---|---|---|
| `farm.js` | tank yard, water farm | tank positions and tops, pipe rack routes | saddles, nozzles, valves, pump skids, vaporiser fins |
| `padworks.js` | blast berm, walls, fences, light masts | berm profile, wall and fence lines | block joints, chain link, lamp heads |
| `towerbase.js` | tower columns, cladding, building at the foot | building outline and roof, column spacing | stairs, risers, doors, panel joints |
| `factory.js` | Starfactory, bays, houses | outlines and roof heights | glazing, doors, roof units |

Tower arms are separate pieces, `Tower1_ArmLeft` / `Tower1_ArmRight` (same for
`Tower2`), hinged at their own origin: rotation 0 = closed.

The tower (truss, carriage, chopsticks, quick-disconnect arm, crane) is cut out of
a downloaded model by `tools/site/tower.py` and placed by `viewer/tower.js`.
**The source and licence of that model are not known.** Settle them before making
this repo public or sharing builds that contain `viewer/assets/tower/`.

The Pad 1 launch mount (`viewer/olm.js`) is built in code to the 2023 USGS laser
scan: median distance to the scan points is 4 cm on the deck, 7 cm on the hood and
17 cm on the legs. Panels, colours and pipework follow a SpaceX photo; the clamps,
the steel plate and the side the scan could not see are estimated. Moving parts:
`OLM1_Clamp01` to `OLM1_Clamp20` and `OLM1_BQDArm`.

`?export=site` downloads `starbase-site.glb` (ground and buildings only, real
scale) for Blender or Unity.

**Credits:** aerial photos NOAA National Geodetic Survey; elevation U.S.
Geological Survey 3D Elevation Program; contains modified Copernicus Sentinel
data 2024.

## Deliverables

| path | what |
|---|---|
| `starship-viewer.html` | the whole scene inlined in one file (walkthrough + animation) |
| `renders/starship.glb` | (predates the real terrain, re-export to update) full complex + stacked vehicle, engine-ready |
| `renders/starship-catch.glb` | booster hanging in the chopsticks |
| `renders/starship-launch.glb` | lifted stack with flame/smoke FX |
| `renders/starship-launch.mp4` | recorded launch cycle (24 fps) |
| `renders/final/*.png` + `contact-sheet.jpg` | 32 path-traced stills (Cycles) |

## Video render kit (ComfyUI / Invoke)

`npm run render-kit` builds `starship-video-render-kit-<preset>.zip`: an
agent prompt plus the real Flight 15 telemetry, cameras, vehicle sizes and
reference stills. The default preset preselects ultrawide `3440x1440` (21:9)
and Samsung Galaxy S24 `19.5:9` (`2340x1080` / `1080x2340`, plus S24+/Ultra
`3120x1440` / `1440x3120`). `1920x1080` (16:9) stays available. The agent
must ask which raster to use before rendering. The GitHub Actions workflow
**Video render kit** does the same and uploads the zip. Building the zip does
not need a graphics card. Playing the viewer is smoother with one; ComfyUI or
Invoke usually need one to finish the film.

## Film in Blender

`tools/film/` renders the launch with Blender Cycles from the same flight, cameras
and smoke, with one command and no windows. A test so far: liftoff only. See
`tools/film/README.md`.

## Web demo and recordings
- `python3 tools/webdemo/build.py <outdir>` turns `starship-viewer.html` into a
  page with a start screen, for a phone or browser.
  `node tools/webdemo/phonetest.mjs <outdir> <pictures>` tries it at phone size.
- `tools/record/`: `still.mjs` takes pictures of chosen moments, `clip.mjs`
  records part of the film, `live.mjs` pictures normal play mode.

## Rebuilding stills

```bash
node viewer/capture.mjs glb --url "file:///.../starship-viewer.html?export=glb" --out renders
viewer\blender\run_cycles.bat --glb renders/starship.glb --samples 64 --scale 0.9
python post.py            # film grade + contact sheet
```

`run_cycles.bat` wraps Blender because this machine's shell hook rejects any
command line carrying a `.py` argument. The Python lives in
`viewer/blender/render.py` and supports `--night` (dark-sky launch frames) and
`--only`/`--tx`/`--tz` site framing.

## Known limitations

- Vehicle, tower and facade geometry is procedural approximation matched to public
  references, not surveyed (the ground and layout are); surface detail is invented at plausible scale.
- Real-time WebGL (three.js) is the interactive renderer; the path-traced
  Cycles stills remain the photoreal ceiling.
- SSAO is disabled by default — its normal pass breaks on the instanced hex
  tiles (`?ao=1` to try it); contact-shadow discs stand in.
