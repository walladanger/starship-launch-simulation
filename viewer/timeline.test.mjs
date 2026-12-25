// The flight script imports the broadcast fonts, so it is bundled before import.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { EVENTS, arcPosition, eventsFor, formatClock, stageAt } from './timeline.js';

const { outputFiles } = await esbuild.build({
  entryPoints: [fileURLToPath(new URL('./anim.js', import.meta.url))],
  bundle: true, format: 'esm', target: 'node20', write: false, logLevel: 'error', loader: { '.woff2': 'empty', '.jpg': 'empty', '.png': 'empty', '.bin': 'binary' },
});
const { broadcastFrame, vehicleAt, BOOSTER, SHIP } = await import(
  `data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`
);

test('clock reads like a mission clock', () => {
  assert.equal(formatClock(-10), 'T-00:00:10');
  assert.equal(formatClock(-9.5), 'T-00:00:10');
  assert.equal(formatClock(0), 'T+00:00:00');
  assert.equal(formatClock(59.9), 'T+00:00:59');
  assert.equal(formatClock(3940), 'T+01:05:40');
});

test('both profiles are in time order with no duplicate times', () => {
  for (const profile of ['film', 'flight5']) {
    const times = eventsFor(profile).map((e) => e.time);
    times.slice(1).forEach((t, i) => assert.ok(t > times[i]));
  }
  assert.equal(eventsFor('flight5').length, EVENTS.length);
});

test('arc position lands on each event and only moves forward', () => {
  const ev = eventsFor('flight5');
  ev.forEach((e, i) => assert.equal(arcPosition(ev, e.time), i));
  let prev = -1;
  for (let t = -300; t < 4100; t += 0.5) {
    const p = arcPosition(ev, t);
    assert.ok(p >= prev && p <= ev.length - 1);
    prev = p;
  }
});

test('each vehicle gets its own stage name', () => {
  const ev = eventsFor('flight5');
  assert.equal(stageAt(ev, 100, 'ship'), 'ASCENT');
  assert.equal(stageAt(ev, 200, 'booster'), 'BOOSTBACK BURN');
  assert.equal(stageAt(ev, 200, 'ship'), 'STAGE SEPARATION');
  assert.equal(stageAt(ev, 3940, 'ship'), 'SPLASHDOWN');
});

test('film events agree with what the scripted flight is doing', () => {
  const at = Object.fromEntries(eventsFor('film').map((e) => [e.label, e.time]));
  for (let t = -12; t <= 195; t += 0.05) {
    const f = broadcastFrame(t);
    const c = f.clock;
    const where = `show-time ${t.toFixed(2)}, clock ${c.toFixed(1)}`;
    const between = (a, b) => c > at[a] + 1 && c < at[b] - 1;
    if (c < 0) assert.equal(f.booster.kmh, 0, where);
    if (c < at.IGNITION) assert.equal(f.booster.engines, 0, where);
    if (between('IGNITION', 'MAX Q') && c > 0) assert.equal(f.booster.engines, 33, where);
    if (between('MAX Q', 'MECO')) assert.equal(f.booster.engines, 33, where);
    if (between('HOT-STAGING', 'SECO')) assert.equal(f.ship.engines, 6, where);
    if (between('BOOSTBACK BURN', 'BOOSTBACK END')) assert.equal(f.booster.engines, 13, where);
    if (c > at['BOOSTBACK END'] + 2 && c < at['LANDING BURN'] - 2) assert.equal(f.booster.engines, 0, where);
    if (between('LANDING BURN', 'BOOSTER CATCH')) assert.ok(f.booster.engines >= 3, where);
    if (c > at.SECO + 6 && c < at['SHIP LANDING BURN'] - 5) assert.equal(f.ship.engines, 0, where);
    if (between('SHIP LANDING BURN', 'SPLASHDOWN') && c < 3890) assert.equal(f.ship.engines, 3, where);
    for (const v of [f.booster, f.ship]) {
      for (const k of ['kmh', 'altKm', 'pitch', 'throttle', 'lox', 'ch4']) assert.ok(Number.isFinite(v[k]), `${k} at ${where}`);
      assert.ok(v.lox >= 0 && v.lox <= 1 && v.altKm >= 0 && v.kmh >= 0, where);
    }
  }
});

test('the stack reads as one vehicle until separation', () => {
  const f = broadcastFrame(60);
  assert.equal(f.separated, false);
  assert.equal(f.ship.kmh, f.booster.kmh);
  assert.equal(f.ship.altKm, f.booster.altKm);
});

test('cutting back from the ship to the booster is flagged as earlier', () => {
  assert.equal(broadcastFrame(140).earlier, false);
  assert.equal(broadcastFrame(155).earlier, false);
  assert.equal(broadcastFrame(175).earlier, true);
  assert.equal(broadcastFrame(193).earlier, false);
});

const speed = (track, t, h = 0.01) => {
  const [a, b] = [vehicleAt(track, t - h), vehicleAt(track, t + h)];
  return Math.hypot(b.east - a.east, b.alt - a.alt) / (2 * h);
};

test('the climb never stalls at a waypoint', () => {
  for (const [t] of BOOSTER.filter(([t]) => t >= 10 && t <= 95)) {
    assert.ok(speed(BOOSTER, t) > 0.4 * Math.min(speed(BOOSTER, t - 2), speed(BOOSTER, t + 2)), `stalls at ${t}`);
  }
  assert.ok(speed(BOOSTER, 188) < 5, 'but it does stop in the arms');
});

test('the ship pulls away from the booster at separation', () => {
  const gap = (t) => {
    const [b, s] = [vehicleAt(BOOSTER, t), vehicleAt(SHIP, t)];
    return Math.hypot(s.east - b.east, s.alt - b.alt);
  };
  assert.ok(Math.abs(gap(100) - 71) < 0.1);
  for (let t = 100.1; t < 112; t += 0.1) assert.ok(gap(t) > gap(t - 0.1) - 1e-6, `gap ${gap(t).toFixed(0)} m shrinks at ${t.toFixed(1)}`);
});
