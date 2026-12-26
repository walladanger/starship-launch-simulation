# REPOSITORY_AUDIT — starship-launch-simulation

Audited: 2026-12-25 00:45–01:05 -0500 · Agent: Unsloth Studio lead session

## Baseline

| Item | State |
|---|---|
| Remote | https://github.com/walladanger/starship-launch-simulation.git (HTTPS, PRIVATE) |
| Checked-out branch | `claude/combine-launch-work` @ e83aab4, in sync with origin |
| origin/main | b9245ef (Merge PR #4); local `main` df6e19a is 3 behind (stale ref, no auth to refresh) |
| Unmerged work | `claude/combine-launch-work` has 10 commits not in origin/main (camera drag fix, shake easing, waypoint movement, driver-restart reload, smoke-window tweak). Already pushed to origin. Open-PR status UNVERIFIABLE without auth. |
| Other remote branches | claude/project-thread-{40gb9e,bhvwq4,gisxpu,ipxg9c} (all appear merged via PRs #1–#4) |
| Uncommitted work | untracked `User 3d Model Input For ClaudeCode/Orbital Launch tower.stp` (52 MB) — preserved, committed on records branch |
| Tracked files | 120; node_modules correctly ignored |
| CI | single workflow `.github/workflows/desktop.yml` (PR + manual): build viewer → build installer → install → drive every scene via smoke.mjs → upload artifact. Action pins v7 verified to exist upstream. Sane permissions (contents: read), timeout, least privilege. Recent CI run results UNVERIFIABLE without auth. |
| Tests present | viewer/timeline.test.mjs (9 cases), tools/fxtest.mjs, tools/walktest.mjs, desktop/test/smoke.mjs |
| Docs | README.md (current), HANDOFF.md (rich but partially stale — see below) |

## HANDOFF.md staleness (documented, not rewritten — history preserved)

1. Says repo is `walladanger/starship3d`; actual remote is `walladanger/starship-launch-simulation` (renamed).
2. Workspace path `C:\Users\Warwick\.zcode\workspace\default\starship3d\` no longer matches this clone (`D:\GitHub\starship-launch-simulation`).
3. Unity migration thread: install still pending UAC per HANDOFF (2026-10-31); status unknown now.

## Findings

| ID | Severity | Finding | Status |
|---|---|---|---|
| F-01 | Blocking | Installed Electron dist corrupt on this host → desktop app cannot start (segfault c0000005) | REPAIRED (reinstall from cache; smoke test passes) |
| F-02 | Blocking (external) | No GitHub credentials on host → cannot push/PR/read CI or security alerts | BLOCKED — escalated (BLOCKERS.md B-01) |
| F-03 | Preventative | No AGENTS.md / engineering records | FIXED (this branch) |
| F-04 | Informational | 52 MB STEP CAD file untracked; license status unknown (README notes tower source licence unknown) | Committed separately for easy revert; consider LFS or removal decision |
| F-05 | Informational | Local main stale (3 behind); remote truth unverifiable until F-02 resolved | Deferred |

## Architecture notes (verified by inspection)

- Entry points: `starship-viewer.html` (built artifact, runs from file://), `viewer/build.mjs` (bundler), `desktop/main.cjs` (Electron shell; scenes launch/walk/look; single-instance lock; F2 menu, F3 FPS, F11 fullscreen, F12 devtools).
- Build verified reproducible: rebuild output identical to committed bundle modulo CRLF → committed artifact is current.
- Security posture (static review): Electron runs with nodeIntegration off, contextIsolation on, sandbox on, window-open denied, navigation restricted; no credentials found in repo (token scan clean); no server component. Desktop installer unsigned (SmartScreen will warn) — acceptable for private use; noted as owner decision.

## Update 2026-12-25 (later checkpoint — supersedes stale rows of the baseline table above)

- origin/main advanced b9245ef → 0956d0a (PRs #1–#5 merged). The baseline table above reflects the audit-time state.
- `claude/combine-launch-work` is fully merged into origin/main (merge-base == tip e83aab4, verified 2026-12-25) → the "Unmerged work" row and finding F-05 are obsolete.
- F-02 (auth) resolved: gh CLI authenticated 2026-12-25 (GH_TOKEN, repo+workflow scopes). Superseded by B-03 (session command-permission layer denies push/PR) and B-02 (every CI run `startup_failure` — platform-level; see BLOCKERS.md).
- Open PRs #19/#20 exist from other agent threads (plume/flame work); intentionally untouched by this effort.
