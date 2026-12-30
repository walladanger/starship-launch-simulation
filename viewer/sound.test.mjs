// What is heard, when, and how loud; no sound device needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const { outputFiles } = await esbuild.build({
  stdin: { contents: "export * from './sound/mix.js'; export { noise } from './sound/synth.js'; export { setLanding, T_START, T_END } from './flight.js'; export { TUNE, setTune, resetTune } from './fx/tuning.js';", resolveDir: fileURLToPath(new URL('.', import.meta.url)) },
  bundle: true, format: 'esm', target: 'node20', write: false, logLevel: 'error', loader: { '.bin': 'binary' },
});
const { mixAt, loudness, bangs, bangsHeard, calls, noise, setLanding, T_START, T_END, TUNE, setTune, resetTune } = await import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`);
const S = TUNE.sound;
const at = (d) => [d, 20, 0];

test('engines are silent before ignition, loudest near by, and fade with distance', () => {
  assert.equal(mixAt(-5, at(300), S).rumble, 0);
  const loud = [300, 1000, 5000, 20000].map((d) => mixAt(9 + d / 350, at(d), S).rumble);
  assert(loud[0] > 0.8, `${loud}`);
  for (let i = 1; i < loud.length; i++) assert(loud[i] < loud[i - 1] * 0.85 && loud[i] > 0.01, `${loud}`);
  assert(loudness(3 / 33, 1000) < loudness(1, 1000));
});

test('a far listener sees the launch first and hears it later', () => {
  const ears = at(3500); // ten seconds away
  assert.equal(mixAt(3, ears, S).rumble, 0);
  assert(mixAt(12, ears, S).rumble > 0.2);
  assert(mixAt(3, ears, { ...S, delay: false }).rumble > 0.2);
});

test('distance takes the high notes, and few engines sound higher than many', () => {
  assert(mixAt(25, at(6000), S).cut < mixAt(9, at(300), S).cut / 5);
  const burn = mixAt(392, at(400), S);
  assert(burn.rumble > 0.1 && burn.pitch > 1.4, JSON.stringify(burn));
});

test('the water is heard while it runs, and only if it is on', () => {
  assert.equal(mixAt(-9, at(250), S).water, 0);
  assert(mixAt(-4.5, at(250), S).water > 0.4);
  assert.equal(mixAt(60, at(250), S).water, 0);
  assert(mixAt(386, at(250), S).water > 0.3, 'also at the catch');
  setTune('water.on', false);
  assert.equal(mixAt(-4.5, at(250), S).water, 0);
  resetTune();
});

test('every level is a number between 0 and 1 all the way through', () => {
  for (const landing of ['barge', 'tower']) {
    setLanding(landing);
    for (let t = T_START; t < T_END; t += 0.5) {
      const m = mixAt(t, at(500), S);
      for (const k of ['rumble', 'roar', 'crackle', 'water', 'vents', 'wind', 'hull']) assert(m[k] >= 0 && m[k] <= 1, `${k} ${m[k]} at ${t}`);
      assert(m.cut > 100 && m.pitch >= 1 && m.pitch < 3 && m.from.every(Number.isFinite), `at ${t}`);
    }
  }
  setLanding('barge');
});

test('bangs: each is heard once, and both vehicles bring a sonic boom', () => {
  for (const landing of ['barge', 'tower']) {
    setLanding(landing);
    const kinds = bangs().map((b) => b.kind);
    assert.equal(kinds.filter((k) => k === 'boom').length, 2, landing);
    let heard = 0;
    for (let t = -5; t < 5; t += 1 / 60) heard += bangsHeard(t, t + 1 / 60, at(300), S).length;
    assert.equal(heard, 3, 'three groups of engines light');
  }
  setLanding('barge');
});

test('the calls count down, name the events in order, and leave time to speak', () => {
  for (const landing of ['barge', 'tower']) {
    setLanding(landing);
    const all = calls();
    assert.deepEqual(all.filter((c) => c.t >= -10 && c.t < 0).map((c) => c.text), ['ten', 'nine', 'eight', 'seven', 'six', 'five', 'four', 'three', 'two', 'one']);
    assert(all.some((c) => /Liftoff/.test(c.text)) && all.some((c) => /caught/.test(c.text)));
    for (let i = 1; i < all.length; i++) assert(all[i].t - all[i - 1].t > 0.9, `${all[i - 1].text} / ${all[i].text}: ${(all[i].t - all[i - 1].t).toFixed(1)} s`);
  }
  setLanding('barge');
});

test('the noise is the same every time, loops without a click, and crackles upward', () => {
  for (const kind of ['white', 'pink', 'brown', 'crackle']) {
    const a = noise(kind, 40000, 20000);
    assert.deepEqual(a, noise(kind, 40000, 20000));
    assert(a.every(Number.isFinite));
  }
  const b = noise('brown', 40000, 20000);
  assert(Math.abs(b[0] - b[39999]) < 0.05, 'the loop closes');
  const c = noise('crackle', 100000, 20000);
  const up = Math.max(...c);
  const down = -Math.min(...c);
  assert(up / down > 1.6 && up / down < 5, `${up} / ${down}`);
});
