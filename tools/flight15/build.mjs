/* Turns Flight 15's chart readings into the smooth tracks the game flies.
 *
 *   node tools/flight15/build.mjs   -> viewer/flights/flight15.data.js
 *
 * Measured: telemetry.csv, one row per 5 s to T+595, read off a chart (about
 * 0.5 km, 70 km/h and 1 s of error). Downrange is worked out from speed and
 * climb rate. Estimated, because no figures are published:
 *   - ship altitude from T+140 to T+415, where the chart hides it
 *   - booster path from T+143 to T+195, joined smoothly
 *   - booster from T+385: the real one diverted to the sea; here it is caught
 *   - all of the ship's entry; only its event times are SpaceX's
 */
import fs from 'node:fs';

const here = new URL('.', import.meta.url);
const rows = fs.readFileSync(new URL('telemetry.csv', here), 'utf8').trim().split('\n').slice(1)
  .map((l) => l.split(',').map((v) => (v === '' ? null : Number(v))));
const col = (i, k = 1) => rows.filter((r) => r[i] !== null).map((r) => [r[0], r[i] * k]);

/** Whittaker smoother on a 1 s grid: close to the points, smallest third
 *  difference between them. pts: [t, value, weight = 1]. */
function smooth(pts, t1, lambda) {
  const n = t1 + 1;
  const bw = 3;
  const A = Array.from({ length: n }, () => new Float64Array(bw + 1));
  const y = new Float64Array(n);
  for (const [t, v, w = 1] of pts) if (t <= t1) { A[t][0] += w; y[t] += w * v; }
  const D = [-1, 3, -3, 1];
  for (let i = 0; i + 3 < n; i++) for (let a = 0; a < 4; a++) for (let b = 0; b <= a; b++) A[i + a][a - b] += lambda * D[a] * D[b];
  for (let i = 0; i < n; i++) { // banded Cholesky
    for (let k = bw; k >= 0; k--) {
      const j = i - k;
      if (j < 0) continue;
      let s = A[i][k];
      for (let m = 1; m <= bw - k; m++) if (j - m >= 0) s -= A[i][k + m] * A[j][m];
      A[i][k] = k ? s / A[j][0] : Math.sqrt(s);
    }
  }
  for (let i = 0; i < n; i++) { for (let k = 1; k <= bw && k <= i; k++) y[i] -= A[i][k] * y[i - k]; y[i] /= A[i][0]; }
  for (let i = n - 1; i >= 0; i--) { for (let k = 1; k <= bw && i + k < n; k++) y[i] -= A[i + k][k] * y[i + k]; y[i] /= A[i][0]; }
  return y;
}
const rate = (f) => Float64Array.from(f, (_, i) => (i === 0 ? f[1] - f[0] : i === f.length - 1 ? f[i] - f[i - 1] : (f[i + 1] - f[i - 1]) / 2));
const lerp = (pts, t) => {
  if (t <= pts[0][0]) return pts[0][1];
  for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) return pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * (t - pts[i - 1][0])) / (pts[i][0] - pts[i - 1][0]);
  return pts[pts.length - 1][1];
};
/** Quintic from (p, v, a) to (p, v, a) over h seconds. */
function quintic(p0, v0, a0, p1, v1, a1, h) {
  const d = p1 - p0 - v0 * h - (a0 * h * h) / 2;
  const e = (v1 - v0 - a0 * h) * h;
  const f = (a1 - a0) * h * h;
  const c3 = 10 * d - 4 * e + f / 2;
  const c4 = -15 * d + 7 * e - f;
  const c5 = 6 * d - 3 * e + f / 2;
  return (s) => { const u = s / h; return p0 + v0 * s + (a0 * s * s) / 2 + u * u * u * (c3 + u * (c4 + u * c5)); };
}

const PAD = 18; // booster base on the mount
const CATCH = 27; // and in the arms
const MOUNT_H = 71; // ship base above booster base
const T_SEP = 143;
const T_BB = 186; // boostback is over
const T_CATCH = 395;
const T_END = 510; // last second of the launch data used

