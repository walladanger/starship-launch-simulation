# Ship hangar: design

Date: 2026-12-30. Branch: `claude/ship-hangar`.

## Intent

The app shows one rocket. The user wants to pick and fly any Starship: the ones
that flew, the prototypes, the designs that were never built, and one invented
ship. Each ship gets its own page with facts, specs, missions and history. The
app gets a proper start screen and a frameless Windows window.

## What the person sees

**Start screen.** Large picture of the current ship, its name, and:
Continue / Load ship / Load mission / Fly it yourself / Walk around / Settings.

**Load ship.** Cards in four groups:

| Group | Ships |
|---|---|
| Full Starship | V3 (default), V2, V1 |
| Prototypes | Starhopper, SN5, SN6, SN8, SN9, SN10, SN11, SN15 |
| Never built | ITS 2016, BFR 2017, BFR 2018, Starship 2019, Starship 2.0 (18 m) |
| Fantasy | Heliotrope |

**Ship page.** Picture; one-line summary; spec table; a scale drawing next to a
person and the V3 stack; "The science" (three to five short facts); missions with
date, result and what happened; history; sources. Any number worked out by us
instead of published is marked "estimate". Buttons appear only for what the ship
can do in this version: "See it in 3D", "Watch the flight", "Fly it".

**Load mission.** Every mission that can be played, grouped as Watch and Fly,
with the ship it uses.

**Settings.** Picture quality, starting sky, open in full screen, frame-rate
readout. Only settings that work.

**Window.** No Windows title bar. The page runs to the top edge and Windows draws
its own minimise, maximise and close buttons over it, so snapping, double-click
to maximise, dragging and Alt+F4 all behave as usual. In full screen they go away.

## Goals

- The default ship is a real V3: 124.4 m, three grid fins, open truss ring. Today
  the film flies Flight 15 (a V3 flight) with a V1 body.
- One catalogue feeds the 3D model, the flight, the display and the pages.
- Every ship can be looked at in 3D; every ship can end up being flown.

## Non-goals

Falcons, other companies' rockets, crew interiors, and the Blender film.

## Anti-goals

- A made-up number shown as fact.
- A button that does nothing yet.
- Effects on the fantasy ship that break its own stated physics.

## Approaches

1. **One ship at a time, chosen before loading** (`?ship=v2`). The scene loads
   again when the ship changes. Simple, no leaks, and recordings stay repeatable.
2. Swap ships live. Faster to change, but every effect, light and display must be
   torn down and rebuilt.
3. Load all ships. Too much memory.

Picked 1; loading takes a few seconds and the start screen covers it.

For the pages: written into the desktop app from the shared catalogue (picked),
or inside the 3D scene (would load the whole scene to read text).

For the window: Windows' own button overlay (picked: snap layouts and
accessibility come free), or home-made buttons (would have to imitate them).

## The fantasy ship: Heliotrope

A heliotrope is a purple flower that turns to the sun. The ship is a black dart,
62 m tall and 12 m wide, with no engine bells and four long petals that lie flat
against the hull in air and open like a flower in space.

Everything it does follows from these numbers (`viewer/ships/heliotrope.js`):

| | Launch | Cruise |
|---|---|---|
| Reaction mass | liquid methane from the same tank farm, heated to about 6,000 K | hydrogen from the same methane |
| Exhaust speed | 9 km/s | 200 km/s |
| Thrust | 21.7 MN (1.4 x weight) | 36 kN |
| Power in the exhaust | 98 GW (Super Heavy: about 130 GW) | 3.6 GW |

Mass 1,580 t at liftoff, 1,060 t of it methane, 420 t dry, 100 t payload. That
gives 10 km/s: orbit and a landing, in one stage. Invented: the fusion reactor
itself. Not invented: what any reactor of that power would then have to do.

Effects, each tied to one of those numbers:

1. **Flame.** No bell: magnet rings hold the exhaust. In air it burns blue-green
   (glowing carbon, 516 nm, and CH, 431 nm). In space it turns magenta (hydrogen,
   656 nm with 486 nm) and flares along the field lines.
2. **Petals.** In space, waste heat can only leave as light. 400 MW from 563 m2
   means 1,930 K, so the petals glow orange-yellow. Their colour is worked out
   from the heat load; when the engine idles they fade through red to black.
3. **Re-entry.** Its magnets push the glowing shock wave off the hull. How far
   follows from magnetic pressure against air pressure: about two hull radii at
   peak. It looks like an aurora wrapped round the ship, not fire on the belly.
4. **Landing** on four legs, on the same blue-green flame, throttled.

It must not hover for free, turn without thrust or air, or glow with no heat.

## Flights

- V3, V2, V1, BFR 2017/2018, Starship 2019: the current film and the current
  "fly it yourself" missions, with their own shape, engine count, mass, thrust.
- Starhopper, SN5, SN6: a hop. SN8 to SN15: climb, belly flop, flip, landing,
  with a choice of the real ending or a safe landing.
- ITS and Starship 2.0: a larger stand without tower arms; the booster returns
  to the stand, as SpaceX planned for ITS.
- Heliotrope: its own flight from pad to orbit and back to the pad.

## Constraints

- Deterministic: every picture is a function of time; `mulberry32` only.
- Another session is changing `viewer/src/main.js` and the site; keep edits there
  small.
- The viewer stays one file that also works in a browser.
- Facts come from spacex.com, the FAA's 2022 environmental assessment and
  Wikipedia. The Fandom wiki blocks automated reading and was not used.
