// Tomorrow's Rockets: their pages and flights have to agree with each other, and
// they have to keep to the rocket equation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { enginesFor, thrustOf } from './pilot/physics.js';
import { pushOfOne } from './fx/gasPhysics.js';
import { setShip } from './ships/active.js';
import { SHIPS } from './ships/catalogue.js';
import { TOMORROW, FACT } from './ships/tomorrow.js';
import { hasPlan } from './flights/tomorrow.js';
import * as F from './flight.js';

const G = 9.81;
const ids = TOMORROW.map((s) => s.id);
const page = (s, label) => s.spec.find((r) => r.label.startsWith(label))?.value ?? '';
const near = (a, b, share, what) => assert.ok(Math.abs(a / b - 1) < share, `${what}: ${a} against ${b}`);

test.afterEach(() => { F.stopFlying(); setShip('v3'); F.setLanding('barge'); });

test('three ships, each with a flight of its own', () => {
  assert.deepEqual(ids, ['emberlance', 'thunderhead', 'lantern']);
  for (const s of TOMORROW) assert.ok(hasPlan(s.id) && SHIPS.includes(s) && s.status.startsWith('Imagined'), s.id);
});

test('nothing invented can be taken for real', () => {
  for (const s of TOMORROW) {
    assert.equal(s.missions.length, 0, `${s.id}: missions are for real flights`);
    assert.ok(s.log.length >= 4 && s.next.length >= 2, s.id);
    for (const m of [...s.log, ...s.next]) assert.ok(Number(m.date.match(/\d{4}$/)?.[0]) > 2040, `${s.id} ${m.name}: ${m.date}`);
    for (const m of s.next) assert.equal(m.result, 'planned');
    for (const x of [...s.abilities, ...s.materials]) assert.ok(Object.hasOwn(FACT, x.fact), `${s.id} ${x.name}: ${x.fact}`);
  }
});

test('the page gives the thrust, weight and power the flight uses', () => {
  for (const s of TOMORROW) {
    const { dry, prop, jet } = s.body.ship;
    const mass = page(s, 'Mass').match(/^([\d,]+) t/)[1].replace(',', '') * 1000;
    near(mass, dry + prop, 0.005, `${s.id} mass`);
    const thrust = page(s, 'Thrust') || page(s, 'Average thrust');
    if (!thrust) continue;
    near(parseFloat(thrust) * 1e6, jet.thrust, 0.005, `${s.id} thrust`);
    near(Number(thrust.match(/([\d.]+) times/)[1]), jet.thrust / (dry + prop) / G, 0.01, `${s.id} thrust to weight`);
    const power = page(s, 'Power') || page(s, 'Energy of one pulse');
    if (power) near(parseFloat(power) * 1e9, (jet.thrust * jet.ve) / 2, 0.02, `${s.id} power`);
  }
});

test('the numbers in the texts follow from each other', () => {
  near((22000 / 5800) ** 4, 207, 0.01, 'light of the core');
});

for (const s of TOMORROW) {
  test(`${s.id}: reaches orbit and lands on what it carries`, () => {
    setShip(s.id);
    const { SOLO } = F;
    const top = F.shipAt(SOLO.shows.A + 0.5);
    assert.ok(top.alt > 140e3 && top.kmh > 26500, `${top.kmh} km/h at ${top.alt} m`);
    const down = F.shipAt(F.T_END);
    assert.ok(down.landed && down.tank > 0.01, `tank ${down.tank}`);
    assert.ok(Math.abs(down.alt - SOLO.rest) < 0.01 && Math.abs(down.down - SOLO.site.pad) < 0.01);
    // what it burnt on the way up gave the speed it has, and no more
    const { dry, prop, jet } = s.body.ship;
    const ideal = jet.ve * Math.log((dry + prop) / (dry + prop * top.tank));
    const gain = top.kmh / 3.6;
    assert.ok(gain < ideal && ideal < gain + 2600, `${s.id}: ideal ${ideal}, got ${gain}`);
  });
}

for (const id of ids) {
  test(`${id}: nothing jumps, and it stays above the ground`, () => {
    setShip(id);
    for (let t = F.T_START; t < F.T_END; t += 0.1) {
      const [a, b] = [F.shipAt(t), F.shipAt(t + 0.1)];
      for (const k of ['alt', 'east', 'down', 'z', 'pitch', 'roll', 'thr', 'tank', 'heat', 'kmh', 'legsDown', 'flame']) if (a[k] !== undefined) assert.ok(Number.isFinite(a[k]), `${k} at ${t}`);
      for (const [k, v] of Object.entries(a.fx)) for (const x of [v].flat()) assert.ok(Number.isFinite(x), `fx.${k} at ${t.toFixed(1)}`);
      assert.ok(a.thr >= 0 && a.thr <= 1 && a.tank >= 0 && a.tank <= 1, `at ${t}`);
      assert.ok(a.alt > F.SOLO.site.top, `under the pad at ${t}`);
      const pace = Math.max((F.clockAt(t + 0.1) - F.clockAt(t)) / 0.1, 1);
      if (Math.abs(b.alt - a.alt) > (Math.max(a.kmh, b.kmh) / 3.6) * pace * 0.1 * 1.4 + 6) assert.fail(`jumps at ${t.toFixed(1)}`);
      assert.ok(Math.abs(b.pitch - a.pitch) < 7, `turns ${b.pitch - a.pitch} at ${t.toFixed(1)}`);
    }
    const { film } = F.SOLO;
    for (let i = 1; i < film.length; i++) assert.ok(film[i][0] > film[i - 1][0], `film out of order at ${film[i][0]}`);
  });
}

for (const s of TOMORROW) {
  test(`${s.id}: all its chambers together give its thrust, by hand and to the smoke`, () => {
    setShip(s.id);
    const { jet, engines } = s.body.ship;
    const n = engines.reduce((k, r) => k + r[0], 0);
    for (const y of [0, 100e3]) {
      const e = enginesFor('ship', 1, y);
      assert.ok(e.n === n && e.lit.every((l) => l === 1), `${e.n} of ${n} lit at ${y} m`);
      assert.ok(Math.abs(thrustOf(e, y) / jet.thrust - 1) < 1e-9, `${thrustOf(e, y)} N at ${y} m`);
    }
    assert.ok(Math.abs((pushOfOne(s.body) * n) / jet.thrust - 1) < 1e-9);
  });
}
