// Builds keycaps-demo.html: the pilot key guide (3D keycaps beside the falling
// bars) running a scripted loop, in one file that opens from disk.
//   node tools/build-keycaps-demo.mjs   (or npm run demo:keys)
import esbuild from 'esbuild';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const proj = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = await esbuild.build({
  entryPoints: [path.join(proj, 'viewer', 'pilot', 'keycaps-demo.js')],
  bundle: true,
  format: 'iife',
  target: ['chrome110'],
  minify: true,
  write: false,
  legalComments: 'none',
});
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Starship pilot key guide</title>
<meta name="claude:search" content="A preview of the Starship launch simulation's pilot key guide: seven mechanical keyboard keys drawn in 3D that glow, flash, shake and hammer to show what to press, beside the older falling-bar guide. It plays a short scripted loop of a flight.">
<style>
:root{color-scheme:dark}
*{box-sizing:border-box;min-width:0}
body{margin:0;min-height:100vh;background:radial-gradient(120% 90% at 50% 0%,#1b2a44 0%,#0a0f1a 55%,#05070b 100%);color:#fff;font:16px/1.5 "Segoe UI",system-ui,sans-serif}
main{max-width:1000px;margin:0 auto;padding:28px 16px 40px}
h1{margin:0 0 6px;font-size:34px;line-height:1.05}
p{margin:0 0 18px;color:#c9d3e3;max-width:68ch}
#caption{min-height:3em;font-size:20px;font-weight:600;color:#7fe0a0}
.row{display:flex;flex-wrap:wrap;gap:24px;align-items:flex-start}
.row section{display:grid;gap:8px}
.row h2{margin:0;font-size:14px;font-weight:600;color:#9fb0c8}
</style></head><body><main>
<h1>Pilot key guide</h1>
<p>A 16 second loop of what the guide shows while you fly. The 3D keys are the main view; the falling bars are the second view, switched with G or the button on the panel.</p>
<div id="caption" role="status"></div>
<div class="row"><section><h2>3D keys</h2><div class="pilot" id="keys"></div></section><section><h2>Falling bars</h2><div class="pilot" id="bars"></div></section></div>
</main><script>${js}</script></body></html>`;
writeFileSync(path.join(proj, 'keycaps-demo.html'), html);
console.log(`keycaps-demo.html ${(html.length / 1024).toFixed(0)} kB`);
