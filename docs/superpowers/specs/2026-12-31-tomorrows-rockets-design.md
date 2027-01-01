# Tomorrow's Rockets: design and plan

> **Status, 1 January 2027.** The user rejected the last six ships in the table below as pure fantasy
> and asked for designs based on real hardware. Emberlance, Thunderhead and Lantern are finished:
> model, flight, hand flying, light, page, papers and data sheet. Work on all other new ships is
> paused by the user; the models made so far for some of them are in `viewer/vehicle/tomorrow/` and
> cannot be picked in the app. The data sheet drawing is a picture of the 3D model with a scale bar.

Requested 31 December 2026: nine more ships, science fiction but believable, each with its own
specifications, abilities, missions, past missions, papers and spec sheet, exotic metals and
compounds, and two or three that do what no technology can do. "This is where physics goes out the
window." The user left the designs open, so they are decided here.

## The line-up

A new group, `tomorrow`. Six ships use ideas that real engineers have worked on; three do not care.

| id | Ship | Year | Starts from | What you see |
|---|---|---|---|---|
| emberlance | Emberlance | 2049 | Metallic hydrogen, plug nozzle | Crimson ring of fire on a glowing plug, sparks, nose that opens like a flower |
| thunderhead | Thunderhead | 2061 | Nuclear pulse (Project Orion) | One flash a second under a 26 m plate that punches up on pistons |
| lantern | Lantern | 2057 | Nuclear light bulb (NASA, 1960s) | Seven sapphire tubes of violet-white fire in an open waist |
| stormpetrel | Stormpetrel | 2044 | Air-breathing rocket (SABRE) | Winged dart, vapour cone at Mach 1, long run at 26 km |
| ariadne | Ariadne | 2052 | Lightcraft, laser sails | Rides a beam of light from the ground, then opens a 180 m sail |
| vesper | Vesper | 2078 | Antimatter beam core, droplet radiators | Needle of gold light and curtains of glowing molten tin |
| halcyon | Halcyon | 2131 | Alcubierre's warp metric | Bends the stars, jumps to Saturn and back |
| threshold | Threshold | 2164 | Ellis wormhole | Opens a hole in the sky over the pad; a black hole is on the other side |
| ouroboros | Ouroboros | 2207 | Closed timelike curves | Lands 34 seconds before it takes off: two of it stand on the site |

## Rules

- Fiction never passes for fact. The `missions` field stays for real flights, so it is empty here.
  Invented flights are `log` and `next`, papers are in `papers.js`, and each of those blocks says on
  screen that it was written for this app. Sources at the foot of the page are real.
- Every ability and material is marked: `real` (exists), `theory` (no law forbids it), `fiction`.
- The first six obey thrust = flow x exhaust speed and the rocket equation; tests check it.
- Everything stays a pure function of show time. No `Math.random()`.
- Invented authors and institutes only; no real person is given an invented paper.

## How it is built

- `viewer/ships/tomorrow.js`: numbers and page text. `viewer/ships/papers.js`: papers, only for the
  start screen. `viewer/flights/orbit.js`: the climb, fall and landing of `helio.js`, made general.
  `viewer/flights/tomorrow.js`: what each ship does on the way, and its film. `viewer/vehicle/tomorrow/`:
  one model per file. `viewer/fx/exotics.js`: a pass after flame and smoke for beams, pulses, rings,
  sparks, droplets, lenses, portals and other skies; only the parts a ship uses are compiled.
- Start screen: the group, abilities, materials, mission record, and two new views,
  `#paper/<ship>/<n>` and `#sheet/<ship>` with a drawing made from the 3D model.

Another way was a separate flight and shader per ship. That repeats the landing and the re-entry nine
times. Playing recorded clips was the other; then nobody could look round or fly.

## Order of work (tests and a commit after each)

1. Numbers, page text and tests: 26 ships; what the page claims follows from the numbers.
2. `orbit.js` out of `helio.js`; Heliotrope's flight stays the same to the last digit.
3. Nine models, looked at from four sides.
4. Nine flights, hand flying and autopilot for each.
5. The effects pass, ship by ship, each judged from pictures of its film.
6. Papers, spec sheets, drawings, film stills, start screen.
7. All checks, 0.11.0, installer.

## Most likely to go wrong

- A crash or black picture where the graphics card is slow or missing: each effect has a step limit.
- Both copies of Ouroboros in hand flying: the second one must go away.
- The other sky staying on when the film is scrubbed back.
- Text wider than the smallest window (960 x 540) on papers and sheets.
- A ship opening out (sail, rings, curtains) through the ground, the pad or the camera.
