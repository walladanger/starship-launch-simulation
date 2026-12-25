/* The birds' flight, as a flocking simulation with real turning limits.
 *
 * Every bird steers by its neighbours (keep apart, match speed, stay together),
 * by where its flock is heading and by what is in the way.  It can only turn by
 * banking, and it flaps when it needs power and glides when it does not.
 *
 * The simulation always runs forward from the same start in fixed steps and is
 * recorded, so asking for time t gives the same birds every time: scrubbing,
 * slow motion and video frames all agree.
 *
 * No three.js in here; the tests run it on its own.
 */
export const SOUND = 340; // m/s
const G = 9.81;
const DT = 1 / 20;
const KEEP = 4; // store every 4th step (5 a second)
const CHUNK = 100; // stored frames per block (20 s)
const F = 10; // x y z vx vy vz bank phase amp fold
const WARM = 25; // seconds flown before the recording starts

/* speed [cruise, top] m/s, beat Hz.  Pelican: 9.4 m/s flapping, 11.7 gliding,
 * about 3 beats/s (Birds of the World, via birdfact.com and Animal Diversity
 * Web).  The other three are estimates from their size. */
export const FLIGHT = {
  pelican: { speed: [10.6, 16], beat: 2.9, amp: 0.52, lift: 0.03, bank: 0.75, space: 2.6 },
  gull: { speed: [10, 17], beat: 3.1, amp: 0.62, lift: 0.07, bank: 1.0, space: 4.6 },
  vulture: { speed: [10.5, 16], beat: 2.5, amp: 0.55, lift: 0.24, bank: 0.7, space: 9 },
  sanderling: { speed: [14, 21], beat: 8.5, amp: 0.75, lift: 0.0, bank: 1.25, space: 0.75 },
};

/* mode line: follow a leader round a route in a slanting line.
 * mode swarm: flock along a route.  mode soar: circle a drifting thermal.
 * routes are closed loops of [x, y above ground, z]. The sea is east (+x). */
export const FLOCKS = [
  { kind: 'pelican', n: 9, mode: 'line', start: 0.02, route: [[520, 5, -560], [560, 3, -240], [430, 12, -60], [240, 26, 70], [270, 22, 260], [500, 7, 420], [650, 3, 300], [690, 2.5, -200], [620, 3, -600]] },
  { kind: 'pelican', n: 6, mode: 'line', start: 0.45, route: [[760, 3, 700], [700, 2.5, 250], [660, 4, -260], [720, 3, -760], [860, 2.5, -500], [880, 2.5, 200]] },
  { kind: 'gull', n: 22, mode: 'swarm', start: 0, launchStart: 0.08, route: [[125, 40, -90], [40, 58, -140], [-80, 62, -135], [-170, 44, -60], [-150, 40, 70], [-60, 66, 125], [50, 52, 120], [130, 34, 50]] },
  { kind: 'gull', n: 26, mode: 'swarm', start: 0.3, route: [[430, 9, -300], [480, 14, -80], [420, 18, 160], [520, 8, 380], [620, 6, 160], [600, 7, -240]] },
  { kind: 'gull', n: 12, mode: 'swarm', start: 0.6, route: [[90, 16, 230], [-60, 22, 210], [-250, 18, 260], [-380, 24, 180], [-300, 20, 330], [-60, 14, 380], [130, 12, 330]] },
  { kind: 'sanderling', n: 70, mode: 'swarm', start: 0.1, route: [[520, 4, -520], [500, 5, -200], [470, 6, 100], [540, 4, 420], [620, 3, 300], [600, 4, -100], [590, 3, -430]] },
  { kind: 'vulture', n: 3, mode: 'soar', start: 0, route: [[-190, 105, 250], [-130, 130, 300], [-220, 150, 330], [-280, 120, 270]] },
  { kind: 'vulture', n: 2, mode: 'soar', start: 0.5, route: [[170, 85, -300], [110, 110, -350], [200, 125, -390], [260, 95, -340]] },
];

/** Solid things to steer round: [x, z, radius, top].  Metres, pad at 0,0. */
export const OBSTACLES = [
  [0, 0, 17, 165], [-30.5, 9.5, 20, 165], [-15, 5, 18, 165], // stack, tower and arms
  [-376.3, -18, 26, 162], [-362, 14, 20, 60], // pad 2
  [-128, -90, 48, 14], [-60, -92, 40, 16], [-150, -122, 24, 20], [5, -56, 40, 11],
];

const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
const ss = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };

