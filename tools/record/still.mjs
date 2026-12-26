// still.mjs <outdir> <barge|tower> <views|film> <times> [width] [ui]: pictures of chosen
// moments, one per view and show time. Run in the folder that holds starship-viewer.html.
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const pw = createRequire('/')('playwright');
const [out, landing, views, times, w = 960, ui = 0] = process.argv.slice(2);
const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog', '--no-sandbox'] });
const p = await b.newPage({ viewport: { width: +w, height: Math.round(w * 9 / 16) } });
p.setDefaultTimeout(240000);
p.on('pageerror', (e) => console.log(e.stack));
p.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 1500)); });
await p.goto(pathToFileURL(path.resolve('starship-viewer.html')) + `?anim=1&shot=1&ui=0&fxq=0.5&landing=${landing}`, { waitUntil: 'commit' });
await p.waitForFunction('window.BRAIN && (BRAIN.ready || BRAIN.error)', null, { polling: 500 });
console.log(await p.evaluate('BRAIN.error'));
if (+ui) await p.evaluate(() => BRAIN.anim.showGraphics(true));
for (const v of views.split(',')) for (const t of times.split(',')) {
  const n = await p.evaluate(([t, v]) => { const f = BRAIN.frames; if (v !== 'film') BRAIN.anim.setView(v); BRAIN.anim.seek(t); return f; }, [+t, v]);
  await p.waitForFunction((n) => BRAIN.frames > n, n, { polling: 20 });
  await p.screenshot({ path: `${out}/${landing}-${v}-${t}.jpg`, type: 'jpeg', quality: 90 });
}
await b.close();
