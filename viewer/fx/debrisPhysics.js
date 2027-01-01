/* Rocks and concrete thrown out of the pad by the exhaust: a rigid-piece
 * simulation.
 *
 * The exhaust is a stream of hot gas along both arms of the flame trench, up the
 * ramps and out over the ground, plus a sheet that spreads over the pad once the
 * rocket has lifted clear of the mount.  Every piece has a size and a mass.  Gas
 * drags it along, still air slows it, gravity pulls it down; it bounces, rolls
 * and settles on the surveyed ground and off walls, tanks and the tower.  So
 * light gravel leaves fast and stops short, and slabs leave slower and fly on.
 *
 * What it is checked against: after Starship's first flight, chunks lay up to
 * 817 m away, and their splashes in the sea give 62 to 90 m/s at the start
 * (Dotson et al. 2024, arXiv 2403.10788).  That pad had no trench or water.  How
 * many pieces come loose here is a choice for the picture, not a prediction, and
 * so are the gas speeds and densities below.  Pieces do not hit one another.
 *
 * It runs once from fixed random numbers and is stored, so asking for time t
 * gives the same picture every time: scrubbing, slow motion and video agree.
 *
 * Plain numbers, no drawing; the tests run it on its own.
 */
import { mulberry32 } from '../materials.js';
import { TRENCH, toTrench, fromTrench, trenchFloor } from '../trench.js';
import { T_IGNITION, boosterThrottle } from './launchState.js';

const G = 9.81;
const STEP = 1 / 100; // s; doubled for pieces in free flight
const STONE = 2400; // kg/m3, concrete
const AIR = 1.2;
const GAS = 0.38; // kg/m3: exhaust and steam, thinner than air because it is hot
const DRAG = 1.05; // a tumbling block
const JET = 470; // m/s along the trench at full thrust
const SHEET = 260; // m/s over the pad at the foot of the plume
const SPIN = 13; // rad/s at most, so that two stored moments never lie half a turn apart
const KEEP_AIR = 0.24; // s between stored moments in flight, and on the ground
const KEEP_GROUND = 0.1;
export const T_LAST = 45; // everything lies still, or is left where it is
export const ROW = 11; // t x y z vx vy vz qx qy qz qw
export const PUFF = 9; // t x y z vx vy vz size kind (0 dust, 1 mud and water)

/* half: middle half-size in m [smallest, largest], drawn with many small ones.
 * flat: thickness against width. */
export const KINDS = {
  gravel: { n: 1800, half: [0.05, 0.17], flat: [0.6, 1], lean: 1.3 },
  rock: { n: 1700, half: [0.2, 0.8], flat: [0.55, 1], lean: 1.9 },
  slab: { n: 560, half: [0.6, 2.1], flat: [0.2, 0.42], lean: 2.2 },
};

const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
const ss = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };

/** Gas speed at s, q, y (trench frame) into o = [along s, along q, up].
 *  P: thrust 0..1; h: metres the rocket has climbed. */
export function gasAt(s, q, y, P, h, o) {
  o[0] = o[1] = o[2] = 0;
  if (P <= 0 || h > 400) return o;
  const a = Math.abs(s);
  const e = s < 0 ? -1 : 1;
  const d = Math.max(a - TRENCH.half, 0);
  if (d < 260) {
    // in the trench it follows the steel and the ramp, then flies on as a jet
    const off = 15 * (1 - Math.exp(-d / 28));
    const mid = d > 0 ? TRENCH.lip[s > 0 ? 1 : 0] + off : trenchFloor(s);
    const deep = d > 0 ? 6 + 0.34 * d : 9;
    const wide = TRENCH.width + 0.24 * d;
    const in1 = 1 - ss(wide * 0.8, wide * 1.2, Math.abs(q));
    const in2 = 1 - ss(deep * 0.55, deep, Math.abs(y - mid));
    if (in1 * in2 > 0) {
      const rise = d > 0 ? 0.54 * Math.exp(-d / 28) : clamp(trenchFloor(s + e * 0.5) - trenchFloor(s - e * 0.5), -1.2, 0.7);
      const u = (JET * Math.sqrt(P / (1 + (h / 55) ** 2)) * in1 * in2 * Math.min(0.35 + a / 12, 1)) / (1 + d / 60) / Math.sqrt(1 + rise * rise);
      o[0] = e * u;
      o[1] = (0.24 * u * q) / wide * (d > 0 ? 1 : 0);
      o[2] = rise * u;
    }
  }
  const r = Math.sqrt(s * s + q * q) + 0.1;
  const thick = 2.5 + 0.13 * r;
  if (r < 260 && y < thick) {
    // over the pad: a little before liftoff, most of it as the rocket clears the mount
    const spill = 0.10 + (0.9 * ss(0.5, 12, h)) / (1 + (h / 80) ** 2);
    const u = ((SHEET * Math.sqrt(P * spill)) / (1 + Math.max(r - 15, 0) / 32)) * (1 - ss(thick * 0.4, thick, y));
    o[0] += (u * s) / r;
    o[1] += (u * q) / r;
  }
  return o;
}

