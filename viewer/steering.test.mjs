/* How the rocket turns: viewer/pilot/steering.js and wind.js. */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from './flight.js';
import { DT } from './pilot/pilot.js';
import { BODY, step, turnPower, airOn } from './pilot/physics.js';
import { GIMBAL, GIMBAL_SPEED, balance } from './pilot/steering.js';
import { windAt, windOf } from './pilot/wind.js';

const D2R = Math.PI / 180;
test.afterEach(() => { F.stopFlying(); F.setLanding('barge'); });

const take = (t, who, over = {}) => {
  F.stopFlying();
  return { ...F.startFlying({ t, who, keep: who }).now, ...over };
};
const hover = () => take(372, 'booster', { lit: true, lever: 0.15, spool: 1, pitch: 0, wp: 0, side: 0, ws: 0, vx: 0, vy: 0, vz: 0, y: 1000, boosterTank: 0.02 });

test('the weight sits low with nearly empty tanks, and moves as they drain', () => {
  const full = balance({ body: 'booster', boosterTank: 1, shipTank: 1 });
  const dry = balance({ body: 'booster', boosterTank: 0, shipTank: 1 });
  const stack = balance({ body: 'stack', boosterTank: 1, shipTank: 1 });
  for (const [b, L] of [[full, 71], [dry, 71], [stack, 121]]) assert.ok(b.cg > 0.25 * L && b.cg < 0.6 * L, `centre of mass at ${b.cg} of ${L}`);
  assert.ok(full.I > 5 * dry.I, 'full tanks are much harder to turn');
  assert.ok(Math.abs(stack.m - 5.695e6) < 1e4);
});

test('the tail goes the wrong way first, then the lean carries it over', () => {
  let s = hover();
  const base = [];
  for (let t = 0; t < 4; t += DT) { s = step(s, { pitch: 0.5, side: 0, lever: s.lever, lit: true }, DT); base.push(s.vx); }
  assert.ok(Math.min(...base.slice(0, 12)) < -0.02, 'no kick from the swung engines');
  assert.ok(base.at(-1) > 1, 'the lean does not carry it over');
});

test('the engines swing no further and no faster than their rams can', () => {
  let s = hover();
  for (let t = 0; t < 12; t += DT) {
    const n = step(s, { pitch: Math.sign(Math.sin(t * 2)), side: Math.sign(Math.cos(t * 1.3)), lever: 0.3, lit: true }, DT);
    for (const i of [0, 1]) {
      assert.ok(Math.abs(n.gim[i]) <= GIMBAL + 1e-9);
      assert.ok(Math.abs(n.gim[i] - s.gim[i]) <= GIMBAL_SPEED * DT + 1e-9);
    }
    s = n;
  }
});

test('the stick: a turn builds up, and letting go stops it without rocking', () => {
  let s = hover();
  let [most, under] = [0, 0];
  for (let t = 0; t < 7; t += DT) {
    s = step(s, { pitch: t < 2 ? 0.4 : 0, side: 0, lever: s.lever, lit: true }, DT);
    if (t < 0.15) assert.ok(s.wp < 0.25 * 0.4 * BODY.booster.turn, 'it turns at once, as if it weighed nothing');
    most = Math.max(most, s.wp);
    if (t > 2) under = Math.min(under, s.wp);
  }
  assert.ok(most > 0.85 * 0.4 * BODY.booster.turn && most < 1.1 * 0.4 * BODY.booster.turn, `reaches ${most} deg/s`);
  assert.ok(under > -0.4 && Math.abs(s.wp) < 0.1, `rocks back at ${under}, still turning at ${s.wp}`);
});

test('full tanks turn slower than empty ones', () => {
  const s = hover();
  assert.ok(turnPower(s) > 1.5 * turnPower({ ...s, boosterTank: 0.6, lever: 0.15 }));
});

test('the wind is always the same, smooth, and pushes on a standing rocket', () => {
  assert.deepEqual(windAt(5000, 50), windAt(5000, 50));
  for (let y = 0; y < 60000; y += 5) {
    const [a, b] = [windAt(y, 20), windAt(y + 5, 20)];
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) < 2, `a jump at ${y} m`);
    const mean = windOf(y);
    assert.ok(Math.hypot(a[0] - mean[0], a[1] - mean[1]) < 7);
  }
  const s = hover();
  assert.ok(airOn(s).force[0] > 0, 'an east-going wind pushes it east');
});

test('the replay: engine angles follow from how the film turns', () => {
  const angle = (who, t) => F.steeringAt(who, t).map((v) => Math.atan(v) / D2R);
  assert.deepEqual(F.steeringAt('booster', -1), [0, 0], 'held by the clamps');
  for (let t = 5; t < 135; t += 0.5) assert.ok(Math.hypot(...angle('booster', t)) < 3, `too much steering on the way up at ${t}`);
  assert.ok(angle('booster', 143.2)[0] < -5, 'it swings its engines over to flip after separation');
  assert.deepEqual(F.steeringAt('ship', 60), [0, 0], 'the ship rides along');
  for (const who of ['booster', 'ship']) {
    let was = null;
    for (let t = F.T_START; t < F.T_END; t += 1 / 30) {
      const now = angle(who, t);
      assert.ok(now.every((v) => Math.abs(v) <= 15 + 1e-6), `${who} ${now} at ${t}`);
      if (was && F[`${who}At`](t).thr > 0.1 && F[`${who}At`](t - 1 / 30).thr > 0.1) assert.ok(Math.hypot(now[0] - was[0], now[1] - was[1]) * 30 < 60, `${who} engines jump at ${t}`);
      was = now;
    }
  }
});
