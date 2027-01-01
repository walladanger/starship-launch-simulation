/* Quick checks on the launch-effect data (no browser): node tools/fxtest.mjs */
import assert from 'node:assert/strict';
import { PROPELLANTS, jetAt } from '../viewer/fx/plumePhysics.js';
import { mistAt, mistBoxes, MIST_GLSL } from '../viewer/fx/mist.js';
import { waterRows } from '../viewer/fx/water.js';
import { KINDS, ROW, gasAt, pieceAt, throwDebris } from '../viewer/fx/debrisPhysics.js';
import { TRENCH, TRENCH_GLSL, fromTrench, inTrench, toTrench, trenchFloor } from '../viewer/trench.js';
import { boosterThrottle, boosterEngines, cloudAt, smokeLayers, T_CATCH_BURN, gimbalAt, T_IGNITION, T_DELUGE, WALL_DIR, wavesAt } from '../viewer/fx/launchState.js';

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
assert(cloudAt(9).height > 145 && cloudAt(9).dome < -0.99, 'two smoke walls taller than the vehicle, with the middle kept low');
let prev = cloudAt(20);
for (let t = 25; t <= 165; t += 5) {
  const c = cloudAt(t);
  assert(c.radius >= prev.radius && c.height <= prev.height && c.density <= prev.density, 'smoke sinks, spreads and thins');
  prev = c;
}
assert.equal(waterRows(T_DELUGE - 0.1, 2000).length, 0, 'no water before the deluge');
const jets = waterRows(T_IGNITION, 2000);
assert(jets.length > 500 && jets.every((d) => d[1] > TRENCH.floor && d[1] < 50), 'the water arcs out of the trench and stays low before ignition');
// two fans, one longer, as in the pad test filmed in April 2026
const fanOut = (s) => Math.max(...jets.map((d) => s * (d[0] * Math.cos(WALL_DIR) + d[2] * Math.sin(WALL_DIR))));
assert(fanOut(1) > 1.25 * fanOut(-1) && fanOut(-1) > 30, `fans reach ${fanOut(1)} and ${fanOut(-1)} m`);
assert(waterRows(T_CATCH_BURN - 1, 2000).length > 500 && waterRows(200, 2000).length === 0, 'water also runs for the catch, not between');
// vapour is dragged down, never up, and is gone at liftoff
for (let t = T_IGNITION; t < 1; t += 0.05) assert(mistAt(t + 0.05).top <= mistAt(t).top, 'the vapour only comes down');
assert(mistAt(T_IGNITION - 0.1).top > 100 && mistAt(-1.5).top < 95 && mistAt(0.3).top < 1, 'pulled down between ignition and liftoff');
// shockwaves: only at launch, until the rocket has left the pad
assert.equal(wavesAt(-4, 18, 0, 0).power, 0);
assert(wavesAt(3, 18, 1, 1).power > 0.95 && wavesAt(18, 800, 1, 1).power === 0 && wavesAt(390, 40, 0.8, 3 / 33).power === 0);
const reach = (rows) => Math.max(...rows.map((d) => Math.hypot(d[0], d[2])));
// the trench: one shape for ground, model and shaders
const [ts, tq] = toTrench(...fromTrench(17, -3));
assert(Math.abs(ts - 17) < 1e-9 && Math.abs(tq + 3) < 1e-9, 'trench coordinates turn back');
assert(Math.abs(trenchFloor(0) - TRENCH.ridge) < 1e-9 && trenchFloor(15) === TRENCH.floor && Math.abs(trenchFloor(40) - TRENCH.lip[1]) < 1e-9, 'ridge, floor and lip');
for (let s = -39.9; s < 40; s += 0.1) assert(Math.abs(trenchFloor(s) - trenchFloor(s + 0.1)) < 0.35, 'no steps in the trench floor');
assert(inTrench(0, 0) && !inTrench(-30.5, 9.5), 'the tower stands clear of the trench');
assert(TRENCH_GLSL.includes(TRENCH.floor.toFixed(4)));
const inGround = jets.filter(([x, y, z]) => (inTrench(x, z) ? y < trenchFloor(toTrench(x, z)[0]) - 0.01 : y < -1.2));
assert.equal(inGround.length, 0, 'no water inside the ground');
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
// the live view draws nothing where these boxes are out of the picture
const box4 = (x, y, z, w) => ({ value: { x, y, z, w } });
assert.equal(mistBoxes({ uMist: box4(0, 24, 6, 0), uMistB: box4(0, 0, 0, 0), uSpray: box4(0, 0, 1, 1) }).length, 0, 'clear air costs nothing');
const [blanket, hull] = mistBoxes({ uMist: box4(1, 60, 24, 1), uMistB: box4(1, 0, 20, 0), uSpray: box4(0, 0, 1, 1) });
const [fx, fz, hx, hz] = MIST_GLSL.match(/FARM = vec2\((.+?), (.+?)\), FARMH = vec2\((.+?), (.+?)\)/).slice(1).map(Number);
assert(blanket[0][0] <= fx - hx - 36 && blanket[0][2] <= fz - hz - 36, 'the blanket box holds the tank farm');
assert(hull[0][1] < 20 && hull[1][1] > 120, 'the hull box holds the booster');

