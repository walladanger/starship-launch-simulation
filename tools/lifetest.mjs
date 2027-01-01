/* Birds and drones check: B follows each one, the camera stays beside it while
 * the launch plays, and Esc gives back the view that was there before.
 *
 *   node tools/lifetest.mjs [folder for screenshots]
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(path.join(root, 'desktop/package.json'))('playwright-core');
const shots = process.argv[2];
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium',
  // GPU=1 draws on the graphics card, which is much quicker
  args: process.env.GPU ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog', '--no-sandbox'],
});
try {
  await Promise.all(['', 'walk=1', 'anim=1'].map(async (mode) => {
    const p = await b.newPage({ viewport: { width: 640, height: 360 } });
    p.setDefaultTimeout(200000);
    const errs = [];
    p.on('pageerror', (e) => errs.push(e.stack));
    await p.addInitScript(() => { window.speechSynthesis.speak = () => {}; }); // no voice during tests
    await p.goto(`${pathToFileURL(path.join(root, 'starship-viewer.html'))}?${mode}&fxq=0.3`, { waitUntil: 'commit' });
    await p.waitForFunction('window.BRAIN && (BRAIN.ready || BRAIN.error)', null, { polling: 500 });
    assert.equal(await p.evaluate('BRAIN.error'), null);
    const cam = () => p.evaluate('BRAIN.life.camera()');
    if (mode === 'anim=1') await p.evaluate('BRAIN.anim.play(), BRAIN.anim.pause(), BRAIN.anim.seek(-12)');
    const before = await cam();
    const ids = await p.evaluate('BRAIN.life.subjects');
    assert.ok(ids.length >= 13);
    for (const id of ids) {
      await p.keyboard.press('b');
      const c = await cam();
      assert.equal(c.follow, id);
      assert.ok(c.near < 0.1 && c.gap < 12, `${mode} ${id}: ${JSON.stringify(c)}`);
    }
    if (mode === 'anim=1') {
      await p.evaluate('BRAIN.anim.seek(30)');
      const c = await cam();
      assert.ok(c.gap < 12, 'stays beside it during the launch');
      await p.evaluate('BRAIN.anim.seek(-12)');
    }
    if (shots) await p.screenshot({ path: path.join(shots, `life-${mode || 'look'}.jpg`), type: 'jpeg' });
    await p.keyboard.press('Escape');
    const after = await cam();
    assert.equal(after.follow, null);
    for (const k of ['x', 'y', 'z', 'fov', 'near']) assert.ok(Math.abs(after[k] - before[k]) < 0.01, `${mode}: ${k} ${before[k]} -> ${after[k]}`);
    assert.deepEqual(errs, []);
    console.log(`${mode || 'look'}: ok`);
  }));
} finally {
  await b.close();
}
