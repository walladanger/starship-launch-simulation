/* Heliotrope's ion engines: every line of light on its hull is one engine that
 * pushes straight out from the skin. This decides which of them fire, and how
 * hard, for any sideways push and any turn of the ship.
 * Pure functions, no three.js. The engines are made up (no ion engine today is
 * within a factor of a million of this thrust, and the power it would take is not
 * counted); forces, torques and g are real.
 *
 * Axes are the ship's own: y along the hull to the nose; an engine at azimuth a
 * sits at x = sin a, z = cos a and pushes the ship the other way. SI units.
 */
const G0 = 9.80665;
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);

export const ION = {
  thrust: 50e6, // N, one engine flat out
  mid: 27.3, // centre of mass, metres from the base
  cabin: 50, // where the people sit
  crew: 3, // g the ship allows with people aboard
};

/* Lines round the hull, eight engines each, and up it, four times six. The low
 * ring has gaps behind the radiator petals. */
const RINGS = [{ y: 11.5, half: 0.20, off: 0.27 }, { y: 33, half: 0.365 }, { y: 45, half: 0.365 }, { y: 54, half: 0.365 }];
const STEPS = [21.5, 27.25, 33, 39, 45, 54, 60.8];

/** [{ kind, a, y, half }]: azimuth and height of the middle; half its length,
 *  radians for a ring piece and metres for an upright one. */
export const ENGINES = [
  ...RINGS.flatMap(({ y, half, off }) => Array.from({ length: 8 }, (_, i) => {
    const a = off ? Math.floor(i / 2) * (TAU / 4) + (i % 2 ? off : -off) : ((i + 0.5) / 8) * TAU;
    return { kind: 'ring', a: (a + TAU) % TAU, y, half };
  })),
  ...Array.from({ length: 4 }, (_, k) => STEPS.slice(1).map((top, j) => ({
    kind: 'up', a: (k / 4) * TAU, y: (STEPS[j] + top) / 2, half: (top - STEPS[j]) / 2 - 0.22,
  }))).flat(),
].map((e, id) => {
  const share = e.kind === 'ring' ? Math.sin(e.half) / e.half : 1; // a curved engine wastes a little
  const [fx, fz] = [-Math.sin(e.a) * share, -Math.cos(e.a) * share];
  const arm = e.y - ION.mid;
  // force x, force z, and torque about x and z, for one newton of thrust
  return { ...e, id, fx, fz, tx: arm * fz, tz: -arm * fx };
});
export const COUNT = ENGINES.length;

/* Sideways the middle of the hull does most of the work; in a spin the ends do. */
const MIDDLE = ENGINES.map((e) => 0.25 + Math.exp(-(((e.y - ION.mid) / 14) ** 2)));
const ENDS = ENGINES.map((e) => 0.02 + Math.abs((e.y - ION.mid) / 30) ** 3);

/* Least effort that gives the wanted push and torque when engines can only push
 * and not pull: p = w * max(0, L . g), with L found by Newton's method. */
