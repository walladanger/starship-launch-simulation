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
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
const shot = (n) => process.env.SHOTS && page.screenshot({ path: path.join(process.env.SHOTS, `${n}.png`), timeout: 120000 });

try {
  await page.waitForSelector('[data-scene=launch]');
  console.log(await page.textContent('#gpu'));
  assert.equal(await page.evaluate(() => typeof require), 'undefined', 'Node must not reach the page');
  await shot('menu');

  for (const [scene, query] of [['launch', 'anim=1'], ['walk', 'walk=1'], ['look', '']]) {
    await page.click(`[data-scene=${scene}]`);
    await page.waitForURL(/starship-viewer\.html/, { waitUntil: 'commit' });
    assert.ok(page.url().includes(query), page.url());
    await page.waitForFunction(() => window.BRAIN && (window.BRAIN.ready || window.BRAIN.error), null, { timeout: 180000, polling: 1000 });
    assert.equal(await page.evaluate(() => window.BRAIN.error), null);
    await page.waitForFunction(() => / fps/.test(document.getElementById('desktopFps').textContent), null, { timeout: 120000, polling: 1000 });
    console.log(`${scene}: ok, ${await page.textContent('#desktopFps')}`);
    await shot(scene);
    await page.evaluate(() => document.getElementById('desktopMenu').click());
    await page.waitForSelector('[data-scene=launch]', { timeout: 120000 });
  }
  assert.deepEqual(errors, []);
  console.log('smoke test passed');
} finally {
  await app.close();
}
