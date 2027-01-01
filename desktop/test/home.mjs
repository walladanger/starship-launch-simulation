// Drives the start screen like a person: every ship page, settings, and the
// window's own buttons. SHOTS=<dir> keeps pictures. No 3D scene is loaded.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { _electron } from 'playwright-core';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exe = process.argv[2];
const user = fs.mkdtempSync(path.join(os.tmpdir(), 'starship-home-')); // its own settings, not the player's
const extra = ['--mute-audio', '--windowed', `--user-data-dir=${user}`, ...(process.env.ELECTRON_ARGS || '').split(' ').filter(Boolean)];
const app = await _electron.launch({ executablePath: exe || createRequire(import.meta.url)('electron'), args: exe ? extra : [root, ...extra], timeout: 60000 });
const page = await app.firstWindow();
page.setDefaultTimeout(60000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.stack));
page.on('console', (m) => ['error', 'warning'].includes(m.type()) && errors.push(m.text()));
const shot = async (n, wait = 900) => {
  if (!process.env.SHOTS) return;
  await page.waitForTimeout(wait);
  await page.screenshot({ path: path.join(process.env.SHOTS, `${n}.png`) });
};
const win = (fn) => app.evaluate(({ BrowserWindow }, f) => new Function('w', `return ${f}`)(BrowserWindow.getAllWindows()[0]), fn);
const until = async (fn, want) => { for (let i = 0; i < 50 && (await win(fn)) !== want; i++) await page.waitForTimeout(100); assert.equal(await win(fn), want, fn); };
const live = () => page.waitForSelector('#stage.live', { timeout: 60000 }).catch(() => null);

