/* The plain numbers of the smoke simulation: what the engines let into the air,
 * and the steps and the box it is worked out in. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { VOLUME, FLOW, jetSpeed, ageOf, stepAt, boxAt, cloudOf, sourceAt, patternsAt, keptAges, LIFE } from './fx/gasPhysics.js';
import { SIZES, howFrom } from './fx/gas.js';
import { TUNE, SECTIONS, TABS } from './fx/tuning.js';
import { T_CATCH_BURN, T_IGNITION } from './fx/launchState.js';
import { boosterAt } from './flight.js';

const at = (t) => { const v = boosterAt(t); return { alt: v.alt, thrust: v.thr * 2.25e6 * v.lit.reduce((n, l, k) => n + l * [3, 10, 20][k], 0), x: v.east, z: v.z || 0 }; };
const stand = at(-8).alt;

test('gas let in follows from the thrust', () => {
  assert(FLOW > 22000 && FLOW < 24000, 'about 23 tonnes a second');
  // the same gas at 1200 K, worked out the other way round, by its density
  const exhaust = FLOW / ((101325 * 0.022) / (8.314 * 1200));
  assert(VOLUME > exhaust && VOLUME < exhaust * 1.4, 'the rest is steam');
});

test('a free jet halves its speed in twice the distance, and grows with the root of the thrust', () => {
  assert(Math.abs(jetSpeed(400, 1) / jetSpeed(800, 1) - 2) < 1e-9);
  assert(Math.abs(jetSpeed(600, 1) / jetSpeed(600, 0.25) - 2) < 1e-9);
  assert.equal(jetSpeed(5, 1), 300, 'held at what the grid can carry');
});

test('the source follows the flight', () => {
  const src = (t) => sourceAt(t, at(t), { ground: stand });
  assert.equal(src(T_IGNITION - 1).power, 0);
  assert(src(T_IGNITION - 1).water > 0.9, 'water runs before the engines');
  assert(src(0).power > 0.9 && src(0).trench > 0.9, 'on the mount it all goes down the trench');
  assert(src(14).trench < src(0).trench * 0.4, 'the trench is left behind');
  assert(src(8).pad > 0.9, 'and the pad takes it instead');
  assert.equal(src(60).reach, 0, 'from high up nothing reaches the ground');
});

test('steps: whole numbers of them, each beginning where the last one ended', () => {
  for (const rate of [8, 13, 20, 33]) {
    let was = -1;
    for (let n = 0; n < 1500; n++) {
      const a = ageOf(n, rate);
      assert(a > was);
      was = a;
      assert.equal(stepAt(a + 1e-4, rate), n, `rate ${rate}, step ${n}`);
    }
    assert(Math.abs(ageOf(stepAt(22.001, rate), rate) - 22) < 2 / rate, 'the lengths change near 22 s');
  }
});

test('the box only ever grows, and smoothly', () => {
  for (const id of ['launch', 'catch']) {
    let was = boxAt(0, { id });
    for (let a = 0.1; a < 300; a += 0.1) {
      const b = boxAt(a, { id });
      assert(b.span[0] >= was.span[0] && b.span[1] >= was.span[1]);
      assert(b.span[0] - was.span[0] < 10, 'no jumps');
      was = b;
    }
  }
  assert(boxAt(4).span[0] / 128 < 1.6, 'fine cells when the engines light');
});

test('two clouds: the launch and the catch', () => {
  assert.equal(cloudOf(-20), null);
  assert.equal(cloudOf(0).id, 'launch');
  assert.equal(cloudOf(T_CATCH_BURN + 1).id, 'catch');
  assert.equal(cloudOf(T_CATCH_BURN + LIFE.catch + 1), null);
});

test('patterns are swapped only while they do not show', () => {
  let was = patternsAt(0);
  for (let a = 0.02; a < 300; a += 0.02) {
    const now = patternsAt(a);
    assert(Math.abs(now[0].w + now[1].w - 1) < 1e-9);
    for (const i of [0, 1]) if (now[i].id !== was[i].id) assert(now[i].w < 0.02 && was[i].w < 0.02, `seen at ${a}`);
    was = now;
  }
});

test('grids divide evenly, kept moments lie in order', () => {
  for (const [x, y, z, w] of Object.values(SIZES)) assert(x % 4 === 0 && y % 4 === 0 && z % 4 === 0 && (y / 2) % 1 === 0 && w === 8);
  const k = keptAges(5);
  assert(k.every((v, i) => !i || v > k[i - 1]) && k[0] > 4);
});

test('the settings have a page of their own, and looks do not start the gas again', () => {
  const page = TABS.find((x) => x.id === 'gas');
  assert.deepEqual(page.sections, ['gas', 'gasLook', 'gasCost']);
  for (const id of page.sections) assert(SECTIONS.some((s) => s.id === id));
  const how = () => howFrom({ ...TUNE.gas, ...TUNE.gasCost }, { grid: 'high' });
  const key = how().key;
  TUNE.gasLook.density = 2; TUNE.gasCost.keep = 2;
  assert.equal(how().key, key);
  TUNE.gas.swirl = 2;
  assert.notEqual(how().key, key);
  TUNE.gasLook.density = TUNE.gas.swirl = 1; TUNE.gasCost.keep = 5;
  assert.equal(howFrom({ ...TUNE.gas, ...TUNE.gasCost, grid: 'low' }, { grid: 'high' }).grid, 'low');
});
