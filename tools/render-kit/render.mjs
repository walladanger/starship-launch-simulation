/* Renders the Starship launch film to an MP4, frame by frame, on this PC's GPU.
 *
 *   node render.mjs --check                      graphics card and speed, 3 stills
 *   node render.mjs --from 0 --to 6              short test clip
 *   node render.mjs                              whole flight, 1920x1080 at 60 fps
 *   node render.mjs --size 3840x2160 --fps 30    4K
 *
 *   node render.mjs --landing tower              the double tower catch ending
 *   node render.mjs --debris                     with the thrown rocks and their dust
 *
 * Film time runs from -12 to 730 seconds (12 min 22 s), or to 745 with
 * --landing tower. Frames go to frames/<landing>-<size>-<fps>/ and
 * finished ones are kept, so running the same command again resumes the job.
 */
import { chromium } from 'playwright-core';
import ffmpegPath from 'ffmpeg-static';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const opt = (name, dflt) => { const i = argv.indexOf(`--${name}`); return i < 0 ? dflt : argv[i + 1]; };
const flag = (name) => argv.includes(`--${name}`);

const landing = opt('landing', 'barge');
if (landing !== 'barge' && landing !== 'tower') { console.error('--landing is barge or tower.'); process.exit(2); }
const T0 = -12, T1 = landing === 'tower' ? 745 : 730;
let CUTS = []; // real camera cuts, read from the viewer; any other jump is a fault
const [W, H] = opt('size', '1920x1080').split('x').map(Number);
const fps = Number(opt('fps', '60'));
const fxq = Number(opt('fxq', '1')); // smoke and flame sharpness, 0.4 (fast) to 1
const from = Number(opt('from', T0)), to = Number(opt('to', T1));
if (![W, H, fps, fxq, from, to].every(Number.isFinite) || from < T0 || to > T1 || to <= from) {
  console.error('Bad options. --from and --to must lie between -12 and ' + T1 + '.');
  process.exit(2);
}
const dir = path.join(here, 'frames', `v0.9.1-${landing}-${W}x${H}-${fps}-q${fxq}${flag('debris') ? '-rocks' : ''}`);
const nameOf = (i) => path.join(dir, `f${String(i).padStart(6, '0')}.jpg`);

async function openViewer() {
  const software = flag('allow-software');
  const args = ['--ignore-gpu-blocklist', '--enable-gpu', '--disable-gpu-watchdog', '--hide-scrollbars', '--force-device-scale-factor=1'];
  if (process.platform === 'win32') args.push('--use-angle=d3d11');
  if (software) args.push('--use-angle=swiftshader', '--enable-unsafe-swiftshader');
  let browser, why = [];
  const tries = process.env.BROWSER_PATH ? [{ executablePath: process.env.BROWSER_PATH }] : [{ channel: 'chrome' }, { channel: 'msedge' }];
  for (const t of tries) {
    try { browser = await chromium.launch({ ...t, args, headless: !flag('show') }); break; } catch (e) { why.push(e.message.split('\n')[0]); }
  }
  if (!browser) throw new Error('Could not start Chrome or Edge: ' + why.join(' | '));
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.setDefaultTimeout(300000);
  const state = { lost: false };
  page.on('console', (m) => { if (/context lost/i.test(m.text())) state.lost = true; });
  page.on('pageerror', (e) => console.error('page error:', e.message));
  await page.goto(`${pathToFileURL(path.join(here, 'starship-viewer.html'))}?anim=1&shot=1&fxq=${fxq}&landing=${landing}${flag('debris') ? '' : '&debris=0'}`, { waitUntil: 'commit' });
  await page.waitForFunction('window.BRAIN && (window.BRAIN.ready || window.BRAIN.error)', null, { polling: 500 });
  const err = await page.evaluate('window.BRAIN.error');
  if (err) throw new Error('viewer failed: ' + err);
  await page.evaluate(() => { BRAIN.anim.play(); BRAIN.anim.pause(); });
  await page.addStyleTag({ content: '.iconbar,#notesButton,#launchHud>div[style*="cursor: pointer"],#launchHud>div[style*="height: 3px"]{display:none!important}' });
  const film = await page.evaluate(() => ({ cuts: BRAIN.anim.cuts, end: BRAIN.anim.state.dur }));
  if (film.end !== T1) throw new Error(`the film ends at ${film.end}, not ${T1}`);
  CUTS = film.cuts;
  await page.waitForTimeout(3000); // ground photos finish decoding
  const gpu = await page.evaluate(() => {
    const g = document.getElementById('c').getContext('webgl2');
    const x = g.getExtension('WEBGL_debug_renderer_info');
    return x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'unknown';
  });
  if (/swiftshader|basic render|llvmpipe/i.test(gpu) && !software) {
    await browser.close();
    throw new Error(`No graphics card in use (${gpu}). Try --show, or update the graphics driver.`);
  }
  return { browser, page, state, gpu };
}

