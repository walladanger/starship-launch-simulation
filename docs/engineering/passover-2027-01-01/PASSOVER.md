# Passover: Tomorrow's Rockets, 1 January 2027

For whoever continues this work. Read this, then
`docs/superpowers/plans/2027-01-01-selene-and-standard-specs.md`.

> **Update, later on 1 January 2027:** everything described as uncommitted below is committed, the six
> rejected ships are gone, and main 0.9.4 is merged in. Emberlance, Thunderhead and Lantern are
> finished (0.11.0, see ARS-20270101-001 in `AGENTS.md`). The user paused all the rest. What follows is
> how things stood before that.

## Where things stand

- Folder `D:\GitHub\starship-ship-hangar`, branch `claude/ship-hangar`. Nothing is pushed.
- Version 0.10.0 (17 ships, start screen, frameless window) is finished: commit 905080b.
- After it: 94eb2ad (design), 83a5ebd (numbers, pages and flights for nine new ships), de0e139 (models).
- The user rejected six of those nine as fantasy. New models for them exist but are **not committed**.

**The working tree does not fit together yet.** The catalogue, flights and texts still describe
stormpetrel, ariadne, vesper, halcyon, threshold and ouroboros, whose models are removed. Loading one
of those six should fail. The unit tests pass all the same
(215 of 215 on 1 January), so they do not catch it. Selene's model still has its old, narrow shape.

## What the user has decided

- Ships must be based on real hardware, "not complete fantasy ships". Show pictures early.
- Keep and improve Emberlance, Thunderhead, Lantern. Done, and shown to the user.
- Six replacements, shown to the user: Kestrel, Meridian, Perseus, Tricorn, Selene, Parasol.
  The user commented only on Selene and has not explicitly approved the others.
- Selene: wider middle, lands flat on legs from inside the hull, its own way off the Moon, but
  normally launched from a tower with a full base around it.
- All ships: the same spec titles, units, order and look, easy to compare.
- **Do not build yet, and do not design or plan the Moon base.** Only the plan was asked for.

## Uncommitted work (do not lose)

- New in `viewer/vehicle/tomorrow/`: kestrel, meridian, perseus, tricorn, selene, parasol, and
  `real.js` (shared parts: nose, tiles, flaps, legs, grid fins, thrusters, lettering).
- Changed: emberlance, thunderhead, lantern in that folder; `viewer/vehicle/stack.js` (which model
  belongs to which id); `viewer/vehicle/shell.js` (texture positions in metres).
- New: `viewer/fx/exotics/light.js`, glow helpers, not connected to anything yet.
- Removed: the six rejected models. They are still in commit de0e139.

Numbers for the six new bodies, as diameter, height, engine rings:

```js
const ring3 = (x) => [[1, 0, 0, 'sea', true, x], [6, 1.72, 0, 'sea', true, x]]; // 6th: sideways offset
kestrel:  7,   43, [[1,0,0,'sea',true],[8,2.35,0,'sea',true]]
meridian: 12,  40, []  // linear aerospike, see TAIL in its file
perseus:  9,   70, [[3,2.2,0,'vac',true]]
tricorn:  5.4, 70, [...ring3(0),...ring3(-6.15),...ring3(6.15)]
selene:   9,   52, [[3,1.5,0,'sea',true],[3,3.0,1.05,'vac',false]]  // before the redesign
parasol:  8,   50, [[1,0,0,'sea',true],[5,2.4,0,'sea',true]]
```

### Not from this work: ion engines for Heliotrope

Files saved on 31 December 23:54 to 1 January 00:04, **not written by the session that wrote this
document**, and it is not known who did. They may still be in progress. Ask the user before changing,
committing or removing them.

- New: `viewer/fx/ions.js`, `viewer/ships/ions.js`, `viewer/ions.test.mjs`.
- Changed: `viewer/anim.js`, `viewer/flights/helio.js`, `viewer/pilot/` (controls, panel, physics,
  pilot), `viewer/ships/catalogue.js`, `viewer/src/main.js`, `viewer/vehicle/heliotrope.js`.
- Steps 2 to 4 of the plan touch some of the same files.

## Next steps

1. The user's answer on the plan. Then follow its "Order of work".
2. After that, from the original request: flights for the six; `viewer/fx/index.js` needs nozzle kinds
   `cell` and `light`, a linear aerospike and sideways engine groups; `viewer/pilot/physics.js`
   treats a jet ship's thrust as per engine, so divide it by the engine count; glow effects; invented
   papers (`viewer/ships/papers.js`, not started); portraits; start screen texts that name only Heliotrope.
3. Last: version 0.11.0, README, AGENTS.md entry, installer.

Never run for these nine ships: the full viewer in a browser, the desktop app, fxtest, flytest,
lifetest, smoke, home.

## Rules

- `viewer/` uses `mulberry32`, never `Math.random()`. Everything is a function of show time.
- `starship-viewer.html` and `desktop/start.html` are made by `npm run build`; never edit them.
- Invented missions, papers and people must be labelled as invented; sources must be real.
- HANDOFF.md, AGENTS.md and docs/engineering/REPAIR_HISTORY.md: add only, never rewrite.
- `D:\GitHub\starship-launch-simulation` belongs to another session: do not edit it.
- Do not push without the user's yes. The branch this one was built on is merged
  (walladanger/starship-launch-simulation#39). `origin/main` has since moved 60 commits ahead, so
  expect to merge it in, with conflicts, before a pull request.

## In this folder

- `tomorrows-rockets-redesigned.jpg`, `tomorrows-rockets-moving-parts.jpg`: the models as shown.
- `selene-plan.png`: the planned Selene.
- `preview.mjs`: photographs the models without the app; `sheet.py`: joins pictures. Copied from a
  temporary folder, so check the paths at the top first. Example:
  `node preview.mjs selene --out out --angles "-0.62,2.55" --size 760x1000`
