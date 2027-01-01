// Tomorrow's Rockets: their pages and flights have to agree with each other, and
// the six that could be built have to keep to the rocket equation.
import test from 'node:test';
import assert from 'node:assert/strict';
import { setShip } from './ships/active.js';
import { SHIPS } from './ships/catalogue.js';
import { TOMORROW, FACT } from './ships/tomorrow.js';
import { hasPlan } from './flights/tomorrow.js';
import * as F from './flight.js';

const G = 9.81;
const C = 299792458;
const ids = TOMORROW.map((s) => s.id);
const could = TOMORROW.filter((s) => !s.beyond);
const get = (id) => TOMORROW.find((s) => s.id === id);
const page = (s, label) => s.spec.find((r) => r.label.startsWith(label))?.value ?? '';
const near = (a, b, share, what) => assert.ok(Math.abs(a / b - 1) < share, `${what}: ${a} against ${b}`);

test.afterEach(() => { F.stopFlying(); setShip('v3'); F.setLanding('barge'); });

test('nine ships, three of them impossible, each with a flight of its own', () => {
  assert.equal(TOMORROW.length, 9);
  assert.equal(TOMORROW.filter((s) => s.beyond).length, 3);
  for (const s of TOMORROW) {
    assert.ok(hasPlan(s.id) && SHIPS.includes(s), s.id);
    assert.ok(s.beyond ? s.status.startsWith('Impossible') : s.status.startsWith('Imagined'), s.id);
  }
});

test('nothing invented can be taken for real', () => {
  for (const s of TOMORROW) {
    assert.equal(s.missions.length, 0, `${s.id}: missions are for real flights`);
    assert.ok(s.log.length >= 4 && s.next.length >= 2, s.id);
    // one of them has landed before it was planned
    for (const m of [...s.log, ...s.next.filter((q) => q.date !== 'Already landed')]) assert.ok(Number(m.date.match(/\d{4}$/)?.[0]) > 2040, `${s.id} ${m.name}: ${m.date}`);
    for (const m of s.next) assert.equal(m.result, 'planned');
    for (const x of [...s.abilities, ...s.materials]) assert.ok(Object.hasOwn(FACT, x.fact), `${s.id} ${x.name}: ${x.fact}`);
    if (s.beyond) assert.ok(s.abilities.filter((x) => x.fact === 'fiction').length >= 2, s.id);
  }
});

test('the page gives the thrust, weight and power the flight uses', () => {
  for (const s of TOMORROW) {
    const { dry, prop, jet } = s.body.ship;
    const mass = page(s, 'Mass').match(/^([\d,]+) t/)[1].replace(',', '') * 1000;
    if (!s.beyond) near(mass, dry + prop, 0.005, `${s.id} mass`);
    const thrust = page(s, 'Thrust') || page(s, 'Average thrust');
    if (!thrust) continue;
    near(parseFloat(thrust) * 1e6, jet.thrust, 0.005, `${s.id} thrust`);
    near(Number(thrust.match(/([\d.]+) times/)[1]), jet.thrust / (dry + prop) / G, 0.01, `${s.id} thrust to weight`);
    const power = page(s, 'Power') || page(s, 'Energy of one pulse');
    if (power) near(parseFloat(power) * 1e9, (jet.thrust * jet.ve) / 2, 0.02, `${s.id} power`);
  }
});

test('the numbers in the texts follow from each other', () => {
  const beam = (get('ariadne').body.ship.jet.thrust * get('ariadne').body.ship.jet.ve) / 2;
  near((2 * beam) / C, 140, 0.02, 'push of the beam on the sail');
  near(beam / 10e3, 2e6, 0.06, 'against the laser of 2000');
  near((22000 / 5800) ** 4, 207, 0.01, 'light of the core');
  // the energy of the climb, as antimatter meeting as much matter
  const { prop, jet } = get('vesper').body.ship;
  const grams = ((prop * jet.ve ** 2) / 2 / (2 * C * C)) * 1000;
  assert.ok(grams > 0.1 && grams < 0.5, `${grams} g`);
  near((2 * 1e-3 * C * C) / 1e12, 180, 0.01, 'TJ in a gram');
  near(0.31 * C, 93e6, 0.01, 'a third of light speed');
  near((80 * 60) / 440, 11, 0.02, 'seconds to Saturn');
});