// thrown rocks: on a flat site with the trench and one big tank
const flat = (x, z) => (inTrench(x, z) ? trenchFloor(toTrench(x, z)[0]) : 0);
const tank = [-60, 0, -160, 60, 30, -130];
const climb = (t) => Math.max(t - 2.2, 0) ** 2 * 0.7;
const run = (o) => { const j = throwDebris({ ground: flat, boxes: [tank], climb, ...o }); assert(j.step(), 'finishes in one go'); return j; };
const rocks = run({ amount: 0.25 });
const gas = [0, 0, 0];
assert(gasAt(30, 0, trenchFloor(30) + 1, 1, 0, gas)[0] > 300 && gas[2] > 50 && gasAt(-30, 0, trenchFloor(-30) + 1, 1, 0, gas)[0] < -300, 'gas runs out of both ends and up the ramps');
assert.deepEqual([...gasAt(30, 0, -5, 0, 0, gas)], [0, 0, 0], 'no gas without thrust');
const fast = { gravel: [], rock: [], slab: [] };
let farthest = 0;
for (const kind of Object.keys(KINDS)) {
  const S = rocks.sets[kind];
  assert(S.count > 0.4 * 0.25 * KINDS[kind].n && S.half.length === S.count, `${kind}: ${S.count} came loose`);
  const o = [0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < S.count; i++) {
    const a = S.start[i] * ROW, b = (S.start[i + 1] - 1) * ROW, R = S.rows;
    assert(R[a] >= T_IGNITION, 'nothing flies before the engines light');
    assert(!pieceAt(S, i, R[a] - 0.01, o) && pieceAt(S, i, 1e3, o));
    const size = Math.max(...S.half[i]);
    const on = o[1] - flat(o[0], o[2]);
    const roof = o[0] > tank[0] - 3 && o[0] < tank[3] + 3 && o[2] > tank[2] - 3 && o[2] < tank[5] + 3;
    assert((on > -0.1 && on < 1.8 * size + 0.1) || roof, `${kind} ${i} ends ${on} m above the ground`);
    let v = 0;
    for (let j = a; j <= b; j += ROW) {
      v = Math.max(v, Math.hypot(R[j + 4], R[j + 5], R[j + 6]));
      assert(j === a || R[j] >= R[j - ROW], 'time only runs forward');
      const [x, y, z] = [R[j + 1], R[j + 2], R[j + 3]];
      assert(!(x > tank[0] + 1 && x < tank[3] - 1 && y < tank[4] - 1 && z > tank[2] + 2.5 && z < tank[5] - 2.5), 'nothing flies through the tank');
    }
    fast[kind].push(v);
    farthest = Math.max(farthest, Math.hypot(o[0], o[2]));
  }
}
const median = (a) => a.sort((x, y) => x - y)[a.length >> 1];
assert(median(fast.gravel) > median(fast.rock) && median(fast.rock) > median(fast.slab), 'the lighter, the faster');
assert(median(fast.rock) > 35 && median(fast.rock) < 95, `rocks leave at ${median(fast.rock)} m/s; 62 to 90 were worked out for Flight 1`);
assert(farthest > 400 && farthest < 1100, `farthest piece lies ${farthest} m out; 817 m was found after Flight 1`);
// the same every time, whole or in parts, and more pieces never change the first ones
const again = throwDebris({ ground: flat, boxes: [tank], climb, amount: 0.25 });
while (!again.step(2));
assert.deepEqual(again.sets.rock.rows, rocks.sets.rock.rows);
const more = run({ amount: 0.5 });
assert.deepEqual([...more.sets.slab.rows.slice(0, 500)], [...rocks.sets.slab.rows.slice(0, 500)]);
// small rubble has its own amount and leaves the rest alone
const bare = run({ amount: 0.25, small: 0 });
assert(bare.sets.gravel.count === 0 && bare.sets.rock.count === rocks.sets.rock.count);
console.log('fx checks passed');
