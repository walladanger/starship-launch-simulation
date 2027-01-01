import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PAPERS, exhaust, skinHeat, kickOf, throughSapphire, lightBetween, lift } from './ships/papers.js';
import { TOMORROW } from './ships/tomorrow.js';
import { kick } from './flights/tomorrow.js';

const near = (a, b, d) => assert.ok(Math.abs(a - b) <= d, `${a} is not ${b}`);

test('each of the three has two papers with a curve that can be drawn', () => {
  assert.deepEqual(Object.keys(PAPERS).sort(), TOMORROW.map((s) => s.id).sort());
  for (const list of Object.values(PAPERS)) {
    assert.equal(list.length, 2);
    for (const p of list) {
      assert.ok(p.title && p.by && p.at && p.date && p.abstract.length > 80 && p.parts.length === 3 && p.formula);
      const { xs, f, mark } = p.chart;
      assert.ok(xs.every((x) => Number.isFinite(f(x))), p.id);
      assert.ok(mark[0] >= xs[0] && mark[0] <= xs.at(-1), p.id);
    }
  }
});

test('the papers say what their formulas give', () => {
  near(1 - exhaust(3900) / exhaust(6500), 0.23, 0.01);
  near(skinHeat(70), 1600, 60);
  near(kick(0.16).up, 7, 0.01);
  assert.ok(kick(0.95).up < 0.01);
  assert.equal(Math.round(kickOf(1000)), 46);
  assert.equal(Math.round(kickOf(3300)), 14);
  assert.ok(kickOf(10000) < 5);
  near(kickOf(4700), 9.8, 0.1);
  near(lightBetween(5772, 0.4, 0.7), 0.37, 0.02); // the Sun's visible share, as a check
  near(throughSapphire(22000), 67, 3);
  assert.ok(throughSapphire(10000) > 90);
  near((10000 / 22000) ** 4, 1 / 20, 0.01);
  near(lift(7, 780), 1.41, 0.01);
  near(lift(6, 780), 1.21, 0.01);
  assert.ok(lift(5, 780) < 1.05);
  near(lift(3, 420), 1.12, 0.01);
  assert.ok(lift(2, 420) < 1);
});

test('the papers use the same numbers as the ships', () => {
  const jet = (id) => TOMORROW.find((s) => s.id === id).body.ship;
  assert.equal(exhaust(3900) * 1000, jet('emberlance').jet.ve);
  assert.equal(kickOf(3300), jet('thunderhead').jet.thrust / (jet('thunderhead').dry + jet('thunderhead').prop));
  near(lift(7, 780), jet('lantern').jet.thrust / ((jet('lantern').dry + jet('lantern').prop) * 9.80665), 1e-9);
});