/* ---------------------------------------------------------------- climb */
const kmhShip = smooth([[0, 0, 50], [1, 0, 50], [2, 1, 20], ...col(2).filter(([t]) => t > 5)], 595, 4);
const speed = Float64Array.from(kmhShip, (v) => Math.max(v, 0) / 3.6);
let h = 0;
const low = [];
for (let t = 0; t <= 20; t++) { low.push([t, h, 40]); h += (speed[t] + speed[t + 1]) / 2; } // finer than the chart's 0.1 km
const altClimb = smooth([...low, ...col(5, 1000).filter(([t]) => t > 20 && t <= 140)], 146, 60);
const vzClimb = rate(altClimb);
// steepness: vertical share of the speed, straight up at first
const share = smooth([...Array.from({ length: 9 }, (_, t) => [t, 1, 60]),
  ...Array.from({ length: 26 }, (_, i) => 20 + i * 5).filter((t) => t <= 140).map((t) => [t, Math.min(vzClimb[t] / speed[t], 0.999)])], 146, 4e4);
// it climbs straight past the tower before it leans over
const lean = (t) => { const u = Math.min(Math.max((t - 9) / 26, 0), 1); return Math.acos(Math.min(share[t], 1)) * u * u * (3 - 2 * u); };
const boosterAlt = [], boosterX = [], boosterKmh = [];
let x = 0;
for (let t = 0; t <= T_SEP; t++) {
  boosterAlt[t] = altClimb[t];
  boosterX[t] = x;
  boosterKmh[t] = speed[t] * 3.6;
  const vx = (i) => speed[i] * Math.sin(lean(i));
  x += (vx(t) + vx(t + 1)) / 2;
}
const climbPitch = Array.from({ length: T_SEP + 1 }, (_, t) => (lean(t) * 180) / Math.PI);
const vx0 = boosterX[T_SEP] - boosterX[T_SEP - 1];
const vz0 = vzClimb[T_SEP];

/* -------------------------------------------------------------- booster */
const G = 9.5;
const landing = [[372, 2650], [374, 1920], [376, 1310], [378, 840], [380, 490], [382, 260], [384, 130], [386, 72], [388, 48], [390, 37], [392, 30.5], [394, 27.4], [395, 27], [396, 27], [397, 27]];
const altDown = smooth([...col(5, 1000).filter(([t]) => t >= 195 && t < 372), ...landing.map(([t, a]) => [t, a, 400])], 397, 3);
const vzDown = rate(altDown);
const kmhB = smooth(col(6).filter(([t]) => t >= 195), 397, 40);
// homeward ground speed, then scaled so that it ends exactly at the tower
const home = (t) => (t <= 330 ? Math.sqrt(Math.max((kmhB[t] / 3.6) ** 2 - vzDown[t] ** 2, 100 ** 2)) : 0);
const ground = smooth([...Array.from({ length: 28 }, (_, i) => 195 + i * 5).map((t) => [t, home(t)]), [350, 210], [365, 120], [375, 60], [382, 14], [388, 4], [393, 0.5], [396, 0, 20], [397, 0, 20]], 397, 400);
const span = Array.from({ length: T_CATCH - T_BB }, (_, i) => Math.max(ground[T_BB + i], 0)).reduce((a, b) => a + b, 0);
const coastX = (s) => boosterX[T_SEP] + vx0 * s;
const coastZ = (s) => boosterAlt[T_SEP] + vz0 * s - (G * s * s) / 2;
const xb = coastX(7), zb = coastZ(7);
const natural = xb + ((vx0 - ground[T_BB]) / 2) * (T_BB - 150); // where a steady boostback would put it
const k = natural / span;
const qx = quintic(xb, vx0, 0, natural, -ground[T_BB] * k, 0, T_BB - 150);
const qz = quintic(zb, vz0 - G * 7, -G, altDown[T_BB], vzDown[T_BB], -G, T_BB - 150);
let bx = natural;
for (let t = T_SEP + 1; t <= T_CATCH; t++) {
  if (t <= 150) { boosterX[t] = coastX(t - T_SEP); boosterAlt[t] = coastZ(t - T_SEP); }
  else if (t < T_BB) { boosterX[t] = qx(t - 150); boosterAlt[t] = qz(t - 150); }
  else { boosterX[t] = bx; boosterAlt[t] = altDown[t]; bx -= Math.max(ground[t], 0) * k; }
}
boosterX[T_CATCH] = 0;
for (let t = T_SEP + 1; t < T_CATCH; t++) {
  const own = Math.hypot((boosterX[t + 1] - boosterX[t - 1]) / 2, (boosterAlt[t + 1] - boosterAlt[t - 1]) / 2) * 3.6;
  boosterKmh[t] = own;
}
boosterKmh[T_CATCH] = 0;