function solve(want, w) {
  const scale = Math.hypot(...want);
  const p = new Float64Array(COUNT);
  if (scale < 1) return p;
  const unit = [1, 1, 20, 20]; // torques in a like size to forces
  const rows = ENGINES.map((e) => [e.fx, e.fz, e.tx / unit[2], e.tz / unit[3]]);
  const goal = want.map((v, i) => v / unit[i]);
  const L = goal.map((v) => v * 0.2);
  const miss = (l) => {
    const r = goal.map((v) => -v);
    for (let i = 0; i < COUNT; i++) {
      p[i] = w[i] * Math.max(rows[i][0] * l[0] + rows[i][1] * l[1] + rows[i][2] * l[2] + rows[i][3] * l[3], 0);
      for (let k = 0; k < 4; k++) r[k] += p[i] * rows[i][k];
    }
    return r;
  };
  let r = miss(L);
  for (let n = 0; n < 40 && Math.hypot(...r) > 1e-4 * scale; n++) {
    const M = [0, 1, 2, 3].map((a) => [0, 1, 2, 3].map((b) => {
      let s = a === b ? 1e-6 : 0;
      for (let i = 0; i < COUNT; i++) if (p[i] > 0) s += w[i] * rows[i][a] * rows[i][b];
      return s;
    }));
    const d = gauss(M, r);
    const from = Math.hypot(...r);
    let k = 1;
    let next;
    let to;
    do { // half the step until it helps
      next = L.map((v, i) => v - k * d[i]);
      to = miss(next);
      k /= 2;
    } while (Math.hypot(...to) > from && k > 1e-3);
    next.forEach((v, i) => { L[i] = v; });
    r = to;
  }
  return p;
}
function gauss(A, b) {
  const m = A.map((row, i) => [...row, b[i]]);
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let best = c;
    for (let i = c + 1; i < n; i++) if (Math.abs(m[i][c]) > Math.abs(m[best][c])) best = i;
    [m[c], m[best]] = [m[best], m[c]];
    for (let i = 0; i < n; i++) {
      if (i === c) continue;
      const k = m[i][c] / m[c][c];
      for (let j = c; j <= n; j++) m[i][j] -= k * m[c][j];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}

/** Turning inertia of the hull, end over end: a long even rod. */
export const inertia = (mass, height = 62, radius = 6) => mass * (height ** 2 / 12 + radius ** 2 / 4);

/** g felt at height y: the push, the swing and the pull of the turn. */
export function gAt(y, { push = [0, 0], turn = [0, 0], rate = 0 }) {
  const arm = y - ION.mid;
  return Math.hypot(push[0] + turn[1] * -arm, push[1] + turn[0] * arm, rate * rate * arm) / G0;
}

/** What the ship lets itself do. crew: people aboard. */
export function limitsFor(mass, { crew = true } = {}) {
  const arm = ION.cabin - ION.mid;
  const g = ION.crew * G0;
  const flat = { push: sideForce(mass), turn: spinForce(mass) };
  return crew
    ? { push: Math.min(g, flat.push), turn: Math.min((0.6 * g) / arm, flat.turn), rate: Math.sqrt((0.8 * g) / arm) }
    : { ...flat, rate: Infinity };
}
const most = (want, w) => { // how far a push can grow before the first engine is flat out
  const p = solve(want, w);
  return ION.thrust / Math.max(...p);
};
const PUSH1 = most([1e6, 0, 0, 0], MIDDLE) * 1e6;
const SPIN1 = most([0, 0, 0, 1e6], ENDS) * 1e6;
/** Hardest sideways push, m/s2, and hardest turn, rad/s2, for this mass. */
const sideForce = (mass) => PUSH1 / mass;
const spinForce = (mass) => SPIN1 / inertia(mass);

/** Share of full power for every engine. push: [x, z] m/s2. turn: [about x,
 *  about z] rad/s2. */
export function fire({ push = [0, 0], turn = [0, 0], mass }, out = new Float32Array(COUNT)) {
  const I = inertia(mass);
  const a = solve([push[0] * mass, push[1] * mass, 0, 0], MIDDLE);
  const b = solve([0, 0, turn[0] * I, turn[1] * I], ENDS);
  for (let i = 0; i < COUNT; i++) out[i] = clamp((a[i] + b[i]) / ION.thrust);
  return out;
}
/** What those engines do together: push in m/s2, turn in rad/s2. */
export function result(power, mass) {
  const s = [0, 0, 0, 0];
  ENGINES.forEach((e, i) => [e.fx, e.fz, e.tx, e.tz].forEach((v, k) => { s[k] += v * power[i] * ION.thrust; }));
  const I = inertia(mass);
  return { push: [s[0] / mass, s[1] / mass], turn: [s[2] / I, s[3] / I] };
}
/** Ship axes for a push and a turn given before the hull's own roll.
 *  right, south: m/s2 along the belly plane; lean, side: rad/s2, as in flight.js. */
export function wish({ right = 0, south = 0, lean = 0, side = 0, roll = 0, mass }) {
  const [c, s] = [Math.cos(roll), Math.sin(roll)];
  const spin = (x, z) => [c * x - s * z, s * x + c * z];
  return { push: spin(right, south), turn: spin(side, -lean), mass };
}
/** Nothing worth firing for. */
export const idle = (w) => !w || Math.hypot(...w.push) < 0.05 && Math.hypot(...w.turn) < 0.002;
/** Brightness for a share of power: a few percent is already plain to see. */
export const glowOf = (p) => (p <= 0.0005 ? 0 : 1 - Math.exp(-p / 0.018) * 0.85 - 0.15 * Math.exp(-p / 0.5));
