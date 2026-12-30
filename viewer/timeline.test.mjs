// The flight script imports the broadcast fonts, so it is bundled before import.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { ACTIVE, EVENTS, arcPosition, eventsFor, formatClock, stageAt } from './timeline.js';

const { outputFiles } = await esbuild.build({
  stdin: { contents: "export * from './anim.js'; export * as F from './flight.js'; export * from './arms.js'; export { SHIP } from './ships/active.js';", resolveDir: fileURLToPath(new URL('.', import.meta.url)) },
  bundle: true, format: 'esm', target: 'node20', write: false, logLevel: 'error', loader: { '.woff2': 'empty', '.jpg': 'empty', '.png': 'empty', '.bin': 'binary' },
});
const { broadcastFrame, cutsNow, filmOf, F, armsAt, stackingAt, STACK_SET, OPEN, SHIP } = await import(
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
  assert.ok(cutsNow().length >= 4);
});

/* ------------------------------------------------ the double tower catch */
const inTower = (name, fn) => test(`tower ending: ${name}`, () => {
  assert.equal(F.setLanding('tower'), true);
  try { fn(); } finally { F.setLanding('barge'); }
});

test('an ending we do not know changes nothing', () => {
  assert.equal(F.setLanding('moon'), false);
  assert.equal(F.landing, 'barge');
});

test('the flight is the same up to the way home, whichever ending is picked', () => {
  const times = [-5, 60, 150, 240, 420, 505];
  const look = () => times.flatMap((t) => [F.shipAt(t).alt, F.shipAt(t).east, t < 250 ? F.boosterAt(t).alt : 0]);
  const barge = look();
  F.setLanding('tower');
  const tower = look();
  F.setLanding('barge');
  tower.forEach((v, i) => assert.ok(Math.abs(v - barge[i]) < 0.01, `${v} ${barge[i]}`));
});

inTower('events agree with the flight, and come in time order', () => {
  const ev = eventsFor(ACTIVE, 'tower');
  ev.slice(1).forEach((e, i) => assert.ok(e.time > ev[i].time));
  const at = Object.fromEntries(ev.map((e) => [e.label, e.time]));
  assert.equal(at['BARGE LANDING'], undefined);
  assert.equal(at['DOUBLE CATCH'], F.FLIGHT.touchdown);
  for (let t = 200; t <= F.T_END; t += 0.05) {
    const f = broadcastFrame(t);
    const between = (a, b) => f.clock > at[a] + 1 && f.clock < at[b] - 1;
    if (between('BOOSTBACK END', 'BOOSTER LANDING BURN')) assert.equal(f.booster.engines, 0, `at ${t}`);
    if (between('BOOSTER LANDING BURN', 'DOUBLE CATCH')) assert.ok(f.booster.engines >= 3, `at ${t}`);
    if (between('SHIP LANDING BURN', 'DOUBLE CATCH')) assert.equal(f.ship.engines, 3, `at ${t}`);
    for (const v of [f.booster, f.ship]) for (const k of ['kmh', 'altKm', 'pitch', 'throttle', 'lox']) assert.ok(Number.isFinite(v[k]), `${k} at ${t}`);
  }
});

inTower('both are caught at the same moment and then hang still', () => {
  const t = F.showTimeOf(F.FLIGHT.touchdown);
  assert.ok(Math.abs(F.boosterAt(t).mt - F.FLIGHT.catch) < 0.01);
  for (const at of [F.boosterAt, F.shipAt]) {
    assert.ok(at(t - 0.3).engines >= 3 && at(t + 1.5).engines === 0);
    const [a, b] = [at(t + 0.2), at(F.T_END)];
    for (const k of ['east', 'alt']) assert.ok(Math.abs(a[k] - b[k]) < 0.15, `${k} ${a[k]} ${b[k]}`);
  }
  const s = F.shipAt(F.T_END);
  for (const [v, want] of [[s.east, F.FLIGHT.downrange], [s.z, F.FLIGHT.across], [s.alt, F.FLIGHT.hang]]) assert.ok(Math.abs(v - want) < 0.05);
});

