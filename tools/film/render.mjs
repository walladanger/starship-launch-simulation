/* Renders part of the launch film with Blender, start to finish, no windows.
 *
 *   node tools/film/render.mjs --from 0 --to 10            10 s of liftoff, 1920x1080, 24 fps
 *   ... --size 3840x2160 --samples 256                   better and slower
 *   ... --check                                            list what it found, render nothing
 *   ... --cards "GeForce RTX 3090:1"                       only this card (names as --check lists them)
 *   ... --no-steady                                        leave the frames as Blender made them
 *   ... --no-compare                                       skip the simulation's own version
 *
 * Steps: build the simulation, export the scene and clouds, then in batches export smoke,
 * render on the biggest graphics cards (one Blender each) and delete that
 * batch's smoke. Last, steady.py takes the flicker out. Finished frames are kept: the same command resumes. */
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { bake, bakeSky, exportScene, record } from './bake.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const argv = process.argv.slice(2);
const flag = (n) => argv.includes(`--${n}`);
const opt = (n, d) => { const i = argv.indexOf(`--${n}`); return i < 0 ? d : argv[i + 1]; };

const from = Number(opt('from', 0));
const to = Number(opt('to', 10));
const fps = Number(opt('fps', 24));
const size = opt('size', '1920x1080').split('x').map(Number);
const samples = Number(opt('samples', 128));
const voxel = Number(opt('voxel', 1));
const landing = opt('landing', 'tower');
const batch = Number(opt('batch', 12));
const software = flag('software');
if (!(to > from) || !(fps > 0) || size.length !== 2 || size.some((v) => !(v > 0) || v % 2)) throw new Error('check --from, --to, --fps and --size (even numbers)');

// ---------------------------------------------------------------- what is on this computer
function findBlender() {
  const given = opt('blender', process.env.BLENDER);
  if (given) return given;
  const inside = (dir) => (existsSync(dir) ? readdirSync(dir).filter((n) => /^blender/i.test(n)).sort().reverse().map((n) => path.join(dir, n, 'blender.exe')) : []);
  return [...inside(path.join(homedir(), 'tools', 'blender-install')), ...inside('C:/Program Files/Blender Foundation'), '/usr/bin/blender'].find((f) => existsSync(f));
}
function findCards() {
  let rows;
  try {
    rows = execFileSync('nvidia-smi', ['--query-gpu=name,memory.total,memory.used', '--format=csv,noheader,nounits'], { encoding: 'utf8' }).trim().split('\n').map((l) => { const [name, total, used] = l.split(',').map((s) => s.trim()); return { name, total: Number(total), used: Number(used) }; });
  } catch { return []; }
  const most = Math.max(...rows.map((r) => r.total));
  const seen = {};
  // a small card would run out of memory, so only the biggest kind is used
  return rows.map((r) => ({ ...r, id: `${r.name.replace(/^NVIDIA /, '')}:${(seen[r.name] = (seen[r.name] ?? -1) + 1)}`, use: r.total > most * 0.9 }));
}
const load = (n) => { try { return createRequire(import.meta.url)(n); } catch { return null; } };
const ffmpeg = opt('ffmpeg', load('ffmpeg-static') || 'ffmpeg');
const blender = findBlender();
if (!blender) throw new Error('Blender was not found: add --blender "C:\\path\\to\\blender.exe"');
const cards = findCards();
console.log(`Blender: ${blender}`);
for (const c of cards) console.log(`Card: ${c.id}  ${(c.total / 1024).toFixed(0)} GB, ${(c.used / 1024).toFixed(1)} GB in use${c.use ? '' : '  (not used: smaller)'}`);
const pick = opt('cards');
const using = cards.filter((c) => (pick ? pick.split(',').includes(c.id) : c.use));
if (pick && !using.length) throw new Error(`no card called ${pick}: use a name from the list above`);
if (!using.length && !flag('cpu')) throw new Error('No NVIDIA card was found. --cpu renders on the processor, which is very slow.');
const busy = using.filter((c) => c.used > c.total * 0.4);
if (busy.length) console.log(`WARNING: ${busy.map((c) => c.id).join(', ')} already has other work on it. Rendering may fail or crawl until that is closed.`);

// ---------------------------------------------------------------- frames, named by their place in the film
const all = Array.from({ length: Math.round((to - from) * fps) }, (_, i) => ({ t: from + i / fps, name: String(Math.round((from + 12) * fps) + i).padStart(6, '0') }));
// the readable build: it does not touch the starship-viewer.html in the project folder
execFileSync(process.execPath, [path.join(root, 'viewer', 'build.mjs'), '--debug'], { stdio: 'ignore' });
const html = path.join(root, 'viewer', 'dist', 'starship-viewer.debug.html');
// any change to the simulation, light or smoke gets its own folder, so one film never mixes two looks
const recipe = createHash('sha1');
for (const f of [html, path.join(here, 'film.py'), path.join(here, 'bake.mjs'), path.join(root, 'viewer', 'blender', 'fx_volumes.py')]) recipe.update(readFileSync(f));
const id = recipe.digest('hex').slice(0, 6);
const look = `${landing}-${size.join('x')}-${fps}fps-s${samples}-v${voxel}-${id}`;
const work = path.resolve(opt('out', path.join(root, 'renders', 'film')));
const span = `${from}s-to-${to}s-${look}`;
const middle = (from + to) / 2;
const dir = { sky: path.join(work, `clouds-${landing}-${middle}s`), fx: path.join(work, `smoke-${look}`), blender: path.join(work, `blender-${look}`), sim: path.join(work, `simulation-${landing}-${size.join('x')}-${fps}fps-${id}`), steady: path.join(work, `steady-${span}`) };
const picture = (f) => path.join(dir.blender, `f${f.name}.png`);
console.log(`${all.length} frames, ${all.filter((f) => existsSync(picture(f))).length} already done, into ${work}`);
if (flag('check')) process.exit(0);
mkdirSync(dir.blender, { recursive: true });

