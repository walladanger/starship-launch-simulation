/* Picture quality check: every level draws, switches while the launch is on
 * screen, reaches both pictures, and is remembered.
 *
 *   node tools/qualitytest.mjs [folder for screenshots]
 *   PARTS=menu,9-pip,300-pip,300-split runs a subset, so parts can run side by side
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(path.join(root, 'desktop/package.json'))('playwright-core');
const shots = process.argv[2];
const parts = (process.env.PARTS || 'menu,9-pip,300-pip,300-split').split(',');
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog', '--no-sandbox'],
});
try {
  // a Windows display set to 150 %
  const ctx = await b.newContext({ viewport: { width: 480, height: 270 }, deviceScaleFactor: 1.5 });
  const p = await ctx.newPage();
  p.setDefaultTimeout(280000);
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.stack));
  p.on('console', (m) => { if (/GL_INVALID|INVALID_OPERATION|context lost|FRAMEBUFFER/i.test(m.text())) errs.push(m.text()); });
  const open = async (query) => {
    await p.goto(`${pathToFileURL(path.join(root, 'starship-viewer.html'))}?${query}`, { waitUntil: 'commit' });
    await p.waitForFunction('window.BRAIN && (BRAIN.ready || BRAIN.error)', null, { polling: 500 });
    assert.equal(await p.evaluate('BRAIN.error'), null);
  };
  const frames = async (k) => p.waitForFunction((n) => BRAIN.frames >= n, (await p.evaluate('BRAIN.frames')) + k, { polling: 100 });
  const q = () => p.evaluate(() => ({ ...BRAIN.quality(), canvas: [document.getElementById('c').width, document.getElementById('c').height] }));
  // middle brightness of four parts of the canvas: catches a black, blown out or shifted picture
  const look = () => p.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 32; c.height = 18;
    const g = c.getContext('2d');
    g.drawImage(document.getElementById('c'), 0, 0, 32, 18);
    const d = g.getImageData(0, 0, 32, 18).data;
    const sum = [0, 0, 0, 0];
    for (let i = 0; i < 576; i++) sum[(i % 32 < 16 ? 0 : 1) + (i < 288 ? 0 : 2)] += (d[i * 4] + d[i * 4 + 1] + d[i * 4 + 2]) / 3 / 144;
    return sum;
  });
  const snap = async (n) => { if (shots) await p.screenshot({ path: path.join(shots, `quality-${n}.png`), timeout: 200000 }); };

  await open('anim=1&ui=0');
  await p.evaluate(() => { BRAIN.anim.play(); BRAIN.anim.pause(); });
  assert.equal((await q()).level, 'high', 'High to start with');
  for (const [t, layout] of parts.filter((x) => x !== 'menu').map((x) => x.split('-'))) {
    await p.evaluate(([t, l]) => { BRAIN.anim.setLayout(l); BRAIN.anim.seek(t); }, [Number(t), layout]);
    const seen = {};
    for (const level of ['high', 'ultra', 'performance']) {
      await p.evaluate((l) => BRAIN.setQuality(l), level);
      await frames(4); // both pictures, and clouds that build up over frames
      const s = await q();
      assert.equal(s.level, level);
      assert.deepEqual(s.canvas, level === 'ultra' ? [720, 405] : [480, 270], `${level}: canvas`);
      if (level === 'ultra') assert.equal(s.smokeNow, 1, 'Ultra holds full sharpness');
      seen[level] = await look();
      await snap(`${t}-${layout}-${level}`);
    }
    for (const l of ['ultra', 'performance']) {
      seen[l].forEach((v, i) => assert.ok(Math.abs(v - seen.high[i]) < 9, `${l} at ${t} ${layout}: part ${i} is ${v.toFixed(0)}, High ${seen.high[i].toFixed(0)}`));
    }
    console.log(`show ${t} ${layout}: ok`);
  }

  if (parts.includes('menu')) {
    // F4 steps on, the Display panel lists all four, the choice survives a reload
    await p.evaluate(() => BRAIN.setQuality('performance'));
    await p.keyboard.press('F4');
    assert.equal((await q()).level, 'high');
    assert.match(await p.textContent('#toast'), /High/);
    await p.click('[data-tool=display]');
    for (const l of ['phone', 'performance', 'high', 'ultra']) assert.equal(await p.locator(`.pop[data-panel=display]:not([hidden]) [data-pick=${l}]`).count(), 1);
    await p.locator('.pop[data-panel=display] [data-pick=ultra]').click();
    assert.equal((await q()).level, 'ultra');
    await open('walk=1&fxq=0.4');
    assert.equal((await q()).level, 'ultra', 'remembered');
    assert.equal((await q()).smoke, 0.4, 'the address wins');
    await p.keyboard.press('F4');
    await frames(2);
    assert.equal((await q()).level, 'phone', 'after the last one, the first');
    await open('anim=1&shot=1');
    const r = await q();
    assert.deepEqual([r.level, r.pixelRatio], ['high', 1], 'recordings ignore the choice');
  }
  assert.deepEqual(errs, []);
  console.log('quality test passed');
} finally {
  await b.close();
}
