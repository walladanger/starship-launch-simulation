// Ships that fly alone: Heliotrope's own flight, and flying every one by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setShip } from './ships/active.js';
import { SHIPS } from './ships/catalogue.js';
import { HELIO, petalTemp, standoff, flashAt } from './ships/heliotrope.js';
import * as F from './flight.js';

test.afterEach(() => { F.stopFlying(); setShip('v3'); F.setLanding('barge'); });
const steps = (from, to, by, f) => { for (let t = from; t < to; t += by) f(F.shipAt(t), F.shipAt(t + by), t); };

test('heliotrope: reaches orbit, comes back round and lands with propellant to spare', () => {
  setShip('heliotrope');
  const { SOLO } = F;
  const top = F.shipAt(SOLO.top + 1);
  assert.ok(top.kmh > 26000 && top.alt > 150e3, `${top.kmh} km/h at ${top.alt} m`);
  const down = F.shipAt(F.T_END);
  assert.ok(down.landed && Math.abs(down.east - SOLO.site.pad) < 0.01 && Math.abs(down.alt - SOLO.rest) < 0.01);
  assert.ok(down.tank > 0.02, `tank ${down.tank}`);
});

test('heliotrope: never pushes harder than its engine, and mass only leaves through it', () => {
  setShip('heliotrope');
  const { dry, prop } = SHIPS.find((s) => s.id === 'heliotrope').body.ship;
  for (let t = 1; t < 40; t += 1) {
    const s = F.shipAt(t);
    const rate = ((F.shipAt(t).tank - F.shipAt(t + 0.5).tank) * prop) / (F.clockAt(t + 0.5) - F.clockAt(t));
    assert.ok(Math.abs(rate - (s.thr * HELIO.launch.thrust) / HELIO.launch.ve) < 60, `flow ${rate} at ${t}`);
    const gain = (F.shipAt(t + 0.5).kmh - s.kmh) / 3.6 / (F.clockAt(t + 0.5) - F.clockAt(t));
    assert.ok(gain < HELIO.launch.thrust / (dry + prop * s.tank) - 9, `gains ${gain} m/s2 at ${t}`);
  }
  let before = 1;
  for (let t = F.T_START; t < F.T_END; t += 0.5) {
    const { tank } = F.shipAt(t);
    assert.ok(tank <= before + 1e-9, `fills up at ${t}`);
    before = tank;
  }
});

test('heliotrope: every glow has its cause', () => {
  setShip('heliotrope');
  let hottest = 0;
  steps(F.T_START, F.T_END, 0.25, (s, n, t) => {
    if (s.engines === 0) assert.ok(s.thr <= 0.02, `flame without engine at ${t}`);
    if (s.alt < 60000) assert.ok(s.open < 0.01, `petals open in the air at ${t}`);
    hottest = Math.max(hottest, petalTemp(s.heatOut, s.open));
    if (s.heat > 0) assert.ok(s.alt < 120000 && s.kmh > 7900 && s.shock >= HELIO.radius, `shock at ${t}`);
    // both the magnets and the air decide where the shock stands
    if (s.heat > 0.9) assert.ok(s.shock > 1.8 * HELIO.radius && s.shock < 5 * HELIO.radius, `shock ${s.shock} at ${t}`);
  });
  assert.ok(Math.abs(hottest - petalTemp(HELIO.cruise.heat, 1)) < 15, `${hottest} K`);
  assert.ok(standoff(12000, 6) > 10);
});

test('heliotrope: one flash in the whole film, when the engine first lights', () => {
  setShip('heliotrope');
  const lit = [];
  for (let t = F.T_START; t < F.T_END; t += 0.05) if (flashAt(t, F.shipAt) > 0.5) lit.push(t);
  assert.ok(lit.length > 5 && lit[0] > -2.5 && lit.at(-1) < 0, `${lit[0]} to ${lit.at(-1)}`);
});

test('heliotrope: moves smoothly', () => {
  setShip('heliotrope');
  steps(F.T_START, F.T_END, 0.1, (a, b, t) => {
    const pace = Math.max((F.clockAt(t + 0.1) - F.clockAt(t)) / 0.1, 1);
    assert.ok(Math.abs(b.pitch - a.pitch) < 6, `turns ${b.pitch - a.pitch} at ${t.toFixed(1)}`);
    const most = (Math.max(a.kmh, b.kmh) / 3.6) * pace * 0.1 * 1.3 + 4;
    assert.ok(Math.abs(b.alt - a.alt) < most, `height jumps ${b.alt - a.alt} at ${t.toFixed(1)}`);
    assert.ok(a.alt > F.SOLO.site.top, `under the pad at ${t}`);
  });
});

for (const { id } of SHIPS.filter((s) => !s.body.booster)) {
  test(`${id}: the autopilot finishes every mission`, () => {
    setShip(id);
    for (const m of F.missions()) {
      F.stopFlying();
      const p = F.startFlying({ t: m.t, who: 'ship', goal: m.aim });
      for (let t = m.t; t < m.t + 700 && !p.now.end; t += 1) p.advance(t + 1, { auto: true });
      const s = p.now;
      assert.ok(s.end && s.end.kind !== 'lost', `${m.id}: ${s.end?.text ?? `still flying at ${Math.round(s.y)} m, tank ${s.shipTank.toFixed(2)}`} t ${s.t.toFixed(0)} ${s.x.toFixed(0)} ${s.vy.toFixed(1)}`);
      if (m.aim !== 'orbit') assert.equal(s.end.text, 'On the landing pad', `${m.id}: off by ${s.end.off}`);
      const v = F.shipAt(s.t + 0);
      assert.ok(Number.isFinite(v.alt) && Number.isFinite(v.roll));
    }
  });

  test(`${id}: does nothing by itself, and falls without its engines`, () => {
    setShip(id);
    const p = F.startFlying({ t: -12, who: 'ship' });
    p.advance(-1, {});
    assert.ok(p.now.held && Math.abs(F.shipAt(-1).alt - F.SOLO.base) < 0.01, 'waits on the stand');
    p.advance(12, {});
    p.advance(12.1, { engines: true });
    p.advance(120, {});
    assert.equal(p.now.end?.kind, 'lost');
    assert.ok(p.burst);
  });
}
