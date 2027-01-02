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
| F2, Alt+← or the mouse Back button | Start menu |
| F3 | Show or hide the frame rate |
| F11 | Full screen (the app starts full screen and remembers your choice; the button beside Menu does the same) |
| C | Camera panel in the launch scenes: how the camera moves, the presets, the pictures |
| N | Add a note, in any scene |

The screen stays on while a scene is open, and minimizing the window pauses the film.

## Notes

The speech bubble beside Menu opens a small menu: add a note, take a screenshot, mark up
a picture, and options. Click anything while adding a note, and it is saved to
`Documents/Starship Notes/<folder>` as a picture and a JSON file. The JSON holds the
comment, the code file and line behind the thing clicked, and the moment of the launch.
A README written beside the folders explains the fields to an agent.

The page side is in `../viewer/annotate/`, the saving in `notes.cjs`. `npm run build`
embeds a map of our own source files in the page, so the line numbers match the build.
`npm run test:notes` takes real notes in the app and checks the files.

"Lowest" is the slowest one-second average since the scene opened, leaving out the first
three seconds. The rate cannot go above your monitor's refresh rate.

On Linux without Wine, `npx electron-builder --win zip` makes a version that needs no
installation. The "Windows app" workflow builds the installer, installs it, opens every
scene and attaches the installer to the run.
It runs on every pull request and push to `main` that touches the app, and can also be
started by hand on the Actions page or with `gh workflow run "Windows app" --ref <branch>`.

The app is not code-signed, so Windows SmartScreen warns the first time it runs.
