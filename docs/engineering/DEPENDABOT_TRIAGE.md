# Dependabot Triage — 2026-12-25

Status: all 25 open alerts resolved by `desktop/package.json` npm overrides.
Branch: `eng/dependabot-triage-2026-12-25` (base `main` @ 0956d0a).

## Scope

`gh api repos/walladanger/starship-launch-simulation/dependabot/alerts?state=open`
returned 25 open alerts (21 high, 4 moderate). Every one targets a
**dev-scope transitive dependency of the desktop build toolchain**
(`desktop/package-lock.json`). None affect shipped runtime code: the Electron
app bundles only `main.cjs`, `preload.cjs`, `notes.cjs`, `start.html` and the
root viewer HTML (`desktop/electron-builder.yml` `files:` list).

| Package | Alerts | Severities | Installed | Advisories (fixed in) |
|---|---|---|---|---|
| tar | 22 | 21 high, 1 medium | 7.5.24 | GHSA-25mm-r35j-6hgm, GHSA-343g-5v7x-x325, GHSA-3wwj-8j6r-q339, GHSA-4pf9-5fpx-xmr6, GHSA-5qxq-cgm8-6j7r, GHSA-6wwr-g865-f46r, GHSA-72fp-85cc-g945, GHSA-7c32-79xj-j3jp (8.0.2), GHSA-9239-v992-p74f, GHSA-98v3-7xjr-fg83, GHSA-9hmx-4f52-v64x, GHSA-ffhw-4r4q-5cwv, GHSA-gvrf-jx37-rjv5, GHSA-hqgx-p3r3-2cfg, GHSA-jmj2-9c5q-vw73, GHSA-mhqm-9wj8-w7r4, GHSA-mpg7-vg3p-wc3m, GHSA-p96f-8xj2-g85p (medium), GHSA-qv2w-fc3h-pm27, GHSA-rgjp-p5j7-w36x, GHSA-wpwg-r92p-fjjh, GHSA-xm6h-2993-3ch9 — all require **8.x** |
| minimatch | 2 | 2 medium | 10.2.6 | GHSA-g3hv-75wg-m249 (globparts amplification DoS, <11.0.1), GHSA-c859-jr93-m5j4 (escape() mismatch, ≤11.0.7) — require **11.x** |
| semver | 1 | 1 medium | 7.7.4 | GHSA-rfgr-cjwv-66j6 (<7.8.6) — fixed by same-major **7.8.6** |

Dependabot's own remediation options:

- **tar** — fix is a major bump (7→8). `app-builder-lib@26.18.0` (the latest
  release) pins `tar: ^7.5.7` and `node-gyp@12.4.0` pins `^7.5.4`, so neither
  `npm update` nor a Dependabot version PR can cross the major. npm
  `overrides` is the only mechanism.
- **minimatch** — same story: `app-builder-lib` pins `^10.2.5`; fix requires 11.
- **semver** — `app-builder-lib` pins `~7.7.3` (tilde), which blocks the
  same-major 7.8.6 fix from propagating; override required.

## Fix

`overrides` block added to `desktop/package.json`:

```json
"overrides": {
  "app-builder-lib": { "tar": "^8.2.1", "minimatch": "^11.0.26", "semver": "^7.8.6" },
  "node-gyp": { "tar": "^8.2.1" },
  "glob": { "minimatch": "^3.1.1" },
  "dir-compare": { "minimatch": "^3.0.5" },
  "filelist": { "minimatch": "^5.0.1" },
  "@electron/asar": { "minimatch": "^3.0.4" },
  "@electron/universal": { "minimatch": "^9.0.3" }
}
```

### Why the counter-overrides exist

Two empirically-verified constraints shaped this block:

1. **npm override cascade.** A nested override rule
   (`"app-builder-lib": { "minimatch": ... }`) applies to the child edge
   *anywhere in the parent's subtree*, not just its direct dependencies. The
   first iteration of this fix leaked `minimatch@11`, `semver@7.8.6` and
   `tar@8.2.1` into unrelated nested consumers (glob, dir-compare, filelist,
   @electron/asar, @electron/universal, tiny-async-pool, @electron/get).
