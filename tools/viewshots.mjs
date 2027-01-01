/* Stills of any named camera at any show time, without a graphics card
 * (GPU=1 uses the one there is, which is much quicker).
 *
 *   node tools/viewshots.mjs <folder> film@8,pad@8,landing@700 ["&landing=tower"]
 */
import path from 'node:path';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(path.join(root, 'desktop/package.json'))('playwright-core');
const [out, spec, extra = ''] = process.argv.slice(2);
if (!out || !spec) throw new Error('usage: node tools/viewshots.mjs <folder> <view@time,...> [url options]');
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium',
  args: process.env.GPU ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']
    : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog', '--no-sandbox'],
});
try {
  const p = await b.newPage({ viewport: { width: 800, height: 450 } });
  p.setDefaultTimeout(240000);
  p.on('pageerror', (e) => console.error(e.stack));
  await p.goto(`${pathToFileURL(path.join(root, 'starship-viewer.html'))}?anim=1&shot=1${extra}`, { waitUntil: 'commit' });
  await p.waitForFunction('window.BRAIN && (BRAIN.ready || BRAIN.error)', null, { polling: 500 });
  await p.evaluate(() => { if (BRAIN.error) throw new Error(BRAIN.error); BRAIN.anim.play(); BRAIN.anim.pause(); });
  for (const s of spec.split(',')) {
    const [view, t] = s.split('@');
    await p.evaluate(([v, t]) => {
      BRAIN.anim.setView(v);
      BRAIN.anim.seek(t);
      return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    }, [view, Number(t)]);
    await p.screenshot({ path: path.join(out, `${view}_${t}.jpg`), type: 'jpeg', quality: 88 });
  }
} finally {
  await b.close();
}
