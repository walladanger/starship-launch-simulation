// Heliotrope's ion engines: which fire, how hard, and what people aboard feel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ENGINES, COUNT, ION, fire, result, limitsFor, gAt, wish, idle, glowOf } from './ships/ions.js';
import { setShip } from './ships/active.js';
import * as F from './flight.js';

const MASS = 560e3;
const near = (a, b, e, what) => assert.ok(Math.abs(a - b) < e, `${what}: ${a}, not ${b}`);
const share = (p, pick) => ENGINES.reduce((n, e, i) => n + (pick(e) ? p[i] : 0), 0) / p.reduce((a, b) => a + b, 0);
test.afterEach(() => { F.stopFlying(); setShip('v3'); });

test('between 40 and 60 separate engines', () => assert.ok(COUNT >= 40 && COUNT <= 60, `${COUNT}`));

test('the engines give exactly the push and the turn that is asked for', () => {
  for (const [x, z, a, b] of [[20, 0, 0, 0], [-9, 14, 0, 0], [0, 0, 0.5, -0.4], [12, -6, 0.2, 0.3], [0.5, 0, 0, 0.01]]) {
    const r = result(fire({ push: [x, z], turn: [a, b], mass: MASS }), MASS);
    near(r.push[0], x, 0.02, 'x'); near(r.push[1], z, 0.02, 'z');
    near(r.turn[0], a, 0.002, 'about x'); near(r.turn[1], b, 0.002, 'about z');
  }
});

test('a step to the left: the right side fires from top to bottom, hardest in the middle', () => {
  const p = fire({ push: [-29, 0], mass: MASS });
  assert.ok(share(p, (e) => Math.sin(e.a) > 0.1) > 0.97);
  assert.ok(share(p, (e) => e.y > 18 && e.y < 42) > 0.6, 'middle');
  const line = ENGINES.filter((e) => e.kind === 'up' && Math.sin(e.a) > 0.9).map((e) => p[e.id]);
  assert.ok(line.slice(0, -1).every((v) => v > 0.001), `all the way up: ${line}`);
  assert.ok(ENGINES.filter((e) => Math.sin(e.a) < -0.1).every((e) => p[e.id] < 0.01), 'left side dark');
});

test('a spin: the tip on one side, and the lowest engines on the other', () => {
  const p = fire({ turn: [0, 0.7], mass: MASS });
  const top = Math.sign(Math.sin(ENGINES.reduce((a, e) => (e.y > 50 && p[e.id] > p[a.id] ? e : a), ENGINES.find((e) => e.y > 50)).a));
  assert.ok(share(p, (e) => e.y > 50 && Math.sin(e.a) * top > 0) > 0.25);
  assert.ok(share(p, (e) => e.y < 20 && Math.sin(e.a) * top < 0) > 0.25);
  assert.ok(share(p, (e) => e.y > 20 && e.y < 42) < 0.2, 'the middle rests');
});

test('with people aboard it stays at 3 g; empty it could kill them', () => {
  const c = limitsFor(MASS);
  for (const way of [{ push: [c.push, 0] }, { turn: [0, c.turn], rate: 0 }, { rate: c.rate }]) assert.ok(gAt(ION.cabin, way) <= ION.crew + 0.01);
  const all = limitsFor(MASS, { crew: false });
  assert.ok(gAt(ION.cabin, { push: [all.push, 0] }) > 35, `${gAt(ION.cabin, { push: [all.push, 0] })} g`);
  assert.ok(Math.max(...fire({ push: [all.push, 0], mass: MASS })) > 0.98);
});

test('nothing asked, nothing lit; more power is brighter', () => {
  assert.ok(idle(wish({ mass: MASS })) && idle(null));
  assert.equal(glowOf(0), 0);
  for (let p = 0.01; p < 1; p += 0.05) assert.ok(glowOf(p + 0.05) > glowOf(p) && glowOf(p) < 1);
});

test('the film: sideways and end for end in orbit, in the landing, within 3 g, dark in between', () => {
  setShip('heliotrope');
  let side = 0;
  let spin = 0;
  let over = 0;
  for (let t = F.T_START; t < F.T_END; t += 0.1) {
    const { ion, alt } = F.shipAt(t);
    if (idle(ion)) continue;
    const g = gAt(ION.cabin, ion);
    assert.ok(g < ION.crew + 0.05, `${g} g at ${t}`);
    if (alt > 1e5) { side = Math.max(side, Math.hypot(...ion.push)); spin = Math.max(spin, Math.hypot(...ion.turn)); } else if (t > F.SOLO.turn) over++;
  }
  assert.ok(side > 8 && spin > 0.4 && over > 30, `${side} ${spin} ${over}`);
  assert.ok(idle(F.shipAt(-10).ion), 'dark on the pad');
});

test('by hand: it slides the way the key says, and people aboard never feel more than the limit from it', () => {
  setShip('heliotrope');
  const m = F.missions().find((x) => x.aim === 'orbit');
  const go = (slide, empty) => {
    F.stopFlying();
    const p = F.startFlying({ t: m.t, who: 'ship', goal: m.aim });
    for (let t = m.t; t < 30; t += 1) p.advance(t + 1, { auto: true });
    const v = p.now.vz;
    p.advance(32, { slide, empty });
    return { gain: p.now.vz - v, s: p.now };
  };
  const right = go([0, 1]);
  assert.ok(right.gain > 40 && right.gain < 62, `${right.gain} m/s in 2 s`);
  assert.ok(go([0, -1]).gain < -40);
  assert.ok(go([0, 1], true).gain > 200, 'empty, far harder');
  const { ion } = F.shipAt(32);
  assert.ok(!idle(ion));
});
