/* Fly camera check during the launch: moves, stays put while the film plays,
 * rides with the rocket, gets the right sky, and hands the view back.
 *
 *   node tools/flytest.mjs [folder for screenshots]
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
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  p.setDefaultTimeout(200000);
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.stack));
  await p.addInitScript(() => { window.speechSynthesis.speak = () => {}; }); // no voice during tests
  await p.goto(`${pathToFileURL(path.join(root, 'starship-viewer.html'))}?anim=1&fly=1&ui=0&fxq=0.4&skyq=0.25&aa=0`, { waitUntil: 'commit' });
  await p.waitForFunction('window.BRAIN && (BRAIN.ready || BRAIN.error)', null, { polling: 500 });
  assert.equal(await p.evaluate('BRAIN.error'), null);
  const st = () => p.evaluate(() => {
    const { t, playing, fly, free, rate } = BRAIN.anim.state;
    const ride = document.getElementById('walkHint').innerText.match(/ride with rocket: (.*)/)?.[1];
    return { ...BRAIN.walkState(), t, playing, flying: fly, free, rate, ride };
  });
  const go = (o) => p.evaluate((o) => BRAIN.walkTo({ fly: true, ...o }), o);
  // slow drawing must not decide the result, so wait for frames, not seconds
  const frames = async (k) => p.waitForFunction((n) => BRAIN.frames >= n, (await p.evaluate('BRAIN.frames')) + k, { polling: 100 });
  const seek = (t) => p.evaluate((t) => BRAIN.anim.seek(t), t);
  const key = (k) => p.keyboard.press(k);
  const snap = async (n) => { if (shots) { await p.waitForTimeout(1500); await p.screenshot({ path: path.join(shots, `fly-${n}.jpg`), type: 'jpeg' }); } };

  const s = await st();
  assert.ok(s.on && s.fly && s.flying && !s.playing && s.t === -12);
  await snap(1);
  await p.keyboard.down('w');
  await frames(8);
  await p.keyboard.up('w');
  let a = await st();
  assert.ok(Math.hypot(a.x - s.x, a.z - s.z) > 5, 'W moves');

  await seek(5);
  await go({ x: 40, y: 120, z: 60, yaw: 35, pitch: -10 });
  await snap(2);
  await key('p');
  await frames(8);
  a = await st();
  assert.ok(a.playing && a.t > 5 && a.x === 40 && a.y === 120, 'the camera stays put while the launch plays');
  await key('t');
  assert.equal((await st()).rate, 2);
  await key('p');
  await key(']');
  assert.ok((await st()).t > 40, '] skips to the next event');

  await p.evaluate(() => BRAIN.anim.setCamera('auto'));
  assert.ok(!(await st()).on, 'AUTO leaves the fly camera');
  await seek(60);
  await key('v');
  const y = (await st()).y;
  await seek(62);
  a = await st();
  assert.ok(a.ride !== 'off' && a.y > y + 500, 'rides with the rocket');
  await snap(3);
  await key('g');
  await seek(130);
  const c = await st();
  assert.ok(c.ride === 'off' && c.y === a.y, 'G lets go');

  // rocket in space, camera at the pad: the ground and blue sky must be back
  await go({ x: 300, y: 60, z: 300, yaw: 45, pitch: 5 });
  await snap(4);
  await go({ y: -500 });
  assert.ok((await st()).y > -1, 'stays above ground');
  await key('v');
  a = await st();
  assert.ok(!a.on && !a.flying);
  await snap(5);
  await p.mouse.move(500, 200);
  await p.mouse.down();
  await p.mouse.move(560, 180, { steps: 3 });
  await p.mouse.up();
  assert.ok((await st()).free, 'dragging takes hold of the view');
  await snap(6);
  for (const [i, id] of ['film', 'track', 'pad', 'tower', 'wide', 'chase', 'booster', 'ship', 'engines', 'landing'].entries()) {
    await key(String((i + 1) % 10));
    const v = await p.evaluate(() => ({ ...BRAIN.anim.state }));
    assert.ok(v.view === id && !v.free && !v.fly, `key ${(i + 1) % 10} shows ${id}`);
  }
  await p.mouse.move(500, 200);
  await p.mouse.down();
  await p.mouse.move(540, 200, { steps: 2 });
  await p.mouse.up();
  a = await p.evaluate(() => ({ ...BRAIN.anim.state }));
  assert.ok(a.free && a.view === 'film', 'dragging leaves a named camera for orbit');
  await key('9');
  await key('v');
  assert.ok((await st()).flying, 'V flies from a named camera');
  await key('1');
  a = await st();
  assert.ok(!a.on && !a.flying && !a.free, '1 goes back to the film');
  await key('h');
  assert.ok(await p.evaluate(() => !BRAIN.anim.graphicsShown()));
  assert.deepEqual(errs, []);
  console.log('fly camera test passed');
} finally {
  await b.close();
}
