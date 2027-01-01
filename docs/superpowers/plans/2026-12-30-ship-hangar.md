# Ship Hangar Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pick, read about and fly 17 Starship designs from a new start screen in a frameless Windows app.

**Architecture:** `viewer/ships/` holds pure data and physics, used by the 3D viewer, the flight code and the desktop pages. The viewer reads `?ship=<id>` once, before the world is built. The desktop start screen is a separate bundled page (`desktop/home/` built to `desktop/start.html`).

**Tech Stack:** three.js 0.180, esbuild, Electron 45, `node --test`, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-30-ship-hangar-design.md`

## Global Constraints

- No `Math.random()`; `mulberry32` only.
- Metres, Y up, +Z is the belly side.
- Numbers we worked out carry `est: true` and are shown as "estimate".
- A page shows a button only if the ship's `can` list has it.
- Default ship id is `v3`. Unknown ids fall back to `v3`.
- Small edits only in `viewer/src/main.js`.
- HANDOFF.md, REPAIR_HISTORY.md and AGENTS.md are append-only.

## Review Focus

1. A bad, old or missing `?ship=` value: the V3 loads, no error. (Task 1)
2. A film link for a ship that has no film (`?ship=starhopper&anim=1`): shows the ship on its own, never a Super Heavy under it. (Task 6)
3. Windows' buttons covering the viewer's own top-right buttons; and no empty strip in full screen. (Task 4)
4. The smallest window, 960 x 540: every page scrolls and every button can be reached by keyboard. (Task 3)
5. The arms stacking a taller ship: the ship must sit on the booster, not inside it, for every stack height. (Task 6)

---

# Part 1: Creation

### Task 1: Ship catalogue

**Files:** Create `viewer/ships/catalogue.js`, `viewer/ships/active.js`; Test `viewer/ships.test.mjs`

**Interfaces - Produces:**
- `SHIPS: Ship[]`, `shipById(id): Ship` (falls back to v3), `GROUPS: {id,name}[]`
- `Ship = { id, name, group, tag, status, summary, spec: Row[], science: string[], missions: Mission[], history: string[], sources: {name,url}[], can: ('look'|'watch'|'fly')[], body }`
- `Row = { label, value, est?: true }`; `Mission = { name, date, result: 'success'|'partial'|'failure', text }`
- `body = { dia, ship: {height, dry, prop, engines: Ring[]}, booster: null | {height, dry, prop, engines: Ring[]} }`, masses in kg; `Ring = [count, radius, startAngle, 'sea'|'vac', steers]`
- `active.js`: `export let SHIP`, `setShip(id): Ship`, `boosterH()`, `shipH()`, `stackH()`

- [ ] Test: 17 ships, ids unique, every group used, `shipById('nope').id === 'v3'`, `shipById(null).id === 'v3'`, `shipById('__proto__').id === 'v3'`
- [ ] Test: every ship has a summary, 5+ spec rows, 3+ science facts, 1+ history paragraph, 1+ https source; flown ships have dated missions
- [ ] Test: engine counts: v3 33+6, v2 33+6, v1 33+6, starhopper 1, sn5 1, sn8 3, its2016 42+9, bfr2017 31+6, bfr2018 31+7, starship2019 37+6
- [ ] Test: height row on the page equals `body` heights to 0.1 m
- [ ] Implement, run `npm test`, commit

### Task 2: Heliotrope physics

**Files:** Create `viewer/ships/heliotrope.js`; Test `viewer/ships.test.mjs`

**Produces:** `HELIO` (constants), `jetPower(thrust, ve)`, `deltaV(ve, m0, m1)`, `petalTemp(watts, open)`, `blackbody(T): [r,g,b]`, `standoff(q, radius)`, `flameTint(air): [r,g,b]`

- [ ] Test: jet power at liftoff 90 to 105 GW and below Super Heavy's; thrust/weight 1.3 to 1.5; `deltaV` 9.8 to 10.2 km/s
- [ ] Test: `petalTemp(400e6, 1)` 1,900 to 1,960 K; radiated power equals heat in; no heat gives no glow
- [ ] Test: `standoff` falls as air pressure rises, never below the hull, 1.8 to 2.4 radii at 10 kPa
- [ ] Test: flame is greenest in air and reddest-blue in vacuum
- [ ] Implement, commit

### Task 3: Start screen and ship pages

**Files:** Create `desktop/home/{main.js,style.css,index.html,build.mjs,scale.js}`, `desktop/start.html` (built); delete `desktop/menu.html`; Modify `package.json` (`build`), `desktop/electron-builder.yml`, `desktop/preload.cjs`, `desktop/main.cjs`; Test `desktop/test/home.mjs`

**Interfaces:** Consumes `SHIPS`, `GROUPS`. Produces `shell.open({ scene, ship, sky })`; `openScene` in main.cjs accepts only known scene names and ids matching `/^[a-z0-9]{1,16}$/`.
Views are `#home`, `#ships`, `#ship/<id>`, `#missions`, `#settings`. Settings keys: `starship.ship`, `starship.quality` (exists), `starship.sky`, `starship.fullscreen`, `starship.fps`.

