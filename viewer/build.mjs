import esbuild from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { trim } from './annotate/codemap.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const proj = path.resolve(here, '..');

// --debug emits an unminified twin so a browser stack trace is readable
const debug = process.argv.includes('--debug');

// notes need to know which piece of a merged mesh was clicked
const mergeTracker = {
  name: 'merge-tracker',
  setup(b) {
    b.onResolve({ filter: /^three\/addons\/utils\/BufferGeometryUtils\.js$/ }, (a) =>
      a.importer.startsWith(path.join(here, 'annotate')) ? null : { path: path.join(here, 'annotate', 'merge.js') });
  },
};

const result = await esbuild.build({
  entryPoints: [path.join(here, 'src', 'main.js')],
  bundle: true,
  format: 'iife',
  target: ['chrome110'],
  minify: !debug,
  sourcemap: 'external',
  outfile: path.join(here, 'dist', 'viewer.js'), // nothing is written; the map needs a name to be relative to
  plugins: [mergeTracker],
  legalComments: 'none',
  write: false,
  logLevel: 'info',
  loader: { '.jpg': 'dataurl', '.png': 'dataurl', '.woff2': 'dataurl', '.bin': 'binary', '.css': 'text' }, // textures, font and heights inline — page runs from file://
});

const js = result.outputFiles.find((f) => f.path.endsWith('.js')).text;
const source = readFileSync(path.join(here, 'index.html'), 'utf8').replace(/\r\n/g, '\n');

// Notes name the code behind whatever is clicked: page tags carry their line in
// index.html, and the page carries a source map of our own files (not libraries).
const lineAt = (i) => source.slice(0, i).split('\n').length;
const html = source.replace(/<(style|canvas|div|h1|dl|dt|dd|label|input|button)\b/g, (tag, _n, i) => `${tag} data-code="viewer/index.html:${lineAt(i)}"`);
const map = trim(JSON.parse(result.outputFiles.find((f) => f.path.endsWith('.map')).text), (s) => {
  const file = path.relative(proj, path.resolve(here, 'dist', s)).replaceAll('\\', '/');
  return /^viewer\/.*\.js$/.test(file) ? file : null;
});
map.sources.push('viewer/index.html');
map.sourcesContent.push(source);
const firstLine = html.slice(0, html.indexOf('<!--BUNDLE-->')).split('\n').length + 1;
const mapTag = `<script type="application/json" id="codeMap" data-line="${firstLine}">${JSON.stringify(map).replaceAll('<', '\\u003c')}</script>`;

// NOTE: function replacer — string replacers expand `$&`/`$`` inside minified code.
const out = html.replace('<!--BUNDLE-->', () => `<script>\n${js}\n</script>\n${mapTag}`);

mkdirSync(path.join(here, 'dist'), { recursive: true });
const name = debug ? 'starship-viewer.debug.html' : 'starship-viewer.html';
writeFileSync(path.join(here, 'dist', name), out);
if (!debug) writeFileSync(path.join(proj, 'starship-viewer.html'), out);
console.log(`bundle: ${(js.length / 1024).toFixed(0)} kB, code map ${(mapTag.length / 1024).toFixed(0)} kB -> dist/${name}`);
