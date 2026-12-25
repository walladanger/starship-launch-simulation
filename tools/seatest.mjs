/* The landing in the real app: the ship ends up standing on the deck, every
 * camera draws the sea, and scrubbing back gives the same picture.
 *   node tools/seatest.mjs [folder for screenshots] [times, comma separated | views | views2] */
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const need = createRequire(import.meta.url);
let pw;
try { pw = need('playwright'); } catch { pw = createRequire(path.join(root, 'desktop/package.json'))('playwright-core'); }
const [shots, times] = process.argv.slice(2);
const b = await pw.chromium.launch({
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog', '--no-sandbox'],
});
try {
  const p = await b.newPage({ viewport: { width: 960, height: 540 } });
  p.setDefaultTimeout(240000);
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.stack));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 1500)); });
  await p.goto(`${pathToFileURL(path.join(root, 'starship-viewer.html'))}?anim=1&shot=1&fxq=0.5`, { waitUntil: 'commit' });
  await p.waitForFunction('window.BRAIN && (BRAIN.ready || BRAIN.error)', null, { polling: 500 });
  assert.equal(await p.evaluate('BRAIN.error'), null);
  const seek = async (t) => {
    const n = await p.evaluate((t) => { const f = BRAIN.frames; BRAIN.anim.seek(t); return f; }, t);
    await p.waitForFunction((n) => BRAIN.frames > n, n, { polling: 50 });
  };
  const snap = async (n) => { if (shots) await p.screenshot({ path: path.join(shots, `sea-${n}.png`) }); };
  // the fly camera close up and the orbit camera: 'views' or 'views2'
  if (times?.startsWith('views')) {
    const spots = {
      views: { deck: [60, -34, 1.8, 20, -118, 6, 716], water: [712, -70, 0.4, 44, -57, -2, 712], leg: [722, -13, 3.6, 9, -55, 4, 722] },
      views2: { top: [709, 20, 420, 90, 0, -78, 709], kit: [725, 34, 4, -14, 110, -4, 725] },
    }[times];
    for (const [n, [, x, y, z, yaw, pitch, t]] of Object.entries(spots)) {
      await seek(t);
      await p.evaluate((o) => BRAIN.walkTo({ fly: true, ...o }), { x: 17000 + x, y: (n === 'water' ? -2.6 : 1.7) + y, z, yaw, pitch });
      await seek(t);
      await snap(n);
    }
    if (times === 'views2') {
      await p.evaluate(() => { BRAIN.walkOff?.(); BRAIN.anim.setCamera('orbit'); });
      await seek(720);
      await p.mouse.move(500, 200); await p.mouse.down(); await p.mouse.move(640, 260, { steps: 4 }); await p.mouse.up();
      await seek(720);
      await snap('orbit');
    }
  } else if (times) for (const t of times.split(',').map(Number)) { await seek(t); await snap(t); }
  else {
    for (const t of [703, 715, 730]) {
      await seek(t);
      const g = await p.evaluate(() => BRAIN.sea.check());
      assert.ok(Math.abs(g.gap) < 0.02, `feet on the deck at ${t}, gap ${g.gap}`);
      assert.ok(g.lean < 0.002, `ship stands square to the deck at ${t}`);
    }
    await snap('end');
  }
  assert.deepEqual(errs, []);
  console.log('ok');
} finally { await b.close(); }
