# Site detail and effects menu: design

Approved by the user on 2026-12-29 ("Build it").

## Why

The ground is one aerial photo (NOAA 2025, 25 cm a pixel). The tank farm was
painted out and rebuilt in 3D earlier; the areas the user marked were not, so
about 100 vehicles and the site clutter are flat pictures lying on the ground.
The user also wants to tune every effect by hand.

## Goals

- No flat vehicle or machine left in the marked areas: highway roadside, build
  yard, Pad 2 yard, lower car park. A 3D one stands where each was, same heading.
- Holds up from the air and on foot (walk mode).
- A verbose, expandable menu for flames, smoke, fog, water, debris, re-entry
  glow, sea spray, light and sky, site life and performance.

## Not goals

- Finishing Pad 2: it stays under construction, as in the photo.
- Downloaded 3D models. The Blender film gets the static site but not the menu.
- Surveyed heights: positions are from the photo, heights and fittings estimated.

## Must not happen

- Default look of the effects changes. Every multiplier's default is neutral.
- Recorded frames stop being reproducible: seeded RNG only, all motion is a pure
  function of time, and a recording never reads saved menu settings.
- Anything on the ground gets in the way of the arms that catch the ship at Tower 2.

## Approaches

1. **Models in code, placed from the traced photo (chosen).** Fits `kit.js`,
   small, no licence question, scales down with distance.
2. Downloaded or generated models. Quicker variety, but licences, a much larger
   single-file viewer, and mismatched style.
3. A sharper photo. Cheap, but still flat.

## Shape

- `viewer/assets/site/yard.json`: every traced object (kind, x, z, heading, colour).
  `tools/site/build.py` reads the same file to paint the object out of the photo,
  so picture and model cannot drift apart.
- `viewer/yard/`: vehicles (instanced, near and far models), machines, Pad 2,
  car park, ground cover, people and traffic.
- `viewer/fx/tuning.js`: the list of settings (pure data, tested without a browser).
  `viewer/effects/panel.js`: the menu, F6 or toolbar button.
- Menu: sections open and close; each setting has a slider, live value, short
  explanation, reset. Switch per effect, freeze and loop a moment, named presets,
  copy and load as text, search.
- "Clear the site" hides vehicles and people, as on a real launch day. Off by default.
