/* Quick checks on the launch-effect data (no browser): node tools/fxtest.mjs */
import assert from 'node:assert/strict';
import { PROPELLANTS, jetAt } from '../viewer/fx/plumePhysics.js';
import { waterRows } from '../viewer/fx/water.js';
import { boosterThrottle, boosterEngines, cloudAt, gimbalAt, T_IGNITION, T_DELUGE } from '../viewer/fx/launchState.js';

for (const [k, p] of Object.entries(PROPELLANTS)) {
  let last = jetAt(0, p);
  for (let alt = 2000; alt <= 60000; alt += 2000) {
    const j = jetAt(alt, p);
    assert(j.expansion >= last.expansion && j.cell >= last.cell, `${k}: plume must widen and diamonds stretch with altitude`);
    last = j;
  }
}
const sl = jetAt(0, PROPELLANTS.methalox).expansion;
assert(sl > 0.8 && sl < 1.0, 'Raptor is slightly over-expanded at sea level');

assert.equal(boosterThrottle(T_IGNITION - 0.1, 0.2), 0, 'no flame before ignition');
assert.equal(cloudAt(T_DELUGE - 0.1).density, 0, 'no steam before the water starts');
assert(cloudAt(T_IGNITION - 0.5).density > 0, 'mist before ignition');
assert(cloudAt(12).radius > 300, 'cloud reaches the ~320 m the FAA reported');
assert(cloudAt(3).height > 145, 'smoke stands over the top of Starship just after liftoff');
let prev = cloudAt(20);
for (let t = 25; t <= 165; t += 5) {
  const c = cloudAt(t);
  assert(c.radius >= prev.radius && c.height <= prev.height && c.density <= prev.density, 'smoke sinks, spreads and thins');
  prev = c;
}
assert.equal(waterRows(T_DELUGE - 0.1, 2000).length, 0, 'no water before the deluge');
const jets = waterRows(T_IGNITION, 2000);
assert(jets.length > 500 && jets.every((d) => d[1] > 0 && d[1] < 45), 'water jets stay near the mount before ignition');
const reach = (rows) => Math.max(...rows.map((d) => Math.hypot(d[0], d[2])));
assert(reach(waterRows(-1, 2000)) > 2 * reach(jets), 'exhaust throws the water outward');
assert.deepEqual(waterRows(-4, 500), waterRows(-4, 500), 'water repeats exactly');
assert.deepEqual(boosterEngines(20), [1, 1, 1]);
assert.deepEqual(boosterEngines(120), [1, 1, 0], 'boostback on 13 engines');
assert.deepEqual(boosterEngines(187), [1, 0, 0], 'catch on 3 engines');
for (let t = -12; t < 195; t += 0.25) {
  for (const g of gimbalAt((x) => Math.sin(x), t)) assert(Math.abs(g) <= Math.tan(Math.PI / 20) + 1e-9, 'gimbal limit');
}
console.log('fx checks passed');
