# Starship for Android

The same 3D viewer as the Windows app (`starship-viewer.html`), packed into an
Android app with [Capacitor](https://capacitorjs.com) 9. Capacitor runs the page
in Android's own WebView (Chromium, like Electron) and lets JavaScript reach
phone features through plugins.

```
mobile/
  shell/index.html     start menu (same scenes as desktop/menu.html)
  shell/shell.js       Android-only extras beside the viewer: Menu button,
                       back gesture, pause when the app leaves the screen
  build-web.mjs        fills www/ from ../starship-viewer.html and shell/
  capacitor.config.json
  android/             the Android Studio project (Capacitor's template, edited:
                       MainActivity, AndroidManifest.xml, app/build.gradle)
  test/                checks that need no Android SDK
```

Touch controls live in the viewer itself (`viewer/input/touch.js`), so they also
work on a Windows touch screen. Controllers come from the viewer's Gamepad code.

## Build an APK

Needs Node 24 or newer, JDK 21 and the Android SDK (Android Studio installs it,
or set `ANDROID_HOME`).

```
npm ci && npm run build          # in the repo root: makes starship-viewer.html
cd mobile
npm ci
npm run apk                      # www/ -> cap sync -> gradlew assembleDebug
```

The APK lands in `android/app/build/outputs/apk/debug/app-debug.apk`. It is
signed with Android's test key, so install it by hand: copy it to the phone and
open it (Android asks once to allow installs from that app), or
`adb install -r app-debug.apk` with USB debugging on.

On GitHub: `gh workflow run "Android app" --ref <branch>` builds it on the local
Linux runner (label `android`); add `-f runner=github` for GitHub's machines.
The APK is the run's `Starship-Android` artifact.

To work in Android Studio: `npm run sync`, then open `mobile/android`.

## Controllers

Pair a PlayStation or Xbox controller in Android Settings > Connected devices.
Android hands it to the WebView, and the page reads it with the Gamepad API.
The app needs no Bluetooth permission. Do not override `dispatchKeyEvent` or
`dispatchGenericMotionEvent` in `MainActivity`: that stops controller input
before the page sees it (`test/config.test.mjs` guards this).

## Adding a phone feature (a Capacitor plugin)

1. `npm install @capacitor/<plugin>` in `mobile/` (the official ones are listed
   at capacitorjs.com/docs/apis).
2. `npm run sync`: copies it into the Android project. Nothing needs adding to
   `MainActivity`.
3. Use it from `shell/shell.js`, or from the viewer, as
   `window.Capacitor?.Plugins.<Name>`. The `?.` keeps the viewer working on
   Windows, where Capacitor is absent.
4. If the plugin needs a permission, add it to
   `android/app/src/main/AndroidManifest.xml` (its docs say which).

`@capacitor/app` is the one plugin in use now, for the back gesture and pausing.

## Version

`package.json`, `android/app/build.gradle` (`versionName`, and `versionCode` =
major×10000 + minor×100 + patch) and `desktop/package.json` carry the same
version; `npm test` checks it.
