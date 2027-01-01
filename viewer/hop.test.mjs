// The prototypes' own flights: real height, real duration, believable in between.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hopPlan, endingsOf, hasHop, SITE } from './flights/hop.js';
import { SHIPS } from './ships/catalogue.js';

const near = (a, b, share, text) => assert.ok(Math.abs(a - b) <= b * share, `${text}: ${a} is not ${b}`);
const REAL = { starhopper: [150, 57], sn5: [150, 51], sn6: [150, 52], sn8: [12500, 402], sn9: [10000, 386], sn10: [10000, 380], sn11: [10000, 349], sn15: [10000, 359] };
const protos = SHIPS.filter((s) => s.group === 'proto');
const footOf = (s) => (s.id === 'starhopper' ? 0 : 1.7);

test('every prototype has a flight', () => {
  assert.deepEqual(protos.map((s) => s.id).sort(), Object.keys(REAL).sort());
  for (const s of protos) assert.ok(hasHop(s.id));
});

for (const s of protos) {
  for (const { id: ending } of endingsOf(s.id)) {
    const plan = hopPlan(s, ending, footOf(s));
    const steps = [];
    for (let t = plan.start; t <= plan.end; t += 0.1) steps.push([t, plan.shipAt(t)]);
    const mid = (v) => v.alt + 0.44 * s.body.ship.height * Math.cos((v.pitch * Math.PI) / 180);

    test(`${s.id} ${ending}: as high and as long as the real flight`, () => {
      const [peak, time] = REAL[s.id];
      near(Math.max(...steps.map(([, v]) => mid(v))) - mid(steps[0][1]), peak, 0.03, 'height');
      if (ending === 'real') near(steps.find(([, v]) => v.landed || v.lost)[0], time, 0.03, 'time in the air');
    });

    test(`${s.id} ${ending}: moves without jumps, over the pad and above the ground`, () => {
      for (let i = 1; i < steps.length; i++) {
        const [t, v] = steps[i];
        const p = steps[i - 1][1];
        if (v.lost) break;
        assert.ok(Math.abs(mid(v) - mid(p)) < 16, `height jumps at ${t.toFixed(1)}`);
        assert.ok(Math.abs(v.pitch - p.pitch) < 5, `turns too fast at ${t.toFixed(1)}: ${v.pitch - p.pitch}`);
        if (t < plan.touchdown - 0.3 && t > 0.2) assert.ok(Math.abs(v.kmh - p.kmh) < 12, `speed jumps at ${t.toFixed(1)}: ${p.kmh} to ${v.kmh}`);
        assert.ok(v.alt > SITE.top - 0.01, `under the ground at ${t.toFixed(1)}: ${v.alt}`);
      }
      const down = plan.shipAt(plan.touchdown);
      if (!down.lost) assert.ok(Math.abs(down.alt - SITE.top - footOf(s)) < 0.01 && Math.abs(down.east - SITE.pad) < 3, 'stands on the pad');
    });

    test(`${s.id} ${ending}: the engines can do it and the propellant lasts`, () => {
      const burn = steps.filter(([t, v]) => t > 1 && t < (plan.turn ?? plan.touchdown - 7) && v.thr > 0).map(([, v]) => v.thr);
      assert.ok(Math.max(...burn) < 0.999, `flat out: ${Math.max(...burn)}`);
      assert.ok(plan.shipAt(plan.touchdown - 0.5).tank > 0.01, 'tank is empty');
      for (const [t, v] of steps) if (v.engines === 0) assert.equal(v.thr < 0.03, true, `flame without engines at ${t}`);
    });
  }
}

test('SN8 to SN11 can end as they did or well', () => {
  for (const id of ['sn8', 'sn9', 'sn10', 'sn11']) {
    const s = protos.find((x) => x.id === id);
    assert.deepEqual(endingsOf(id).map((e) => e.id), ['real', 'safe']);
    const [real, safe] = ['real', 'safe'].map((e) => hopPlan(s, e, 1.7));
    assert.ok(real.shipAt(real.end).lost && real.burst, `${id} should be lost`);
    assert.ok(safe.shipAt(safe.end).landed && !safe.burst, `${id} should stand`);
  }
});
