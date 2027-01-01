/* What the exhaust does to the things standing round the pad: floodlight masts
 * sway, fences shake, bend and lie down, loose objects slide, tip and roll.
 *
 * The push comes from the same gas that throws the rocks (gasAt in
 * debrisPhysics.js), once the cloud's edge has reached the spot, with eddies in
 * it, and for fences from the sound of the engines too.  What each thing does
 * with that push follows from its own size, weight and stiffness:
 *   masts   tapered steel tubes fixed at the foot, bending in their first two
 *           shapes; pushed past the strength of the steel they stay bent
 *   fences  one leaning post for each post, tied to its neighbours by the top
 *           rail, with a strength past which it bends for good; mesh or cloth
 *           bellies out between posts
 *   loose   rigid bodies with their real mass and balance, standing on the
 *           surveyed ground with friction
 * Sizes, wall thicknesses and weights are typical catalogue figures, not
 * surveyed; gas speeds are the estimates explained in debrisPhysics.js.
 *
 * It runs once, from fixed numbers, and is stored: time t always gives the same
 * picture.  Plain numbers, no drawing; the tests run it on its own.
 */
import { mulberry32 } from '../materials.js';
import { toTrench, fromTrench } from '../trench.js';
import { T_IGNITION, boosterThrottle, cloudAt } from './launchState.js';
import { ROW, crates, gasAt } from './debrisPhysics.js';

const G = 9.81;
const E = 2.0e11; // Pa, steel
const GAS = 0.38; // kg/m3, as in debrisPhysics.js
const CLOUD = 0.7; // kg/m3 in the rolling cloud: steam, air, drops and dust
const DT = 1 / 200;
export const T0 = T_IGNITION;
export const T1 = 40; // the gas is gone and everything has come to rest
export const RATE = 30; // stored moments a second for masts and fences
const FRAMES = Math.round((T1 - T0) * RATE) + 1;
const SOUND = 6e8; // W: half a percent of the jets' power, the usual share

const len = (x, y, z = 0) => Math.sqrt(x * x + y * y + z * z); // far quicker than Math.hypot
const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
const ss = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };

/** Eddies: a few sines with their own phases; about a quarter of the mean wind. */
function eddies(rng, freqs = [0.37, 0.93, 2.1, 4.4], size = 0.19) {
  const ph = freqs.map(() => rng() * 6.2832);
  const f = freqs.map((v) => 6.2832 * v * (0.85 + 0.3 * rng()));
  return (t) => { let s = 0; for (let i = 0; i < f.length; i++) s += Math.sin(f[i] * t + ph[i]); return s * size; };
}

/** The wind of the launch: wind(t) sets the moment, at(x, z, y, o) gives the
 *  speed there as [x, up, z].  berm: { x0, x1, z, h } and the tank
 *  farm behind it shelter what stands on their far side. */
export function launchWind({ climb, force = 1, berm = null }) {
  const g = [0, 0, 0];
  let P = 0, h = 0, edge = 0, grow = 0, tall = 0;
  const seen = new Map(); // every loose thing asks for the same moments again
  const set = (t) => {
    const was = seen.get(t);
    if (was) { [P, h, edge, grow, tall] = was; return; }
    P = boosterThrottle(t, 1);
    h = climb(t);
    const c = cloudAt(t);
    edge = c.radius;
    grow = t > T_IGNITION ? c.grow * Math.sqrt(CLOUD / GAS) : 0;
    tall = c.height * 0.75;
    seen.set(t, [P, h, edge, grow, tall]);
  };
  const at = (x, z, y, o) => {
    const [s, q] = toTrench(x, z);
    const r = len(x, z);
    const here = ss(0, 18, edge - r) * (1 - ss(200, 260, r));
    if (here <= 0) { o[0] = o[1] = o[2] = 0; return 0; }
    gasAt(s, q, y, P, h, g);
    let [u, w] = fromTrench(g[0], g[1]);
    let k = force;
    if (berm && z < berm.z && y < berm.h * 1.5) {
      const over = (x * berm.z) / z; // where the gas on its way here meets the berm
      k *= over > berm.x0 && over < berm.x1 ? 0.45 : 1 - 0.55 * ss(berm.z, berm.z - 70, z); // or else the tanks
    }
    // the cloud itself, far taller than the sheet on the ground, rolls outward:
    // faster inside than at its edge, because all of it comes from the pad
    const roll = grow * Math.sqrt(clamp(edge / Math.max(r, 12), 1, 2)) * (1 - ss(tall * 0.6, tall, y));
    const more = Math.max(roll - len(u, w), 0) / (r || 1);
    u += more * x; w += more * z;
    k *= here;
    o[0] = u * k; o[1] = g[2] * k; o[2] = w * k;
    return len(o[0], o[1], o[2]);
  };
  /** Pressure swings of the engine sound r metres away, Pa. */
  const sound = (r) => (Math.sqrt((SOUND * P * 415) / 6.2832) / Math.max(r, 20)) * force;
  return { set, at, sound };
}

