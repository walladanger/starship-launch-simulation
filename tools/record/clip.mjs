// LANDING=barge|tower clip.mjs <out.mp4> <from> <to> [fps]: records part of the film frame by
// frame. Needs ffmpeg. Run in the folder that holds starship-viewer.html. Slow without a
// graphics card: about 4 to 10 s a frame.
import path from 'node:path';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
const pw = createRequire('/')('playwright');
const [out, a, z, fps = 20] = process.argv.slice(2);
const b = await pw.chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog', '--no-sandbox'] });
const p = await b.newPage({ viewport: { width: 854, height: 480 } });
p.setDefaultTimeout(240000);
p.on('pageerror', (e) => console.log(e.stack));
await p.goto(pathToFileURL(path.resolve('starship-viewer.html')) + '?anim=1&shot=1&ui=0&fxq=0.5&landing=' + (process.env.LANDING || 'barge'), { waitUntil: 'commit' });
await p.waitForFunction('window.BRAIN && (BRAIN.ready || BRAIN.error)', null, { polling: 500 });
await p.evaluate(() => BRAIN.anim.graphicsShown?.() && document.dispatchEvent(new KeyboardEvent('keydown', { key: 'h' })));
const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', fps, '-i', '-', '-c:v', 'libx264', '-crf', '19', '-pix_fmt', 'yuv420p', '-r', fps, out], { stdio: ['pipe', 'inherit', 'inherit'] });
for (let i = 0; i < (z - a) * fps; i++) {
  const n = await p.evaluate((t) => { const f = BRAIN.frames; BRAIN.anim.seek(t); return f; }, +a + i / fps);
  await p.waitForFunction((n) => BRAIN.frames > n, n, { polling: 20 });
  ff.stdin.write(await p.screenshot({ type: 'jpeg', quality: 93 }));
}
ff.stdin.end(); await new Promise((r) => ff.on('close', r)); await b.close(); console.log('done', out);
