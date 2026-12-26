// live.mjs <outdir> <landing> <times>: normal play mode, paused at each time
import path from 'node:path'; import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url';
const pw = createRequire('/')('playwright');
const [out, landing, times] = process.argv.slice(2);
const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog', '--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 960, height: 540 } }); p.setDefaultTimeout(400000);
p.on('pageerror', (e) => console.log(e.stack)); p.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 1500)); });
await p.goto(pathToFileURL(path.resolve('starship-viewer.html')) + `?anim=1&landing=${landing}`, { waitUntil: 'commit' });
await p.waitForFunction('window.BRAIN && (BRAIN.ready || BRAIN.error)', null, { polling: 500 });
await p.evaluate(() => { BRAIN.anim.pause?.(); });
for (const t of times.split(',')) {
  await p.evaluate((t) => { BRAIN.anim.seek(t); }, +t);
  const n = await p.evaluate('BRAIN.frames'); await p.waitForFunction((n) => BRAIN.frames > n + 4, n, { polling: 50 });
  await p.screenshot({ path: `${out}/live-${landing}-${t}.jpg`, type: 'jpeg', quality: 90 });
}
await b.close(); console.log('live done');
