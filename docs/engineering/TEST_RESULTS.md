# TEST_RESULTS — starship-launch-simulation

All runs 2026-12-25, host DESKTOP-TTH7BLV, local working tree.

| Suite | Command | Result |
|---|---|---|
| Viewer unit/timeline tests | `npm test` | **PASS 9/9** (mission clock, event ordering, arc positions, stage names, film-event agreement, stack cohesion, cutback flag, climb stall, separation) |
| Launch-FX physics | `node tools/fxtest.mjs` | **PASS** (plume expansion monotonic with altitude; propellant curves; throttle/cloud/gimbal states) |
| Build reproducibility | `npm run build` + compare to committed bundle | **PASS** — identical modulo CRLF; committed `starship-viewer.html` is current |
| Desktop smoke (Electron source mode, swiftshader) | `cd desktop && node test/smoke.mjs` | **PASS** after R-01 repair: `walk: ok, look: ok, driver restart: ok, smoke test passed`, exit 0. Failed before repair (segfault) — REPAIR_HISTORY R-01 |
| Walk-mode CDP harness | `node tools/walktest.mjs` | NOT RUN this session (requires headless Chrome; Electron smoke covers the walk scene) |
| CI (GitHub Actions) | `gh run list` / `gh run view` (read-only) | **FAIL (platform)** — every retained run `startup_failure` in 0s with zero jobs (B-02); not a code defect. Workflow statically reviewed: correct pins, least privilege, timeout, loud artifact failures. |

Honesty note: every PASS above came from an actual run whose output was captured this session. Nothing inferred.

Update 2026-12-25 (later checkpoint): no test suites were re-run in the continuation session — its command layer denied node/python (B-03). The CI row above reflects read-only `gh run` verification performed in that session. All PASS rows above remain from the original audit session's actual runs.