/** Fright, 0..1, from noise at the pad, d metres away, time t from liftoff. */
export function alarmAt(t, d) {
  const h = t - d / SOUND; // the sound has to get there first
  const near = 1 - ss(700, 2600, d);
  const deluge = 0.45 * ss(-8, -7, h) * (1 - ss(-3, -2, h));
  const launch = h < -3 ? 0 : ss(-3, -2.2, h) * Math.exp(-Math.max(h - 14, 0) / 22);
  return Math.max(deluge, launch) * near;
}

function loopAt(route, u) { // closed Catmull-Rom
  const n = route.length;
  const x = (((u % 1) + 1) % 1) * n;
  const i = Math.floor(x);
  const f = x - i;
  const [a, b, c, d] = [-1, 0, 1, 2].map((k) => route[(i + k + n) % n]);
  return [0, 1, 2].map((k) => b[k] + 0.5 * f * (c[k] - a[k] + f * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + f * (3 * (b[k] - c[k]) + d[k] - a[k]))));
}
const loopLength = (route) => {
  let s = 0;
  let p = loopAt(route, 0);
  for (let i = 1; i <= 64; i++) { const q = loopAt(route, i / 64); s += Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]); p = q; }
  return s;
};

/**
 * ground(x, z) gives the surface height; rng is a seeded generator; launch
 * switches the fright on; t0 is the first recorded time.
 */
