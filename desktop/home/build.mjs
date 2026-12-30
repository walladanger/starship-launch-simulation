/* Puts the start screen, its font, pictures and 3D models into one file:
 * desktop/start.html. Run by `npm run build` in the repository root. */
import esbuild from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const loader = { '.jpg': 'dataurl', '.png': 'dataurl', '.bin': 'binary', '.woff2': 'dataurl' };
const bundle = async (file, more) => (await esbuild.build({
  entryPoints: [path.join(here, file)], bundle: true, minify: true, write: false, legalComments: 'none', loader, target: ['chrome130'], logLevel: 'info', ...more,
})).outputFiles[0].text.trim();

const js = await bundle('main.js', { format: 'iife' });
const css = await bundle('style.css', {});
const html = readFileSync(path.join(here, 'index.html'), 'utf8').replace(/\r\n/g, '\n')
  .replace('/*STYLE*/', () => css)
  .replace('/*SCRIPT*/', () => js.replaceAll('</script', '<\\/script'));
writeFileSync(path.join(here, '..', 'start.html'), html);
console.log(`start screen: ${(html.length / 1024).toFixed(0)} kB -> desktop/start.html`);
