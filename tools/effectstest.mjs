/* Effects menu check (F6): mouse and keyboard, saving, looping, and that the
 * settings reach the picture and never the recorded one.
 *
 *   CHROME_PATH=... node tools/effectstest.mjs [folder for screenshots]
 */
import assert from 'node:assert/strict';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(path.join(root, 'desktop/package.json'))('playwright-core');
const shots = process.argv[2];
const b = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/opt/pw-browsers/chromium',
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog', '--no-sandbox'],
});
const ctx = await b.newContext({ viewport: { width: 900, height: 620 } }); // one storage for every page
const errs = [];
async function open(query) {
  const p = await ctx.newPage();
  p.setDefaultTimeout(200000);
  p.on('pageerror', (e) => errs.push(e.stack));
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await p.addInitScript(() => { window.said = []; window.speechSynthesis.speak = (u) => window.said.push(u.text); }); // no voice during tests
  await p.goto(`${pathToFileURL(path.join(root, 'starship-viewer.html'))}?${query}&fxq=0.2&fxsteps=24&skyq=0.2`, { waitUntil: 'commit' });
  await p.waitForFunction('window.BRAIN && (BRAIN.ready || BRAIN.error)', null, { polling: 300 });
  assert.equal(await p.evaluate('BRAIN.error'), null);
  return p;
}
const changed = (p) => p.evaluate('BRAIN.effects.changed()');
const waitFor = (p, js) => p.waitForFunction(js, null, { polling: 100 });
/** Real clicks wait for frames that take seconds on the processor alone. */
const click = (p, sel, text = '') => p.evaluate(([s, t]) => [...document.querySelectorAll(s)].find((n) => n.textContent.includes(t)).click(), [sel, text]);

try {
  const p = await open('anim=1');
  await p.evaluate('BRAIN.anim.play(), BRAIN.anim.pause(), BRAIN.anim.seek(3)');
  assert.equal(await p.isVisible('.fxm'), false);
  await p.keyboard.press('F6');
  await p.waitForSelector('.fxm', { state: 'visible' });
  assert.equal(await p.locator('.fxm details').count(), 17);

  // sound: starts with the first key press, M switches it, and the calls are spoken
  await waitFor(p, "BRAIN.sound.state === 'running'");
  await p.keyboard.press('m');
  assert.equal(await p.evaluate('BRAIN.effects.TUNE.sound.on'), false);
  await waitFor(p, "document.querySelector('[data-tool=sound]')?.getAttribute('aria-label') === 'Sound is off (M)'");
  await p.keyboard.press('m');
  assert.deepEqual(await changed(p), {});
  await p.evaluate('BRAIN.anim.seek(1), BRAIN.anim.play()');
  await waitFor(p, 'said.length > 0 || BRAIN.anim.state.t > 4');
  assert.deepEqual(await p.evaluate('said'), ['Liftoff!']);
  await p.evaluate('BRAIN.anim.pause(), BRAIN.anim.seek(3)');
  const rms = await p.evaluate(async () => {
    const [l] = await BRAIN.sound.render(2, 4, () => [300, 20, 0], 16000);
    return Math.sqrt(l.reduce((a, x) => a + x * x, 0) / l.length);
  });
  assert.ok(rms > 0.1 && rms < 0.6, `loudness at liftoff is ${rms}`);

  // open a section, move a slider from the keyboard, see it reach the effect
  await click(p, '.fxm-tabs button', 'Fire and smoke');
  await click(p, '.fxm summary', 'Flames');
  const was = await p.evaluate('BRAIN.fx.uniforms.uProp.value.w');
  await p.focus('.fxm input[type=range][aria-label=Brightness]');
  await p.keyboard.press('ArrowRight');
  await waitFor(p, '"flame.bright" in BRAIN.effects.changed()');
  assert.ok(await p.evaluate('BRAIN.fx.uniforms.uProp.value.w') > was);
  // typing a number; letters in a box never reach the launch controls
  await p.fill('#fxm-flame-length', '1.7');
  await p.keyboard.press('Enter');
  await waitFor(p, 'BRAIN.effects.TUNE.flame.length === 1.7');
  await p.focus('.fxm-search');
  await p.keyboard.type('vpt diamond');
  assert.equal(await p.evaluate('BRAIN.walkState().on || BRAIN.anim.state.playing'), false);
  await p.fill('.fxm-search', 'diamond');
  assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.fxm-row label')].filter((n) => n.offsetParent).map((n) => n.textContent)), ['Shock diamonds', 'Diamond spacing']);
  await p.fill('.fxm-search', '');

  // a named set, then normal, then the set again
  await p.fill('.fxm footer input', 'Test look');
  await p.keyboard.press('Enter');
  await click(p, '.fxm header button', 'Reset all');
  assert.deepEqual(await changed(p), {});
  await click(p, '.fxm footer button', 'Load');
  assert.equal((await changed(p))['flame.length'], 1.7);
  await click(p, '.fxm footer button', 'Paste');
  await p.fill('.fxm textarea', 'rubbish');
  await click(p, '.fxm footer button', 'Use');
  assert.match(await p.textContent('.fxm-say'), /not a set/);
  assert.equal((await changed(p))['flame.length'], 1.7, 'a bad paste changes nothing');
  if (shots) await p.screenshot({ path: path.join(shots, 'effects.jpg'), type: 'jpeg' });

  // looping comes back to the start; stepping away by hand ends it
  await p.evaluate('BRAIN.effects.panel.loop("water")');
  await p.evaluate('BRAIN.anim.seek(6.2)');
  await waitFor(p, 'BRAIN.anim.state.t < 0');
  await p.evaluate('BRAIN.anim.pause(), BRAIN.anim.seek(100)');
  await waitFor(p, '!BRAIN.effects.panel.looping');
  await p.keyboard.press('Escape');
  assert.equal(await p.isVisible('.fxm'), false);
  await p.waitForTimeout(500); // saved a moment after the last change
  await p.close();
  console.log('launch: ok');

  await Promise.all([
    (async () => {
      const q = await open('');
      assert.equal((await changed(q))['flame.length'], 1.7, 'kept for next time');
      await q.keyboard.press('F6');
      await q.waitForSelector('.fxm', { state: 'visible' });
      assert.equal(await q.locator('.fxm details').count(), 3, 'no launch here, so only light, site and performance');
      await q.evaluate(() => BRAIN.effects.set('life.clear', true));
      await q.close();
      console.log('look: ok');
    })(),
    (async () => {
      const q = await open('shot=1&anim=1');
      assert.deepEqual(await changed(q), {}, 'recorded pictures never depend on the menu');
      await q.keyboard.press('F6');
      assert.equal(await q.locator('.fxm').count(), 0);
      await q.close();
      console.log('recorded: ok');
    })(),
  ]);
  assert.deepEqual(errs, []);
} finally {
  await b.close();
}
