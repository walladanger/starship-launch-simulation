# REPAIR_HISTORY — starship-launch-simulation (append-only)

## R-01 · 2026-12-25 · Corrupt Electron dist → desktop app segfault (F-01)

- **Symptom:** desktop smoke test: Electron exits at launch; hello-world Electron also segfaults. WER: APPCRASH electron.exe 45.8.2.0, exception c0000005, fault offset 0x7ff6ccb, faulting module electron.exe.
- **Diagnosis path:** version-bisect with cached dist zips — fresh 45.8.2 OK, 45.3.4 OK, 44.9.1/44.11.5 OK → installed dist corrupt; binary and version fine on this OS (Win 11 build 26300).
- **Fix:** `rm -rf desktop/node_modules/electron; npm install; node node_modules/electron/install.js` (npm allowScripts policy skipped the extract postinstall; install.js extracts from local cache — zero download).
- **Verification:** hello-world pass; `node test/smoke.mjs` full pass (launch/walk/look scenes, driver-restart handling, clean exit, SMOKE_RC=0) with swiftshader flags, 2026-12-25 00:59 -0500.
- **Scope:** local environment only (node_modules untracked). No repo code changed. CI installs fresh → unaffected.
- **Preventative note:** if this recurs, suspect AV quarantining or interrupted extraction; re-run `node node_modules/electron/install.js` before deep-debugging.
