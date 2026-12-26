# TOOL_INVENTORY — starship-launch-simulation

Verified 2026-12-25 -0500 on DESKTOP-TTH7BLV. "Verified" = actually exercised this session, not merely present.

| Tool | Version | Status | Verified use |
|---|---|---|---|
| git | 2.55.0.windows.5 | working | status/branch/checkout/restore/commit |
| gh CLI | 2.105.0 | authenticated (2026-12-25, via GH_TOKEN; repo+workflow scopes) | `gh auth status` OK; `gh run list/view`, `gh pr list/view` reads verified |
| Git Credential Manager | (system) | no stored github.com credential | `git credential fill` prompts; interactivity disabled → fail |
| node / npm | v26.10.0 / 11.19.x | working | npm test, npm run build, fxtest, smoke test |
| Electron (repo) | 45.8.2 | WAS corrupt → repaired from cache (R-01) | hello-world + full smoke pass |
| Playwright-core (desktop) | ^1.66.1 | working (drives smoke test) | smoke.mjs passed |
| GitHub API (anonymous) | — | reachable | action tag existence verified; private repo endpoints 404 |
| GitHub MCP / GitKraken tools | — | present in agent env; account auth for walladanger writes UNVERIFIED | not used for writes (no auth) |
| Local inference GPUs | 2×RTX 3090 + RTX 4070 | busy (~22/22/10 GB used) | noted; not assigned work this session |
| Blender (portable) | per HANDOFF, C:\Users\Warwick\tools\blender-install\ | not re-verified this session | n/a |
| Headless Chrome (CDP) | per HANDOFF | not re-verified this session | n/a |

## Missing capability (updated 2026-12-25, later checkpoint)

- GitHub read access: restored (authenticated gh CLI).
- **Write/push path: still missing** — the continuation session's command-permission layer denied every git mutation, push, PR creation, and in-repo file write (BLOCKERS.md B-03). Everything needed for audit/repair/test/commit still works locally in an interactive session.