/* ----------------------------------------------------------------- masts */
/** A floodlight mast: tube of radius r0 at the foot and r1 at the top, wall
 *  thick, h high, with a head of that weight and wind area. */
export const MAST = { h: 26, r0: 0.4, r1: 0.18, wall: 0.006, head: 520, area: 5.2, strength: 3.45e8, damping: 0.016 };
// bending shapes along the mast, s = 0 at the foot, 1 at the head
export const shape1 = (s) => (s < 1 ? (3 * s * s - s * s * s) / 2 : 1 + 1.5 * (s - 1));
const slope1 = (s) => (s < 1 ? (6 * s - 3 * s * s) / 2 : 1.5);
const curve1 = (s) => 3 - 3 * s;
// second shape: back and forth, still at 0.78 of the height
export const shape2 = (s) => (s < 1 ? s * s * (3.9 * s * s - 1.0 * s - 1.75) * -0.87 : -1 * (1 + 4.35 * (s - 1)));
const curve2 = (s) => -0.87 * (46.8 * s * s - 6 * s - 3.5);

/** Stiffness, moving mass and frequency of both shapes. */
export function mastModes(M = MAST) {
  const N = 60;
  let k1 = 0, k2 = 0, m1 = M.head, m2 = M.head * shape2(0.999) ** 2;
  for (let i = 0; i < N; i++) {
    const s = (i + 0.5) / N, dy = M.h / N;
    const r = M.r0 + (M.r1 - M.r0) * s;
    const I = Math.PI * r ** 3 * M.wall, kg = 2 * Math.PI * r * M.wall * 7850;
    k1 += (E * I * curve1(s) ** 2 * dy) / M.h ** 4;
    k2 += (E * I * curve2(s) ** 2 * dy) / M.h ** 4;
    m1 += kg * shape1(s) ** 2 * dy;
    m2 += kg * shape2(s) ** 2 * dy;
  }
  // the lean at which the steel at the foot gives
  const S = Math.PI * M.r0 ** 2 * M.wall;
  const give = (M.strength * S) / ((E * Math.PI * M.r0 ** 3 * M.wall * 3) / M.h ** 2);
  return { k1, k2, m1, m2, give, f1: Math.sqrt(k1 / m1) / 6.2832, f2: Math.sqrt(k2 / m2) / 6.2832 };
}