/** Boxes [x0 y0 z0 x1 y1 z1] sorted into 12 m squares. */
export function crates(boxes) {
  const C = 12;
  const map = new Map();
  for (const b of boxes) {
    if (b[1] < -5 && b[4] < 3) continue; // the steel floor of the trench itself
    for (let i = Math.floor((b[0] - 1) / C); i <= Math.floor((b[3] + 1) / C); i++) {
      for (let j = Math.floor((b[2] - 1) / C); j <= Math.floor((b[5] + 1) / C); j++) {
        const k = i * 4096 + j;
        if (!map.has(k)) map.set(k, []);
        map.get(k).push(b);
      }
    }
  }
  return (x, z) => map.get(Math.floor(x / C) * 4096 + Math.floor(z / C));
}

/** A job that works out the pieces a few at a time, so that the picture never
 *  stops for it: step(ms) works for that long and says whether it is finished
 *  (no ms: all of it), set() is the result so far.
 *  ground(x, z): height of the ground; boxes: solid things; climb(t): metres the
 *  rocket has risen; amount, small (the gravel) and force: 1 = normal. */
export function throwDebris({ ground, boxes = [], climb, amount = 1, small = amount, force = 1, seed = 4127 }) {
  const near = crates(boxes);
  const puffs = [];
  const gas = [0, 0, 0];
  // thrust and climb, looked up instead of worked out for every step
  const TAB = Math.round((T_LAST - T_IGNITION) * 50) + 2;
  const thrust = new Float32Array(TAB);
  const height = new Float32Array(TAB);
  for (let i = 0; i < TAB; i++) {
    const t = T_IGNITION + i / 50;
    thrust[i] = boosterThrottle(t, 1);
    height[i] = climb(t);
  }

  // places where gas gets under the pad and breaks it out of the ground: mostly to
  // the sides, where the trench does not carry the gas away
  const dice = mulberry32(seed);
  const bursts = Array.from({ length: 22 }, (_, i) => {
    const a = (i % 2 ? 1 : -1) * (Math.PI / 2 + 0.95 * (dice() * 2 - 1));
    const b = { t: T_IGNITION + 0.45 + 8.5 * (i / 22) ** 1.25 + 0.3 * dice(), a, r: 13 + 17 * dice() ** 1.5, up: (20 + 42 * dice()) * force, out: 0.35 + 0.8 * dice(), swing: 0.5 * (dice() * 2 - 1) };
    const [x, z] = fromTrench(b.r * Math.cos(a), b.r * Math.sin(a));
    for (let j = 0; j < 46; j++) {
      const [u, w] = fromTrench(Math.cos(a) + dice() - 0.5, Math.sin(a) + dice() - 0.5);
      const v = b.up * (0.25 + 0.9 * dice());
      puffs.push(b.t + 0.25 * dice(), x + 5 * (dice() - 0.5), ground(x, z) + 0.5, z + 5 * (dice() - 0.5), v * u * b.out, v, v * w * b.out, 1.0 + 1.8 * dice(), 0);
    }
    return b;
  });

  const one = (kind, index) => {
    const K = KINDS[kind];
    const rng = mulberry32(seed + index * 7919 + kind.length * 104729); // its own numbers: more pieces never change the others
    const normal = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(6.2832 * rng());
    const mid = K.half[0] + (K.half[1] - K.half[0]) * rng() ** K.lean;
    const half = [mid * (0.8 + 0.5 * rng()), mid * (K.flat[0] + (K.flat[1] - K.flat[0]) * rng()), mid * (0.7 + 0.4 * rng())];
    const [A, B, C] = half;
    // a block that tumbles shows the wind a quarter of its surface
    const k = (0.5 * DRAG * 2 * (A * B + B * C + C * A)) / (STONE * 8 * A * B * C);
    const big = Math.cbrt(A * B * C);
    const spin = Math.min(4.5 / big, SPIN); // the heavy ones turn over slowly

    // where it lies: in the trench, at its ends, or round the mount
    const where = rng();
    let s, q, pop = 0;
    let wait = rng();
    let burst = null;
    if (where < 0.34) {
      s = (rng() < 0.55 ? 1 : -1) * (5 + 34 * Math.sqrt(rng()));
      q = (rng() * 2 - 1) * (TRENCH.width - 1.6);
      wait = 0.25 + 7.5 * wait ** 2.1;
    } else if (where < 0.5) {
      s = (rng() < 0.6 ? 1 : -1) * (TRENCH.half + 1 + 26 * rng());
      q = (rng() * 2 - 1) * 15;
      wait = 0.35 + 8 * wait ** 1.8;
      pop = rng() < 0.4 ? 1 : 0;
    } else {
      burst = rng() < 0.85 ? bursts[Math.floor(rng() * bursts.length)] : null;
      const a = burst ? burst.a + 0.12 * normal() : rng() * 6.2832;
      const r = burst ? burst.r + 2 * normal() : 13 + 30 * rng();
      s = r * Math.cos(a);
      q = r * Math.sin(a);
      if (Math.abs(q) < TRENCH.width + 2 && Math.abs(s) < TRENCH.half) q = (q < 0 ? -1 : 1) * (TRENCH.width + 2 + 9 * rng());
      wait = burst ? burst.t - T_IGNITION + 0.22 * wait : 1 + 8.5 * wait ** 1.5;
      pop = burst ? 1 : 0;
    }
    let [x, z] = fromTrench(s, q);
    const over = near(x, z);
    if (over && over.some((b) => x > b[0] - 1 && x < b[3] + 1 && z > b[2] - 1 && z < b[5] + 1 && b[1] < 2)) {
      [s, q] = [(s < 0 ? -1 : 1) * (TRENCH.half + 4 + 10 * rng()), q * 0.5];
      [x, z] = fromTrench(s, q);
    }
    let t = T_IGNITION + wait;
    let y = ground(x, z) + B;
    let vx = 0, vy = 0, vz = 0;
    if (pop) {
      const up = burst ? burst.up * (0.35 + 0.8 * rng()) : (14 + 44 * rng() ** 1.6) * force;
      const out = up * (burst ? burst.out * (0.6 + 0.8 * rng()) : 0.3 + rng());
      const a = Math.atan2(z, x) + (burst ? burst.swing + 0.28 * normal() : 0.5 * normal());
      vx = out * Math.cos(a); vz = out * Math.sin(a); vy = up;
    }
    let Q = [0, Math.sin(3 * index), 0, Math.cos(3 * index)];
    let w = [0, 0, 0];
    const rows = [];
    let n = 0;
    let knock = -9; // last stored bounce
    const keep = () => { rows.push(t, x, y, z, vx, vy, vz, Q[0], Q[1], Q[2], Q[3]); n = 0; };
    const turn = (dt) => {
      const [a, b, c, d] = Q;
      const h = dt / 2;
      const m = [a + h * (w[0] * d + w[1] * c - w[2] * b), b + h * (w[1] * d + w[2] * a - w[0] * c), c + h * (w[2] * d + w[0] * b - w[1] * a), d - h * (w[0] * a + w[1] * b + w[2] * c)];
      const l = 1 / Math.hypot(...m);
      Q = [m[0] * l, m[1] * l, m[2] * l, m[3] * l];
    };
    // the height of its middle above ground it touches, as it lies now
    const stand = () => {
      const [a, b, c, d] = Q;
      const X = 2 * (a * b + c * d), Y = 1 - 2 * (a * a + c * c), Z = 2 * (b * c - a * d);
      return 0.86 * (A * Math.abs(X) + B * Math.abs(Y) + C * Math.abs(Z));
    };
    const tumble = (kick) => {
      w = [w[0] + kick * normal(), w[1] + kick * normal(), w[2] + kick * normal()];
      const l = Math.hypot(...w);
      if (l > spin) w = w.map((v) => (v * spin) / l);
    };
    if (pop) tumble(5);
    let gust = [1, 0, 0];
    let down = !pop; // lying or rolling
    let trail = 0;
    let still = 0;
    let moved = !!pop;
    keep();
    while (t < T_LAST) {
      const i = Math.max((t - T_IGNITION) * 50, 0) | 0;
      const windy = height[i] < 400 && y < 90;
      if (windy) {
        [s, q] = toTrench(x, z);
        gasAt(s, q, y, thrust[i], height[i], gas);
      } else gas[0] = gas[1] = gas[2] = 0;
      let gx = 0, gy = 0, gz = 0, g = 0;
      const speed = Math.hypot(gas[0], gas[1], gas[2]) * force;
      if (speed > 2) {
        if (rng() < 0.12) gust = [1 + 0.35 * normal(), 0.13 * normal(), (down ? 0.05 : 0) + 0.11 * normal()]; // eddies
        const c = fromTrench(gas[0] * gust[0] - gas[1] * gust[1], gas[1] * gust[0] + gas[0] * gust[1]);
        gx = c[0] * force; gz = c[1] * force; gy = gas[2] * force + speed * gust[2];
        g = Math.min(speed / 120, 1);
      }
      const DT = g === 0 && !down && y > 6 ? 2 * STEP : STEP;
      const rx = gx - vx, ry = gy - vy, rz = gz - vz;
      const pull = 1 - Math.exp(-k * (AIR + (GAS - AIR) * g) * Math.hypot(rx, ry, rz) * DT);
      vx += rx * pull; vy += ry * pull - G * DT; vz += rz * pull;
      const px = x, pz = z;
      x += vx * DT; y += vy * DT; z += vz * DT;
      turn(DT);
      t += DT;
      n += DT;
      if (!moved) {
        // held down until the push beats its weight
        if (Math.hypot(vx, vz) < 1.2 && t < 9) { vx = vy = vz = 0; x = px; z = pz; y = ground(x, z) + B; w = [0, 0, 0]; if (n > 1) { n = 0; } continue; }
        if (t >= 9) return null; // too heavy for what reached it: it never comes loose
        moved = true;
        keep();
      }

      let hit = false;
      // the walls of the trench
      let level = y > 15 ? 0 : ground(x, z); // no ground stands higher than that
      if (y < level - 0.5 && y < 0.4) {
        const [ps, pq] = toTrench(px, pz);
        if (Math.abs(pq) <= TRENCH.width && Math.abs(ps) < TRENCH.half + 1) {
          let [ns] = toTrench(x, z);
          let [vs, vq] = toTrench(vx, vz);
          keep();
          vq *= -0.45; vs *= 0.9;
          [vx, vz] = fromTrench(vs, vq);
          [x, z] = fromTrench(ns, Math.sign(pq) * (TRENCH.width - 0.05));
          level = ground(x, z);
          tumble(3);
          hit = true;
        }
      }
      // buildings, tanks, the tower, the legs of the mount
      const list = y < 170 ? near(x, z) : null;
      if (list) {
        for (const b of list) {
          if (x < b[0] - big || x > b[3] + big || z < b[2] - big || z > b[5] + big || y < b[1] - big || y > b[4] + big) continue;
          const gaps = [x - b[0], b[3] - x, y - b[1], b[4] - y, z - b[2], b[5] - z];
          let m = 0;
          for (let j = 1; j < 6; j++) if (gaps[j] < gaps[m]) m = j;
          if (gaps[m] > 6) continue; // began inside something hollow
          const v = [vx, vy, vz];
          const axis = m >> 1;
          const out = m & 1 ? 1 : -1;
          if (v[axis] * out >= 0) continue;
          const before = Math.abs(v[axis]);
          if (before > 1.5 && !hit) keep();
          v[axis] *= -0.35;
          v[(axis + 1) % 3] = v[(axis + 1) % 3] * 0.8 + 0.06 * before * normal();
          v[(axis + 2) % 3] = v[(axis + 2) % 3] * 0.8 + 0.06 * before * normal();
          [vx, vy, vz] = v;
          if (axis === 0) x += out * (gaps[m] + big); else if (axis === 1) y += out * (gaps[m] + big); else z += out * (gaps[m] + big);
          if (before > 9 && big > 0.12) puffs.push(t, x, y, z, vx * 0.2, 1, vz * 0.2, big * (1.5 + before * 0.03), 0);
          if (before > 1.5) { tumble(before * 0.12); hit = true; }
          else if (axis === 1) { // come to rest on a roof
            vx *= 0.9; vy = 0; vz *= 0.9;
            w = [w[0] * 0.9, w[1] * 0.9, w[2] * 0.9];
            still = Math.hypot(vx, vz) < 0.25 ? still + DT * 4 : 0;
          }
        }
        if (hit) level = ground(x, z);
      }
      // the ground
      const foot = y - level < big * 2.2 ? stand() : big;
      if (y < level + foot) {
        const e = 0.6;
        let nx = (ground(x - e, z) - ground(x + e, z)) / (2 * e);
        let nz = (ground(x, z - e) - ground(x, z + e)) / (2 * e);
        if (Math.hypot(nx, nz) > 1.5) nx = nz = 0; // the edge of the trench
        const soft = level < -0.25 && !(Math.abs(s) < TRENCH.half && Math.abs(q) < TRENCH.width); // mud and wet sand
        const fast = Math.hypot(vx, vy, vz);
        if (fast > 3) { nx += 0.16 * normal(); nz += 0.16 * normal(); } // broken edges never bounce true
        const l = 1 / Math.hypot(nx, 1, nz);
        nx *= l; nz *= l;
        const ny = l;
        const into = vx * nx + vy * ny + vz * nz;
        y = level + foot;
        if (into < -1.1) {
          const clear = into < -2.5 && t - knock > 0.08; // rattling along the ground needs no row for every knock
          if (clear) {
            if (!hit) keep();
            hit = true;
            knock = t;
          }
          const rest = soft ? 0.16 : 0.38;
          const grip = soft ? 0.55 : 0.8;
          const tx = vx - into * nx, ty = vy - into * ny, tz = vz - into * nz;
          vx = tx * grip - rest * into * nx; vy = ty * grip - rest * into * ny; vz = tz * grip - rest * into * nz;
          // friction sets it rolling the way it goes
          w = [w[0] * 0.5 + (0.5 * vz) / big, w[1] * 0.5, w[2] * 0.5 - (0.5 * vx) / big];
          tumble(Math.min(-into * 0.15, 4));
          if (-into * big > 2.2) {
            const c = big * (1.3 + Math.min(-into, 60) * 0.05);
            puffs.push(t, x, level + 0.3, z, tx * 0.12, soft ? 3 - into * 0.25 : 1.5 - into * 0.06, tz * 0.12, c, soft ? 1 : 0);
          }
          down = false;
        } else {
          // rolling and sliding
          down = true;
          if (into < 0) { vx -= into * nx; vy -= into * ny; vz -= into * nz; }
          const v = Math.hypot(vx, vz);
          const held = Math.hypot(rx, rz) * pull < 0.35 * G * DT && (t > 5 || g < 0.1); // the gas is too weak to shift it again
          if (held && v < 0.4) vx = vz = 0;
          const slow = Math.max(1 - ((soft ? 0.9 : 0.5) * G * DT) / Math.max(v, 1e-6), 0);
          vx *= slow; vz *= slow;
          // comes down on its flat side as it runs out of speed
          const [a, b, c, d] = Q;
          const up = [2 * (a * b - c * d), 1 - 2 * (a * a + c * c), 2 * (b * c + a * d)];
          const way = up[1] < 0 ? -1 : 1;
          const m = ss(4, 0.5, v) * 6 * way;
          const roll = Math.min(v / big, spin) * (1 - ss(4, 0.5, v)) / Math.max(v, 1e-6);
          const f = 0.12;
          w = [w[0] * (1 - f) + f * (vz * roll - up[2] * m), w[1] * (1 - f), w[2] * (1 - f) + f * (up[0] * m - vx * roll)];
          still = v < 0.25 && held ? still + DT * (Math.abs(up[1]) > 0.995 ? 4 : 1) : 0;
        }
      } else down = false;
      if (hit) keep();
      else if (n >= (down ? KEEP_GROUND : KEEP_AIR)) keep();
      // the big ones drag dust behind them while they are fresh out of the ground
      if (big > 0.5 && !down && t - trail > 0.06 && t - T_IGNITION < 14 && rows[0] > t - 2.8 && y > level + 1) {
        trail = t;
        puffs.push(t, x, y, z, vx * 0.25, vy * 0.25, vz * 0.25, big * 1.1, 0);
      }
      if (still > 0.6 || Math.hypot(x, z) > 1400) break;
    }
    vx = vy = vz = 0;
    keep();
    return { half, rows, first: rows[0] };
  };

  // the big ones first: they matter most if the picture is needed before the end
  const sets = {};
  const queue = ['slab', 'rock', 'gravel'].map((kind) => {
    sets[kind] = { count: 0, half: [], start: [0], rows: new Float32Array(1 << 16) };
    return { kind, i: 0, n: Math.round(KINDS[kind].n * (kind === 'gravel' ? small : amount)) };
  });
  const add = (S, p) => {
    const at = S.start[S.count] * ROW;
    if (at + p.rows.length > S.rows.length) {
      const more = new Float32Array(Math.max(S.rows.length * 2, at + p.rows.length));
      more.set(S.rows);
      S.rows = more;
    }
    S.rows.set(p.rows, at);
    S.half.push(p.half);
    S.start.push((at + p.rows.length) / ROW);
    S.count++;
  };
  return {
    sets,
    puffs,
    step(ms = Infinity) {
      const until = ms === Infinity ? ms : performance.now() + ms;
      while (queue.length) {
        const job = queue[0];
        if (job.i >= job.n) { queue.shift(); continue; }
        const p = one(job.kind, job.i++);
        if (p) add(sets[job.kind], p);
        if (performance.now() > until) return false;
      }
      return true;
    },
  };
}

