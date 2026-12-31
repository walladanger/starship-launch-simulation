/* Flying check in a real browser: starts a flight from the launch bar, and shows
 * the key guide for the keyboard, an Xbox and a PlayStation controller. The
 * controllers are faked, so rumble and Bluetooth still need a real one.
 *
 *   node tools/pilottest.mjs [folder for screenshots]
 *   PARTS=panels,keys,pads,card runs a subset, so parts can run side by side
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(path.join(root, 'desktop/package.json'))('playwright-core');
const shots = process.argv[2];
const parts = (process.env.PARTS || 'panels,keys,pads,card').split(',');
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog', '--no-sandbox'],
});
try {
  const p = await b.newPage({ viewport: { width: 1024, height: 576 } });
  p.setDefaultTimeout(200000);
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.stack));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.addInitScript(() => {
    window.speechSynthesis.speak = () => {}; // no voice during tests
    // drawing in software fills every core; a pause between frames leaves room for the clicks
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (f) => setTimeout(() => raf(f), 300);
    window.pads = [];
    navigator.getGamepads = () => window.pads;
    window.shakes = [];
    window.plug = (index, id) => {
      const pad = {
        id, index, connected: true, mapping: 'standard', axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 18 }, () => ({ pressed: false, value: 0 })),
        vibrationActuator: { playEffect: async (_kind, o) => { window.shakes.push(o); } },
      };
      window.pads[index] = pad;
      window.dispatchEvent(Object.assign(new Event('gamepadconnected'), { gamepad: pad }));
    };
    window.press = (index, n, on) => { window.pads[index].buttons[n] = { pressed: on, value: on ? 1 : 0 }; };
  });
  const open = async (query) => {
    await p.goto(`${pathToFileURL(path.join(root, 'starship-viewer.html'))}?anim=1&${query}&fxq=0.2&fxsteps=24&skyq=0.2&aa=0`, { waitUntil: 'commit' });
    await p.waitForFunction('window.BRAIN && (BRAIN.ready || BRAIN.error)', null, { polling: 300 });
    assert.equal(await p.evaluate('BRAIN.error'), null);
    await p.evaluate(() => BRAIN.setQuality('phone')); // the lightest to draw
    if (query) await p.waitForSelector('.pilot .card', { state: 'visible' });
  };
  // slow drawing must not decide the result, so wait for frames, not seconds
  const frames = async (k) => p.waitForFunction((n) => BRAIN.frames >= n, (await p.evaluate('BRAIN.frames')) + k, { polling: 100 });
  const waitFor = (js) => p.waitForFunction(js, null, { polling: 100 });
  const snap = async (n) => { if (shots) await p.screenshot({ path: path.join(shots, `pilot-${n}.jpg`), type: 'jpeg', timeout: 200000 }); step(n); };
  const began = Date.now();
  const step = (text) => console.log(`${((Date.now() - began) / 1000).toFixed(0)} s: ${text}`);
  const guide = () => p.evaluate(() => [...document.querySelectorAll('.pilot .rig, .pilot .lanes')].filter((n) => n.offsetParent).map((n) => n.className).join());
  const panelOpen = () => p.isVisible('.pop[data-panel=camera]');
  const pad = async (index, n) => { // down for a few frames, as a thumb would
    await p.evaluate(([i, k]) => press(i, k, true), [index, n]);
    await frames(2);
    await p.evaluate(([i, k]) => press(i, k, false), [index, n]);
    await frames(2);
  };

  if (parts.includes('panels')) {
    // watching the film, C is the camera panel
    await open('');
    await p.keyboard.press('c');
    assert.ok(await panelOpen(), 'C opens the camera panel');
    await snap('camera-panel');
    await p.keyboard.press('c');
    assert.ok(!(await panelOpen()), 'and shuts it');
    await p.evaluate(() => document.querySelector('[data-tool=mission]').click());
    // the landing to watch is also called barge
    await p.evaluate(() => [...document.querySelectorAll('.pop[data-panel=mission] button')].find((n) => n.textContent.includes('Land the ship on the barge')).click());
    await p.waitForSelector('.pilot .card', { state: 'visible' });
    await snap('briefing');
    assert.ok(await p.evaluate(() => {
      const r = document.querySelector('.pilot .card').getBoundingClientRect();
      return [[4, 4], [4, r.height - 4], [r.width / 2, r.height / 2]].every(([x, y]) => document.elementFromPoint(r.x + x, r.y + y)?.closest('.card'));
    }), 'the briefing lies on top');
    assert.ok(await p.evaluate(() => document.querySelector('.pilot .rig').offsetWidth < 380), 'the guide keeps to its corner');
  }

  if (parts.includes('keys')) {
    // flying, C is the engines
    await open('pilot=catch'); // the open sea takes 10 s a frame in software
    await p.keyboard.press('Enter');
    await p.waitForSelector('.pilot .card', { state: 'hidden' });
    assert.ok(await p.evaluate('BRAIN.anim.piloting'));
    assert.equal(await guide(), 'rig keycaps');
    await p.keyboard.press('c');
    assert.ok(!(await panelOpen()), 'flying, C is not the camera');
    await p.keyboard.down('e');
    await frames(3);
    assert.equal(await p.evaluate(() => [...document.querySelectorAll('.keycaps .tag.wrong')].length), 1, 'a key nobody asked for turns red');
    await snap('keyboard');
    // the tags belong above the keys, inside the guide
    assert.ok(await p.evaluate(() => {
      const box = document.querySelector('.keycaps').getBoundingClientRect();
      return [...document.querySelectorAll('.keycaps .tag')].filter((n) => n.textContent).every((n) => {
        const r = n.getBoundingClientRect();
        return r.left >= box.left - 8 && r.right <= box.right + 8 && r.top >= box.top && r.bottom <= box.bottom;
      });
    }), 'the tags are on the guide');
    await p.keyboard.up('e');
    await p.keyboard.press('g');
    assert.equal(await guide(), 'lanes', 'G shows the falling bars');
    await p.keyboard.press('g');
    assert.equal(await guide(), 'rig keycaps');
  }

  if (parts.includes('pads')) {
    // each controller takes over once it is touched, and shows its own guide
    await open('pilot=catch');
    await p.keyboard.press('Enter');
    for (const [i, id, kind, south] of [[0, 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)', 'xbox', 'A'], [1, 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'playstation', '✕']]) {
      await p.evaluate(([a, n]) => plug(a, n), [i, id]);
      await frames(2);
      await pad(i, 14); // D-pad left
      assert.equal(await p.evaluate('BRAIN.anim.input.device'), kind);
      assert.equal(await p.evaluate("BRAIN.anim.input.label('action')"), south);
      await frames(1);
      assert.equal(await guide(), `rig pad ${kind}`);
      await snap(kind);
    }
    const auto = await p.evaluate(() => BRAIN.anim.state.auto);
    await pad(1, 3); // triangle
    assert.equal(await p.evaluate(() => BRAIN.anim.state.auto), !auto, 'triangle switches the autopilot');
    await pad(1, 9); // Options
    assert.equal(await p.evaluate('BRAIN.anim.state.playing'), false, 'Options pauses');
    await pad(1, 8); // Create
    assert.equal(await p.evaluate('!!BRAIN.anim.pilot'), false, 'Create goes back to the film');
  }

  if (parts.includes('card')) {
    // a briefing with the controller: the D-pad picks a button, the cross presses it
    await open('pilot=launch');
    await p.evaluate(() => plug(0, 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)'));
    await frames(2);
    await pad(0, 15);
    await pad(0, 15);
    assert.equal(await p.evaluate(() => document.activeElement.textContent), 'Let the autopilot show me');
    await pad(0, 0);
    await p.waitForSelector('.pilot .card', { state: 'hidden' });
    assert.ok(await p.evaluate(() => BRAIN.anim.state.auto), 'the button picked, not the first one');
    await waitFor('shakes.some((s) => s.duration === 1600)');
    assert.ok(await p.evaluate('shakes.some((s) => s.duration === 2800)'), 'shakes when the engines light, and at liftoff');
    await snap('launch-by-autopilot');
  }
  assert.deepEqual(errs, []);
  console.log(`pilot test passed: ${parts}`);
} finally {
  await b.close();
}
