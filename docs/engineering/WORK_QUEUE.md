# WORK_QUEUE — starship-launch-simulation

[x] = done & verified; [ ] = open; [~] = blocked externally.

- [x] W-01 Audit working tree; identify uncommitted/untracked work (findings F-01..F-05)
- [x] W-02 Repair desktop Electron runtime (F-01) + verify with full smoke test
- [x] W-03 Verify npm test (9/9), fxtest, build reproducibility
- [x] W-04 Create AGENTS.md + docs/engineering records on `eng/docs-audit-2026-12-25`
- [x] W-05 Preserve & commit untracked user asset (52 MB STEP) in isolated commit
- [~] W-06 Push branch + open PR — B-01 (auth) resolved 2026-12-25; now blocked by B-03 (session command-permission layer denies push/PR). Prepared: staging-RESUME.md sequence + staged record updates.
- [x] W-07 Verify remote CI status / open PRs — DONE read-only 2026-12-25: all 40 retained "Windows app" runs are `startup_failure` (0s, zero jobs) → B-02; two Dependabot runs stuck queued; open PRs #19/#20 have no checks. Not a code defect.
- [x] W-08 Triage unmerged `claude/combine-launch-work` — RESOLVED: branch fully merged into origin/main (merge-base == tip e83aab4, verified 2026-12-25). Nothing to merge.
- [ ] W-09 STEP-file storage policy (keep in git vs LFS vs remove) — owner preference; kept only in local commit 9e5508c, deliberately excluded from the pushed branch.
- [x] W-10 HANDOFF.md dated addendum — included in e5857b3; one bullet updated by the staged UPDATES (auth now present; B-02/B-03 noted).
- [ ] W-11 Unsigned-installer / SmartScreen decision (owner; cost implications if signing)
- [ ] W-12 Optional CI improvement: add fast `npm test` + `node tools/fxtest.mjs` gate to desktop.yml (or sibling workflow) with concurrency group — deferred until B-02 is fixed (no CI signal to verify against).