/* ----------------------------------------------------------------- ship */
const estimated = [[180, 88000], [220, 114000], [260, 133000], [300, 145500], [340, 152500], [380, 155300]].map((p) => [...p, 0.3]);
const altUp = smooth([...col(5, 1000).filter(([t]) => t >= 100 && t <= 140), ...estimated, ...col(1, 1000).filter(([t]) => t >= 415)], 595, 2000);
const vzUp = rate(altUp);
const vxUp = Float64Array.from(speed, (v, t) => Math.sqrt(Math.max(v * v - vzUp[t] ** 2, 0)));
const pr = (climbPitch[T_SEP] * Math.PI) / 180;
const push = 11; // m/s2 the ship gains on the booster just after it lights
const sx = (s) => coastX(s) + Math.sin(pr) * (MOUNT_H + (push * s * s) / 2);
const sz = (s) => coastZ(s) + Math.cos(pr) * (MOUNT_H + (push * s * s) / 2);
const shipX = [], shipAlt = [], shipKmh = [];
const s0 = 6, J = 200;
const join = quintic(sz(s0), vz0 - G * s0 + Math.cos(pr) * push * s0, -G + Math.cos(pr) * push, altUp[J], vzUp[J], (vzUp[J + 1] - vzUp[J - 1]) / 2, J - T_SEP - s0);
let acc = null;
const vs0 = vx0 + Math.sin(pr) * push * s0;
for (let t = 0; t <= T_END; t++) {
  shipKmh[t] = kmhShip[t];
  if (t <= T_SEP) {
    const p = (climbPitch[t] * Math.PI) / 180;
    shipX[t] = boosterX[t] + MOUNT_H * Math.sin(p);
    shipAlt[t] = boosterAlt[t] + MOUNT_H * Math.cos(p);
  } else if (t <= T_SEP + s0) { shipX[t] = sx(t - T_SEP); shipAlt[t] = sz(t - T_SEP); }
  else {
    const f = Math.max(1 - (t - T_SEP - s0) / 40, 0); // ease onto the measured speed
    const v = (i) => vxUp[i] + (vs0 - vxUp[T_SEP + s0]) * f;
    acc = (acc ?? shipX[T_SEP + s0]) + (v(t) + v(t - 1)) / 2;
    shipX[t] = acc;
    shipAlt[t] = t < J ? join(t - T_SEP - s0) : altUp[t];
  }
}

