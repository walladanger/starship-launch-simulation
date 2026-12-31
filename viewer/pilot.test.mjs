/* The flying model on its own: does it fly like the chart, and can the autopilot
 * finish every mission? */
import test from 'node:test';
import assert from 'node:assert/strict';
import * as F from './flight.js';
import { DT, MISSIONS } from './pilot/pilot.js';
import { baseOf, enginesFor, fallsAt } from './pilot/physics.js';

const between = (v, lo, hi, what) => assert.ok(v >= lo && v <= hi, `${what}: ${v} is not in ${lo}..${hi}`);
function fly(from, landing, controls, seconds) {
  F.stopFlying();
  F.setLanding(landing);
  const p = F.startFlying(from);
  while (!p.now.end && p.end < from.t + seconds) p.advance(p.end + DT, typeof controls === 'function' ? controls(p) : controls);
  return p;
}
const auto = { auto: true };
test.afterEach(() => { F.stopFlying(); F.setLanding('barge'); });

test('the climb matches the Flight 15 chart', () => {
  const p = fly({ t: -12 }, 'barge', auto, 150);
  for (const t of [60, 100, 138]) {
    const s = p.stateAt(t);
    F.stopFlying();
    const real = F.boosterAt(t);
    between((3.6 * Math.hypot(s.vx, s.vy)) / real.kmh, 0.85, 1.15, `speed at T+${t}`);
    between(baseOf(s)[1] / real.alt, 0.82, 1.15, `height at T+${t}`);
  }
});

test('the autopilot finishes every mission', () => {
  for (const [id, end] of [['launch', 'orbit'], ['catch', 'caught'], ['barge', 'landed'], ['arms', 'caught']]) {
    const m = MISSIONS.find((x) => x.id === id);
    const p = fly({ t: m.t, who: id === 'catch' ? 'booster' : 'ship' }, m.landing, auto, 620);
    assert.equal(p.now.end?.kind, end, `${id}: ${JSON.stringify(p.now.end)}`);
  }
});

test('the booster can be flown from liftoff back to the tower', () => {
  const p = fly({ t: -12, keep: 'booster' }, 'barge', auto, 600);
  assert.equal(p.now.end?.kind, 'caught');
});

test('taking over does not make anything jump', () => {
  for (const [t, who, landing] of [[-12, null, 'barge'], [70, null, 'barge'], [250, 'ship', 'barge'], [250, 'booster', 'barge'], [360, 'booster', 'barge'], [680, 'ship', 'barge'], [682, 'ship', 'tower']]) {
    F.stopFlying();
    F.setLanding(landing);
    const v = who || 'booster';
    const at = v === 'ship' ? F.shipAt : F.boosterAt;
    const before = at(t);
    const next = at(t + 0.2);
    const clock = F.clockAt(t);
    const p = F.startFlying({ t, who });
    p.advance(t + 0.2, { pitch: 0, side: 0 });
    const a = (v === 'ship' ? F.shipAt : F.boosterAt)(t);
    between(Math.hypot(a.east - before.east, a.alt - before.alt, (a.z || 0) - (before.z || 0)), 0, 0.5, `${v} at ${t}`);
    const b = (v === 'ship' ? F.shipAt : F.boosterAt)(t + 0.2);
    between(Math.hypot(b.east - next.east, b.alt - next.alt), 0, 8, `${v} just after ${t}`);
    assert.ok(Math.abs(F.clockAt(t) - clock) < 1e-6);
  }
});

test('hands off ends badly, and going back 10 seconds gives another try', () => {
  const p = fly({ t: 678, who: 'ship' }, 'barge', {}, 60);
  assert.equal(p.now.end.kind, 'lost');
  assert.ok(p.burst);
  const at = p.end;
  p.rewind(10);
  between(at - p.end, 9.9, 10.1, 'seconds back');
  assert.equal(p.now.end, null);
  assert.equal(p.burst, null);
});

test('turning hard at full speed low down breaks the stack', () => {
  const p = fly({ t: 60 }, 'barge', { pitch: 1 }, 40);
  assert.match(p.now.end.text, /Broke up/);
});

