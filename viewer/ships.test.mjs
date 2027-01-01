import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SHIPS, GROUPS, shipById, engineCount } from './ships/catalogue.js';
import { HELIO, jetPower, deltaV, petalTemp, radiated, blackbody, standoff, flameTint, ENGINE, launchJet, flashOf } from './ships/heliotrope.js';

const G = 9.81;

test('the hangar holds every ship once, and a bad choice gives the V3', () => {
  assert.equal(SHIPS.length, 17);
  assert.equal(new Set(SHIPS.map((s) => s.id)).size, 17);
  for (const g of GROUPS) assert.ok(SHIPS.some((s) => s.group === g.id), g.id);
  for (const s of SHIPS) {
    assert.ok(GROUPS.some((g) => g.id === s.group), s.id);
    assert.match(s.id, /^[a-z0-9]{1,16}$/);
  }
  for (const bad of ['nope', null, undefined, '', '__proto__', 'V3 ', 'constructor']) assert.equal(shipById(bad).id, 'v3');
  assert.equal(shipById('starhopper').name, 'Starhopper');
});

test('every ship has a full page', () => {
  for (const s of SHIPS) {
    assert.ok(s.summary.length > 40, `${s.id} summary`);
    assert.ok(s.spec.length >= 5, `${s.id} specs`);
    assert.ok(s.science.length >= 3, `${s.id} science`);
    assert.ok(s.history.length >= 1, `${s.id} history`);
    assert.ok(s.sources.length >= 1 && s.sources.every((q) => q.url.startsWith('https://')), `${s.id} sources`);
    for (const m of s.missions) {
      assert.match(m.date, /^\d{1,2} \w+ 20\d\d$/, `${s.id} ${m.name}`);
      assert.ok(['success', 'partial', 'failure'].includes(m.result), `${s.id} ${m.name}`);
      assert.ok(m.text.length > 20);
    }
    if (s.group === 'stack' || s.group === 'proto') assert.ok(s.missions.length, `${s.id} flew`);
    else assert.equal(s.missions.length, 0, `${s.id} never flew`);
  }
});

test('engine counts match the published designs', () => {
  const want = {
    v3: [33, 6], v2: [33, 6], v1: [33, 6], starhopper: [0, 1], sn5: [0, 1], sn6: [0, 1], sn8: [0, 3], sn15: [0, 3],
    its2016: [42, 9], bfr2017: [31, 7], bfr2018: [31, 7], starship2019: [37, 6], heliotrope: [0, 1],
  };
  for (const [id, [b, s]] of Object.entries(want)) {
    const { booster, ship } = shipById(id).body;
    assert.deepEqual([booster ? engineCount(booster.engines) : 0, engineCount(ship.engines)], [b, s], id);
  }
});

test('the height on the page is the height of the model', () => {
  for (const s of SHIPS) {
    const row = s.spec.find((r) => r.label === 'Height');
    assert.ok(row, `${s.id} has a height`);
    const total = s.body.ship.height + (s.body.booster ? s.body.booster.height : 0);
    assert.ok(Math.abs(parseFloat(row.value) - total) < 0.11, `${s.id}: page ${row.value}, model ${total}`);
  }
});

test('Heliotrope can do what its page says', () => {
  const power = jetPower(HELIO.launch.thrust, HELIO.launch.ve);
  assert.ok(power > 90e9 && power < 105e9, `${power}`);
  assert.ok(power < jetPower(80.8e6, 3300), 'less than Super Heavy');
  const m0 = HELIO.dry + HELIO.payload + HELIO.prop;
  const tw = HELIO.launch.thrust / (m0 * G);
  assert.ok(tw > 1.3 && tw < 1.5, `thrust to weight ${tw}`);
  const dv = deltaV(HELIO.launch.ve, m0, HELIO.dry + HELIO.payload);
  assert.ok(dv > 9800 && dv < 10200, `${dv}`);
  // the methane has to fit inside
  const tank = HELIO.prop / 423;
  const room = Math.PI * (HELIO.radius - 0.6) ** 2 * HELIO.height * 0.5;
  assert.ok(tank < room, `${tank} m3 in ${room}`);
});