/* ------------------------------------------------- ship entry (estimated) */
// seconds after entry interface, metres, km/h; ends with the landing burn
const ENTRY = [[0, 100000, 26700], [120, 87500, 26750], [240, 78500, 26500], [420, 71500, 24400], [600, 66000, 19000], [780, 58000, 11500], [900, 50500, 6600], [1010, 41000, 2950], [1128, 26500, 1230], [1167, 16500, 960], [1200, 9300, 640], [1240, 4500, 390], [1290, 830, 330], [1294, 510, 290], [1298, 260, 190], [1302, 95, 95], [1305, 32, 45], [1307, 8, 16], [1308, 0, 0]];
const N = 1308;
const eAlt = smooth(ENTRY.map(([t, a]) => [t, a, t > 1280 ? 3000 : 1]).concat([[1307, 8, 3000]]), N, 20);
const eKmh = Array.from({ length: N + 1 }, (_, t) => lerp(ENTRY.map(([a, , c]) => [a, c]), t));
const eKmhS = smooth(Array.from(eKmh, (v, t) => [t, v]), N, 1000);
const eVz = rate(eAlt);
const eX = new Float64Array(N + 1);
for (let t = N - 1; t >= 0; t--) {
  const v = Math.max(eKmhS[t], 0) / 3.6;
  const slack = t > 1290 ? 0 : t > 1167 ? 12 * Math.min(1, (1290 - t) / 60) : 0;
  eX[t] = eX[t + 1] - Math.max(Math.sqrt(Math.max(v * v - eVz[t] ** 2, 0)) * (t > 1167 ? 0 : Math.min(1, (1167 - t) / 60)), slack);
}

for (let t = 1200; t < N; t++) eKmhS[t] = Math.hypot(eVz[t], eX[t + 1] - eX[t]) * 3.6;
eKmhS[N] = 0;

const r = (a, d = 1) => `[${Array.from(a, (v) => +v.toFixed(d)).join(',')}]`;
const every = (a, n) => Array.from({ length: Math.floor((a.length - 1) / n) + 1 }, (_, i) => a[i * n]);
const out = `/* Built by tools/flight15/build.mjs. Don't edit by hand; see that file for what
 * is measured and what is estimated. One value per second. Metres (above the
 * scene's ground, east of the pad) and km/h. */
export const DATA = {
  booster: { t0: 0, step: 1, x: ${r(boosterX)}, alt: ${r(boosterAlt.map((a, t) => (t <= T_SEP ? a + PAD * (1 - t / T_SEP) : a)))}, kmh: ${r(boosterKmh)} },
  climbPitch: ${r(climbPitch, 2)},
  ship: { t0: 0, step: 1, x: ${r(shipX)}, alt: ${r(shipAlt.map((a, t) => (t <= T_SEP ? a + PAD * (1 - t / T_SEP) : a)))}, kmh: ${r(shipKmh)} },
  entry: { step: 6, x: ${r(every(eX, 6))}, alt: ${r(every(eAlt, 6))}, kmh: ${r(every(eKmhS.map((v) => Math.max(v, 0)), 6))} },
  landing: { from: 1260, step: 1, x: ${r(eX.slice(1260))}, alt: ${r(eAlt.slice(1260).map((v) => Math.max(v, 0)), 2)}, kmh: ${r(eKmhS.slice(1260).map((v) => Math.max(v, 0)))} },
};
`;
fs.writeFileSync(new URL('../../viewer/flights/flight15.data.js', here), out);
if (process.argv.includes('--show')) {
  console.log('scale of the return leg', k.toFixed(3), 'separation', boosterX[T_SEP] | 0, boosterAlt[T_SEP] | 0, 'v', vx0 | 0, vz0 | 0);
  for (let t = 0; t <= T_CATCH; t += t < 20 ? 4 : t > 360 ? 3 : 10) console.log(t, 'B', boosterX[t] | 0, boosterAlt[t] | 0, boosterKmh[t] | 0, 'S', shipX[t] | 0, shipAlt[t] | 0, shipKmh[t] | 0, (climbPitch[t] || 0).toFixed(1));
  for (let t = 400; t <= T_END; t += 20) console.log(t, 'S', shipX[t] | 0, shipAlt[t] | 0, shipKmh[t] | 0);
  for (let t = 0; t <= N; t += t < 1260 ? 60 : 4) console.log('E', t, eX[t] | 0, eAlt[t] | 0, eKmhS[t] | 0, eVz[t] | 0);
}