test('steering goes the way it is pushed', () => {
  const run = (c) => fly({ t: 30 }, 'barge', c, 4).now;
  const still = run({});
  assert.ok(run({ pitch: 1 }).pitch > still.pitch + 3);
  assert.ok(run({ side: 1 }).side > 3);
  assert.ok(run({ side: 1 }).vz > 0);
});

test('letting go keeps the vehicle that was dropped on its way home', () => {
  const p = fly({ t: -12 }, 'barge', auto, 420);
  const sep = p.now.sep;
  const [a, b] = [F.boosterAt(sep - 0.05), F.boosterAt(sep + 0.05)];
  between(Math.hypot(a.east - b.east, a.alt - b.alt), 0, 400, 'metres in a tenth of a second');
  assert.equal(F.flightAt(sep + 1).separated, true);
  const home = F.boosterAt(sep + 260);
  between(Math.abs(home.east) + Math.abs(home.alt - 27), 0, 1, 'metres from the catch');
});

test('more throttle is always more thrust', () => {
  for (const [body, y] of [['stack', 0], ['booster', 1000], ['booster', 60000], ['ship', 1000], ['ship', 90000]]) {
    let last = 0;
    for (let u = 0; u <= 1.0001; u += 0.02) {
      const e = enginesFor(body, u, y);
      assert.ok(e.n * e.thr >= last - 1e-9, `${body} at ${u}`);
      last = e.n * e.thr;
    }
  }
});

test('the landing estimate is about right for a fall with the engines off', () => {
  F.setLanding('barge');
  const p = F.startFlying({ t: 300, who: 'booster' });
  const [x] = fallsAt(p.now);
  while (!p.now.end) p.advance(p.end + DT, { });
  between(Math.abs(p.now.x - x), 0, 4000, 'metres between guess and result');
});

test('the camera keeps the vehicle in the middle, however badly it is flown', async () => {
  const { pilotCam } = await import('./pilot/camera.js');
  for (const c of [auto, { pitch: 1 }, { side: 1 }, { pitch: -1, side: 1 }]) {
    const p = fly({ t: 0 }, 'barge', c, 120);
    for (let t = 0; t < p.end; t += 0.5) {
      const s = p.stateAt(t);
      if (s.end) break;
      const cam = pilotCam(s, null, s.x);
      between(Math.hypot(cam.tx - s.x, cam.tz - s.z) / cam.dist, 0, 0.2, `off centre at ${t}`);
      between(Math.abs(cam.look - s.y - 40) / cam.dist, 0, 0.3, `too high or low at ${t}`);
    }
  }
});

test('someone who follows the key guide a little late still lands', () => {
  for (const [id, end] of [['launch', 'orbit'], ['catch', 'caught'], ['barge', 'landed'], ['arms', 'caught']]) {
    const m = MISSIONS.find((x) => x.id === id);
    const seen = []; // 0.2 s between seeing a bar reach its key and pressing
    const p = fly({ t: m.t, who: id === 'catch' ? 'booster' : 'ship' }, m.landing, (f) => {
      seen.push(f.now.press || {});
      const k = seen.length > 6 ? seen.shift() : {};
      const stack = f.now.body === 'stack';
      return { pitch: k.pitch || 0, side: k.side || 0, throttle: k.throttle || 0, stage: k.go && stack, engines: k.go && !stack, help: true };
    }, 620);
    assert.equal(p.now.end?.kind, end, `${id}: ${JSON.stringify(p.now.end)}`);
  }
});

test('the autopilot does exactly what the key guide showed beforehand', () => {
  F.setLanding('barge');
  const p = F.startFlying({ t: 372, who: 'booster' });
  for (let k = 0; k < 40; k++) {
    const shown = p.coming(3, true).map((s) => [s.t, s.press.pitch, s.press.side, s.press.throttle, s.press.go]);
    const until = p.end + 0.5;
    const n = Math.round(0.5 / DT);
    const real = [];
    while (p.end < until - 1e-6) { p.advance(p.end + DT / 2, auto); real.push([p.now.t, p.now.press.pitch, p.now.press.side, p.now.press.throttle, p.now.press.go]); }
    if (p.now.end) break;
    assert.deepEqual(real.slice(0, n), shown.slice(0, n));
  }
});

