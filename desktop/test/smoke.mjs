// Drives the app: menu, each scene, back to the menu. Pass a path to test a
// packaged executable instead of the source folder.
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { _electron } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exe = process.argv[2];
const extra = (process.env.ELECTRON_ARGS || '').split(' ').filter(Boolean);
const app = await _electron.launch({
  executablePath: exe || createRequire(import.meta.url)('electron'),
  args: exe ? extra : [root, ...extra],
  timeout: 60000,
});
const page = await app.firstWindow();
// The 21 MB viewer can take longer than Playwright's 30 s default to finish
// loading, especially when the runner draws in software.
page.setDefaultTimeout(180000);
// the smallest window keeps software drawing quick
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(960, 540));
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
// PARTS=launch,tower,fly,walk,look,restart runs a subset; give parallel runs their own --user-data-dir
const parts = (process.env.PARTS || 'launch,tower,fly,walk,look,restart').split(',');
const ready = () => page.waitForFunction(() => window.BRAIN && (window.BRAIN.ready || window.BRAIN.error), null, { timeout: 180000, polling: 1000 });
const reloaded = () => page.evaluate(() => sessionStorage.getItem('reloaded'));
const shot = (n) => process.env.SHOTS && page.screenshot({ path: path.join(process.env.SHOTS, `${n}.png`), timeout: 120000 });
// Click the menu button, then wait until the viewer URL is committed. Do not
// let Playwright treat a slow load as a failed click.
const openScene = async (scene) => {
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

  for (const [scene, query] of [['launch', 'landing=barge'], ['tower', 'landing=tower'], ['fly', 'fly=1'], ['walk', 'walk=1'], ['look', '']]) {
    if (!parts.includes(scene)) continue;
    await openScene(scene);
    assert.ok(page.url().includes(query), page.url());
    await ready();
    assert.equal(await page.evaluate(() => window.BRAIN.error), null);
    await page.waitForFunction(() => / fps/.test(document.getElementById('desktopFps').textContent), null, { timeout: 120000, polling: 1000 });
    assert.equal(await reloaded(), null, `${scene}: the graphics context was lost`);
    console.log(`${scene}: ok, ${await page.textContent('#desktopFps')}`);
    await shot(scene);
    await page.evaluate(() => document.getElementById('desktopMenu').click());
    await page.waitForSelector('[data-scene=launch]', { timeout: 120000 });
  }
  assert.deepEqual(errors, []);

  // a driver restart reloads the scene once, then reports the problem
  if (parts.includes('restart')) {
    await openScene('look');
    const lose = () => page.evaluate(() => document.getElementById('c').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
    await ready();
    await Promise.all([page.waitForNavigation({ timeout: 180000, waitUntil: 'commit' }), lose()]);
    assert.equal(await reloaded(), '1');
    await ready();
    await lose();
    await page.waitForFunction(() => /stopped responding/.test(document.getElementById('desktopFps').textContent), null, { timeout: 60000, polling: 500 });
    console.log('driver restart: ok');
  }
  console.log('smoke test passed');
} finally {
  await app.close();
}