function runMasts(list, W, rng) {
  const M = MAST;
  const { k1, k2, m1, m2, give } = mastModes(M);
  const out = new Float32Array(FRAMES * list.length * 4); // lean x, z and second shape x, z
  const LEVELS = [0.06, 0.18, 0.3, 0.42, 0.54, 0.66, 0.78, 0.9, 1.01];
  const S = list.map(() => ({ a: [0, 0, 0, 0], v: [0, 0, 0, 0], set: [0, 0], gust: [eddies(rng), eddies(rng), eddies(rng, [1.7, 3.9, 6.1], 0.15)], air: new Float64Array(LEVELS.length * 2) }));
  const u = [0, 0, 0];
  return {
    out,
    step(n, t) {
      const fresh = n % 8 === 0;
      for (let i = 0; i < list.length; i++) {
        const [x, z, y0] = list[i], o = S[i];
        if (fresh) LEVELS.forEach((s, j) => { W.at(x, z, y0 + s * M.h, u); o.air[j * 2] = u[0]; o.air[j * 2 + 1] = u[2]; });
        if (n % 4 === 0) { o.gx = 1 + o.gust[0](t); o.gz = 1 + o.gust[1](t); o.gt = o.gust[2](t); }
        const { gx, gz, gt } = o;
        let F1x = 0, F1z = 0, F2x = 0, F2z = 0;
        for (let j = 0; j < LEVELS.length; j++) {
          const s = LEVELS[j], top = j === LEVELS.length - 1;
          const ax = o.air[j * 2], az = o.air[j * 2 + 1];
          if (!ax && !az) continue;
          const p1 = shape1(s), p2 = shape2(s);
          const wx = ax * gx - az * gt - (o.v[0] * p1 + o.v[2] * p2), wz = az * gz + ax * gt - (o.v[1] * p1 + o.v[3] * p2);
          const area = top ? M.area * 1.3 : 2 * (M.r0 + (M.r1 - M.r0) * s) * 0.12 * M.h * 0.7;
          const q = 0.5 * GAS * len(wx, wz) * area;
          F1x += q * wx * p1; F1z += q * wz * p1; F2x += q * wx * p2; F2z += q * wz * p2;
        }
        const F = [F1x, F1z, F2x, F2z];
        for (let c = 0; c < 4; c++) {
          const k = c < 2 ? k1 : k2, m = c < 2 ? m1 : m2;
          const rest = c < 2 ? o.set[c] : 0;
          o.v[c] += ((F[c] - k * (o.a[c] - rest)) / m - 2 * M.damping * Math.sqrt(k / m) * o.v[c]) * DT;
          o.a[c] += o.v[c] * DT;
        }
        const ex = o.a[0] - o.set[0], ez = o.a[1] - o.set[1], e = len(ex, ez);
        if (e > give) { o.set[0] += ex * (1 - give / e); o.set[1] += ez * (1 - give / e); }
      }
    },
    keep(f) { S.forEach((o, i) => out.set(o.a, (f * list.length + i) * 4)); },
  };
}

/* ---------------------------------------------------------------- fences */
/* Per kind: post radius and wall, kg per metre of post and of the rest of each
 * 3 m bay, share of the area that stops gas, cloth weight (with the air it
 * carries along), pull in the cloth, and how much of the sound it feels. */
export const FENCE = {
  fence: { r: 0.0345, wall: 0.004, post: 6.8, rest: 22, solid: 0.15, cloth: 1.9, pull: 600, sound: 0.04 },
  screen: { r: 0.054, wall: 0.006, post: 16, rest: 24, solid: 0.9, cloth: 1.5, pull: 800, sound: 0.3 },
};
const STEEL = 2.5e8;