test('looking ahead changes nothing for the person flying', () => {
  const run = (look) => fly({ t: 372, who: 'booster' }, 'barge', (f) => { if (look) f.coming(5, false, true); return { pitch: 0.4, throttle: 0.2, help: true }; }, 8).now;
  const [a, b] = [run(false), run(true)];
  assert.deepEqual([a.x, a.y, a.z, a.pitch, a.lever], [b.x, b.y, b.z, b.pitch, b.lever]);
});

test('bars line up with their keys', async () => {
  const { barsOf, downKeys } = await import('./pilot/lanes.js');
  const s = (t, pitch, go = false) => ({ t, press: { pitch, side: 0, throttle: 0, go } });
  assert.deepEqual(barsOf([s(1, 1), s(2, 1), s(3, 0, true)], 0), [[1, 1, 2], [6, 3, 3]]);
  assert.deepEqual(downKeys({ pitch: 1, side: 1, throttle: -1 }, -1), [true, false, true, false, true, false, false]);
});

test('3D keycaps: glow when close, due when the bar arrives, quick taps counted', async () => {
  const { cuesOf, tagOf, urgency } = await import('./pilot/cues.js');
  // Q soon, E due now, Space five quick taps, left arrow held by the person
  const bars = [[4, 0.6, 1.0], [5, 0.05, 1.5], [6, 0.05, 0.2], [6, 0.45, 0.6], [6, 0.8, 0.95], [6, 1.15, 1.3], [6, 1.6, 1.7], [0, 0.05, 2.05]];
  const c = cuesOf(bars, [true, false, false, false, false, false, false], false);
  assert.equal(c[4].state, 'soon');
  assert.ok(c[4].heat > 0.55 && c[4].heat < 0.7);
  assert.equal(tagOf(c[4]), '0.6 s');
  assert.equal(c[5].state, 'now');
  assert.equal(c[5].taps, 0);
  assert.equal(c[6].state, 'now');
  assert.equal(c[6].taps, 4, 'taps inside the next 1.4 s only');
  assert.equal(tagOf(c[6]), 'TAP ×4');
  assert.equal(c[0].state, 'held');
  assert.equal(tagOf(c[0]), 'HOLD 2.0 s');
  assert.equal(c[1].state, 'idle');
  assert.equal(tagOf(c[5]), 'NOW');
  assert.equal(tagOf(c[5], 1), 'PRESS!');
  assert.ok(urgency(1) > urgency(0.1));
  // on autopilot a due key is shown pressed, never as late
  assert.equal(cuesOf(bars, [], true)[5].state, 'held');
});

test('3D keycaps: taps already over are not counted', async () => {
  const { cuesOf } = await import('./pilot/cues.js');
  // a list cached a moment ago: one tap already gone by, two still to come
  const c = cuesOf([[0, -0.4, -0.2], [0, 0.1, 0.3], [0, 0.6, 0.8]]);
  assert.equal(c[0].taps, 2);
});

test('guide: a press nobody asked for shows as wrong, for as long as it is held', async () => {
  const { cuesOf } = await import('./pilot/cues.js');
  const memo = {};
  // the guide wants right (lane 1) now; the person holds left (lane 0)
  const bars = [[1, 0.05, 1.0]];
  const left = [true, false, false, false, false, false, false];
  let c = cuesOf(bars, left, false, memo, 10);
  assert.equal(c[0].state, 'wrong');
  assert.equal(c[1].state, 'now');
  // the autopilot never shows wrong
  assert.equal(cuesOf(bars, left, true, {}, 10)[0].state, 'held');
  // holding right a moment past its bar is still fine, longer is not
  const right = [false, true, false, false, false, false, false];
  cuesOf(bars, right, false, memo, 11);
  assert.equal(cuesOf([], right, false, memo, 11.1)[1].state, 'held');
  assert.equal(cuesOf([], right, false, memo, 11.5)[1].state, 'wrong');
  // pressing a moment early is fine too
  assert.equal(cuesOf([[4, 0.25, 0.6]], [false, false, false, false, true], false, {}, 0)[4].state, 'soon');
  c = cuesOf([], [], false, memo, 12);
  assert.ok(c.every((q) => q.state === 'idle'));
});
