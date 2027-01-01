// Takes real notes in the app and checks the files that land on disk.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { _electron } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exe = process.argv[2];
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'starship-notes-'));
const extra = ['--mute-audio', '--windowed', ...(process.env.ELECTRON_ARGS || '').split(' ').filter(Boolean), `--user-data-dir=${path.join(home, 'user')}`];
const notesDir = path.join(home, 'notes');
fs.mkdirSync(path.join(home, 'user'));
fs.writeFileSync(path.join(home, 'user', 'notes.json'), JSON.stringify({ root: notesDir }));

const app = await _electron.launch({
  executablePath: exe || createRequire(import.meta.url)('electron'), args: exe ? extra : [root, ...extra], timeout: 60000,
});
const page = await app.firstWindow();
const viewer = await app.evaluate(({ app: a }, p) => p || `${a.getAppPath()}/starship-viewer.html`, exe ? '' : path.join(root, '..', 'starship-viewer.html'));
page.setDefaultTimeout(300000);
// drawing in software fills every core; a pause between frames leaves room for the clicks
await page.addInitScript(() => {
  window.speechSynthesis.speak = () => {};
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) => setTimeout(() => raf(f), 600);
});
const began = Date.now();
const step = (name) => console.log(`${((Date.now() - began) / 1000).toFixed(0)} s: ${name}`);
// the first picture is by far the slowest to draw in software, so load in a tiny window
const resize = (w, h) => app.evaluate(({ BrowserWindow }, [a, b]) => {
  const win = BrowserWindow.getAllWindows()[0];
  win.setMinimumSize(100, 100);
  win.setContentSize(a, b); // the page's own size: Windows counts the window's borders in setSize
}, [w, h]);
// fits the 1024 x 768 screen of GitHub's Windows machine
const [W, H] = (process.env.SIZE || '960x560').split('x').map(Number);
// PARTS=launch,look runs a subset, so the two can run side by side
const parts = (process.env.PARTS || 'launch,look').split(',');
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack));
const shot = (n) => process.env.SHOTS && page.screenshot({ path: path.join(process.env.SHOTS, `${n}.png`), timeout: 120000 });
const size = () => page.evaluate(() => [innerWidth, innerHeight]);
const read = (folder) => {
  const dir = path.join(notesDir, folder);
  return fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort().map((f) => ({ dir, ...JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')) }));
};
const last = () => JSON.parse(fs.readFileSync(path.join(home, 'user', 'notes.json'), 'utf8')).folder || 'General';
const open = async (scene) => {
  await resize(400, 240);
  if (scene === 'launch') {
    await app.evaluate(({ BrowserWindow }, file) => BrowserWindow.getAllWindows()[0].loadFile(file, { query: { anim: '1', ui: '0', fxq: '0.15', fxsteps: '24' } }), viewer);
  } else {
    await page.evaluate(() => { location.hash = 'missions'; });
    await page.waitForSelector(`[data-scene=${scene}]`);
    await page.evaluate((n) => { setTimeout(() => document.querySelector(`[data-scene=${n}]`).click()); }, scene);
  }
  await page.waitForURL(/starship-viewer\.html/, { waitUntil: 'commit', timeout: 300000 });
  await page.waitForFunction(() => window.BRAIN && (BRAIN.ready || BRAIN.error), null, { timeout: 300000, polling: 500 });
  assert.equal(await page.evaluate(() => BRAIN.error), null);
  await page.waitForSelector('#notesButton, [data-tool=annotate]');
  await resize(W, H);
  await page.waitForFunction(() => innerWidth > 800, null, { timeout: 60000 }); // the clicks below go by the size it gets
  step(`${scene} loaded`);
};
/** N, click at a point, and the note window is up */
const point = async (x, y) => {
  await page.keyboard.press('n');
  await page.waitForSelector('.notes-veil');
  await page.mouse.click(x, y);
  // the window opens, or a toast says why it could not; either ends the wait,
  // so a failing capture reports itself instead of hanging for minutes
  await page.waitForFunction(() => {
    if (document.querySelector('.notes-dialog[open]')) return true;
    const t = document.querySelector('.notes-toast');
    return t && !t.hidden && /could not|failed/i.test(t.textContent);
  }, null, { timeout: 300000, polling: 500 });
  const opened = await page.evaluate(() => !!document.querySelector('.notes-dialog[open]'));
  assert.ok(opened, `the note window did not open: ${await page.evaluate(() => document.querySelector('.notes-toast')?.textContent || '')}`);
  step('note window open');
};
const write = async (text) => {
  await page.fill('.notes-dialog textarea', text);
  await page.click('.notes-main');
  await page.waitForSelector('.notes-dialog', { state: 'detached' });
  step('saved');
};

try {
  await page.waitForSelector('[data-scene=launch]');
  assert.equal(await page.evaluate(() => typeof window.notesHost), 'undefined', 'the start menu cannot write files');

  if (parts.includes('launch')) {
  /* the launch: a readout, then the smoke */
  await open('launch'); // software drawing is slow, so take the flame at low resolution
  await page.evaluate(() => { BRAIN.anim.play(); BRAIN.anim.pause(); BRAIN.anim.seek(9); });
  const [w, h] = await size();
  await page.evaluate(() => BRAIN.notes.menu());
  await page.waitForSelector('.notes-panel select');
  await shot('notes-menu');
  await page.click('.notes-tabs button:last-child');
  await page.waitForSelector('.notes-path');
  await shot('notes-options');
  await page.keyboard.press('Escape');

  await page.evaluate(() => BRAIN.anim.play());
  const speed = await page.evaluate(() => {
    const t = [...document.querySelectorAll('#launchHud text')].find((n) => n.textContent === 'SPEED').getBoundingClientRect();
    return [t.x + t.width / 2, t.y + t.height / 2];
  });
  await point(...speed);
  assert.equal(await page.evaluate(() => BRAIN.anim.state.playing), false, 'the launch waits');
  await write('Make this label bigger');
  assert.equal(await page.evaluate(() => BRAIN.anim.state.playing), true, 'and carries on');
  let [note] = read('General');
  assert.equal(note.comment, 'Make this label bigger');
  assert.equal(note.target.kind, 'page-element');
  assert.equal(note.target.code.file, 'viewer/webcast.js');
  assert.match(note.target.code.code, /'SPEED'/);
  assert.ok(note.flight.missionSeconds > 0 && /^T\+/.test(note.flight.clock));
  const png = fs.readFileSync(path.join(note.dir, note.picture.file));
  assert.equal(png.toString('latin1', 1, 4), 'PNG');
  assert.equal(png.readUInt32BE(16), note.picture.width);
  assert.equal(note.picture.marks.length, 1);

  // Esc while pointing cancels without touching the camera
  await page.keyboard.press('n');
  await page.waitForSelector('.notes-veil');
  await page.keyboard.press('Escape');
  assert.ok(await page.isHidden('.notes-veil'));

  /* folders: new, clash, rename */
  await page.evaluate(() => BRAIN.notes.menu());
  const folder = async (button, name) => {
    await page.click(`.notes-panel .notes-folder button:text-is("${button}")`);
    await page.fill('.notes-panel .notes-folder input', name);
    await page.keyboard.press('Enter');
  };
  await folder('New', 'Smoke');
  await page.waitForFunction(() => document.querySelector('.notes-panel .notes-folder select')?.value === 'Smoke');
  await folder('New', '../outside');
  await page.waitForFunction(() => /cannot be used/.test(document.querySelector('.notes-toast').textContent));
  assert.ok(!fs.existsSync(path.join(home, 'outside')));
  await page.click('.notes-panel .notes-folder button:text-is("Cancel")');
  await folder('Rename', 'Smoke and fire');
  await page.waitForFunction(() => document.querySelector('.notes-panel .notes-folder select')?.value === 'Smoke and fire');
  assert.ok(fs.existsSync(path.join(notesDir, 'Smoke and fire')) && !fs.existsSync(path.join(notesDir, 'Smoke')));
  await page.keyboard.press('Escape');

  // the smoke is not an object in the scene, and still has to be found
  // the simulated smoke works its way to that moment a few steps a frame, so make
  // it light: drawn in software that takes minutes at the usual settings
  await page.evaluate(() => {
    BRAIN.effects.set('gasCost.grid', 'low');
    BRAIN.effects.set('gasCost.rate', 10);
    BRAIN.anim.pause();
    BRAIN.anim.seek(9);
  });
  await resize(400, 240); // a few steps a frame, and small frames come faster
  await page.waitForFunction(() => BRAIN.fx.gas && !BRAIN.fx.gas.behind, null, { polling: 1000, timeout: 600000 });
  await resize(W, H);
  await page.waitForFunction(() => innerWidth > 800, null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  step('smoke worked out');
  const cloud = await page.evaluate(() => {
    for (let v = 0.9; v > 0.3; v -= 0.05) {
      for (let u = 0.1; u < 0.9; u += 0.05) {
        const hit = BRAIN.pick(u * innerWidth, v * innerHeight)[0];
        if (hit?.name === 'Launch smoke' && hit.thickness > 0.9) return [u * innerWidth, v * innerHeight];
      }
    }
    return null;
  });
  assert.ok(cloud, 'no launch smoke anywhere in the picture');
  await point(...cloud);
  /* the editor: draw a square, resize it, draw a circle and a line, undo the line */
  const c = await page.locator('.notes-dialog canvas').boundingBox();
  const at = (x, y) => [c.x + c.width * x, c.y + c.height * y];
  const drag = async (a, b) => {
    await page.mouse.move(...at(...a));
    await page.mouse.down();
    await page.mouse.move(...at(...b), { steps: 4 });
    await page.mouse.up();
  };
  await page.click('.notes-tools [title=Square]');
  await drag([0.2, 0.2], [0.4, 0.4]);
  await drag([0.4, 0.4], [0.3, 0.6]);
  await page.click('.notes-tools [title=Circle]');
  await page.click('.notes-swatch[data-color="#ffcc00"]');
  await drag([0.6, 0.2], [0.8, 0.45]);
  await page.click('.notes-tools [title=Pen]');
  await drag([0.1, 0.8], [0.3, 0.9]);
  await page.click('.notes-tools [title=Undo]');
  await shot('notes-editor');
  await page.selectOption('.notes-form select >> nth=-1', 'jpg');
  await write('The smoke should roll outwards');
  [note] = read('Smoke and fire');
  console.log('launch pick:', note.target.name, '->', note.target.code, '| others:', note.otherTargets.map((t) => t.name).join(', '));
  assert.equal(note.target.name, 'Launch smoke');
  assert.match(note.target.code.code, /gasDensity/); // the simulated smoke, not the earlier one
  assert.ok(note.target.code.line > 0);
  assert.ok(note.picture.file.endsWith('.jpg'));
  const [, sq, ci] = note.picture.marks;
  assert.equal(note.picture.marks.length, 3);
  assert.ok(sq.type === 'square' && Math.abs(sq.width - 0.1) < 0.02 && Math.abs(sq.height - 0.4) < 0.02, JSON.stringify(sq));
  assert.ok(ci.type === 'circle' && ci.color === '#ffcc00');
  await page.evaluate(() => { setTimeout(() => document.getElementById('desktopMenu').click()); }); // the page closes, so answer first
  await page.waitForSelector('[data-scene=launch]');
  }

  if (parts.includes('look')) {
  /* the rocket: a 3D object */
  await open('look');
  const [w, h] = await size();
  await point(w / 2, h / 2);
  await write('This panel');
  // the farm's meshes are merged into one; the scene moves, so scan for a
  // point that picks them rather than trusting an old screen coordinate
  const tank = await page.evaluate(() => {
    for (let r = 0; r <= 0.45; r += 0.015) {
      const n = Math.max(1, Math.round(r * 60));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const x = Math.round((0.3 + r * Math.cos(a)) * innerWidth);
        const y = Math.round((0.8125 + r * Math.sin(a)) * innerHeight);
        if (x < 4 || y < 4 || x > innerWidth - 5 || y > innerHeight - 5) continue;
        if (BRAIN.pick(x, y)[0]?.code?.file === 'viewer/farm.js') return [x, y];
      }
    }
    return null;
  });
  assert.ok(tank, 'no screen point near the farm picks the tank mesh');
  await point(...tank);
  await write('And this one');
  const three = read(last());
  for (const n of three.filter((t) => /one|panel/.test(t.comment))) {
    console.log('3D pick:', n.target.name, n.target.path?.join('/'), '->', `${n.target.code?.file}:${n.target.code?.line}`, n.target.code?.code);
    assert.equal(n.target.kind, '3d-object');
    assert.ok(n.target.code.line > 0 && n.target.position.length === 3);
  }
  assert.match(three.find((t) => /panel/.test(t.comment)).target.code.file, /viewer\/(model|vehicle\/)/); // the rocket
  assert.equal(three.find((t) => /one/.test(t.comment)).target.code.file, 'viewer/farm.js'); // not the shape helper in kit.js

  // a button from index.html, with its CSS
  await page.keyboard.press('h'); // scenes start with the panel closed
  await page.waitForSelector('#hide', { state: 'visible' });
  const sun = await page.locator('#hide').boundingBox();
  await point(sun.x + 9, sun.y + 5);
  await page.waitForTimeout(300);
  await write('Rename this');
  const note = read(last()).at(-1);
  assert.equal(note.target.code.file, 'viewer/index.html');
  assert.match(note.target.code.code, /id="hide"/);
  assert.ok(note.target.css.some((r) => r.selector === '#hide' && r.line > 0), JSON.stringify(note.target.css));
  assert.ok(fs.existsSync(path.join(notesDir, 'README.md')));
  }

  assert.deepEqual(errors, []);
  if (process.env.KEEP) fs.cpSync(notesDir, process.env.KEEP, { recursive: true });
  console.log('notes test passed');
} finally {
  await app.close();
  fs.rmSync(home, { recursive: true, force: true });
}