for (const s of could) {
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
    if (jet.air) assert.ok(gain > ideal && ideal > 5000, 'free oxygen saves it a lot, not everything');
    else assert.ok(gain < ideal && ideal < gain + (s.id === 'ariadne' ? 5200 : 2600), // a saucer pushes a lot of air aside
      `${s.id}: ideal ${ideal}, got ${gain}`);
  });
}

for (const id of ids) {
  test(`${id}: nothing jumps, and it stays above the ground`, () => {
    setShip(id);
    const jumps = []; // places where it leaves for somewhere else, hidden by a cut or a bubble
    for (let t = F.T_START; t < F.T_END; t += 0.1) {
      const [a, b] = [F.shipAt(t), F.shipAt(t + 0.1)];
      for (const k of ['alt', 'east', 'down', 'z', 'pitch', 'roll', 'thr', 'tank', 'heat', 'kmh', 'legsDown', 'flame']) if (a[k] !== undefined) assert.ok(Number.isFinite(a[k]), `${k} at ${t}`);
      for (const [k, v] of Object.entries(a.fx)) for (const x of [v].flat()) assert.ok(Number.isFinite(x), `fx.${k} at ${t.toFixed(1)}`);
      assert.ok(a.thr >= 0 && a.thr <= 1 && a.tank >= 0 && a.tank <= 1, `at ${t}`);
      assert.ok(a.alt > F.SOLO.site.top, `under the pad at ${t}`);
      if (a.twin) assert.ok(a.twin.alt > F.SOLO.site.top && Math.hypot(a.twin.down - a.down, a.twin.alt - a.alt) > 40, `copies touch at ${t}`);
      const pace = Math.max((F.clockAt(t + 0.1) - F.clockAt(t)) / 0.1, 1);
      if (Math.abs(b.alt - a.alt) > (Math.max(a.kmh, b.kmh) / 3.6) * pace * 0.1 * 1.4 + 6) jumps.push(t.toFixed(1));
      else assert.ok(Math.abs(b.pitch - a.pitch) < 7, `turns ${b.pitch - a.pitch} at ${t.toFixed(1)}`);
    }
    const allowed = { halcyon: 1, threshold: 2, ouroboros: 1 }[id] || 0;
    assert.ok(jumps.length <= allowed, `jumps at ${jumps}`);
    // the film never looks from under the ground, and cuts where the ship jumps
    const { film } = F.SOLO;
    for (let i = 1; i < film.length; i++) assert.ok(film[i][0] > film[i - 1][0], `film out of order at ${film[i][0]}`);
    for (const j of jumps) assert.ok(film.some(([t, c]) => c.cut && Math.abs(t - j) < 0.25), `no cut at ${j}`);
  });
}

test('ouroboros: two copies on the ground are the same ship, 34 seconds apart', () => {
  setShip('ouroboros');
  const start = F.shipAt(-12);
  assert.ok(start.twin && start.twin.down === F.SOLO.site.pad && start.down === F.SOLO.site.stand);
  // while it is in the loop nobody else is there, and at the end only one is left nearby
  assert.equal(F.shipAt(55).twin, null);
  const end = F.shipAt(F.T_END);
  assert.ok(end.landed && end.twin.alt > 3000);
  // flown by hand there is only one
  const p = F.startFlying({ t: -12, who: 'ship' });
  p.advance(5, {});
  assert.ok(!F.shipAt(4).twin);
});

test('scrubbing back from the other side leaves nothing of it behind', () => {
  setShip('threshold');
  assert.equal(F.shipAt(60).fx.other, 1);
  assert.equal(F.shipAt(10).fx.other, 0);
  setShip('halcyon');
  assert.equal(F.shipAt(100).fx.saturn, 1);
  assert.equal(F.shipAt(20).fx.saturn, 0);
});
