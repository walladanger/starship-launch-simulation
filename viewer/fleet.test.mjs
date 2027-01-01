// Every two-stage vehicle takes the same film, fitted to its own size.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SHIP, setShip, boosterH } from './ships/active.js';
import { SHIPS, engineCount } from './ships/catalogue.js';
import * as F from './flight.js';
import { BODY, FLAPS, HULL_PUSH, sideArea } from './pilot/physics.js';
import { STACK_SET, STACK_FROM, stackingAt } from './arms.js';

const BASE = 18.2; // the booster's base before the launch
const near = (a, b, d, text) => assert.ok(Math.abs(a - b) < d, `${text}: ${a} is not ${b}`);
test.afterEach(() => { F.stopFlying(); setShip('v3'); F.setLanding('barge'); });

for (const id of ['v3', 'v2', 'v1']) {
  test(`${id}: the ship stands on its own booster and the arms hold both by their pins`, () => {
    setShip(id);
    const { pins, grip } = SHIP.body;
    near(stackingAt(STACK_SET).base, BASE + boosterH(), 0.01, 'set down by the arms');
    for (let t = STACK_FROM + 0.1; t < -5; t += 0.05) assert.ok(Math.abs(F.shipAt(t).alt - F.shipAt(t - 0.05).alt) < 0.6, `ship jumps at ${t.toFixed(2)}`);
    F.setLanding('tower');
    near(F.boosterAt(F.T_END).alt + pins, 94.4, 0.1, 'booster pins');
    near(F.shipAt(F.T_END).alt + grip, 94.2, 0.1, 'ship pins');
  });
}

for (const { id, body } of SHIPS.filter((s) => s.body.booster)) {
  test(`${id}: one stack until it separates, with all its own engines`, () => {
    setShip(id);
    near(F.shipAt(-5).alt, BASE + body.booster.height, 0.01, 'ship on the stack');
    assert.equal(F.boosterAt(60).engines, engineCount(body.booster.engines));
    assert.equal(F.shipAt(300).engines, engineCount(body.ship.engines));
  });

  test(`${id}: the autopilot finishes every mission`, () => {
    setShip(id);
    for (const m of F.missions()) {
      F.stopFlying();
      F.setLanding(m.landing);
      const p = F.startFlying({ t: m.t, who: m.id === 'catch' ? 'booster' : 'ship' });
      for (let t = m.t; t < m.t + 620 && !p.now.end; t += 1) p.advance(t + 1, { auto: true });
      assert.ok(p.now.end && p.now.end.kind !== 'lost', `${m.id}: ${p.now.end?.text ?? `still flying at ${Math.round(p.now.y)} m, tank ${p.now.shipTank.toFixed(2)}`}`);
    }
  });

  if (body.stand) {
    test(`${id}: leaves from a stand, comes back to it and stays clear of the tower`, () => {
      setShip(id);
      assert.equal(F.T_START, -12);
      assert.equal(F.setLanding('tower'), false);
      near(F.boosterAt(F.FLIGHT.catch + 5).alt, BASE, 0.01, 'booster back on its stand');
      // the tower's column is about 6 m to each side of its middle
      const wide = Math.max(body.dia / 2, ...[body.booster, body.ship].flatMap((s) => s.engines.map((r) => r[1])));
      for (let t = -12; t < 420; t += 0.25) {
        const b = F.boosterAt(t);
        if (b.alt < 150) assert.ok(Math.hypot(b.east + 30.5, 9.5) > wide + 6, `touches the tower at ${t}`);
      }
    });
  }
}

test('every ship with four flaps is balanced by them belly first, and the others have none', () => {
  const without = ['starhopper', 'sn5', 'sn6', 'its2016', 'bfr2017', 'bfr2018', 'heliotrope', 'emberlance', 'thunderhead', 'lantern'];
  for (const { id } of SHIPS) {
    setShip(id);
    const { cg, side, length } = BODY.ship;
    if (without.includes(id)) {
      assert.equal(FLAPS.length, 0, id);
      assert.equal(sideArea({ body: 'ship', flaps: [] }), side, id);
      continue;
    }
    assert.equal(FLAPS.length, 4, id);
    const push = FLAPS.map((f) => f.drag * Math.cos((f.trim * Math.PI) / 180) ** 2);
    const off = push.reduce((a, p, i) => a + p * (FLAPS[i].y - cg), side * (HULL_PUSH * length - cg)) / (side + push.reduce((a, p) => a + p, 0));
    assert.ok(Math.abs(off) < 0.1, `${id}: pushed ${off} m off the centre of mass`);
    for (const f of FLAPS) assert.ok(f.trim > 5 && f.trim < 75 && f.y > 0 && f.y < length, `${id} ${f.name} ${f.trim}`);
  }
});