test('its petals glow exactly as hot as the heat they shed', () => {
  const T = petalTemp(HELIO.cruise.heat, 1);
  assert.ok(T > 1900 && T < 1960, `${T}`);
  assert.ok(Math.abs(radiated(T, 1) / HELIO.cruise.heat - 1) < 1e-6);
  assert.ok(petalTemp(HELIO.cruise.heat, 0.5) > T, 'half open, the same heat needs a hotter petal');
  assert.deepEqual(blackbody(petalTemp(0, 1)), [0, 0, 0]);
  const [r, g, b] = blackbody(1930);
  assert.ok(r > g && g > b, 'orange');
  assert.ok(blackbody(1000)[0] < r * 0.02, 'dull red is far dimmer');
});

test('its magnets hold the shock off the hull, less so in thicker air', () => {
  const R = HELIO.radius;
  const peak = standoff(10e3, R) / R;
  assert.ok(peak > 1.8 && peak < 2.4, `${peak}`);
  let last = Infinity;
  for (let q = 10; q < 1e6; q *= 3) {
    const d = standoff(q, R);
    assert.ok(d < last && d >= R);
    last = d;
  }
  assert.ok(Number.isFinite(standoff(0, R)));
});

test('its flame is blue-green in air and magenta in space', () => {
  const [r1, g1, b1] = flameTint(1);
  assert.ok(g1 > r1 && b1 > r1);
  const [r0, g0, b0] = flameTint(0);
  assert.ok(r0 > g0 && b0 > g0);
});

test('the engine page says what the engine equations give', () => {
  const e = shipById('heliotrope').engine;
  const says = (label, ...parts) => { const v = e.spec.find((r) => r.label === label).value; for (const p of parts) assert.ok(v.includes(p), `${label}: ${v}, not ${p}`); };
  says('Propellant flow', `${(ENGINE.flow / 1000).toFixed(1)} t`);
  says('Exhaust speed', `${Math.round(HELIO.launch.ve / 9.80665)} s`);
  says('Chamber pressure', `${Math.round(ENGINE.pressure / 1e5)} bar`);
  says('Throat', `${(2 * ENGINE.throat).toFixed(1)} m`);
  says('Last magnet ring lets go at', `${(2 * HELIO.gas.exit).toFixed(1)} m`, `Mach ${ENGINE.mach.toFixed(1)}`, `${Math.round(ENGINE.exitPressure / 1e5)} bar`);
  says('Magnets at the throat', `${ENGINE.field.toFixed(1)} T`);
  const [low, high] = [launchJet(1), launchJet(0)];
  says('Flame at sea level', `${Math.round(2 * low.radius)} m wide`, `every ${Math.round(low.cell)} m`);
  says('Flame in space', `${Math.round(2 * high.radius)} m wide`, `every ${Math.round(high.cell)} m`);
  says('Current down the flame', `${(ENGINE.current(low.radius) / 1e6).toFixed(1)} million`);
});

test('its jet stays narrow, and the diamonds move apart with thrust and height', () => {
  let last = 0;
  for (const thr of [0.15, 0.3, 0.5, 0.8, 1]) { const { cell } = launchJet(1, thr); assert.ok(cell > last); last = cell; }
  for (const air of [0.7, 0.3, 0.05, 0]) { const { cell, radius } = launchJet(air); assert.ok(cell > last && radius < HELIO.radius / 2); last = cell; }
  assert.ok(Number.isFinite(launchJet(1, 0).cell));
});

test('the flash is over in about two seconds and never flickers', () => {
  assert.equal(flashOf(-1), 0);
  assert.equal(flashOf(0.1), 1);
  assert.equal(flashOf(3), 0);
  let was = 1;
  for (let u = 0.1; u < 3; u += 0.05) { assert.ok(flashOf(u) <= was); was = flashOf(u); }
});