- [ ] Test (Playwright): start screen shows; Load ship lists 17 cards; each page opens with its name, specs, history; estimates are marked; no button outside `can`
- [ ] Test: at 960 x 540 the last control on every view can be scrolled to and focused; Escape goes back
- [ ] Implement, commit

### Task 4: Frameless window

**Files:** Modify `desktop/main.cjs` (`titleBarStyle: 'hidden'`, `titleBarOverlay: { color: '#00000000', symbolColor: '#e9edf2', height: 36 }`), `desktop/preload.cjs`; Test `desktop/test/home.mjs`

- [ ] Test: window has no frame (content height equals window height) and can minimise, maximise, restore, close
- [ ] Test: in the viewer the icon bar's box does not meet the button area; in full screen it moves back to its old place
- [ ] Implement with `env(titlebar-area-height, 0px)` and a draggable strip, commit

### Task 5: Vehicles built from the catalogue

**Files:** Create `viewer/vehicle/stack.js` (booster and ship builders moved out of `model.js`), `viewer/vehicle/truss.js` (V3 ring); Modify `viewer/model.js`; Test `viewer/ships.test.mjs`, `tools/ships/portraits.mjs`

**Produces:** `buildBooster(MAT, ship)`, `buildShip(MAT, rng, ship)`, same return shape as now.

- [ ] V1 comes out exactly as today's model (same vertex counts and bounds)
- [ ] V3: 72.3 m booster, open truss ring, three grid fins at 90/90/180 degrees, 52.1 m ship, small leeward forward flaps
- [ ] V2: V1 booster, 52.1 m ship, thin leeward forward flaps
- [ ] Look at each from four sides and compare with the turntable videos, commit

### Task 6: `?ship=` in the viewer

**Files:** Modify `viewer/src/main.js`, `viewer/flight.js`, `viewer/arms.js`, `viewer/cameras.js`, `viewer/fx/index.js`, `viewer/fx/shaders.js`, `viewer/vehicle/detail.js`, `viewer/webcast.js`; Test `viewer/ships.test.mjs`, `viewer/film.test.mjs`

- [ ] Test: for v1, v2, v3 the ship's base equals 18 + booster height at T-10, and never drops below it while the arms lower it
- [ ] Test: `sceneFor('starhopper', film)` returns the single-ship view
- [ ] Heights, engine rings and plasma outline come from `SHIP`; HUD engine dots match
- [ ] Run the full existing tests and a default film capture, commit

### Task 7: Single ships in 3D

**Files:** Create `viewer/vehicle/{prototypes,concepts,heliotrope}.js`

- [ ] Starhopper (three legs, no nose), SN5/SN6 (tank with a mass block), SN8 to SN15 (nose, four flaps, short legs)
- [ ] ITS 2016, BFR 2017, BFR 2018, Starship 2019, Starship 2.0
- [ ] Heliotrope: dart hull, four petals, three magnet rings, legs
- [ ] Test: bounding box of every ship matches its catalogue height to 0.5 m
- [ ] Render a portrait of each for the pages (`desktop/home/img/<id>.jpg`, under 150 kB each), commit

# Part 2: Integration

### Task 8: Prototype flights
`viewer/flights/hop.js`: `soloAt(ship, ending, t)` returning the same fields as `shipAt`. Tests: peak height and duration within 3% of the real flight; speed never jumps; SN8 to SN11 have `real` and `safe` endings. Own cameras, own timeline events.

### Task 9: Heliotrope flight and effects
Flame tint and magnetic flare, petal glow, stand-off shock in `viewer/fx/`. Tests: petal colour follows `petalTemp`; no plume when throttle is 0; flight obeys its own thrust and mass.

### Task 10: Large stand
`viewer/bigstand.js` for 12 m and 18 m boosters; return-to-stand ending. Test: no tower part inside the vehicle's radius during the whole flight.

### Task 11: Fly every ship
`viewer/pilot/physics.js` takes mass, thrust and size from `SHIP.body`. Tests: every ship with `fly` lifts off, and can be landed by the test pilot.

### Task 12: Finish
Notes test, walk test, fx test, flight test, smoke test for every scene; README; AGENTS.md work record; version 0.10.0.
