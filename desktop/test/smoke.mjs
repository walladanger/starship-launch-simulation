// Drives the app: menu, each scene, back to the menu. Pass a path to test a
// packaged executable instead of the source folder.
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { _electron } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exe = process.argv[2];
const extra = ['--mute-audio', '--windowed', ...(process.env.ELECTRON_ARGS || '').split(' ').filter(Boolean)];
const app = await _electron.launch({
  executablePath: exe || createRequire(import.meta.url)('electron'),
  args: exe ? extra : [root, ...extra],
  timeout: 60000,
});
const page = await app.firstWindow();
// GitHub's Windows machine has no graphics card, and one scene can take over two
// minutes to load there. A scene that is really stuck still fails.
const SLOW = 300000;
page.setDefaultTimeout(SLOW);
// Without a graphics card, frames pile up faster than they are drawn, and the
// next scene has to wait for them. A tiny window and a pause between frames keep
// that queue short.
await page.addInitScript(() => {
  window.speechSynthesis.speak = () => {}; // muting the app does not mute the computer voice
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) => setTimeout(() => raf(f), 600);
});
const resize = (w, h) => app.evaluate(({ BrowserWindow }, [a, b]) => {
  const win = BrowserWindow.getAllWindows()[0];
  win.setMinimumSize(100, 100);
  win.setSize(a, b);
}, [w, h]);
const began = Date.now();
const step = (text) => console.log(`${((Date.now() - began) / 1000).toFixed(0)} s: ${text}`);
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
// PARTS=launch,tower,fly,pilotLaunch,walk,look,restart,pilotHop,safe,pilotOrbit,pilotFlip,pilotCatch runs a subset;
// an invented ship's scenes are named with it: PARTS=lantern:launch,lantern:pilotOrbit,lantern:pilotFlip; give parallel runs their own --user-data-dir
const parts = (process.env.PARTS || 'launch,tower,fly,pilotLaunch,walk,look,restart,pilotHop').split(',');
const TOMORROW = ['emberlance', 'thunderhead', 'lantern'];
const ready = () => page.waitForFunction(() => window.BRAIN && (window.BRAIN.ready || window.BRAIN.error), null, { timeout: SLOW, polling: 1000 });
const reloaded = () => page.evaluate(() => sessionStorage.getItem('reloaded'));
const shot = async (n) => {
  if (!process.env.SHOTS) return;
  await resize(960, 540);
  await page.waitForFunction(() => innerWidth > 900);
  await page.screenshot({ path: path.join(process.env.SHOTS, `${n}.png`), timeout: 120000 });
};
// Open the mission list, click its button, then wait until the viewer URL is committed. Do not
// let Playwright treat a slow load as a failed click.
const openScene = async (scene) => {
  await resize(400, 240);
  await page.evaluate(() => { location.hash = 'missions'; });
  await page.waitForSelector('[data-scene=look]');
  await Promise.all([
    page.waitForURL(/starship-viewer\.html/, { waitUntil: 'commit' }),
    page.click(`[data-scene=${scene}]`, { noWaitAfter: true }),
  ]);
};

try {
  await page.waitForSelector('[data-scene=launch]');
  console.log(await page.textContent('#gpu'));
  assert.equal(await page.evaluate(() => typeof require), 'undefined', 'Node must not reach the page');
  await shot('menu');

  for (const [scene, query, ship = 'v3'] of [['launch', 'landing=barge'], ['tower', 'landing=tower'], ['fly', 'fly=1'], ['pilotLaunch', 'pilot=launch'], ['walk', 'walk=1'], ['look', ''],
    ['pilotHop', 'pilot=hop', 'starhopper'], ['safe', 'landing=safe', 'sn10'], ['pilotOrbit', 'pilot=orbit', 'heliotrope'], ['pilotFlip', 'pilot=flip', 'heliotrope'], ['pilotCatch', 'pilot=catch', 'its2016'],
    ...TOMORROW.flatMap((id) => [['launch', 'landing=', id], ['pilotOrbit', 'pilot=orbit', id], ['pilotFlip', 'pilot=flip', id]])]) {
    if (!parts.includes(TOMORROW.includes(ship) ? `${ship}:${scene}` : scene)) continue;
    await page.evaluate((id) => localStorage.setItem('starship.ship', id), ship);
    await openScene(scene);
    assert.ok(page.url().includes(query) && page.url().includes(`ship=${ship}`), page.url());
    await ready();
    assert.equal(await page.evaluate(() => window.BRAIN.error), null);
    await page.waitForFunction(() => / fps/.test(document.getElementById('desktopFps').textContent), null, { polling: 1000 });
    assert.equal(await reloaded(), null, `${scene}: the graphics context was lost`);
    step(`${scene}: ok, ${await page.textContent('#desktopFps')}`);
    if (scene === 'launch' || scene === 'look') {
      await page.keyboard.press('F6');
      await page.waitForSelector('.fxm', { state: 'visible', timeout: 60000 });
    }
    await shot(ship === 'v3' ? scene : `${ship}-${scene}`);
    if (scene.startsWith('pilot')) {
      assert.ok(await page.evaluate(() => {
        const bar = document.getElementById('desktopBar').getBoundingClientRect();
        return [...document.querySelectorAll('.pilot .rig, .pilot .lanes')].filter((e) => e.offsetHeight).every((e) => e.getBoundingClientRect().top >= bar.bottom);
      }), 'the buttons cover the key guide');
    }
    await page.evaluate(() => { setTimeout(() => document.getElementById('desktopMenu').click()); }); // the page closes, so answer first
    await page.waitForSelector('[data-scene=launch]');
  }
  await page.evaluate(() => localStorage.removeItem('starship.ship'));
  assert.deepEqual(errors, []);

  // a driver restart reloads the scene once, then reports the problem
  if (parts.includes('restart')) {
    await openScene('look');
    const lose = () => page.evaluate(() => document.getElementById('c').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
    await ready();
    await Promise.all([page.waitForNavigation({ timeout: SLOW, waitUntil: 'commit' }), lose()]);
    assert.equal(await reloaded(), '1');
    await ready();
    await lose();
    await page.waitForFunction(() => /stopped responding/.test(document.getElementById('desktopFps').textContent), null, { timeout: 60000, polling: 500 });
    step('driver restart: ok');
  }
  step('smoke test passed');
} finally {
  await app.close();
}