/** runs: [{ kind, h, posts: [[x, y, z, nx, nz]...] }], n across the fence. */
function runFences(runs, W, rng) {
  const P = [];
  for (const r of runs) {
    r.posts.forEach((p, i) => {
      const K = FENCE[r.kind], I = Math.PI * K.r ** 3 * K.wall;
      P.push({
        p, K, h: r.h, next: i < r.posts.length - 1, a: 0, w: 0, set: 0, b: 0, bv: 0, un: 0, load: 0, puff: 1, ring: 0,
        stiff: (3 * E * I) / r.h, give: 1.27 * STEEL * (I / K.r), turn: ((K.post * r.h + K.rest) * r.h ** 2) / 3,
        kg: K.post * r.h + K.rest, gust: eddies(rng), hum: eddies(rng, [9, 13, 17, 21], 0.35), far: len(p[0], p[2]),
      });
    });
  }
  const out = new Float32Array(FRAMES * P.length * 2); // lean in radians, belly in metres
  const u = [0, 0, 0];
  const bay = 3;
  return {
    out, count: P.length,
    step(n, t) {
      const fresh = n % 8 === 0;
      let before = null;
      for (let i = 0; i < P.length; i++) {
        const o = P[i], { K, h } = o;
        if (fresh) {
          W.at(o.p[0], o.p[2], o.p[1] + h * 0.55, u);
          o.un = u[0] * o.p[3] + u[2] * o.p[4];
          o.load = W.sound(o.far) * K.sound;
        }
        if (!o.un && !o.load && !o.w && !o.b) { before = o; continue; }
        if (n % 4 === 0) { o.puff = 1 + o.gust(t); o.ring = o.hum(t); }
        const v = o.un * o.puff, c = Math.cos(o.a);
        const rel = v - (o.w * h) / 2;
        const press = 0.5 * GAS * rel * Math.abs(rel) * K.solid * 1.2 + o.load * o.ring;
        let m = press * bay * h * c * c * (h / 2) + o.kg * G * (h / 2) * Math.sin(o.a);
        // the rail on top passes a part of its load to the posts beside it
        const tie = (q) => clamp(4000 * (q.a - o.a), -1500, 1500);
        if (before && before.next) m += tie(before);
        if (o.next) m += tie(P[i + 1]);
        const hold = o.stiff * (o.a - o.set);
        if (Math.abs(hold) > o.give) o.set = o.a - (Math.sign(hold) * o.give) / o.stiff;
        o.w += ((m - o.stiff * (o.a - o.set)) / o.turn - 2 * 0.04 * Math.sqrt(o.stiff / o.turn) * o.w) * DT;
        o.a += o.w * DT;
        if (Math.abs(o.a) > 1.48) { o.a = Math.sign(o.a) * 1.48; o.w *= -0.2; o.set = o.a; } // flat on the ground
        // mesh or cloth between this post and the next
        const k = (8 * K.pull) / 4.4;
        o.bv += ((press * c - k * o.b - 15000 * o.b ** 3) / K.cloth - 3.5 * o.bv) * DT;
        o.b = clamp(o.b + o.bv * DT, -0.45, 0.45);
        before = o;
      }
    },
    keep(f) { P.forEach((o, i) => { out[(f * P.length + i) * 2] = o.a; out[(f * P.length + i) * 2 + 1] = o.b; }); },
  };
}

/* ----------------------------------------------------------------- loose */
/* Outline (ring: [radius, height] rows of a round body; box: [x, y, z] sizes),
 * weight in kg, height of its balance point, and drag.  spool: a drum lying on
 * its rims, axle along z. */
export const LOOSE = {
  cone: { ring: [[0.24, 0], [0.24, 0.04], [0.035, 0.72]], sides: 6, kg: 3.2, mid: 0.17, cd: 1.0, area: [0.13, 0.13] },
  barrel: { ring: [[0.44, 0], [0.24, 0.09], [0.22, 1.1]], sides: 8, kg: 18, mid: 0.27, cd: 1.0 },
  drum: { ring: [[0.29, 0], [0.29, 0.88]], sides: 8, kg: 21, mid: 0.43, cd: 0.9 },
  toilet: { box: [1.15, 2.37, 1.15], kg: 125, mid: 0.92, cd: 1.25 },
  bin: { box: [0.58, 1.07, 0.72], kg: 17, mid: 0.5, cd: 1.2 },
  pallet: { box: [1.2, 0.145, 1.0], kg: 22, mid: 0.07, cd: 1.1 },
  sign: { box: [0.6, 1.15, 1.25], kg: 14, mid: 0.42, cd: 1.2, area: [1.0, 0.25] },
  spool: { spool: [0.9, 0.8], kg: 260, mid: 0.9, cd: 1.0 },
};
function body(kind) {
  const L = LOOSE[kind];
  const pts = [];
  let A, H, I;
  if (L.box) {
    const [x, y, z] = L.box;
    for (const a of [-0.5, 0.5]) for (const b of [0, 1]) for (const c of [-0.5, 0.5]) pts.push([a * x, b * y - L.mid, c * z]);
    A = L.area ? [L.area[0], x * z, L.area[1]] : [y * z, x * z, x * y];
    H = y;
    I = [(y * y + z * z) / 12, (x * x + z * z) / 12, (x * x + y * y) / 12];
  } else if (L.spool) {
    const [r, w] = L.spool;
    for (const c of [-0.5, 0.5]) for (let i = 0; i < 16; i++) pts.push([r * Math.cos(i * 0.3927), r * Math.sin(i * 0.3927), c * w]);
    A = [2 * r * w, 2 * r * w, 3.14 * r * r];
    H = 2 * r;
    I = [(3 * r * r + w * w) / 12, (3 * r * r + w * w) / 12, (r * r) / 2];
  } else {
    for (const [r, y] of L.ring) for (let i = 0; i < L.sides; i++) { const a = (i / L.sides) * 6.2832; pts.push([r * Math.cos(a), y - L.mid, r * Math.sin(a)]); }
    const top = L.ring[L.ring.length - 1], r = L.ring[L.ring.length - 2][0];
    H = top[1];
    A = L.area ? [L.area[0], 3.14 * r * r, L.area[1]] : [(r + top[0]) * H, 3.14 * L.ring[0][0] ** 2, (r + top[0]) * H];
    I = [(3 * r * r + H * H) / 12, (r * r) / 2, (3 * r * r + H * H) / 12];
  }
  const half = Math.min(...[0, 2].map((c) => Math.max(...pts.filter((p) => p[1] < -L.mid + 0.01).map((p) => p[c])))); // half its stance
  return { pts, A, I: I.map((v) => v * L.kg), kg: L.kg, cd: L.cd, lift: H / 2 - L.mid, mid: L.mid, half: L.spool ? 0.05 : half, big: H / 2 };
}