const glb = path.join(work, 'scene.glb');
const stale = (f) => !existsSync(f) || statSync(f).mtimeMs < newest(path.join(root, 'viewer'));
if (stale(glb)) {
  console.log('Exporting the launch site and rocket');
  await exportScene(html, glb, { software });
}
if (stale(path.join(dir.sky, 'sky.json'))) {
  console.log('Exporting the clouds');
  rmSync(dir.sky, { recursive: true, force: true });
  await bakeSky(html, dir.sky, middle, { size, landing, software });
}
function newest(d) {
  return Math.max(...readdirSync(d, { withFileTypes: true }).map((e) => (e.name === 'dist' ? 0 : e.isDirectory() ? newest(path.join(d, e.name)) : statSync(path.join(d, e.name)).mtimeMs)));
}

function runBlender(card, k, n) {
  return runScript('film.py', `blender-${k}`, [
    '--glb', glb, '--fx', dir.fx, '--clouds', dir.sky, '--out', dir.blender, '--size', size.join('x'), '--samples', String(samples), '--part', `${k}/${n}`, ...(card ? ['--card', card.id] : ['--cpu'])], card ? card.id : 'processor');
}
function runScript(script, name, more, who) {
  const args = ['-b', '--factory-startup', '--python-exit-code', '1', '--python', path.join(here, script), '--', ...more];
  return new Promise((ok, no) => {
    const log = path.join(work, `${name}.log`);
    const p = spawn(blender, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let text = '';
    for (const s of [p.stdout, p.stderr]) s.on('data', (d) => { text += d; for (const l of String(d).split('\n')) if (l.startsWith('[film] ') && /rendered/.test(l)) console.log(`  ${who}  ${l.slice(7)}`); });
    p.on('error', no);
    p.on('close', (code) => { writeFileSync(log, text); code !== 0 ? no(new Error(`Blender stopped with an error; see ${log}\n${text.split('\n').filter((l) => /error|memory/i.test(l)).slice(-5).join('\n')}`)) : ok(); });
  });
}

// ---------------------------------------------------------------- batches
const started = Date.now();
let made = 0;
const todo = all.filter((f) => !existsSync(picture(f)));
for (let i = 0; i < todo.length; i += batch) {
  const part = todo.slice(i, i + batch);
  // anything left from an interrupted run belongs to other frames
  if (existsSync(dir.fx)) for (const f of readdirSync(dir.fx)) if (!part.some((p) => f.includes(p.name))) rmSync(path.join(dir.fx, f));
  const a = Date.now();
  await bake(html, dir.fx, part, { size, voxel, landing, software });
  const b = Date.now();
  await Promise.all(using.length ? using.map((c, k) => runBlender(c, k, using.length)) : [runBlender(null, 0, 1)]);
  const missing = part.filter((f) => !existsSync(picture(f)));
  if (missing.length) throw new Error(`frames missing after rendering: ${missing.map((f) => f.name).join(', ')}`);
  rmSync(dir.fx, { recursive: true });
  made += part.length;
  const each = (Date.now() - started) / 1000 / made;
  console.log(`${made}/${todo.length}  smoke ${((b - a) / 1000 / part.length).toFixed(1)} s and picture ${((Date.now() - b) / 1000 / part.length).toFixed(1)} s a frame, about ${Math.ceil((each * (todo.length - made)) / 60)} min left`);
}

// ---------------------------------------------------------------- videos
function encode(folder, name) {
  const file = path.join(work, `${name}.mp4`);
  execFileSync(ffmpeg, ['-v', 'error', '-y', '-framerate', String(fps), '-start_number', String(Number(all[0].name)), '-i', path.join(folder, 'f%06d.png'), '-frames:v', String(all.length),
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '14', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-movflags', '+faststart', file], { stdio: 'inherit' });
  return file;
}
if (!flag('no-steady')) {
  console.log('Taking out the flicker');
  rmSync(dir.steady, { recursive: true, force: true }); // quick to make, and a frame made again must count
  const n = Math.min(3, all.length);
  await Promise.all(Array.from({ length: n }, (_, k) => runScript('steady.py', `steady-${k}`, ['--in', dir.blender, '--out', dir.steady, '--first', String(Number(all[0].name)), '--last', String(Number(all.at(-1).name)), '--part', `${k}/${n}`])));
}
const film = encode(flag('no-steady') ? dir.blender : dir.steady, `blender-${span}`);
if (!flag('no-compare')) {
  console.log("Recording the simulation's version");
  await record(html, dir.sim, all, { size, landing, software });
  const sim = encode(dir.sim, `simulation-${span}`);
  const both = path.join(work, `side-by-side-${span}.mp4`);
  execFileSync(ffmpeg, ['-v', 'error', '-y', '-i', sim, '-i', film, '-filter_complex', 'hstack', '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', both], { stdio: 'inherit' });
  console.log(`Simulation: ${sim}\nSide by side (simulation left, Blender right): ${both}`);
}
if (made) {
  const each = (Date.now() - started) / 1000 / made;
  const film12 = 757 * fps;
  writeFileSync(path.join(work, 'timing.json'), JSON.stringify({ look, frames: made, secondsPerFrame: each, cards: using.map((c) => c.id) }));
  console.log(`At this speed the whole film (${film12} frames) would take about ${((each * film12) / 86400).toFixed(1)} days`);
}
console.log(`DONE ${film}`);