inTower('nothing jumps on the way into the arms', () => {
  for (const at of [F.boosterAt, F.shipAt]) {
    for (let t = 670; t < F.T_END; t += 0.05) {
      const [a, b, c] = [at(t - 0.05), at(t), at(t + 0.05)];
      for (const [k, lim] of [['alt', 0.4], ['east', 0.4], ['z', 0.1], ['pitch', 0.6], ['lean', 0.3]]) {
        assert.ok(Math.abs((c[k] || 0) - 2 * (b[k] || 0) + (a[k] || 0)) < lim, `${k} jolts at ${t.toFixed(2)}`);
      }
    }
  }
});

test('the arms climb from the foot of the tower, wait open and close at the catch', () => {
  assert.equal(armsAt(-70).lift, 0);
  assert.deepEqual(armsAt(-15), { lift: 1, left: OPEN, right: OPEN });
  assert.deepEqual(armsAt(0), { lift: 1, left: 0, right: 0 });
  let apart = false;
  for (let t = -66; t < 5; t += 0.05) {
    const [a, b] = [armsAt(t), armsAt(t + 0.05)];
    assert.ok(b.lift >= a.lift - 1e-9, `the arms sink at ${t}`);
    for (const k of ['left', 'right']) assert.ok(Math.abs(b[k] - a[k]) < 0.02, `${k} arm snaps at ${t}`);
    apart ||= Math.abs(a.left - a.right) > 0.3;
  }
  assert.ok(apart, 'the arms are also tried one at a time');
});

test('the tower film never watches an empty pad while the vehicles are away', () => {
  const film = filmOf('tower');
  assert.deepEqual(film.map(([t]) => t), film.map(([t]) => t).sort((a, b) => a - b));
  for (const [t, c] of film) if (t >= 187 && t < 640) assert.equal(c.follow, 'ship', `at ${t}`);
});

/* --------------------------------------------- the arms stack the ship */
test('the arms bring the ship to the booster without touching it, and leave all ready for the count', () => {
  const HANG = 94.2 - SHIP.body.grip;
  const SEAT = 18.2 + F.STACK; // the top of the booster
  const beside = stackingAt(F.T_START);
  assert.ok(beside.base < 10 && Math.hypot(beside.x, beside.z) > 17, 'it starts low, beside the mount');
  for (let t = F.T_START; t < -12; t += 0.02) {
    const [k, s] = [stackingAt(t), F.shipAt(t)];
    const gap = Math.hypot(k.x, k.z);
    assert.ok(k.base >= SEAT - 1e-6 || gap > 15, `the ship is inside the booster at ${t.toFixed(2)}`);
    assert.ok(k.base > SEAT + 2 || gap < 0.01 || gap > 15, `the ship scrapes over the booster at ${t.toFixed(2)}`);
    assert.deepEqual([s.east, s.alt, s.z], [k.x, k.base, k.z]);
    if (t < STACK_SET) assert.ok(Math.abs(k.base + k.down - HANG) < 1e-6, `the arms leave the ship at ${t.toFixed(2)}`);
    else assert.ok(Math.abs(k.base - SEAT) < 1e-6 && gap < 0.01, 'it stands on the booster');
    const n = stackingAt(t + 0.02);
    if (n) for (const [key, lim] of [['down', 0.3], ['left', 0.02], ['right', 0.02], ['x', 0.2], ['z', 0.2]]) assert.ok(Math.abs(n[key] - k[key]) < lim, `${key} snaps at ${t.toFixed(2)}`);
  }
  const { left, right, down, qd, turn } = stackingAt(-12.001);
  for (const [v, want] of [[left, 0.3], [right, 0.3], [down, 0], [qd, 0], [turn, 0]]) assert.ok(Math.abs(v - want) < 1e-3, `${v}, not ${want}`);
  assert.equal(stackingAt(-12), null);
});

test('nobody can take the controls while the ship hangs in the arms', () => {
  assert.equal(F.canTakeOver(-30), false);
  assert.equal(F.canTakeOver(-12), true);
});