/** One loose thing from its place to where it ends up: rows as pieceAt wants
 *  them, or a single row if nothing reaches it. */
function runLoose({ kind, x, y, z, yaw }, W, near, ground, rng, air) {
  const B = body(kind);
  const gust = [eddies(rng), eddies(rng), eddies(rng, [1.1, 2.7, 5], 0.14)];
  const p = [x, y + B.mid, z], v = [0, 0, 0], w = [0, 0, 0];
  const Q = [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)];
  const rows = [];
  let t = T0;
  const keep = () => rows.push(t, ...p, ...v, ...Q);
  keep();
  const R = new Float64Array(9);
  const pose = () => {
    const [a, b, c, d] = Q;
    R[0] = 1 - 2 * (b * b + c * c); R[1] = 2 * (a * b - c * d); R[2] = 2 * (a * c + b * d);
    R[3] = 2 * (a * b + c * d); R[4] = 1 - 2 * (a * a + c * c); R[5] = 2 * (b * c - a * d);
    R[6] = 2 * (a * c - b * d); R[7] = 2 * (b * c + a * d); R[8] = 1 - 2 * (a * a + b * b);
  };
  // world-frame inverse inertia times a vector
  const spin = (m, o) => {
    const l0 = (R[0] * m[0] + R[3] * m[1] + R[6] * m[2]) / B.I[0], l1 = (R[1] * m[0] + R[4] * m[1] + R[7] * m[2]) / B.I[1], l2 = (R[2] * m[0] + R[5] * m[1] + R[8] * m[2]) / B.I[2];
    o[0] = R[0] * l0 + R[1] * l1 + R[2] * l2; o[1] = R[3] * l0 + R[4] * l1 + R[5] * l2; o[2] = R[6] * l0 + R[7] * l1 + R[8] * l2;
    return o;
  };
  const cross = (a, b, o) => { o[0] = a[1] * b[2] - a[2] * b[1]; o[1] = a[2] * b[0] - a[0] * b[2]; o[2] = a[0] * b[1] - a[1] * b[0]; return o; };
  const u = [0, 0, 0], tmp = [0, 0, 0], m = [0, 0, 0], F = [0, 0, 0];
  const arms = B.pts.map(() => [0, 0, 0]);
  const live = [];
  const hit = (r, n, jn) => { // impulse jn along n at arm r
    for (let c = 0; c < 3; c++) v[c] += (n[c] * jn) / B.kg;
    spin(cross(r, n, m), tmp);
    for (let c = 0; c < 3; c++) w[c] += tmp[c] * jn;
  };
  const ease = (r, n) => { spin(cross(r, n, m), tmp); const q = cross(tmp, r, m); return 1 / (1 / B.kg + n[0] * q[0] + n[1] * q[1] + n[2] * q[2]); };
  let fresh = false, gx = 1, gz = 1, gt = 0;
  const arm = [0, 0, 0], N = [0, 1, 0], T = [0, 0, 0], sum = new Float64Array(B.pts.length);
  let asleep = true, calm = 0, last = T0, rolls = kind === 'spool';
  pose();
  const steps = Math.round((T1 - T0) / DT);
  for (let i = 0; i < steps; i++) {
    t = T0 + i * DT;
    if (i % 4 === 0) { air(i, p, u); fresh = true; }
    const speed = len(u[0], u[1], u[2]);
    if (asleep && speed < 3) continue;
    if (fresh) { fresh = false; gx = 1 + gust[0](t); gz = 1 + gust[1](t); gt = gust[2](t); }
    const rx = u[0] * gx - u[2] * gt - v[0], ry = u[1] - v[1], rz = u[2] * gz + u[0] * gt - v[2];
    const l = len(rx, ry, rz) || 1;
    const face = (c) => B.A[c] * Math.abs(R[c] * rx + R[3 + c] * ry + R[6 + c] * rz) / l;
    const rho = GAS + 0.8 * (1 - Math.min(speed / 40, 1)); // clean air where no gas blows
    const q = 0.5 * rho * l * B.cd * (face(0) + face(1) + face(2));
    F[0] = q * rx; F[1] = q * ry; F[2] = q * rz;
    if (asleep) { // does the push beat its weight?
      const side = len(F[0], F[2]), down = B.kg * G - F[1];
      if (side < 0.55 * down && side * (B.mid + B.lift) < down * B.half * 0.95) continue;
      asleep = false;
      calm = 0;
      if (t - last > 0.05) keep();
      last = t;
    }
    for (let c = 0; c < 3; c++) v[c] += (F[c] / B.kg) * DT;
    v[1] -= G * DT;
    // the wind pushes at the middle of its height, not at its balance point
    arm[0] = R[1] * B.lift; arm[1] = R[4] * B.lift; arm[2] = R[7] * B.lift;
    spin(cross(arm, F, m), tmp);
    for (let c = 0; c < 3; c++) w[c] = (w[c] + tmp[c] * DT) * (1 - 0.35 * DT);
    const fast = len(w[0], w[1], w[2]);
    if (fast > 30) for (let c = 0; c < 3; c++) w[c] *= 30 / fast;

    // contacts with the ground under it
    const e = 0.4, gy = ground(p[0], p[2]);
    let nx = (ground(p[0] - e, p[2]) - ground(p[0] + e, p[2])) / (2 * e), nz = (ground(p[0], p[2] - e) - ground(p[0], p[2] + e)) / (2 * e);
    if (len(nx, nz) > 1) nx = nz = 0;
    const nl = 1 / len(nx, 1, nz);
    N[0] = nx * nl; N[1] = nl; N[2] = nz * nl;
    let deep = 0;
    live.length = 0;
    for (let j = 0; j < B.pts.length; j++) {
      const a = B.pts[j], r = arms[j];
      for (let c = 0; c < 3; c++) r[c] = R[c * 3] * a[0] + R[c * 3 + 1] * a[1] + R[c * 3 + 2] * a[2];
      const d = r[0] * N[0] + (p[1] + r[1] - gy) * N[1] + r[2] * N[2];
      if (d < 0.004) { live.push(r); deep = Math.max(deep, -d); }
    }
    if (live.length) {
      sum.fill(0);
      for (let k = 0; k < 6; k++) {
        for (let j = 0; j < live.length; j++) {
          const r = live[j];
          const vx = v[0] + w[1] * r[2] - w[2] * r[1], vy = v[1] + w[2] * r[0] - w[0] * r[2], vz = v[2] + w[0] * r[1] - w[1] * r[0];
          const into = vx * N[0] + vy * N[1] + vz * N[2];
          const want = k === 0 && into < -0.8 ? -0.25 * into : 0;
          const jn = Math.max((want - into) * ease(r, N), -sum[j]);
          sum[j] += jn;
          if (jn) hit(r, N, jn);
          // friction
          const sx = vx - into * N[0], sy = vy - into * N[1], sz = vz - into * N[2];
          const s = len(sx, sy, sz);
          if (s > 1e-4 && sum[j] > 0) {
            T[0] = -sx / s; T[1] = -sy / s; T[2] = -sz / s;
            hit(r, T, Math.min(s * ease(r, T), (0.55 * sum[j]) / 2));
          }
        }
      }
      p[1] += Math.min(deep * 0.4, 0.02);
      for (let c = 0; c < 3; c++) w[c] *= 1 - (rolls ? 0.25 : 1.2) * DT;
    }
    // walls, tanks, buildings
    const list = near(p[0], p[2]);
    if (list) for (const b of list) {
      const s = B.big * 0.7;
      if (p[0] < b[0] - s || p[0] > b[3] + s || p[2] < b[2] - s || p[2] > b[5] + s || p[1] < b[1] - s || p[1] > b[4] + s) continue;
      const gaps = [p[0] - b[0], b[3] - p[0], p[1] - b[1], b[4] - p[1], p[2] - b[2], b[5] - p[2]];
      let g = 0;
      for (let c = 1; c < 6; c++) if (gaps[c] < gaps[g]) g = c;
      const ax = g >> 1, out = g & 1 ? 1 : -1;
      if (gaps[g] > 3) continue;
      if (v[ax] * out < 0) { v[ax] *= -0.25; for (let c = 0; c < 3; c++) w[c] *= 0.7; }
      p[ax] += out * Math.min(gaps[g] + s, 0.05);
    }
    for (let c = 0; c < 3; c++) p[c] += v[c] * DT;
    const [a, b, c, d] = Q, k = DT / 2;
    Q[0] = a + k * (w[0] * d + w[1] * c - w[2] * b);
    Q[1] = b + k * (w[1] * d + w[2] * a - w[0] * c);
    Q[2] = c + k * (w[2] * d + w[0] * b - w[1] * a);
    Q[3] = d - k * (w[0] * a + w[1] * b + w[2] * c);
    const n = 1 / Math.sqrt(Q[0] * Q[0] + Q[1] * Q[1] + Q[2] * Q[2] + Q[3] * Q[3]);
    for (let j = 0; j < 4; j++) Q[j] *= n;
    pose();
    calm = len(v[0], v[1], v[2]) < 0.12 && len(w[0], w[1], w[2]) < 0.25 ? calm + DT : 0;
    if (calm > 0.35) {
      asleep = true;
      v.fill(0); w.fill(0);
      last = t; keep();
    } else if (t - last >= 0.04) { last = t; keep(); }
  }
  v.fill(0);
  t = T1;
  keep();
  return rows;
}

