import test from 'node:test';
import assert from 'node:assert/strict';
import { createFlight, OBSTACLES, FLIGHT, alarmAt } from './life/flock.js';
import { ROUTES, droneState } from './life/dronePaths.js';

const seeded = (a) => () => { a = (a * 16807) % 2147483647; return a / 2147483647; };
const make = (launch) => createFlight({ ground: () => -1, rng: seeded(71), launch, t0: launch ? -60 : 0 });
const inside = ([x, y, z], margin) => OBSTACLES.slice(0, 5).some(([ox, oz, r, top]) => y < top + margin && Math.hypot(x - ox, z - oz) < r + margin);

test('birds repeat exactly, whatever order the times are asked in', () => {
  const [a, b] = [make(true), make(true)];
  const one = a.sample(12.34, new Float32Array(a.count * 10));
  b.sample(90, new Float32Array(b.count * 10));
  assert.deepEqual(b.sample(12.34, new Float32Array(b.count * 10)), one);
});

test('birds stay above ground, out of the tower and within their speed', () => {
  for (const launch of [false, true]) {
    const f = make(launch);
    const o = new Float32Array(f.count * 10);
    for (let t = launch ? -60 : 0; t < 240; t += 0.5) {
      f.sample(t, o);
      f.birds.forEach((b, i) => {
        const q = o.subarray(i * 10, i * 10 + 10);
        assert.ok(q[1] > -0.8, `${b.kind} at height ${q[1]}`);
        assert.ok(!inside(q, 0), `${b.kind} hit something at t ${t}`);
        assert.ok(Math.hypot(q[3], q[4], q[5]) < FLIGHT[b.kind].speed[1] * 1.2);
      });
    }
  }
});

test('ignition scatters the birds, farther ones later', () => {
  assert.equal(alarmAt(-10, 200), 0);
  assert.ok(alarmAt(-1, 200) > 0.9);
  assert.ok(alarmAt(-2, 1500) < alarmAt(2, 1500));
  const f = make(true);
  const o = new Float32Array(f.count * 10);
  const mean = (t) => { f.sample(t, o); let s = 0; for (let i = 0; i < f.count; i++) s += Math.hypot(o[i * 10], o[i * 10 + 2]); return s / f.count; };
  assert.ok(mean(20) > mean(-10) + 200);
});

test('drones keep clear of the towers and rocket, and lean no more than they could', () => {
  for (const [name, r] of Object.entries(ROUTES)) for (const launch of [false, true]) {
    for (let t = launch ? -20 : 0; t < 300; t += 0.25) {
      const s = droneState(name, t, launch);
      assert.ok(!inside(s.pos, 3), `${name} too close at ${t}: ${s.pos}`);
      const tilt = (Math.acos(s.y[1]) * 180) / Math.PI;
      assert.ok(tilt < (r.look === 'path' ? 65 : 35), `${name} leans ${tilt.toFixed(0)} at ${t}`);
      if (launch && t > 10) assert.ok(Math.hypot(s.pos[0], s.pos[2]) > 400, `${name} inside the exhaust cloud at ${t}`);
      assert.ok(Math.hypot(...s.vel) < 36, `${name} flies ${Math.hypot(...s.vel).toFixed(0)} m/s`);
    }
  }
});