try {
  await page.waitForSelector('[data-scene=launch]');
  assert.deepEqual(await page.evaluate(() => Object.keys(shell).sort()), ['fullscreen', 'isFullscreen', 'open', 'quit', 'source']);
  const software = /swiftshader|basic render/i.test(await page.textContent('#gpu'));
  if (!software) assert.ok(await live(), 'the ship turns on the start screen');
  await shot('home');

  // Windows' own buttons, over a page that reaches the top edge
  assert.equal(await page.evaluate(() => navigator.windowControlsOverlay.visible), true);
  assert.equal(await page.evaluate(() => getComputedStyle(document.getElementById('titlebar')).webkitAppRegion), 'drag');
  assert.deepEqual(await win('[w.isMinimizable(), w.isMaximizable(), w.isClosable(), w.isResizable()]'), [true, true, true, true]);
  await win('w.maximize()');
  await until('w.isMaximized()', true);
  await win('w.unmaximize()');
  await until('w.isMaximized()', false);

  // every ship from the list, then all the pages in a row
  await page.click('#toShips');
  await page.waitForSelector('[data-ship]');
  const ids = await page.$$eval('[data-ship]', (b) => b.map((x) => x.dataset.ship));
  assert.equal(ids.length, 20);
  await shot('ships');
  await page.click('[data-ship=starhopper]');
  for (let i = 0; i < ids.length; i++) {
    const id = await page.getAttribute('[data-page]', 'data-page');
    const seen = await page.evaluate(() => ({
      rows: document.querySelectorAll('.paper .row').length, science: document.querySelectorAll('.science li').length,
      wide: document.querySelector('.paper').scrollWidth - document.querySelector('.paper').clientWidth,
    }));
    assert.ok(seen.rows >= 5 && seen.science >= 3 && seen.wide <= 0, `${id} ${JSON.stringify(seen)}`);
    if (process.env.SHOTS && ['starhopper', 'heliotrope', 'v3', 'its2016', 'emberlance', 'thunderhead', 'lantern'].includes(id)) { await live(); await shot(`page-${id}`); }
    ids.splice(ids.indexOf(id), 1, null);
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction((was) => document.querySelector('[data-page]').dataset.page !== was, id);
  }
  assert.ok(ids.every((x) => x === null), `pages never reached: ${ids.filter(Boolean)}`);

  // the invented ships: every paper and data sheet opens, fits, and says it is invented
  const wide = () => page.evaluate(() => document.getElementById('app').scrollWidth - innerWidth);
  for (const id of ['emberlance', 'thunderhead', 'lantern']) {
    await page.evaluate((h) => { location.hash = `ship/${h}`; }, id);
    await page.waitForSelector(`[data-page=${id}] .facts`);
    assert.match(await page.textContent('.paper'), /Written for this app/);
    await page.locator('.facts').first().scrollIntoViewIfNeeded();
    await shot(`facts-${id}`);
    await page.locator('.papers').scrollIntoViewIfNeeded();
    await shot(`record-${id}`);
    await page.click('[data-paper]');
    for (const n of [1, 2]) {
      await page.waitForFunction((k) => location.hash.endsWith(`/${k}`) && document.querySelector('.doc .curve'), n);
      assert.match(await page.textContent('.doc .stamp'), /Invented for this app/);
      assert.ok(await wide() <= 0);
      await shot(`paper-${id}-${n}`);
      if (n === 1) await page.click('#other');
    }
    await page.keyboard.press('Escape');
    await page.click(`[data-page=${id}] #sheet`);
    await page.waitForSelector('[data-doc=sheet] dd');
    await shot(`sheet-${id}`);
    await page.click('#back');
    await page.waitForSelector(`[data-page=${id}]`);
  }

  // loading a ship is remembered, and the way back leads home
  await page.evaluate(() => { location.hash = 'ship/v2'; });
  await page.waitForSelector('[data-page=v2]');
  await page.click('#load');
  assert.equal(await page.evaluate(() => localStorage.getItem('starship.ship')), 'v2');
  await page.keyboard.press('Escape');
  await page.waitForSelector('[data-ship=v2] .on');
  await page.click('#back');
  await page.waitForFunction(() => document.querySelector('.home .now')?.textContent.includes('Starship V2'));

  await page.click('#toMissions');
  await page.waitForSelector('.log');
  assert.equal(await page.$$eval('.log li', (l) => l.length), 27);
  await shot('missions');
  // each kind of ship offers its own scenes
  const scenes = async (id) => {
    await page.evaluate((h) => { location.hash = `ship/${h}`; }, id);
    await page.click(`[data-page=${id}] #pick`);
    await page.waitForSelector('.play');
    return page.$$eval('.play [data-scene]', (b) => b.map((x) => x.dataset.scene).join());
  };
  assert.equal(await scenes('starhopper'), 'launch,pilotHop,fly,look,walk');
  assert.equal(await scenes('sn10'), 'launch,safe,pilotHop,pilotFlip,fly,look,walk');
  await shot('missions-sn10');
  assert.equal(await scenes('its2016'), 'launch,pilotLaunch,pilotCatch,pilotBarge,fly,look,walk');
  assert.equal(await scenes('heliotrope'), 'launch,pilotOrbit,pilotFlip,fly,look,walk');
  assert.equal(await scenes('emberlance'), 'launch,pilotOrbit,pilotFlip,fly,look,walk');
  assert.equal(await scenes('v2'), 'launch,tower,pilotLaunch,pilotCatch,pilotBarge,pilotArms,fly,look,walk');
  await page.keyboard.press('Escape');
  await page.click('#toSettings');
  await page.click('fieldset label:nth-of-type(4)');
  assert.equal(await page.evaluate(() => localStorage.getItem('starship.quality')), 'ultra');
  await page.selectOption('#skyPick', 'sunset');
  assert.equal(await page.evaluate(() => localStorage.getItem('starship.sky')), 'sunset');
  await shot('settings');

  // the smoke simulation has a page of its own, kept where the scenes read it
  const kept = () => page.evaluate(() => JSON.parse(localStorage.getItem('starship.effects') || '{}'));
  await page.click('#toSmoke');
  await page.waitForSelector('.smoke [name="gas.spread"]');
  await page.fill('.smoke [aria-label=Density]', '150');
  await page.keyboard.press('Tab');
  await page.click('label.switch:has([name="gas.on"])');
  await page.selectOption('[name="gasCost.grid"]', 'low');
  assert.deepEqual(await kept(), { 'gas.on': false, 'gasLook.density': 1.5, 'gasCost.grid': 'low' });
  await shot('smoke');
  await page.click('#smokeReset');
  assert.deepEqual(await kept(), {});
  await page.keyboard.press('Escape');
  await page.waitForSelector('#toSmoke');
  await page.click('label.switch:has([name="starship.fullscreen"])');
  await until('w.isFullScreen()', true);
  await page.click('label.switch:has([name="starship.fullscreen"])');
  await until('w.isFullScreen()', false);

  // a game controller alone: to the smoke page, move a slider, read a ship, and back
  await page.evaluate(() => {
    const pad = { index: 0, connected: true, buttons: Array.from({ length: 17 }, () => ({ pressed: false })), axes: [0, 0, 0, 0] };
    navigator.getGamepads = () => [pad];
    const frames = (n) => new Promise((done) => { const f = () => (n-- ? requestAnimationFrame(f) : done()); f(); });
    window.tap = async (i) => { await frames(2); pad.buttons[i].pressed = true; await frames(2); pad.buttons[i].pressed = false; await frames(2); };
    window.lean = async (v, ms) => { pad.axes[3] = v; await new Promise((r) => setTimeout(r, ms)); pad.axes[3] = 0; await frames(2); };
    location.hash = 'home';
  });
  const [A, B, DOWN, RIGHT] = [0, 1, 13, 15];
  const tap = (i) => page.evaluate((n) => window.tap(n), i);
  const at = () => page.evaluate(() => document.activeElement.id || document.activeElement.name || document.activeElement.textContent);
  const downTo = async (id) => { for (let i = 0; i < 20 && (await at()) !== id; i++) await tap(DOWN); assert.equal(await at(), id); };
  await page.waitForSelector('#toSettings');
  await downTo('toSettings');
  assert.ok(await page.evaluate(() => document.activeElement.classList.contains('padnav-focus')), 'a ring shows the place');
  await shot('pad-home');
  await tap(A);
  await page.waitForSelector('#skyPick');
  await downTo('skyPick');
  const sky = await page.inputValue('#skyPick');
  await tap(A);
  assert.notEqual(await page.evaluate(() => localStorage.getItem('starship.sky')), sky);
  await downTo('toSmoke');
  await tap(A);
  await page.waitForSelector('.smoke [name="gas.spread"]');
  await downTo('set-gas-spread');
  await tap(RIGHT);
  assert.ok((await kept())['gas.spread'] > 1, 'left and right move a slider');
  await shot('pad-smoke');
  await page.click('#smokeReset');
  await tap(B);
  await page.waitForSelector('#toSmoke');
  await tap(B);
  await page.waitForSelector('.home');
  await page.evaluate(() => { location.hash = 'ship/v3'; });
  await page.waitForSelector('[data-page=v3]');
  await page.evaluate(() => window.lean(1, 500));
  assert.ok(await page.evaluate(() => document.querySelector('.paper').scrollTop > 100), 'the right stick scrolls a page');
  await tap(DOWN);
  assert.ok(await page.evaluate(() => !!document.activeElement.closest('.paper, .turn')));
  await tap(B);
  await page.waitForSelector('[data-ship=v3]');

  // the smallest window still shows everything without scrolling sideways
  await win('w.setSize(960, 540)');
  await page.waitForFunction(() => innerWidth < 1000);
  for (const v of ['home', 'ships', 'missions', 'settings', 'smoke', 'ship/v3', 'ship/lantern', 'paper/lantern/1', 'sheet/thunderhead']) {
    await page.evaluate((h) => { location.hash = h; }, v);
    await page.waitForTimeout(150);
    assert.ok(await page.evaluate(() => document.getElementById('app').scrollWidth <= innerWidth), v);
    await shot(`small-${v.replaceAll('/', '-')}`, 600);
  }
  // a made-up address or a bad stored choice never breaks the screen
  await page.evaluate(() => { localStorage.setItem('starship.ship', '__proto__'); localStorage.setItem('starship.quality', 'x'); location.hash = 'paper/nope/9'; });
  await page.waitForSelector('[data-page=v3]');
  await page.evaluate(() => { location.hash = 'settings'; });
  await page.waitForSelector('[name=quality]:checked');
  assert.deepEqual(errors, []);
  console.log('start screen: ok');
} finally {
  await app.close();
  fs.rmSync(user, { recursive: true, force: true });
}
