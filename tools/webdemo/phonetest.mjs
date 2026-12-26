// phonetest.mjs <page folder> <picture folder>: opens the built page at phone size,
// starts the double catch and checks that it plays. Needs Playwright.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const pw = createRequire('/')('playwright'); const D = process.argv[2], O = process.argv[3];
const T = { '.html': 'text/html', '.js': 'text/javascript', '.jpg': 'image/jpeg' };
const s = http.createServer((q, r) => { const f = path.join(D, q.url === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': T[path.extname(f)], 'content-security-policy': "default-src 'none'; script-src 'self' 'unsafe-inline' blob:; style-src 'unsafe-inline'; img-src 'self' data: blob:; font-src data:; connect-src 'self' data: blob:; worker-src blob:" }); fs.createReadStream(f).pipe(r); }).listen(8123);
const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog', '--no-sandbox'] });
const c = await b.newContext({ viewport: { width: 780, height: 360 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
const p = await c.newPage(); p.setDefaultTimeout(400000);
p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => { if (m.type() === 'error') console.log('CON', m.text().slice(0, 400)); });
await p.goto('http://localhost:8123/'); await p.screenshot({ path: O + '/p-start-wide.jpg', type: 'jpeg' });
await p.setViewportSize({ width: 390, height: 760 }); await p.screenshot({ path: O + '/p-start.jpg', type: 'jpeg' });
await p.setViewportSize({ width: 780, height: 360 });
await p.click('[data-go*="landing=tower"]');
await p.waitForFunction(() => (self.BRAIN && BRAIN.ready) || document.getElementById('again').style.display === 'block', null, { polling: 500 });
console.log(await p.evaluate(() => [document.getElementById('msg').textContent, self.BRAIN?.error, self.BRAIN?.anim?.state.playing, self.__starship]));
let n = await p.evaluate('BRAIN.frames'); await p.waitForFunction((n) => BRAIN.frames > n + 5, n, { polling: 100 });

await p.evaluate(() => { BRAIN.anim.pause(); BRAIN.anim.seek(707); }); n = await p.evaluate('BRAIN.frames'); await p.waitForFunction((n) => BRAIN.frames > n + 4, n, { polling: 100 });
await p.screenshot({ path: O + '/p-catch.jpg', type: 'jpeg' });
await p.setViewportSize({ width: 390, height: 760 }); n = await p.evaluate('BRAIN.frames'); await p.waitForFunction((n) => BRAIN.frames > n + 4, n, { polling: 100 });
await p.screenshot({ path: O + '/p-upright.jpg', type: 'jpeg' });
await p.evaluate(() => BRAIN.anim.showGraphics(false)); const h = await p.evaluate(() => BRAIN.anim.graphicsShown()); await p.tap('#c', { position: { x: 200, y: 400 } }); await p.waitForTimeout(1500); console.log('hidden', !h, 'back after tap', await p.evaluate(() => BRAIN.anim.graphicsShown()));
await b.close(); s.close(); console.log('ok');
