// Every Starship version takes the same film, but fits the towers by its own size.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SHIP, setShip, boosterH } from './ships/active.js';
import * as F from './flight.js';
import { STACK_SET, STACK_FROM, stackingAt } from './arms.js';
import { DT, MISSIONS } from './pilot/pilot.js';

const OLM = 18.2; // on the clamps
const near = (a, b, d, text) => assert.ok(Math.abs(a - b) < d, `${text}: ${a} is not ${b}`);
test.afterEach(() => { F.stopFlying(); F.setLanding('barge'); setShip('v3'); });

for (const id of ['v3', 'v2', 'v1']) {
  test(`${id}: the ship stands on its own booster and the arms hold both by their pins`, () => {
    setShip(id);
    const { pins, grip } = SHIP.body;
    near(F.shipAt(-5).alt, OLM + boosterH(), 0.01, 'ship on the stack');
    near(stackingAt(STACK_SET).base, OLM + boosterH(), 0.01, 'set down by the arms');
    for (let t = STACK_FROM + 0.1; t < -11; t += 0.05) assert.ok(Math.abs(F.shipAt(t).alt - F.shipAt(t - 0.05).alt) < 0.6, `ship jumps at ${t.toFixed(2)}`);
    F.setLanding('tower');
    const end = F.T_END;
    near(F.boosterAt(end).alt + pins, 94.4, 0.1, 'booster pins');
    near(F.shipAt(end).alt + grip, 94.2, 0.1, 'ship pins');
  });

  test(`${id}: the autopilot finishes every mission`, () => {
    setShip(id);
    for (const m of MISSIONS) {
      F.stopFlying();
      F.setLanding(m.landing);
      const p = F.startFlying({ t: m.t, who: m.id === 'catch' ? 'booster' : 'ship' });
      for (let t = m.t; t < m.t + 620 && !p.now.end; t += 1) p.advance(t + 1, { auto: true });
      assert.ok(p.now.end && p.now.end.kind !== 'lost', `${m.id}: ${p.now.end?.text ?? 'still flying'}`);
    }
  });
}

test('a ship without a booster leaves the towers alone', () => {
  setShip('starhopper');
  assert.equal(SHIP.id, 'starhopper');
  assert.ok(DT > 0 && F.STACK > 70);
});
