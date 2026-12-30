/* Quick checks on the launch-effect data (no browser): node tools/fxtest.mjs */
import assert from 'node:assert/strict';
import { PROPELLANTS, jetAt } from '../viewer/fx/plumePhysics.js';
import { mistAt } from '../viewer/fx/mist.js';
import { waterRows } from '../viewer/fx/water.js';
import { boosterThrottle, boosterEngines, cloudAt, smokeLayers, T_CATCH_BURN, gimbalAt, T_IGNITION, T_DELUGE } from '../viewer/fx/launchState.js';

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
for (let t = -12; t < 195; t += 0.25) {
  for (const g of gimbalAt((x) => Math.sin(x), t)) assert(Math.abs(g) <= Math.tan(Math.PI / 20) + 1e-9, 'gimbal limit');
}
// smoke has to travel: billows may never jump back, fade in lockstep or stand still
for (const [a, b] of [[T_DELUGE + 0.1, 300], [T_CATCH_BURN + 0.1, T_CATCH_BURN + 85]]) {
  let was = smokeLayers(a);
  for (let t = a + 1 / 60; t < b; t += 1 / 60) {
    const now = smokeLayers(t);
    assert(Math.abs(now[0].w + now[1].w - 1) < 1e-9, 'layer weights add to 1');
    for (const l of now) {
      const o = was.find((x) => x.id === l.id);
      if (!o) { assert(l.w < 0.02, 'a new layer starts unseen'); continue; }
      assert(l.turn >= o.turn, 'stirring never runs backwards');
      assert(Math.abs(l.w - o.w) < 0.08 && Math.abs(l.sx / o.sx - 1) < 0.08 && Math.abs(l.sy / o.sy - 1) < 0.12, `smoke jumps at ${t}`);
    }
    for (const o of was) if (!now.some((x) => x.id === o.id)) assert(o.w < 0.02, 'an old layer leaves unseen');
    was = now;
  }
}
// cold mist: only while the vehicle is loaded and on the pad, and it never snaps
assert.deepEqual([mistAt(-30).ground, mistAt(-30).hull, mistAt(-30).farm], [0, 0, 0], 'no mist while the ship is being stacked');
assert(mistAt(-12).ground > 0.99 && mistAt(-12).hull > 0.99 && mistAt(-12).farm > 0.99, 'full mist for the count');
assert.equal(mistAt(2).hull, 0, 'the engines blow the hull clear');
assert.equal(mistAt(400).ground + mistAt(400).farm, 0, 'no cold mist at the landing');
for (let t = -25, was = mistAt(t); t < 12; t += 1 / 60) {
  const now = mistAt(t);
  for (const [k, lim] of [['ground', 0.02], ['hull', 0.02], ['farm', 0.02], ['radius', 0.4], ['height', 0.4]]) assert(Math.abs(now[k] - was[k]) < lim, `mist ${k} snaps at ${t}`);
  now.layers.forEach((l, i) => {
    assert(l[1] < 0.02 || Math.abs(l[0] - was.layers[i][0]) < 0.1, 'a layer of billows only starts over unseen');
  });
  assert(Math.abs(now.layers[0][1] + now.layers[1][1] - 1) < 1e-9, 'layer weights add to 1');
  was = now;
}
console.log('fx checks passed');