2. **minimatch@11 CJS default export is not callable.** `require('minimatch')`
   returns a namespace object (no `default` key), so the
   `var minimatch = require('minimatch'); minimatch(...)` pattern in glob@7,
   dir-compare and @electron/asar throws `TypeError: m is not a function`.
   app-builder-lib and filelist are safe on v11 (class / named-import usage),
   but they are *not* alerted packages, so the policy chosen was: bump only
   the alerted consumer (app-builder-lib) to the fixed major, and restore
   every cascade victim to its **original major range** via counter-overrides.
   A more-specific parent-keyed rule wins over the subtree rule, so this
   yields a surgical tree.

Resulting resolution:

- `minimatch@11.0.26` — app-builder-lib direct edge only (alerted package, fixed major).
- `minimatch@3.1.5 ×3`, `5.1.9 ×1`, `9.0.9 ×1` — restored, byte-identical to `origin/main`.
- `tar@8.2.1 ×2` (app-builder-lib, node-gyp) — only `tar.create` and
  `tar.extract` are used by app-builder-lib (`out/targets/archive.js`,
  `out/util/electronGet.js`); both are stable v8 APIs. node-gyp's tar edge is
  not exercised at all (`npmRebuild: false`, no native dependencies), overridden
  for consistency.
- `semver@7.8.6` everywhere; nested 7.7.4/6.3.2/5.7.3 duplicates eliminated.
- Lockfile diff vs `origin/main` is surgical (net −270 lines); tar 8 also drops
  fs-minipass/minipass/minizlib/chownr/yallist from the tree. Bonus: the stale
  root `version` field (0.1.0) re-syncs to 0.8.1 as a side effect of the
  lockfile regeneration.

## Verification

- `npm ls` — tree matches the intended resolution above; no unexpected majors
  outside app-builder-lib.
- Consumer smoke tests (node): glob@7 callable and functional with restored
  minimatch@3; `new Minimatch('**/*.js').match()` works on v11; dir-compare,
  @electron/asar, filelist, @electron/universal all load; tar@8.2.1
  `create`/`extract` are functions from both copies; semver `prerelease`,
  `satisfies`, `gte`, `parse` behave identically.
- `npm run dist` (electron-builder 26.18.0, `--win --x64`): **full build
  succeeds** — packaging, asar integrity update, NSIS installer
  (`Starship-Setup-0.8.1.exe`, 128.5 MB) and blockmap all produced. This
  exercises the overridden code paths (app-builder-lib fileMatcher on
  minimatch@11, asar packing, archive creation on tar@8, filelist).
- `npm audit`: none of the 25 alerted advisories remain (see Deferred below
  for two pre-existing, non-alerted residuals).

### Build gotcha found during verification (environment, not dependencies)

With `GH_TOKEN` set in the shell **and** repository detection failing (a git
worktree, where `.git` is a file), electron-builder 26.18.0's update-info task
crashes with `TypeError: Cannot read properties of null (reading 'channel')`
(`updateInfoBuilder.ts computeChannelNames`). Mechanism: the token makes
`resolvePublishConfigurations` auto-select the github publisher, resolution
then fails on the undetectable repository, and a `null` element leaks into the
publish-config array. Building with `GH_TOKEN` unset (or from a normal clone)
completes cleanly. Upstream bug; no action taken here.

## Deferred observations (no action taken — rationale)

1. **electron-builder toolchain advisories (moderate, pre-existing).**
   `npm audit` reports advisories affecting electron-builder,
   app-builder-lib, dmg-builder, @electron/universal and
   electron-builder-squirrel.windows (affected ranges include 26.18.0; the
   only "fix" is a downgrade to 25.1.0, `isSemVerMajor: true`). These were
   present on `origin/main` before this change, were **not** among the 25
   Dependabot alerts, and cannot be fixed without downgrading the build
   toolchain below its latest release. Downgrade is a regression risk with no
   security upside for a dev-only toolchain; not pursued.
2. **minimatch@9.0.9 under @electron/universal.** Matches both minimatch
   advisories in `npm audit` (ranges <11.0.1 / ≤11.0.7) but was never flagged
   by Dependabot on the default branch. Restored to 9.0.9 deliberately (see
   counter-overrides above) to keep the diff surgical; exposure is
   dev-time glob matching of local files only. If Dependabot raises a new
   alert for it post-merge, the fix is to move @electron/universal's edge to
   `^11` (it uses the v11-safe named `minimatch()` import) — a one-line
   change to the overrides block.
3. **Alert closure timing.** Dependabot re-evaluates alerts against the
   default branch, so all 25 alerts close only after this PR merges to `main`.