/** Piece i of a set at time t into o = [x y z qx qy qz qw], false before it
 *  comes loose. hint: one remembered place per piece, which makes it quick. */
export function pieceAt(set, i, t, o, hint) {
  const { start, rows } = set;
  const lo = start[i], hi = start[i + 1] - 1;
  if (t < rows[lo * ROW]) return false;
  let j = hint ? clamp(hint[i], lo, hi) : lo;
  while (j < hi && rows[(j + 1) * ROW] <= t) j++;
  while (j > lo && rows[j * ROW] > t) j--;
  if (hint) hint[i] = j;
  const a = j * ROW;
  if (j === hi) {
    o[0] = rows[a + 1]; o[1] = rows[a + 2]; o[2] = rows[a + 3];
    for (let c = 0; c < 4; c++) o[3 + c] = rows[a + 7 + c];
    return true;
  }
  const b = a + ROW;
  const h = rows[b] - rows[a];
  const u = (t - rows[a]) / h;
  const u2 = u * u, u3 = u2 * u;
  for (let c = 1; c < 4; c++) {
    o[c - 1] = (2 * u3 - 3 * u2 + 1) * rows[a + c] + (u3 - 2 * u2 + u) * h * rows[a + 3 + c] + (3 * u2 - 2 * u3) * rows[b + c] + (u3 - u2) * h * rows[b + 3 + c];
  }
  let dot = 0;
  for (let c = 7; c < 11; c++) dot += rows[a + c] * rows[b + c];
  const way = dot < 0 ? -1 : 1;
  const th = Math.acos(Math.min(dot * way, 1));
  const sn = Math.sin(th);
  const p = sn < 1e-3 ? 1 - u : Math.sin((1 - u) * th) / sn;
  const r = (sn < 1e-3 ? u : Math.sin(u * th) / sn) * way;
  for (let c = 0; c < 4; c++) o[3 + c] = p * rows[a + 7 + c] + r * rows[b + 7 + c];
  return true;
}
