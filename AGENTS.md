# AGENTS.md — starship-launch-simulation

## Directory Information

- **Repository:** walladanger/starship-launch-simulation (GitHub, PRIVATE)
- **Local path:** `D:\GitHub\starship-launch-simulation`
- **Purpose:** Procedural, photoreal Starship + Super Heavy 3D complex on a georeferenced Starbase site. Single-file WebGL viewer (`starship-viewer.html`, built by `viewer/build.mjs` from `viewer/`), launch-to-splashdown flight animation (`viewer/anim.js`), first-person walkthrough, Blender Cycles stills, GLB exports, and an Electron Windows desktop shell (`desktop/`).
- **Architectural responsibilities:**
  - `viewer/` — all 3D content, materials, FX, flight profile, webcast HUD (three.js, ES modules, bundled by esbuild)
  - `viewer/src/main.js` — renderer, cameras, UI wiring, GLB export
  - `desktop/` — Electron shell + electron-builder installer + Playwright smoke test
  - `tools/` — capture harness, video assembly, georeferencing, regression harnesses (`fxtest.mjs`, `walktest.mjs`)
  - `assets/`, `renders/` — textures/site data; render intermediates are gitignored
- **Key dependencies:** three ^0.180, esbuild ^0.28, @fontsource/barlow; desktop: electron ^45.8.2, electron-builder, playwright-core
- **Testing commands:**
  - `npm test` — node --test viewer/*.test.mjs (flight-profile/timeline regression)
  - `node tools/fxtest.mjs` — launch-effect physics checks (no browser)
  - `node tools/walktest.mjs` — walk-mode CDP harness (needs Chrome)
  - `cd desktop && npm test` — Electron smoke test (launches app; pass packaged exe path to test installer output)
  - `npm run build` — regenerates starship-viewer.html (verified reproducible: byte-identical modulo CRLF)
- **Known risks / traps:** see HANDOFF.md "Traps" (20 entries, each cost real time). Additions from this audit are recorded in docs/engineering/REPAIR_HISTORY.md.
- **Directory-specific rules:**
  - Deterministic RNG only (`mulberry32` + `rng`); never `Math.random()` — recorded frames must be reproducible.
  - Never put `viewer/blender/` first on `sys.path` (shadows a Blender module).
  - Do not commit render intermediates (gitignored for a reason) or large binaries without a decision note.
  - Preserve HANDOFF.md and docs/engineering/REPAIR_HISTORY.md as append-only historical records.

## Agent Work Record

Append-only. Newest entries at the bottom. Never overwrite another agent's entries.

---

### ARS-20261225-001 — Repository audit, Electron runtime repair, records bootstrap

- **Agent:** Unsloth Studio lead agent (this session), role: lead/implementer/QA
- **Environment:** DESKTOP-TTH7BLV, Windows 11 (build 26300.10251), Node v26.10.0, git 2.55, gh CLI 2.105 (UNAUTHENTICATED), 2× RTX 3090 + RTX 4070 (heavily loaded with local inference)
- **Date:** 2026-12-25 00:45 → 01:05 -0500
- **Repository/branch:** starship-launch-simulation; audited on `claude/combine-launch-work` (user's checked-out branch), records committed on `eng/docs-audit-2026-12-25` (from origin/main b9245ef)
- **Severity:** Blocking (runtime) + Preventative (records)
- **Problem 1 (Blocking, runtime):** `desktop` Electron smoke test crashed at launch on this machine. Hello-world Electron app also segfaulted with the repo's installed binary.
- **Reproduction:** `cd desktop && node test/smoke.mjs` → Electron exits immediately; WER shows `APPCRASH electron.exe 45.8.2.0, exception c0000005, fault offset 0x7ff6ccb`, faulting module = electron.exe itself.
- **Root cause:** The extracted `desktop/node_modules/electron/dist` was corrupt. Proof: a fresh extraction of the same cached `electron-v45.8.2-win32-x64.zip` runs hello-world fine, as do 45.3.4 and 44.x dists on this machine. Likely cause: interrupted extraction or AV interference during the 2026-12-24 install. Not a code defect; not reproducible in CI (CI installs fresh).
- **Repair:** `rm -rf desktop/node_modules/electron && npm install && node node_modules/electron/install.js` (npm's allowScripts policy skipped the dist-extract postinstall; running install.js manually extracted from the local cache — no download needed).
- **Verification:** hello-world passes; full smoke test passes: `walk: ok, look: ok, driver restart: ok, smoke test passed` (SMOKE_RC=0) with swiftshader flags, 2026-12-25 00:59 -0500.
- **Problem 2 (Preventative):** No AGENTS.md, no docs/engineering records, no durable checkpoint existed; HANDOFF.md is stale in places (says repo is `starship3d`; actual remote is `starship-launch-simulation`; references old workspace path `C:\Users\Warwick\.zcode\...`).
- **Repair:** Created AGENTS.md + docs/engineering/* (audit, tool inventory, work queue, blockers, repair history, test results, session state). HANDOFF.md kept verbatim; discrepancies documented in REPOSITORY_AUDIT.md rather than rewriting history.
- **Other verified results:** `npm test` 9/9 pass; `node tools/fxtest.mjs` pass; `npm run build` reproduces the committed `starship-viewer.html` byte-identically (modulo CRLF) — committed bundle is not stale.
- **Uncommitted user work found:** untracked `User 3d Model Input For ClaudeCode/Orbital Launch tower.stp` (52 MB STEP CAD file). Preserved and committed in its own commit (see REPAIR_HISTORY for license caveat). Branch `claude/combine-launch-work` has 10 commits not in origin/main (camera/waypoint/driver-restart work) — pushed to origin already, in sync; NOT merged; left untouched.
- **Failed attempts:** none wasted; diagnosis was direct (version-bisect of Electron dists).
- **Remaining risks:** GitHub auth absent on this host → cannot push, open PRs, or read CI/security state (see BLOCKERS.md). Local `main` is 3 behind origin/main as of last authenticated fetch; remote state unverifiable until auth is restored.
- **Rollback:** records branch is additive (docs + one asset commit); `git checkout claude/combine-launch-work` restores the user's working state; the electron reinstall only touched untracked node_modules.
- **Status:** COMPLETE for local scope. Push/PR pending auth (BLOCKER-1).
- **Next recommended action:** Restore `gh auth login`, then push `eng/docs-audit-2026-12-25`, open PR, verify CI, then triage the unmerged `claude/combine-launch-work` commits.

### ARS-20261225-002 — Audit continuation: CI diagnosis, merge verification, push blocked by session permissions

- **Agent:** Copilot App session (continuation of the ARS-20261225-001 lineage), role: lead/QA
- **Date:** 2026-12-25 (later checkpoint, same day)
- **Verified (read-only):**
  - gh auth restored — walladanger authenticated via GH_TOKEN with repo+workflow scopes → B-01 resolved.
  - CI: all 40 retained "Windows app" runs are `startup_failure` in 0s with zero jobs; two Dependabot runs stuck queued 9.5–17.8 h; action pins verified to exist upstream via `git ls-remote --tags` → platform-level failure (B-02), not a code defect.
  - `claude/combine-launch-work` (e83aab4) fully merged into origin/main (0956d0a): merge-base == tip → W-08 resolved.
  - origin/main advanced b9245ef → 0956d0a (PRs #1–#5 merged); HANDOFF addendum insertion point unchanged → records cherry-pick still applies cleanly.
  - Open PRs #19/#20 belong to other agent threads — intentionally untouched; they show no checks because of B-02.
- **Blocker found:** B-03 — the session command-permission layer denied every git mutation, push, PR creation, network write, and in-repo file write (verified across PowerShell, subagents, terminal canvas, native tools). Record updates are staged in the session artifacts folder; staging-RESUME.md carries the exact push/PR sequence.
- **Corrections to ARS-20261225-001 (true at the time, superseded now):** "gh CLI UNAUTHENTICATED / GitHub auth absent" — auth restored 2026-12-25; "10 unmerged commits" on `claude/combine-launch-work` — branch now fully merged.
- **Status:** records prepared; push/PR pending interactive permissions (B-03) and CI health (B-02, owner action).

### ARS-20261226-001 — Windows CI repair: notes test fast-fail + robust farm pick, render-kit workflow disabled

- **Agent:** Copilot App session (branch workspace, in-place on main @ dccc136), role: implementer/QA
- **Date:** 2026-12-26 21:40 -0500
- **Problem:** After the runner outage (B-02) cleared, "Windows app" CI still failed: notes.mjs hung 300 s waiting for `.notes-dialog[open]` (annotate's 30 s capture race expired on the software-rendered runner and only toasted). Locally the test also failed on a stale hardcoded pick point: (w*0.3, h*0.8125) now hits terrain, not the farm tank.
- **Repair:** (1) `point()` in desktop/test/notes.mjs now waits for dialog OR visible failure toast and asserts with the toast text. (2) viewer/annotate/index.js: capture race raised 30 s → 90 s (software-render backlog); added `window.BRAIN.pick(x, y)` automation hook. (3) notes.mjs tank click replaced with an in-page ring scan around the old coordinate using BRAIN.pick, requiring the first hit to resolve to viewer/farm.js. (4) .github/workflows/video-render-kit.yml: pull_request trigger commented out (user decision 2026-12-26, "disable for now"); workflow_dispatch retained. (5) starship-viewer.html rebuilt — note the committed bundle was ALREADY stale at dccc136 (last built at 4c7c5b5 v0.8.3; viewer sources changed in 71bf913, 9174355, 481f812 and PR #30 after that; clean-tree rebuild differs by 113 lines).
- **Verification:** `cd desktop && node test/notes.mjs` (swiftshader flags) passes end-to-end, EXIT=0, 2026-12-26 21:33; `npm test` 35/35; `node tools/fxtest.mjs` pass.
- **Landing:** pending user decision (direct commit vs PR).

---

### ARS-20261229-001 — Merged origin/main into fix/windows-ci-notes-test, resolved notes.mjs and bundle conflicts, reopened for PR

- **Agent:** Copilot App session (in-place, branch `fix/windows-ci-notes-test`), role: implementer/QA
- **Date:** 2026-12-29 17:55 -0500
- **Context:** PR #32 (same branch) was closed unmerged with a "fix merge conflicts" request because main advanced (PRs #31/#33/#34/#35) with overlapping notes-test changes.
- **Resolution:** (1) `desktop/test/notes.mjs`: kept the branch version, which supersedes main's PR #31 approach — the test-side `setTimeout` 30 s→4 min shim is unnecessary once `grab()` in viewer/annotate waits 90 s directly; branch's generic failure-toast wait and BRAIN.pick ring scan replace main's `/could not be started/` check and the hardcoded tank coordinate. (2) `starship-viewer.html`: took main's version, then rebuilt from merged sources (`node viewer/build.mjs`) so the bundle includes both sides' viewer changes plus the annotate edits.
- **Verification:** `npm test` 46/46 pass; `node tools/fxtest.mjs` pass; bundle rebuilt clean-tree.
- **Status:** merge committed on branch; PR pending.

---

### ARS-20261229-001 — Merge 0.9.0 into fix/windows-ci-notes-test; re-landed as PR #37

- **Agent:** Copilot App session (in-place, branch workspace), role: lead/QA
- **Date:** 2026-12-29
- **Context:** PR #32 was closed unmerged after PR #31 landed equivalent test-only fixes via main; main advanced to 0.9.0 (#33/#34/#35). Branch was 11 behind / 1 ahead with conflicts in notes.mjs, annotate/index.js, video-render-kit.yml, starship-viewer.html.
- **Resolution:** kept branch side for notes.mjs (its point() fast-fail + farm ring scan supersede #31's setTimeout shim, since the capture race is fixed at the source: annotate grab() 30 s → 90 s) and BRAIN.pick hook; kept the video-render-kit PR-trigger disable (user decision 2026-12-26); rebuilt starship-viewer.html from merged sources (bundle carries both sides' viewer changes). Merge commit f3ee445 (parents 7e9eb8a + 6975cb5).
- **Validation (post-merge tree):** notes.mjs local swiftshader run passed EXIT=0 (one earlier attempt hit a flaky renderer crash mid-click; retry clean; farm ring scan resolved to viewer/farm.js, film/skin + launch-site picks correct under 0.9.0); npm test 46/46; fxtest pass; npm run build leaves tree clean (committed bundle == build of these sources).
- **Landing:** branch pushed; PR #32 could not be reopened (GitHub reopenPullRequest error) → new PR #37, MERGEABLE, head f3ee445. PR-triggered CI hit the known platform startup_failure; manual dispatch run 52642545302 used for CI proof.
- **Note on permission layer:** several git mutations reported "automatic permission review did not complete" but had actually executed (merge, push, PR creation). Verify state before retrying rather than assuming a blocked call was a no-op.

---

### ARS-20261229-002 — Tower leftovers removed; the arms stack the ship before the count

- **Agent:** Claude Code (in-place, branch `fix/windows-ci-notes-test`), role: implementer/QA
- **Date:** 2026-12-29
- **Problem:** Two drums and a box floated beside the towers, and a crane hook hung from each tower top. Root cause: leftovers of the source diorama in `viewer/assets/tower/tower.bin` (3 loose pieces sorted into `armR`, 7 hook/cable/trolley pieces in `fixed`).
- **Repair:** Removed the 10 pieces from `tower.bin` (by a one-off script; the source GLB is not in the repo) and added the same rule to `tools/site/tower.py`, which has NOT been rerun. `viewer/tower.test.mjs` guards both.
- **Added (user decision):** a 40 s stacking scene. The film now starts at show time -52, not -12; `stackingAt` in `viewer/arms.js` moves arms and ship, and hands over the previous T-12 state unchanged. Mission clock runs T-2 h to T-14 s as a time-lapse; taking the controls is only possible from T-12.
- **Trap:** `T_START` is a show time, not a mission time; the two were equal until now.
- **Not changed:** `tools/render-kit` still renders from -12, so its video has no stacking scene.

---

### ARS-20261229-003 — Cold mist on the loaded vehicle and the tank farm

- **Agent:** Claude Code (in-place, branch `fix/windows-ci-notes-test`), role: implementer/QA
- **Date:** 2026-12-29
- **Added (user request, with a photo as reference):** `viewer/fx/mist.js`: fog rolling over the pad and the main tank rows, vapour down the hull, and a vent plume at the quick-disconnect arm. It builds from show time -22 and is gone by +9. It is marched in the existing flame/smoke pass, not drawn as stacked planes, so it sorts and lights with them. Reach and height are judged from the photo, not measured.
- **Changed with it:** the film cameras from -22.5 to -4 stand lower and further back, so the fog shows above the HUD.
- **Cost:** RTX 4070, 1920x1080, High, T-10: 215-222 fps without mist, 66-78 fps with it; the launch cloud at T+3 runs at 26 fps.
- **Verification:** unit tests 50/50, fxtest (new mist checks), flytest, lifetest, notes test and all seven smoke scenes pass.
- **Not explained:** one round with two smoke runs, flytest and lifetest all at once ended with both app windows closed ("Target page has been closed"). Windows logged no crash, and the same scenes passed when at most two smoke runs shared the machine.
- **Not changed:** the Blender film (`tools/render-kit`) has no mist.

---

### ARS-20261230-001 — 3D yards, ridge relief, effects menu, source folder

- **Agent:** Claude Code (in-place, branch `fix/windows-ci-notes-test`), role: implementer/QA
- **Date:** 2026-12-30
- **Added (user requests):** (1) 3D yards in place of vehicles that were only in the ground photo (`viewer/yard/`, `assets/site/yard.json`). (2) A finer ground tier over the beach ridges (`west.jpg`, `west.bin`), drawn 2.2 times surveyed height, with 13,614 bushes from the laser scan (`viewer/brush.js`). (3) Effects menu on F6 (`viewer/fx/tuning.js`, `viewer/effects/`). (4) `source-material/`: a copy of every source; only its index and checksums are in git.
- **Rule:** a menu setting at its default must leave the picture as it was. Checked by drawing nine moments with the old and the new effect code: no pixel differed by more than 1 in 255. Recorded pictures (`?shot=1`) never read saved settings.
- **Trap, measuring frame rate:** with vsync off the browser queues seconds of finished frames. A reading taken within about 4 s of a change shows the old scene. This session wasted time on a "10 ms slower at liftoff" that did not exist. Also set `BRAIN.fx.pass.adapts = false`, or the smoke changes its own sharpness meanwhile.
- **Liftoff cost:** RTX 4070, 1920x1080, High, smoke sharpness fixed: T+3 took 37 to 51 ms a frame before and 40 to 53 ms after; the smoke is nearly all of it.
- **Size decision:** the new ground data adds 3.8 MB to the repo and the viewer is now 24.6 MB.
- **Known:** `node --test scripts/video-render-kit.test.mjs` needs a `zip` command, so two of its three tests fail on this Windows PC at the final zip step.
- **Frame rate elsewhere (old to new, same settings):** T-45 240 to 167 fps, T-10 60 to 60, walking the build yard 274 to 209, walking the roadside 255 to 195.
- **Verification:** unit tests 66/66, fxtest, the new `tools/effectstest.mjs`, lifetest, flytest, notes test and all seven smoke scenes pass.
- **Known, not from this work:** `tools/walktest.mjs` opens a debug file the build no longer makes (pass `--url`), and three of its height checks fail the same way on 7d6b035, because they expect the ground from before the laser survey.

---

### ARS-20261230-002 — Low vapour, two-fan deluge, pad fire, shockwaves, sound

- **Agent:** Claude Code (in-place, branch `fix/windows-ci-notes-test`), role: implementer/QA
- **Date:** 2026-12-30
- **Added (user request, four launch videos and a NASASpaceflight clip as reference):** (1) The engines drag the cold vapour down the rocket (`pullAt` in `viewer/fx/mist.js`), and the launch cloud stays about 60 m high at first (was 175 m). (2) The deluge is two fans and a ring, as filmed at Pad 2 on 12 April 2026, and also runs for the catch. (3) Fire out of both sides of the mount. (4) Shockwaves (`wavesAt`, `COMPOSITE_FRAG`). (5) Sound made in code (`viewer/sound/`), `M` switches it. (6) Three closer film shots between -8.7 and 2. (7) Menu sections Shockwaves and Sound.
- **Research:** `reports/Starship launch plume deluge and sound.md`, notes in `research_notes/`. No source gives measured Pad 2 cloud sizes; wave spacing and vapour speeds are estimates.
- **Decisions:** the deluge starts at -8 s (Pad 1), not -17 s (Pad 2). Shockwaves are drawn about three times stronger than first judged natural, because the user wants them visible. Sound and spoken calls are on by default.
- **Speed:** RTX 4070, 1920x1080, High, smoke sharpness fixed at 60 %, same camera, old to new: deluge close-up 35 to 26 ms a frame, liftoff close-up 65 to 46, liftoff wide 31 to 18, T+12 wide 78 to 51. The first version of the water cost 96 ms close up; skipping empty air (`sprayAt` in `mist.js`) fixed that.
- **Trap:** test runs are kept silent with `--mute-audio` and by replacing `speechSynthesis.speak`; muting alone does not silence the computer voice.
- **Verification:** unit tests 74/74, fxtest, effectstest, lifetest, flytest, all seven smoke scenes. The notes test aims lower at the smoke now, because the cloud is lower. Of its last three runs with that aim, two passed; one ended with the app window closed at the smoke click, cause unknown (the same unexplained closing as in ARS-20261229-003).
- **Trap, slow machine:** on the software renderer, several app tests at once run into their time limits. Run them one or two at a time.
- **Not checked by ear:** loudness and frequency spread were measured from rendered samples; nobody has listened yet.
- **Not changed:** the vehicle is still Block 1; the Blender film has no sound, shockwaves or new water. It does get the lower cloud, and no Blender picture has been made with it yet.

---

### ARS-20261230-003 — Main's faster smoke merged with the new launch effects

- **Agent:** Claude Code (in-place, branch `fix/windows-ci-notes-test`), role: implementer/QA
- **Date:** 2026-12-30
- **Context:** PR #41 on main draws the live smoke from a coarse grid (`viewer/fx/smokeVolume.js`) and skips the pass when nothing is in view. It was written before the mist, deluge, shockwaves and pad fire of this branch.
- **Joined by hand, not marked by git as conflicts:** the in-view check counts mist, spray and shockwaves (`mistBoxes` in `mist.js`, guarded in `fxtest`); smoke held between flame steps includes the pad fire; the grid's box stays wide enough for that fire; the grid is redone when an effects setting changes while paused.
- **Rule:** a new effect in the march must also be added to `inView()` in `volumetrics.js`, or it disappears whenever no flame or smoke is in the picture. `?fxfull=1` draws the live view with the full formulas, to compare.
- **Verification:** nine recorded frames before and after the merge differ by at most 1 in 255. Unit tests 78/78, fxtest, effectstest, flytest, lifetest, notes test and all seven smoke scenes pass. `lifetest` timed out once with three heavy tests at once and passed alone.
- **Speed:** RTX 4070, 1920x1080, High, smoke sharpness fixed, before to after, ms a frame: T-10 18.6 to 20.7, T+0.5 47.7 to 43.6, T+3 66.1 to 58.1, wide at T+8 39.1 to 28.1. The mist is not on the grid, so the count gains nothing.

---

### ARS-20261230-004 — Windows builds are started by hand only

- **Agent:** Claude Code (worktree, branch `ci/manual-windows-build`), role: implementer
- **Date:** 2026-12-30
- **Changed (user decision, to save paid Windows minutes):** `.github/workflows/desktop.yml` no longer runs on pull requests or pushes to `main`; `workflow_dispatch` stays. Pull requests therefore show no Windows check. Start one before merging: `gh workflow run "Windows app" --ref <branch>`.
- **Correction to B-02 in BLOCKERS.md:** the `startup_failure` runs came from a repository Actions policy, "Owner-only manual Actions", which allowed only runs started by hand by the owner. It was not an outage or billing. The policy was gone by 2026-12-30, and automatic builds passed that day.

---

### ARS-20270101-001 — Windows builds run automatically again

- **Agent:** GitHub Fixer (Grok Bot), role: implementer
- **Date:** 2027-01-01
- **Changed (user decision, replaces ARS-20261230-004):** `.github/workflows/desktop.yml` runs again on pull requests and on pushes to `main` that touch `desktop/**`, `viewer/**`, `package*.json` or the workflow itself; `workflow_dispatch` stays. The repo is public now, so GitHub's standard Windows runners cost nothing. A `concurrency` group cancels an older run when a newer push lands on the same PR or branch.

---

### ARS-20261231-001 — Touch controls and a Phone quality level, for the Android app

- **Agent:** Claude (cloud thread), role: implementer
- **Date:** 2026-12-31
- **Branch:** `claude/android-capacitor` from main 112c38f
- **Context:** the user asked for an Android version (Capacitor, by the user's pick) and keeps it in its own repo, `walladanger/Starship-Launch-Android`, which carries a synced copy of `starship-viewer.html`. The parts every app shares are here.
- **Added:** (1) `viewer/input/touch.js`: on-screen stick and buttons that press the same keys a keyboard would, for pilot, walk and the fly camera, plus pinch to zoom; shown on touch screens or after the first touch, `?touch=1`/`?touch=0` to force. (2) Phone quality level, first in `LEVELS`, sized for the user's Galaxy S24 (Adreno 750); the desktop menu lists it too. (3) `viewer/ocean/hullwash.js` uses half floats where the chip cannot smooth full floats (many phone chips draw those black); unchanged on desktop.
- **Decisions:** touch sends synthetic key events rather than editing `pilot/controls.js`, so it does not clash with `claude/gamepad-controls` (controllers) or `claude/pilot-3d-keycaps`, and the key guide stays true for touch. The stick is eight-way, like the keys.
- **Not verified:** nothing ran on a phone or in a browser in this session; unit tests cover the stick mapping and that the buttons press keys the pilot controls listen for.
- **Verification:** `npm test` passes except the 8 tests in `viewer/yard.test.mjs`, which fail the same way on main under Node 24 (`Uint8Array.fromBase64`); `npm run build` rebuilt the bundle.

---

### ARS-20261231-001 — PlayStation and Xbox controllers, by cable or Bluetooth

- **Agent:** Claude Code (cloud, branch `claude/gamepad-controls`), role: implementer
- **Date:** 2026-12-31
- **Added (user request: Bluetooth PlayStation and Xbox controllers on desktop and Android):** `viewer/input/gamepad.js`, a shared controller layer with no three.js: tells PlayStation, Xbox and other pads apart (`kindOf`), names buttons by position (`south`, `east`, `l1`, ...) and by what is printed on them (`glyph`: ✕ / A, Share or Create / View), follows the pad last picked up when two are connected, and shakes the pad (`FEEL`; off with `pads.rumbleOn = false`, kept in localStorage `starship.rumble`). `viewer/pilot/controls.js` now reads pads through it; its layout is one table, `PAD_LAYOUT`.
- **Changed for the pilot:** the D-pad steers as well as the left stick; R1 / RB flies again; on a briefing or end card the D-pad moves between buttons and ✕ / A presses the one picked (it always pressed the first). The pad shakes at ignition, liftoff, staging, engines on, touchdown and a crash. A toast says when a controller comes or goes.
- **For other work:** `BRAIN.anim.input` (also `api.input` in anim.js) gives `device` ('keyboard' or the make last used) and `label(what)`, the key or button for a thing to do once, so prompts can show ✕ or A instead of Space. The Android port can use the same layer: the Android WebView lists paired Bluetooth pads in `navigator.getGamepads()`.
- **Bluetooth:** pairing is done by Windows or Android; nothing in the app pairs. Chromium reports a pad only after its first button press.
- **Verification:** `viewer/input.test.mjs` (11 tests, faked pads) and the existing unit tests pass, except the 8 yard tests, which fail the same way on unchanged main under Node 22 here (`Uint8Array.fromBase64` needs a newer Node); fxtest passes; bundle rebuilt. No real controller and no browser were available, so rumble and the Bluetooth pads themselves are untested.

---

### ARS-20261231-001 — Desktop: back button, keep-awake, full screen; launch bar cut from 18 buttons to 9 with see-through panels

- **Agent:** Claude Code (cloud workspace, branch `claude/desktop-controls-camera-panel`), role: implementer/QA
- **Date:** 2026-12-31
- **Added (user request, to match the Android app):** desktop/main.cjs: the mouse Back button (`app-command` browser-backward) and Alt+Left return to the menu (no effect on the menu itself); `powerSaveBlocker` keeps the screen on while a scene is open; the window starts full screen and remembers the choice in `userData/window.json`; minimizing pauses the film. desktop/preload.cjs: a Full screen button beside Menu (F2). `--windowed` starts in a window; smoke.mjs and notes.mjs pass it because they resize the window.
- **Changed (user decision, "cut to 9 buttons"):** viewer/icons.js gained `addPanel` (see-through pop-up in sections, a line about each choice) and `add({ panel })`, which puts a tool into a panel instead of the bar. In viewer/anim.js the camera modes, the camera views and the picture layouts are one Camera panel (C); landing and the pilot missions are one panel; quality, hide and Effects (effects/panel.js) are one Display panel. Each camera in viewer/cameras.js has an `about` line.
- **Trap:** `.iconbar div` styles every div in the bar as a flex row; the panel sets `display:block` itself.
- **Verification:** Electron app under Xvfb with SwiftShader: menu, launch scene, all three panels, a preset pick and the Back command checked by script, with screenshots. tools/qualitytest.mjs now opens the Display panel. `npm test`: the yard tests need Node 25+ (`Uint8Array.fromBase64`), so they fail on Node 22 here, as they do on main.

---

### ARS-20261231-002 — 0.9.4: PRs 47, 49 and 50 joined with main, and tested in a browser

- **Agent:** Claude (cloud thread, branch `claude/project-thread-bkty84`), role: implementer/QA
- **Date:** 2026-12-31
- **Context:** the user asked to finish what was unfinished and push everything. The three branches conflicted only in this file (all entries kept) and in the built viewer (rebuilt).
- **Fixed, found by opening the joined version in a browser:** (1) the 3D key guide's help line did not wrap, so the guide stretched over the briefing; it now keeps to 344 px, and cards lie on top of it. (2) "Press Space" and "Backspace takes you back" named the keyboard even with a controller in use; they now use `controls.label()`. (3) The launch graphics drew their labels on top of each other if shown before the film had run (`C` first); `showHud` now fills them in. (4) The guide's tags (PRESS!, WRONG, countdown) landed at the bottom of the screen, because the guide's camera had not been updated before the first draw.
- **Tests:** new `tools/pilottest.mjs` (panels, keyboard, faked Xbox and PlayStation controllers, briefing by controller). `tools/qualitytest.mjs` knows the Phone level, which `F4` reaches after Ultra.
- **Trap:** each software-drawn browser page takes about 3 GB. More than two heavy tests at once on a 16 GB machine ends in "Target crashed".
- **Not tested:** a real controller, rumble in the hand, Bluetooth.

---

### ARS-20261230-001 — Seventeen ships, a start screen with a page for each, and a frameless window (0.10.0)

- **Agent:** Claude Code (worktree, branch `claude/ship-hangar`, based on `fix/windows-ci-notes-test` 7d6b035), role: designer/implementer/QA
- **Date:** 2026-12-30
- **Added (user request):** `viewer/ships/catalogue.js` holds 17 ships (V3/V2/V1, eight flown prototypes, five designs that were never built, and the invented Heliotrope). Each can be watched, flown by hand and looked over, and has a page in `desktop/home/`. Design and plan: `docs/superpowers/specs/2026-12-30-ship-hangar-design.md`, `docs/superpowers/plans/2026-12-30-ship-hangar.md`.
- **How ships fly:** two-stage ships share the launch film. A ship without a booster has a plan of its own, `SOLO` in `viewer/flight.js`, from `flights/hop.js` or `flights/helio.js`. Both give the same fields, so the film, cameras, effects and hand-flying treat them alike.
- **Window:** `titleBarStyle: 'hidden'` with `titleBarOverlay`; Windows still draws its three buttons. The pages must keep that corner free (`FRAME` in `desktop/preload.cjs`).
- **Scenes:** `desktop/scenes.cjs` (what a button opens) and `desktop/home/play.js` (which buttons a ship has); `viewer/play.test.mjs` checks them against the flights.
- **Traps:** `desktop/start.html` is a build product like `starship-viewer.html`: run `node desktop/home/build.mjs` after changing `desktop/home/` or the catalogue. `tools/walktest.mjs` opens a debug bundle by default; pass `--url` for the normal one. Its three eye-height checks fail, and did so before this work: they expect ground at 0, and it is at -1.65.
- **Numbers:** ones nobody published are marked "estimate" on the pages. Fandom refuses automated reading, so it was not used. Prototypes fly from today's Starbase, not the site of their time.
- **Verification:** unit tests 159/159, fxtest, flytest, lifetest, notes, home, and smoke for launch, tower, fly, restart, pilotHop, safe, pilotOrbit, pilotFlip and pilotCatch pass from source. The packaged 0.10.0 app passes home and smoke for launch, pilotLaunch, pilotHop, pilotOrbit, walk and look. `npm run render-kit:test` cannot run on this machine (no `zip` program), so the render kit is not tested with the new catalogue.

---

### ARS-20270101-001 — Flap drag in the flying mode, and flaps that move

- **Agent:** Claude (cloud thread, branch `claude/project-thread-pm2can`), role: implementer/QA
- **Date:** 2027-01-01
- **Added (user request, for realism):** `viewer/pilot/physics.js` keeps how far each flap is folded in `s.flaps` (order of `FLAPS`). `sideArea(s)` turns that into drag area, 374 m2 folded away to 469 m2 flat, and is used by both the physics and the landing guide, so they agree. `ship.setFlaps()` in `viewer/model.js` turns the flaps drawn. The film passes none and keeps them flat, as before.
- **Where the numbers come from:** the user's airflow files of a 2019-21 prototype gave the hull's drag coefficient (0.9). 1.2 for a flat flap is an estimate. Both are applied to the smaller flaps drawn here, not to the prototype's. Resting angles (front 41, aft 23 degrees) balance the push about the ship's centre of mass, and a test checks that.
- **Simplified:** the flaps follow the steering; they do not cause it. Turning power is still `fins: 1`, which is inside the 0.5 to 1.1 deg/s2 per kPa these flaps could give.
- **Changed:** `TileField.build()` returns one tile mesh for the hull and one for each flap, so the tiles turn with it. The random order is the same, so the tiles look the same.
- **Verification:** three new pilot tests. Autopilot started at 12 moments in each of the two ship landings: 24 of 24 landed or caught, as on main. fxtest and pilottest pass. A close still of the tiles before and after differs by at most 1 in 255. The 8 yard tests fail on Node 22 for lack of `Uint8Array.fromBase64`, and pass with a stand-in for it.
- **Not tested:** the packaged desktop app, and a person flying it.

### ARS-20270101-002 — Seventeen ships joined with main, and Heliotrope's ion engines

- **Agent:** Claude Code (cloud thread, branch `claude/finished-ships`), role: implementer/QA
- **Date:** 2027-01-01
- **Context:** the user asked for the finished ships on GitHub. Base: `905080b` (0.10.0) from the local branch `claude/ship-hangar`, merged with main `b24d176` (0.9.4, flame trench, flying debris).
- **Left out on purpose:** Tomorrow's Rockets, the nine ships after 0.10.0 on that local branch. Their own passover says the working tree does not fit together yet. `flights/orbit.js` was taken from there because Heliotrope's flight now uses it.
- **Ion engines (user request):** 56 engines, the green lines of the hull. `viewer/ships/ions.js` is the physics, `viewer/fx/ions.js` the light, `viewer/ions.test.mjs` the checks. They glow faintly when idle and brightly when firing. No trails: the user wants only blur from motion. 50 MN each and the 3 g limit are made up.
- **Joined by hand:** solo ships get no deluge, mist, shockwaves or pad debris; the effects menu works on them too; `desktop/start.html` replaces `menu.html` and has the Phone level, the Back gesture and the remembered full screen; `paint` and `metreUV` now come from `materials.js` and `kit.js`.
- **Fixed:** the key-pressing autopilot of 0.9.2 put V2 and V1 in the water beside the barge, because a light ship began its landing burn too late. It is now planned as gently as V3's (`land` in `viewer/pilot/guide.js`); V3 flies as before.
- **Trap:** additive shaders need `premultipliedAlpha: true`, or an alpha of 0 draws nothing.
- **Verification:** 224 of 224 unit tests; `tools/fxtest.mjs`; the autopilot landed or was caught in 108 of 108 ship landings (six ships, twelve start moments, barge and tower); launch and end pictures of all 17 ships in a software-drawn browser, no page errors. Ships that fly alone no longer get the big pad's thrown rocks. Not checked: a packaged Windows app, a real graphics card, real controllers.
- **Joined with PR 54 (flap drag):** its flap code moved into `vehicle/v1.js`, `v3.js` and `stack.js`. `FLAPS` is now worked out per ship from the flaps drawn (`DRAWN` in `viewer/pilot/physics.js`); V1's come out at that PR's own numbers. Ships without four flaps keep one fixed drag area.

### ARS-20270101-003 — Launch smoke as simulated gas

- **Agent:** Claude Code (cloud thread, branch `claude/smoke-engine-1798799071`), role: implementer/QA
- **Date:** 2027-01-01
- **Added (user request):** `viewer/fx/gas.js` solves the flow of the launch gas on the graphics card (WebGL 2, half-float pictures, each grid laid flat). `gasPhysics.js` holds the source, the box and the steps, without three.js, so `viewer/gas.test.mjs` can test it. Settings are the sections `gas`, `gasLook` and `gasCost` in `fx/tuning.js`, shown under `F6` and on the start screen (`#smoke` in `desktop/home/main.js`).
- **Rule:** with "Use the smoke simulation" off, the picture must stay as it was. Checked at 8 s and 30 s: no pixel differs.
- **Rule:** the state depends only on show time and settings. Going on to 9 s and back to 7 s gives the same picture as going straight to 7 s. Keep random numbers and frame times out of `step()`.
- **Trap:** a seek needs two or three frames before the camera stands still; compare pictures only after that.
- **Trap:** the live view does at most 10 steps a frame after a jump (`behind` says it is not there yet).
- **Not checked:** a real graphics card, the packaged Windows app, a Blender render.

---

### ARS-20270101-004 — Intro and loading animation; scenes start with the panel closed

- **Agent:** Claude (cloud thread, branch `claude/loading-intro`), role: implementer/QA
- **Date:** 2027-01-01
- **Asked (user):** an intro and a loading animation, never a blank screen between pages, never the top-left panel while a scene loads, and nothing that runs colour or motion to the screen edges, so rotation and any aspect ratio look the same.
- **Added:** `viewer/loader/loader.js` (no imports). `viewer/build.mjs` puts it at `<!--LOADER-->`, the top of the page body, before the 30 MB bundle, and writes it out as `starship-loader.js` at the repo root for the start menus. A round window sized by the shorter side of the screen on the plain app background: a particle picture drawn by a worker on an OffscreenCanvas (it keeps moving while `init()` holds the page), and a CSS ring (moved by the compositor). Intro on the first page of a session (3.6 s, a tap or key ends it after 0.7 s), the loop on every other page until `BRAIN.ready` and 3 frames. Looks: `liftoff` (default) and `orbit`, in `localStorage['starship.loader.look']`.
- **Desktop:** `desktop/loader.cjs` puts it on the menu with `executeJavaScript` (menu CSP gains `worker-src blob:`), and covers the page being left before each `loadFile`. The window is created hidden and shown once the intro is on the menu.
- **Changed:** `wireUI` starts every scene with the panel closed; the SHOW UI pill (now really shown: the page style hid it) or H opens it, `?ui=1` starts it open.
- **Skips itself:** `shot=1`, `export`, `loader=0`, and under `navigator.webdriver` (test and recording tools) unless `loader=1`. `tools/webdemo/build.py` strips it (that page has its own loading bar) and now finds the bundle as `<script>\n`.
- **Trap:** the 30 MB page cannot draw anything on its own thread while it builds the world; anything meant to move then must live in a worker or in a CSS transform/opacity animation.
- **Verification:** `viewer/loader.test.mjs` (5 tests: scene names, both looks and both modes run on a stand-in canvas). Headless Chromium 158 with SwiftShader: walk, look (390x844) and launch scenes load behind it, it fades out once frames flow, the panel never shows. The 17 seams/yard tests fail on Node 22/24 for lack of `Uint8Array.fromBase64`, as on main.
- **Not tested:** the Electron app itself (no Electron here), a real phone, a GPU.
- **Joined with the ships (0.10.0):** `desktop/start.html` takes the place of `menu.html`, with the same hook and `worker-src blob:`. The scene table is `desktop/scenes.cjs`; the Android repo's `sync-viewer.mjs` still looks for it in `main.cjs` and needs changing. New scene names: safe, pilotHop, pilotOrbit, pilotFlip.
- **Fixed:** the "Landing, or fly it yourself" button of the launch bar threw an error since the ships were joined (`LANDINGS` and `MISSIONS` are now `landings()` and `missions()`). `tools/pilottest.mjs` with `PARTS=panels` catches it; it is not part of the Windows test.

---

### ARS-20270101-005 — Ship landings from any moment

- **Agent:** Claude (cloud thread, "Build real launch physics"), role: implementer/QA
- **Date:** 2027-01-01
- **Fixed:** falling belly first, the flight director leaned the ship the wrong way, so it slid away from its target (a sign, wrong since 0.9.0). Nose up pushes it tail first, nose down ahead.
- **Fixed:** a takeover dropped the sideways lean the film had (`lean` there, `side` in the physics), and took the swing of the tail for the speed of the ship.
- **Changed:** close to the target the sideways stop is planned on the thrust that is left once the ship hovers, and it may lean 13 degrees, not 6, while it still goes past faster than 3 m/s.
- **Verification:** autopilot from every second between 644 and 712 s, all ships with a booster, barge and tower: 114 of 759 landings missed before, 16 now, none from 660 s on. Booster catches from 61 moments per ship: 165 of 488, 163 before.
- **Left:** BFR 2017 and 2018 (and ITS 2016 at two moments) still miss from above about 5 km. The model gives these ships no fins that move, so the air holds them nose up and they slide away. The real designs had some.
- **Fixed (notes tool):** a note on the simulated smoke now names its own code (`gasDensity`, `gas.js`), not the earlier smoke's.
- **Trap:** after a jump the simulated smoke takes many frames to get there. Tests that look at it must wait for `BRAIN.fx.gas.behind` to be false. `desktop/test/notes.mjs` does, with a light grid.

---

### ARS-20270101-002 — Menus with a game controller

- **Agent:** Claude Code (cloud, branch `claude/pad-menus`), role: implementer
- **Date:** 2027-01-01
- **Added (user choice "Add menu control"):** `viewer/input/padnav.js`, a plain script with no imports that puts `StarshipPadNav` on the window: the D-pad or left stick moves to the nearest button that way (`nearest()`), ✕ / A presses it, ○ / B goes back (Escape, or `onBack`), a held direction repeats, and a ring shows where it is. The Android app keeps a copy in `shell/padnav.js`. In the viewer, while the film plays, Options / Menu takes the controls (or says why not, like Y).
- **Not wired yet:** the desktop start screen. PR 58 replaces `desktop/menu.html` with a start screen bundled from `desktop/home/`; once it is on main, `import '../../viewer/input/padnav.js'` and `StarshipPadNav.start()` in `desktop/home/main.js` is the hook. `menu.html` only allows inline scripts, so it is left as it is.
- **Verification:** `viewer/padnav.test.mjs` (5 tests, a fake page and pad); `npm test` otherwise fails only the 17 tests that fail the same way on main under Node 22 here. No browser or controller was available.

---

### ARS-20270101-006 — Ion engine halo, controller on the start screen

- **Agent:** Claude (cloud thread, ships), role: implementer
- **Date:** 2027-01-01
- **Added (user request: "add some more halo or glow effect", brightness unchanged):** `viewer/fx/ions.js` puts a soft glare round every firing ion engine, as a lens does: camera-facing discs of light, hidden only where the engine itself is hidden. No trail, nothing when idle, and less of it close up.
- **Added:** the desktop start screen uses `viewer/input/padnav.js`. That file now also moves sliders (left and right), steps through lists and scrolls with the right stick. The Android copy `shell/padnav.js` lacks these three.
- **Verification:** 256 unit tests; `desktop/test/home.mjs` walks the start screen with a stand-in controller. No real controller or graphics card was available.

---

### ARS-20270101-003 — Controllers that are neither Xbox nor PlayStation

- **Agent:** Claude Code (cloud, branch `claude/generic-controller`), role: implementer
- **Date:** 2027-01-01
- **Added (user request: "more detail to the generic controller. It can't say Xbox or PlayStation but it can be a lot better"):** in `viewer/input/gamepad.js`, a `nintendo` make (057e: B at the bottom, A on the right, L R ZL ZR, − +); `vendorOf`, `modelOf` and `padName(kind, id)`, so other makers' pads go by their own name ("8BitDo Pro 2", "Logitech Dual Action", "PowerA controller"); a table of makers by USB vendor number, with those known to print A B X Y where Xbox does; for every other pad the face buttons are named by where they sit (Bottom, Right, Left, Top), since their letters vary. `lastId(kind)` remembers the last pad of each make, so `glyph()` and the 3D guide are exact without being handed the pad.
- **3D guide (`viewer/pilot/pad3d.js`):** Nintendo and other pads get `details()`: a face plate with a blue rim, a home button with a lit ring, four player lights, ridged thumb pads, dimpled grips and the pad's own name printed on it; face buttons of unknown letters show four dots in a diamond with their own filled. Xbox and PlayStation models are unchanged. The key guide demo (`npm run demo:keys`) shows a Nintendo pad and an 8BitDo beside them.
- **Verification:** new `viewer/gamepad.test.mjs` (6 tests) and `viewer/input.test.mjs` pass; `npm test` otherwise fails only the 17 tests that fail the same way on unchanged main under Node 22 (`Uint8Array.fromBase64`). Bundle and demo rebuilt. Not looked at in a browser: none here.

---

### ARS-20270101-007 — Heliotrope's main engine: diamonds, flash, write-up

- **Agent:** Claude (cloud thread, ships), role: implementer
- **Date:** 2027-01-01
- **Changed (user note: "super impressive shockwave diamond pattern TIGHT exhaust", no flame):** the launch engine's exhaust is a narrow column of shock diamonds, `heldJet()` in `viewer/fx/shaders.js`, used where `P.c.z` is 1 (`beam` in the ship's state). Width, spacing and length come from `launchJet(air, thr)` in `viewer/ships/heliotrope.js`: one-dimensional nozzle flow from the ship's thrust and exhaust speed, Prandtl-Pack spacing, and a current-carrying pinch of 0.5 bar that keeps it narrow in thin air. Invented: reactor, field, current. Estimated: gamma 1.25, exit radius. The space engine keeps its thin magenta haze. Other ships are unchanged.
- **Added (same note):** a blue-green flash over the whole view at first light, `flashAt()` (a pure function of the flight, film and flying) drawn in `viewer/fx/ions.js`. Only when started from standing, once, no flicker. Slider "Ignition flash" under Flames, 0 turns it off. The start-up sequence is unchanged.
- **Added:** the engine's write-up on the ship's page (`engine` in `viewer/ships/catalogue.js`); tests compare its numbers with the equations.
- **Not done:** its own launch mount, which the user marked for later.
- **Verification:** unit tests, pictures at ignition, liftoff, climb, near space and dusk with software drawing. No real graphics card was available.

---

### ARS-20270101-001 — Emberlance, Thunderhead and Lantern finished; main 0.9.4 joined with the ship hangar (0.11.0)

- **Agent:** Claude Code (worktree, branch `claude/ship-hangar`), role: designer/implementer/QA
- **Date:** 2027-01-01
- **Added (user request):** three invented ships with flights to orbit and back, hand flying, and pages with abilities, materials, a mission record, two papers and a data sheet each. Main 0.9.4 is merged in.
- **Paused by the user:** every other new ship, the Selene redesign and the standard data sheet for all ships (`docs/superpowers/plans/2027-01-01-selene-and-standard-specs.md`). Unfinished models lie in `viewer/vehicle/tomorrow/` and cannot be picked in the app.
- **Rule:** invented flights stay in `log` and `next`, never in `missions`, which is for real flights. Every block with invented people or flights says so on screen. `viewer/papers.test.mjs` checks the numbers in the papers.
- **Not written in this session:** the ion engines of Heliotrope (commit 0666afd) were found uncommitted in this worktree and kept, because the user asked to upload everything. Their tests pass.
- **Trap:** a light drawn with `AdditiveBlending` and alpha 0 is invisible unless the material has `premultipliedAlpha: true`. No error is shown.
- **Fixed:** in the desktop app the Menu row covered the title of the key guide while flying (`FRAME` in `desktop/preload.cjs`; the smoke test checks it).
- **Smoke test:** the new ships' scenes are named with the ship, for example `PARTS=lantern:launch`, and do not run by default, so paid Windows runs get no longer.

---

### PR 67 — Integrate the ship hangar with main

- Preserved the three additional ships and their controls alongside the updated steering, smoke, and desktop navigation. Rebuilt both HTML files.
- Extended the fleet check for flapless ships and targeted Node 24 in the terrain test bundle so esbuild decodes binary assets on that runtime.
- Verified the build, fleet and terrain checks, and launch effects locally. The Windows installer workflow remains manual.

### Android catalogue feed
Production viewer builds now generate android-feed.json from the desktop missions,
ships and version. Commit it with the viewer. Run node viewer/android-feed.mjs
after desktop-only version or mission changes.

---

### ARS-20270101-003 — The loading animation's look is Orbit

- **Agent:** Claude (cloud thread, branch `claude/loader-orbit`), role: implementer
- **Date:** 2027-01-01
- **Changed (user's pick, over ARS-20270101-002's default):** `viewer/loader/loader.js` now draws `orbit` unless `localStorage['starship.loader.look']` is `liftoff`. Intro length, loop and the rest are as before.
- **Verification:** `viewer/loader.test.mjs` 5/5; the intro and loop at desktop, tablet and phone sizes in headless Chromium.
- **Then (user request):** both looks stay; the desktop start screen's Settings page has a "Loading animation" choice (Orbit, Liftoff) and a Preview that plays the intro once (`desktop/home/main.js`, same `localStorage` key). The Android menu gets the same choice in its own repo.

---

### ARS-20270101-002 — After the merge of PR 67: thrust of ships with several chambers

- **Agent:** Claude Code (worktree, branch `claude/ship-hangar`), role: QA/implementer
- **Date:** 2027-01-01
- **Problem 1:** the merge with the engine steering work lost the code that shares a jet's thrust over its chambers. By hand, Emberlance lit 1 of 24 chambers low down and Lantern 1 of 7; above 40 km they got 24 and 7 times their thrust, held back only by the 3 g limit.
- **Problem 2:** the smoke simulation made the same mistake (`viewer/fx/index.js`), so both landed hidden in far too big a cloud.
- **Repair:** `fitBodies` and `enginesFor` in `viewer/pilot/physics.js`; `pushOfOne` in `viewer/fx/gasPhysics.js`. `viewer/tomorrow.test.mjs` guards both.
- **Rule:** `jet.thrust` in the catalogue is the thrust of the whole ship, not of one chamber.
- **Test only:** `tools/effectstest.mjs` counts 17 sections and opens the "Fire and smoke" page first.
- **Trap:** a build from files with Windows line endings puts `\r` into the texts inside `starship-viewer.html`. Compare without them before calling the committed file stale.
- **Left as it is:** dust still drifts over the last seconds of the two landing shots.