async function shoot(v, t, file) {
  await v.page.evaluate((t) => {
    BRAIN.anim.seek(t);
    return new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  }, t);
  const tmp = file + '.part';
  await v.page.screenshot({ path: tmp, type: 'jpeg', quality: 95 });
  if (v.state.lost) { fs.rmSync(tmp, { force: true }); throw new Error('graphics context lost'); }
  fs.renameSync(tmp, file);
}

if (flag('check')) {
  const v = await openViewer();
  console.log('Graphics:', v.gpu);
  fs.mkdirSync(path.join(here, 'check'), { recursive: true });
  for (const t of [-8, 5, 560, 705]) {
    const a = Date.now();
    await shoot(v, t, path.join(here, 'check', `t${t}.jpg`));
    console.log(`check/t${t}.jpg  ${((Date.now() - a) / 1000).toFixed(2)} s`);
  }
  await v.browser.close();
  process.exit(0);
}

fs.mkdirSync(dir, { recursive: true });
const first = Math.round((from - T0) * fps), last = Math.round((to - T0) * fps) - 1;
const todo = () => { const a = []; for (let i = first; i <= last; i++) if (!fs.existsSync(nameOf(i))) a.push(i); return a; };

async function capture() {
  let stuck = 0;
  for (let left = todo(); left.length; left = todo()) {
    const before = left.length;
    let v;
    try {
      v = await openViewer();
      console.log(`Graphics: ${v.gpu}\n${left.length} frames to render`);
      const start = Date.now();
      let n = 0;
      for (const i of left) {
        await shoot(v, T0 + i / fps, nameOf(i));
        if (++n % 100 === 0) {
          const s = (Date.now() - start) / 1000 / n;
          console.log(`${n}/${left.length}  ${s.toFixed(2)} s/frame  about ${Math.ceil((s * (left.length - n)) / 60)} min left`);
        }
      }
    } catch (e) {
      console.error('Restarting the browser after:', e.message.split('\n')[0]);
      stuck = todo().length === before ? stuck + 1 : 0;
      if (stuck >= 3) { console.error('Stopped: three restarts with no progress.'); process.exit(1); }
    } finally { await v?.browser.close().catch(() => {}); }
  }
}
await capture();
if (!CUTS.length) await openViewer().then((v) => v.browser.close()); // nothing was left to draw: only the cuts are needed

const whole = from === T0 && to === T1;
fs.mkdirSync(path.join(here, 'out'), { recursive: true });
const out = path.join(here, 'out', `starship-launch-${landing}-${W}x${H}-${fps}fps${flag('debris') ? '-rocks' : ''}${whole ? '' : `_${from}_to_${to}`}.mp4`);
console.log('Encoding', out);
execFileSync(ffmpegPath, ['-v', 'error', '-y', '-framerate', String(fps), '-start_number', String(first), '-i', path.join(dir, 'f%06d.jpg'),
  '-frames:v', String(last - first + 1), '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
  '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', out], { stdio: 'inherit' });

// a broken frame shows up as a sudden change in the picture away from a real cut
const r = spawnSync(ffmpegPath, ['-v', 'error', '-i', out, '-vf', 'scale=480:-2,signalstats,metadata=print:key=lavfi.signalstats.YDIF:file=-', '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 });
const dif = [...r.stdout.matchAll(/YDIF=([\d.]+)/g)].map((m) => Number(m[1]));
const bad = dif.map((d, i) => [from + i / fps, d, i]).filter(([t, d, i]) => i > 0 && d > 12 && !CUTS.some((c) => Math.abs(c - t) < 0.15));
console.log(`${dif.length} of ${last - first + 1} frames in the video`);
if (dif.length !== last - first + 1) { console.error('FAILED: frame count is wrong.'); process.exit(1); }
if (bad.length) {
  console.log('LOOK AT THESE: sudden jumps at film time', bad.map(([t]) => t.toFixed(2)).join(', '));
  console.log('Frame files:', bad.map(([, , i]) => path.basename(nameOf(first + i))).join(', '));
} else console.log('No sudden jumps or blank frames found.');
console.log('DONE', out);
