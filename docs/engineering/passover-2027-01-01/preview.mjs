/* Photographs every ship on its dark stage, for the cards on the start screen.
 *   node tools/ships/portraits.mjs [ids...] [--out dir] [--angles 0.6,3.6]
 * With no arguments it writes desktop/home/img/<id>.jpg for all of them. */
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync, writeFileSync, rmSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const esbuild = createRequire('D:/GitHub/starship-ship-hangar/package.json')('esbuild');
const SHIPS = [];

const root = 'D:/GitHub/starship-ship-hangar';
const { chromium } = createRequire(path.join(root, 'desktop', 'package.json'))('playwright-core');
const args = process.argv.slice(2);
const opt = (name, d) => { const i = args.indexOf(name); return i < 0 ? d : args.splice(i, 2)[1]; };
const out = path.resolve(opt('--out', path.join(root, 'desktop', 'home', 'img')));
const angles = opt('--angles', '').split(',').filter(Boolean).map(Number);
const [W, H] = opt('--size', '640x960').split('x').map(Number);
const zoom = Number(opt('--zoom', 1));
const tilt = Number(opt('--tilt', 0));
const ids = args.length ? args : SHIPS.map((s) => s.id);
mkdirSync(out, { recursive: true });

const js = (await esbuild.build({
  stdin: { contents: `import { SHIPS } from './viewer/ships/catalogue.js';
const ring3 = (x) => [[1, 0, 0, 'sea', true, x], [6, 1.72, 0, 'sea', true, x]];
const B = { kestrel: [7, 43, [[1, 0, 0, 'sea', true], [8, 2.35, 0, 'sea', true]]], meridian: [12, 40, []], perseus: [9, 70, [[3, 2.2, 0, 'vac', true]]], tricorn: [5.4, 70, [...ring3(0), ...ring3(-6.15), ...ring3(6.15)]], selene: [9, 52, [[3, 1.5, 0, 'sea', true], [3, 3.0, 1.05, 'vac', false]]], parasol: [8, 50, [[1, 0, 0, 'sea', true], [5, 2.4, 0, 'sea', true]]] };
for (const [id, [dia, height, engines]] of Object.entries(B)) SHIPS.push({ id, name: id, body: { dia, look: id, booster: null, flat: true, ship: { height, engines } } });
import { createStudio } from './viewer/ships/studio.js'; window.make = createStudio;`, resolveDir: root },
  bundle: true, format: 'iife', write: false, minify: true, logLevel: 'error',
  plugins: [{ name: 'pose', setup(b) { b.onLoad({ filter: /studio\.js$/ }, (a) => ({ contents: readFileSync(a.path, 'utf8').replace('v.ship.show ||', `(window.SHOW && window.SHOW[ship.id]) || v.ship.show ||`), loader: 'js' })); } }],
  loader: { '.jpg': 'dataurl', '.png': 'dataurl', '.bin': 'binary', '.css': 'text', '.woff2': 'dataurl' },
})).outputFiles[0].text;
const dir = mkdtempSync(path.join(tmpdir(), 'ships-'));
writeFileSync(path.join(dir, 'p.html'), `<!doctype html><body style="margin:0;background:#0b0c0f"><canvas id="c"></canvas><script>${js.replaceAll('</script', '<\\/script')}</script>`);

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=default'] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(pathToFileURL(path.join(dir, 'p.html')).href);
  await page.evaluate((x) => { window.SHOW = x; }, JSON.parse(process.env.SHOW || '{}'));
  await page.evaluate(([z, t]) => { window.studio = window.make(document.getElementById('c')); studio.zoom(z); studio.tilt(t); }, [zoom, tilt]);
  for (const id of ids) {
    // a little off the belly line, so both the shield and the steel show
    const list = angles.length ? angles : [id === 'heliotrope' ? 0.5 : -0.95];
    for (const [i, a] of list.entries()) {
      const url = await page.evaluate(([s, angle, w, h]) => {
        studio.show(s);
        studio.draw(angle, w, h, 1);
        const c = document.createElement('canvas');
        [c.width, c.height] = [w, h];
        const g = c.getContext('2d');
        const bg = g.createLinearGradient(0, 0, 0, h);
        bg.addColorStop(0, '#0a0b0e');
        bg.addColorStop(0.8, '#1b1d22');
        bg.addColorStop(1, '#0c0d10');
        g.fillStyle = bg;
        g.fillRect(0, 0, w, h);
        g.drawImage(document.getElementById('c'), 0, 0, w, h);
        return c.toDataURL('image/jpeg', 0.86);
      }, [id, a, W, H]);
      const data = Buffer.from(url.split(',')[1], 'base64');
      writeFileSync(path.join(out, angles.length > 1 ? `${id}-${i}.jpg` : `${id}.jpg`), data);
      console.log(id, a, `${(data.length / 1024).toFixed(0)} kB`);
    }
  }
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
} finally {
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