/** A job like throwDebris: step(ms) works for that long and says whether it is
 *  done.  ground(x, z); boxes; climb(t); berm; masts: [[x, z, foot]]; runs and
 *  loose as above; force: 1 = normal. */
export function blastSite({ ground, boxes = [], climb, berm = null, masts = [], runs = [], loose = [], force = 1, seed = 6007 }) {
  const W = launchWind({ climb, force, berm });
  const near = crates(boxes);
  const A = runMasts(masts, W, mulberry32(seed));
  const F = runFences(runs, W, mulberry32(seed + 1));
  const steps = Math.round((T1 - T0) / DT);
  const every = Math.round(1 / RATE / DT * 1000) / 1000; // steps between stored moments
  const res = { masts: A.out, fences: F.out, posts: F.count, loose: [] };
  let n = 0, f = 0, i = 0;
  return {
    ...res,
    step(ms = Infinity) {
      const until = ms === Infinity ? ms : performance.now() + ms;
      while (n <= steps) {
        const t = T0 + n * DT;
        if (n % 8 === 0) W.set(t);
        while (f < FRAMES && f * every <= n) { A.keep(f); F.keep(f); f++; }
        A.step(n, t);
        F.step(n, t);
        n++;
        if (n % 20 === 0 && performance.now() > until) return false;
      }
      while (f < FRAMES) { A.keep(f); F.keep(f); f++; }
      while (i < loose.length) {
        const o = loose[i];
        const rows = runLoose(o, W, near, ground, mulberry32(seed + 31 * (i + 2)), (k, p, u) => { W.set(T0 + k * DT); W.at(p[0], p[2], p[1], u); });
        res.loose.push(new Float32Array(rows));
        i++;
        if (performance.now() > until) return false;
      }
      return true;
    },
  };
}

/** Where stored moment t lies: row number and how far on to the next one. */
export function momentAt(t) {
  const x = clamp((t - T0) * RATE, 0, FRAMES - 1.0001);
  const i = Math.floor(x);
  return [i, x - i];
}
export const LOOSE_ROW = ROW;
