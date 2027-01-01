// Puts the intro and loading animation on the pages of the desktop app: the
// start menu gets it from here, the viewer has it built in. The animation
// itself is viewer/loader/loader.js, built into starship-loader.js.
const fs = require('node:fs');
const path = require('node:path');

// Packaged: copied next to this file by electron-builder. From source: repo root.
const packaged = path.join(__dirname, 'starship-loader.js');
const FILE = fs.existsSync(packaged) ? packaged : path.join(__dirname, '..', 'starship-loader.js');
let source = '';
try {
  source = fs.readFileSync(FILE, 'utf8');
} catch {
  // without it the app works as before, with no animation on the menu
}

const run = (wc, code, ms) =>
  Promise.race([
    wc.executeJavaScript(code).catch(() => {}),
    new Promise((done) => setTimeout(done, ms)), // a busy page never holds the app up
  ]);
const ensure = `if (!window.StarshipLoader) {\n${source}\n}\n`;

// On the start menu: the intro on the app's first start, else a short fade
// from the scene that was left. Resolves once the animation is on the page.
exports.menu = (wc) =>
  source ? run(wc, `${ensure}StarshipLoader.menu(); new Promise((r) => setTimeout(r, 30))`, 1500) : Promise.resolve();

// Before another page loads: the loop is drawn over the page being left, so
// the screen never goes blank between the two.
exports.cover = (wc, scene) =>
  source && wc.getURL()
    ? run(wc, `${ensure}StarshipLoader.leave(${JSON.stringify({ scene: String(scene || '') })})`, 400)
    : Promise.resolve();
