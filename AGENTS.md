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