export function createFlight({ ground, rng, launch = false, t0 = 0 }) {
  const birds = [];
  const flocks = FLOCKS.map((f, fi) => {
    const first = birds.length;
    const len = loopLength(f.route);
    // before a launch, time the lap so the gulls cross the pad camera's view at T-12
    const start = launch && f.launchStart != null ? f.launchStart - ((WARM - 12 - t0) * FLIGHT[f.kind].speed[0]) / len : f.start;
    const p = loopAt(f.route, start);
    for (let i = 0; i < f.n; i++) birds.push({ kind: f.kind, flock: fi, seat: i });
    return { ...f, first, u: start, len, at: p, trail: [] };
  });
  const N = birds.length;
  const X = new Float64Array(N * 3);
  const V = new Float64Array(N * 3);
  const extra = birds.map(() => ({ bank: 0, phase: rng() * 6.28, amp: 0.3, fold: 0, calm: 1, s: rng() * 100, r: rng(), side: rng() < 0.5 ? -1 : 1 }));
  const floorAt = (x, z) => Math.max(ground(x, z), -2.4);

  for (const f of flocks) {
    const q = loopAt(f.route, f.u + 0.01);
    const h = Math.atan2(q[0] - f.at[0], q[2] - f.at[2]);
    const sp = FLIGHT[f.kind];
    for (let i = 0; i < f.n; i++) {
      const k = (f.first + i) * 3;
      const spread = sp.space * Math.cbrt(f.n) * 1.2;
      const back = f.mode === 'line' ? i * 2.4 : 0;
      X[k] = f.at[0] - Math.sin(h) * back + (rng() - 0.5) * (f.mode === 'line' ? 1 : spread);
      X[k + 2] = f.at[2] - Math.cos(h) * back + (rng() - 0.5) * (f.mode === 'line' ? 1 : spread);
      X[k + 1] = floorAt(X[k], X[k + 2]) + f.at[1] + (rng() - 0.5) * spread * 0.4;
      V[k] = Math.sin(h) * sp.speed[0];
      V[k + 2] = Math.cos(h) * sp.speed[0];
    }
  }

  let time = t0 - WARM;

  function step() {
    const t = time;
    for (const f of flocks) {
      const sp = FLIGHT[f.kind];
      // the flock's goal runs just ahead of its middle and waits for stragglers
      let cx = 0; let cy = 0; let cz = 0;
      for (let i = 0; i < f.n; i++) { const k = (f.first + i) * 3; cx += X[k]; cy += X[k + 1]; cz += X[k + 2]; }
      cx /= f.n; cy /= f.n; cz /= f.n;
      const ref = f.mode === 'line' ? [X[f.first * 3], X[f.first * 3 + 1], X[f.first * 3 + 2]] : [cx, cy, cz];
      if (f.mode === 'soar') f.u += DT * 0.7 / f.len;
      else {
        const ahead = Math.hypot(f.at[0] - ref[0], f.at[2] - ref[2]);
        f.u += (DT * sp.speed[0] * clamp(2.6 - ahead / 28, 0, 2.6)) / f.len;
      }
      f.at = loopAt(f.route, f.u);
      const lead = extra[f.first];

      for (let i = 0; i < f.n; i++) {
        const b = f.first + i;
        const k = b * 3;
        const e = extra[b];
        const x = X[k]; const y = X[k + 1]; const z = X[k + 2];
        const vx = V[k]; const vy = V[k + 1]; const vz = V[k + 2];
        const speed = Math.hypot(vx, vy, vz) || 1;
        let ax = 0; let ay = 0; let az = 0;
        let want = sp.speed[0];
        const dPad = Math.hypot(x, z);
        const fear = launch ? alarmAt(t + e.r * 0.5, dPad) : 0; // no two birds react at once

        // ---- where to go
        const gy = floorAt(x, z);
        let tx = f.at[0]; let ty = floorAt(f.at[0], f.at[2]) + f.at[1]; let tz = f.at[2];
        if (f.mode === 'line' && i > 0) {
          // sit off the shoulder of the bird in front, on the path it just flew
          const past = f.trail[Math.min(Math.round(i * 0.21 / DT), f.trail.length - 1)];
          if (past) {
            const h = Math.atan2(past[3], past[5]);
            const off = i * 1.15;
            tx = past[0] + Math.cos(h) * off; tz = past[2] - Math.sin(h) * off;
            ty = past[1] + 0.12 * Math.sin(t * 0.9 + i) ;
            ax += (tx - x) * 1.5 + (past[3] - vx) * 2.0;
            ay += (ty - y) * 1.5 + (past[4] - vy) * 2.0;
            az += (tz - z) * 1.5 + (past[5] - vz) * 2.0;
            want = Math.hypot(past[3], past[5]) * clamp(1 + ((tx - x) * vx + (tz - z) * vz) / speed * 0.12, 0.8, 1.3);
          }
        } else if (f.mode === 'soar') {
          // circle the thermal at this bird's own radius and height
          const R = 26 + e.r * 16;
          const rx = x - f.at[0]; const rz = z - f.at[2];
          const d = Math.hypot(rx, rz) || 1;
          const s = f.start < 0.5 ? 1 : -1;
          const pull = clamp((d - R) / 25, -1, 1);
          const dirx = (-rz * s) / d - (rx / d) * pull; const dirz = (rx * s) / d - (rz / d) * pull;
          ax += (dirx * want - vx) * 0.7 - (rx / d) * (want * want / R) * (1 - Math.abs(pull)); 
          az += (dirz * want - vz) * 0.7 - (rz / d) * (want * want / R) * (1 - Math.abs(pull));
          ay += (ty + (e.r - 0.5) * 30 - y) * 0.03 - vy * 0.6;
        } else {
          const d = Math.hypot(tx - x, ty - y, tz - z) || 1;
          const g = 2.6 * clamp(d / 30, 0.1, 1);
          ax += ((tx - x) / d) * g; ay += clamp(ty - y, -9, 9) * 0.22 - vy * 0.5; az += ((tz - z) / d) * g;
        }

        // ---- neighbours
        if (f.mode !== 'line') {
          let sx = 0; let sy = 0; let sz = 0; let mx = 0; let my = 0; let mz = 0; let hx = 0; let hy = 0; let hz = 0; let w = 0;
          const r2 = (sp.space * 3.2) ** 2;
          for (let j = 0; j < f.n; j++) {
            if (j === i) continue;
            const q = (f.first + j) * 3;
            const dx = X[q] - x; const dy = X[q + 1] - y; const dz = X[q + 2] - z;
            const d2 = dx * dx + dy * dy + dz * dz + 1e-4;
            const g = 1 / (1 + (d2 / r2) ** 2);
            w += g; mx += V[q] * g; my += V[q + 1] * g; mz += V[q + 2] * g; hx += dx * g; hy += dy * g; hz += dz * g;
            const s = sp.space * sp.space / d2;
            if (s > 0.15) { sx -= dx * s; sy -= dy * s; sz -= dz * s; }
          }
          const tight = f.kind === 'sanderling' ? 1 : f.mode === 'soar' ? 0 : 0.35;
          const push = f.kind === 'sanderling' ? 5 : 1.4;
          ax += sx * push; ay += sy * push * 0.8; az += sz * push;
          if (w > 0.01) {
            ax += tight * ((mx / w - vx) * 2.2 + (hx / w) * 1.1);
            ay += tight * ((my / w - vy) * 2.2 + (hy / w) * 1.1);
            az += tight * ((mz / w - vz) * 2.2 + (hz / w) * 1.1);
          }
          // each bird's own wandering, plus gusts shared across the flock
          const wander = f.kind === 'gull' ? 2.4 : f.kind === 'sanderling' ? 1.0 : 0.25;
          ax += wander * (Math.sin(t * 0.63 + e.s) + 0.6 * Math.sin(t * 1.47 + e.s * 3));
          az += wander * (Math.sin(t * 0.71 + e.s * 2) + 0.6 * Math.sin(t * 1.31 + e.s * 5));
          ay += wander * 0.5 * Math.sin(t * 0.83 + e.s * 7);
          if (f.kind === 'sanderling') { // the whole flock flashes left and right together
            const turn = 5.5 * Math.sin(t * 0.8 + 3 * Math.sin(t * 0.21));
            ax += (vz / speed) * turn; az -= (vx / speed) * turn;
          }
        }

        // ---- fright: straight away from the noise, up and fast
        if (fear > 0.01) {
          const d = dPad || 1;
          const jx = (x / d) + 0.35 * Math.sin(e.s * 9); const jz = (z / d) + 0.35 * Math.cos(e.s * 11);
          ax = ax * (1 - fear * 0.8) + jx * 11 * fear; az = az * (1 - fear * 0.8) + jz * 11 * fear;
          ay += fear * (y - gy < 45 ? 3.2 : -1) * (0.6 + 0.8 * e.r);
          want = sp.speed[0] + (sp.speed[1] - sp.speed[0]) * Math.min(1, fear * 1.3);
        }

        // ---- the ground and solid things
        const fxv = x + vx * 1.2; const fzv = z + vz * 1.2;
        const low = Math.max(gy, floorAt(fxv, fzv)) + (f.kind === 'gull' ? 4 : f.kind === 'vulture' ? 20 : 1.8);
        if (y + vy * 0.6 < low) ay += (low - y - vy * 0.6) * 4;
        for (const [ox, oz, or, top] of OBSTACLES) {
          if (y > top + 14) continue;
          const keepOff = or + 9;
          const rx = x - ox; const rz = z - oz;
          const near = Math.hypot(rx, rz);
          if (near > keepOff + 75) continue;
          // closest approach over the next 3.5 s
          const vv = vx * vx + vz * vz || 1;
          const s = clamp(-(rx * vx + rz * vz) / vv, 0, 3.5);
          const px = rx + vx * s; const pz = rz + vz * s;
          const miss = Math.hypot(px, pz);
          if (top < 25) { // low things: fly over
            if (miss < keepOff && y < top + 6) ay += (top + 6 - y) * 1.3;
            continue;
          }
          if (miss < keepOff) {
            const n = miss > 0.5 ? [px / miss, pz / miss] : [-vz / Math.sqrt(vv), vx / Math.sqrt(vv)];
            const g = 14 * (1 - miss / keepOff + 0.25) / (0.5 + s * 0.6);
            ax += n[0] * g; az += n[1] * g;
          }
          if (near < keepOff) { ax += (rx / near) * 16 * (1 - near / keepOff + 0.2); az += (rz / near) * 16 * (1 - near / keepOff + 0.2); }
        }

        // ---- what a bird can actually do: turn by banking, change speed slowly
        const hs = Math.hypot(vx, vz) || 1;
        const lx = vz / hs; const lz = -vx / hs; // its left
        const maxLat = G * Math.tan(sp.bank * (1 + 0.2 * fear));
        const lat = clamp(ax * lx + az * lz, -maxLat, maxLat);
        e.lat = (e.lat || 0) + (lat - (e.lat || 0)) * Math.min(1, DT * (f.kind === 'sanderling' ? 7 : f.kind === 'gull' ? 4 : 2.6));
        const along = clamp((want - speed) * 1.1 + (ax * vx + az * vz) / hs * 0.18, -3.5, 4.5);
        ay = clamp(ay, -5, 5.5);
        let nvx = vx + (lx * e.lat + (vx / hs) * along) * DT;
        let nvz = vz + (lz * e.lat + (vz / hs) * along) * DT;
        let nvy = clamp(vy + ay * DT, -0.45 * speed, 0.36 * speed);
        const ns = Math.hypot(nvx, nvy, nvz);
        const lim = clamp(ns, sp.speed[0] * 0.62, sp.speed[1] * 1.15) / ns;
        nvx *= lim; nvy *= lim; nvz *= lim;
        V[k] = nvx; V[k + 1] = nvy; V[k + 2] = nvz;
        X[k] += nvx * DT; X[k + 1] += nvy * DT; X[k + 2] += nvz * DT;
        const hard = floorAt(X[k], X[k + 2]) + 0.6;
        if (X[k + 1] < hard) { X[k + 1] = hard; V[k + 1] = Math.max(V[k + 1], 0); }

        // ---- wings: flap for climb, speed and fright, otherwise glide
        const bank = -Math.atan(e.lat / G);
        e.bank += (bank - e.bank) * Math.min(1, DT * 8);
        let power;
        if (f.mode === 'line') {
          // flaps and glides pass down the line from the leader
          const beat = Math.sin((t - i * 0.42) * 1.35 + f.start * 20) + 0.4 * Math.sin((t - i * 0.42) * 0.47);
          power = ss(-0.15, 0.25, beat) * 0.85 + Math.max(nvy, 0) * 0.35;
        } else if (f.mode === 'soar') power = ss(0.985, 1, Math.sin(t * 0.21 + e.s)) * 0.8;
        else if (f.kind === 'sanderling') power = 0.85 + 0.15 * Math.sin(t * 1.1 + e.s) - (nvy < -1.2 ? 0.5 : 0);
        else power = 0.42 + 0.30 * Math.sin(t * 0.9 + e.s * 4) + 0.22 * Math.sin(t * 0.37 + e.s) + nvy * 0.30 + along * 0.12;
        power = clamp(Math.max(power, fear * 1.15), 0, 1.15);
        const amp = power < 0.12 ? 0 : sp.amp * (0.45 + 0.55 * power);
        e.amp += (amp - e.amp) * Math.min(1, DT * 4.5);
        const fold = clamp((-nvy - 1.0) * 0.16 + (speed - sp.speed[0] * 1.15) * 0.03 * (1 - power), 0, 0.55) + (f.kind === 'gull' ? 0.10 : 0.03);
        e.fold += (fold - e.fold) * Math.min(1, DT * 3);
        // smaller strokes are a little slower; a gliding wing coasts to mid-stroke
        e.phase += DT * 6.2832 * sp.beat * (0.94 + 0.12 * e.r) * (0.82 + 0.25 * power);
      }
      if (f.mode === 'line') {
        const k = f.first * 3;
        f.trail.unshift([X[k], X[k + 1], X[k + 2], V[k], V[k + 1], V[k + 2]]);
        if (f.trail.length > 120) f.trail.pop();
      }
    }
    time += DT;
  }

  /* --------------------------------------------------------- recording */
  const blocks = [];
  let stored = 0;
  function store() {
    if (stored % CHUNK === 0) blocks.push(new Float32Array(CHUNK * N * F));
    const B = blocks[blocks.length - 1];
    let o = (stored % CHUNK) * N * F;
    for (let b = 0; b < N; b++) {
      const e = extra[b];
      B[o++] = X[b * 3]; B[o++] = X[b * 3 + 1]; B[o++] = X[b * 3 + 2];
      B[o++] = V[b * 3]; B[o++] = V[b * 3 + 1]; B[o++] = V[b * 3 + 2];
      B[o++] = e.bank; B[o++] = e.phase; B[o++] = e.amp; B[o++] = e.fold;
    }
    stored++;
  }
  for (let i = 0; i < WARM / DT; i++) step();
  time = t0;
  store();

  const span = DT * KEEP;
  /** Fill `out` (N x 10: position, velocity, bank, phase, amp, fold) at time t. */
  function sample(t, out) {
    const f = Math.max((t - t0) / span, 0);
    const i = Math.floor(f);
    while (stored < i + 2) { for (let s = 0; s < KEEP; s++) step(); store(); }
    const u = f - i;
    const A = blocks[Math.floor(i / CHUNK)]; const oa = (i % CHUNK) * N * F;
    const B = blocks[Math.floor((i + 1) / CHUNK)]; const ob = ((i + 1) % CHUNK) * N * F;
    const u2 = u * u; const u3 = u2 * u;
    const h00 = 2 * u3 - 3 * u2 + 1; const h10 = (u3 - 2 * u2 + u) * span; const h01 = 3 * u2 - 2 * u3; const h11 = (u3 - u2) * span;
    for (let b = 0; b < N; b++) {
      const a = oa + b * F; const c = ob + b * F; const o = b * F;
      for (let k = 0; k < 3; k++) out[o + k] = h00 * A[a + k] + h10 * A[a + 3 + k] + h01 * B[c + k] + h11 * B[c + 3 + k];
      for (let k = 3; k < F; k++) out[o + k] = A[a + k] + (B[c + k] - A[a + k]) * u;
    }
    return out;
  }

  /** Work a little ahead of the clock, so a later jump does not stall. */
  function ahead(frames, until) {
    for (let i = 0; i < frames && t0 + stored * span < until; i++) { for (let s = 0; s < KEEP; s++) step(); store(); }
  }

  return { birds, ahead, count: N, fields: F, sample, end: () => t0 + (stored - 1) * span };
}
