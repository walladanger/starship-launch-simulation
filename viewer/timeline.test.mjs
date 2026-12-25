// The flight script imports the broadcast fonts, so it is bundled before import.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { ACTIVE, EVENTS, arcPosition, eventsFor, formatClock, stageAt } from './timeline.js';

const { outputFiles } = await esbuild.build({
  stdin: { contents: "export * from './anim.js'; export * as F from './flight.js';", resolveDir: fileURLToPath(new URL('.', import.meta.url)) },
  bundle: true, format: 'esm', target: 'node20', write: false, logLevel: 'error', loader: { '.woff2': 'empty', '.jpg': 'empty', '.png': 'empty', '.bin': 'binary' },
});
const { broadcastFrame, CUTS, F } = await import(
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
  for (const profile of ['flight15', 'flight5']) {
    const times = eventsFor(profile).map((e) => e.time);
    times.slice(1).forEach((t, i) => assert.ok(t > times[i]));
  }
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
  assert.equal(stageAt(ev, 200, 'ship'), 'SHIP ASCENT');
  assert.equal(stageAt(ev, 3940, 'ship'), 'SHIP ON DECK');
});

test('events agree with what the flight is doing', () => {
  const at = Object.fromEntries(eventsFor(ACTIVE).map((e) => [e.label, e.time]));
  for (let t = F.T_START; t <= F.T_END; t += 0.05) {
    const f = broadcastFrame(t);
    const c = f.clock;
    const where = `show-time ${t.toFixed(2)}, clock ${c.toFixed(1)}`;
    const between = (a, b) => c > at[a] + 1 && c < at[b] - 1;
    if (c < -0.1) assert.equal(f.booster.kmh, 0, where);
    if (c < -3) assert.equal(f.booster.engines, 0, where);
    if (between('MAX Q', 'MECO')) assert.equal(f.booster.engines, 33, where);
    if (between('HOT-STAGING', 'SECO')) assert.equal(f.ship.engines, 6, where);
    if (between('BOOSTBACK BURN', 'BOOSTBACK END')) assert.ok(f.booster.engines >= 3, where);
    if (between('BOOSTBACK END', 'LANDING BURN')) assert.equal(f.booster.engines, 0, where);
    if (between('LANDING BURN', 'BOOSTER CATCH')) assert.ok(f.booster.engines >= 3, where);
    if (between('IN ORBIT', 'DEORBIT BURN') || between('RE-ENTRY', 'SHIP LANDING BURN')) assert.equal(f.ship.engines, 0, where);
    if (between('SHIP LANDING BURN', 'BARGE LANDING')) assert.ok(f.ship.engines >= 1, where);
    for (const v of [f.booster, f.ship]) {
      for (const k of ['kmh', 'altKm', 'pitch', 'throttle', 'lox', 'ch4']) assert.ok(Number.isFinite(v[k]), `${k} at ${where}`);
      assert.ok(v.lox >= 0 && v.lox <= 1 && v.altKm >= 0 && v.kmh >= 0, where);
    }
  }
});

test('the clock never runs backwards, and is real time through the launch', () => {
  for (let t = F.T_START; t < F.T_END; t += 0.05) assert.ok(F.clockAt(t + 0.05) > F.clockAt(t), `at ${t}`);
  for (const t of [-10, 0, 143, 395, 500]) assert.ok(Math.abs(F.clockAt(t) - t) < 1e-6);
  for (const c of [100, 1570, 79846, 81154]) assert.ok(Math.abs(F.clockAt(F.showTimeOf(c)) - c) < 1e-3);
});

test('the flight stays close to the telemetry', () => {
  const rows = readFileSync(new URL('../tools/flight15/telemetry.csv', import.meta.url), 'utf8').trim().split('\n').slice(1).map((l) => l.split(','));
  for (const [t, shipKm, shipKmh, , , boosterKm, boosterKmh] of rows.filter((r) => +r[0] <= 505)) {
    const [b, s] = [F.boosterAt(+t), F.shipAt(+t)];
    // the chart itself is good to about 0.5 km and 70 km/h
    if (boosterKm && +t < 385) assert.ok(Math.abs(b.alt / 1000 - boosterKm) < 1.3, `booster ${b.alt} m at ${t}, chart ${boosterKm} km`);
    if (shipKm && +t > 145) assert.ok(Math.abs(s.alt / 1000 - shipKm) < 1.3, `ship ${s.alt} m at ${t}, chart ${shipKm} km`);
    if (shipKmh && +t !== 135) assert.ok(Math.abs(s.kmh - shipKmh) < 100, `ship ${s.kmh} km/h at ${t}, chart ${shipKmh}`);
    if (boosterKmh && +t < 135) assert.ok(Math.abs(b.kmh - boosterKmh) < 100, `booster ${b.kmh} km/h at ${t}`);
  }
});

test('the stack reads as one vehicle until separation', () => {
  const f = broadcastFrame(60);
  assert.equal(f.separated, false);
  assert.equal(f.ship.kmh, f.booster.kmh);
  assert.equal(f.ship.altKm, f.booster.altKm);
});

test('the ship pulls away from the booster at separation', () => {
  const gap = (t) => {
    const [b, s] = [F.boosterAt(t), F.shipAt(t)];
    return Math.hypot(s.east - b.east, s.alt - b.alt);
  };
  assert.ok(Math.abs(gap(142.9) - F.STACK) < 0.1);
  for (let t = 143.2; t < 165; t += 0.1) assert.ok(gap(t) > gap(t - 0.1) - 0.05, `gap ${gap(t).toFixed(0)} m shrinks at ${t.toFixed(1)}`);
});

test('nothing jumps while a shot is running', () => {
  for (const at of [F.boosterAt, F.shipAt]) {
    for (let t = F.T_START + 0.1; t < F.T_END; t += 0.05) {
      if (t > F.FLIGHT.launchEnd - 3 && t < 552) continue; // the coast is a time-lapse
      const [a, b, c] = [at(t - 0.05), at(t), at(t + 0.05)];
      for (const [k, lim] of [['alt', 9], ['down', 9], ['pitch', 0.6]]) {
        if (k === 'down' && t > 500 && t < 670) continue; // still faster than real time
        assert.ok(Math.abs(c[k] - 2 * b[k] + a[k]) < lim, `${k} jolts at ${t.toFixed(2)}: ${a[k]} ${b[k]} ${c[k]}`);
      }
    }
  }
});

test('both come down gently where they should', () => {
  const b = F.boosterAt(396);
  assert.deepEqual([Math.round(b.east), Math.round(b.alt), b.engines], [0, 27, 0]);
  const s = F.shipAt(F.T_END);
  assert.deepEqual([Math.round(s.east), Math.round(s.alt), s.engines, s.landed], [F.FLIGHT.downrange, 0, 0, true]);
  assert.ok(CUTS.length >= 4);
});
