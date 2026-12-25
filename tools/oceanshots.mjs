/* Pictures of the sea and barge test page.
 *   node tools/oceanshots.mjs <folder> '[{"name":"side","t":10,"p":[60,8,90],"l":[0,0,0],"fov":35}]' [WxH] */
import esbuild from 'esbuild';
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');
const [out, plan, size = '960x540'] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
mkdirSync(out, { recursive: true });
const root = path.resolve(import.meta.dirname, '..');
const r = await esbuild.build({ entryPoints: [path.join(root, 'tools/oceanbench.js')], bundle: true, format: 'iife', write: false, loader: { '.jpg': 'dataurl', '.png': 'dataurl', '.bin': 'binary', '.woff2': 'dataurl' } });
const page = path.join(out, 'bench.html');
writeFileSync(page, `<!doctype html><body><script>\n${r.outputFiles[0].text.replaceAll('</script', '<\\/script')}\n</script>`);
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog', '--no-sandbox'] });
const p = await b.newPage({ viewport: { width, height } });
p.setDefaultTimeout(400000);
p.on('pageerror', (e) => console.log('ERR', e.stack.slice(0, 1500)));
p.on('console', (m) => { if (m.type() === 'error' || m.text().startsWith('LOG')) console.log(m.text().slice(0, 3000)); });
await p.goto(`file://${path.resolve(page)}`);
await p.waitForFunction('window.READY');
for (const s of JSON.parse(plan)) {
  console.log(s.name, await p.evaluate((o) => window.shot(o), s));
  await p.screenshot({ path: path.join(out, `${s.name}.png`), timeout: 400000 });
}
await b.close();
