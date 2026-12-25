# Starship desktop app

An Electron window around `../starship-viewer.html`. It adds a start menu, a frame-rate
readout and an installer. The viewer is used as built, so scene work stays in `../viewer`.

```
npm ci
npm start          # run from source
npm test           # open the menu and every scene
npm run dist       # dist/Starship-Setup-<version>.exe (run this on Windows)
```

Run `npm run build` in the repository root first if `viewer/` has changed.

| Key | Action |
|---|---|
| F2 | Start menu |
| F3 | Show or hide the frame rate |
| F11 | Full screen |

"Lowest" is the slowest one-second average since the scene opened, leaving out the first
three seconds. The rate cannot go above your monitor's refresh rate.

On Linux without Wine, `npx electron-builder --win zip` makes a version that needs no
installation. The "Windows app" workflow builds the installer, installs it, opens every
scene and attaches the installer to the run.

The app is not code-signed, so Windows SmartScreen warns the first time it runs.
