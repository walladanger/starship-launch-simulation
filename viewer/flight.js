/* Where both vehicles are, and what they are doing, at any moment of the show.
 * Pure functions of show time, no three.js, so recordings, scrubbing and other
 * engines all agree. The flight itself is data: see viewer/flights/.
 *
 * Show time t is the mission clock until the launch is over, then runs faster
 * through the coast. Both vehicles always share one clock.
 */
import { FLIGHT15 } from './flights/flight15.js';
import { boosterEngines as startUp } from './fx/launchState.js';

export const FLIGHT = FLIGHT15;
export const T_START = FLIGHT.warp[0][0];
export const T_END = FLIGHT.warp[FLIGHT.warp.length - 1][0];
export const STACK = 71; // the ship's base above the booster's

const D2R = Math.PI / 180;
const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);
const lerp = (a, b, u) => a + (b - a) * u;
export const smooth = (u) => u * u * (3 - 2 * u);

/** Smooth curve through [t, v] points that never overshoots them. */
function curve(p, t) {
  const n = p.length - 1;
  if (t <= p[0][0]) return p[0][1];
  if (t >= p[n][0]) return p[n][1];
  let i = 0;
  while (p[i + 1][0] <= t) i++;
  const d = (j) => (p[j + 1][1] - p[j][1]) / (p[j + 1][0] - p[j][0]);
  const slope = (j) => {
    if (j === 0) return d(0);
    if (j === n) return d(n - 1);
    const [a, b] = [d(j - 1), d(j)];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  const h = p[i + 1][0] - p[i][0];
  const u = (t - p[i][0]) / h;
  const v = 1 - u;
  return lerp(p[i][1], p[i + 1][1], smooth(u)) + h * u * v * (v * slope(i) - u * slope(i + 1));
}

/** Evenly spaced samples, read as a smooth curve. */
function series(a, i) {
  const n = a.length - 1;
  const k = clamp(Math.floor(i), 0, n - 1);
  const u = clamp(i - k);
  const m = (j) => (a[Math.min(j + 1, n)] - a[Math.max(j - 1, 0)]) / (Math.min(j + 1, n) - Math.max(j - 1, 0));
  return lerp(a[k], a[k + 1], smooth(u)) + u * (1 - u) * ((1 - u) * m(k) - u * m(k + 1));
}

const step = (table, t) => {
  let r = null;
  for (const row of table) if (t >= row[0]) r = row;
  return r;
};

/* ------------------------------------------------------------ the clock */

export const clockAt = (t) => (t <= T_START ? T_START : curve(FLIGHT.warp, t));

/** Show time at which the clock reads `clock`. */
export function showTimeOf(clock) {
  let lo = T_START;
  let hi = T_END;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (clockAt(mid) < clock) lo = mid;
    else hi = mid;
  }
  return hi;
}

/* ------------------------------------------------------------- vehicles */

const D = FLIGHT.data;
const SEP = FLIGHT.separation;
const LAUNCH_END = D.ship.x.length - 1;

/** Turning a vehicle about its middle rather than its tail. `ref` is the pitch
 *  at which the track's own point is the base. */
function aboutMiddle(x, alt, mid, pitch, ref) {
  return [x + mid * (Math.sin(ref * D2R) - Math.sin(pitch * D2R)), alt + mid * (Math.cos(ref * D2R) - Math.cos(pitch * D2R))];
}

export function boosterAt(t) {
  const c = clockAt(t);
  let x = c < 0 ? 0 : series(D.booster.x, c);
  let alt = c < 0 ? D.booster.alt[0] : Math.max(series(D.booster.alt, c), D.booster.alt[0]);
  let pitch;
  if (c <= SEP) pitch = c < 0 ? 0 : series(D.climbPitch, c);
  else {
    const p0 = D.climbPitch[SEP];
    pitch = curve([[SEP, p0], ...FLIGHT.boosterPitch], c);
    [x, alt] = aboutMiddle(x, alt, 32, pitch, p0 * (1 - smooth(clamp((c - SEP) / 40))));
  }
  const e = step(FLIGHT.boosterEngines, c);
  const lit = !e ? [0, 0, 0] : c < 60 ? startUp(c) : e.slice(1, 4);
  const thr = e ? e[4] : 0;
  return {
    east: x, alt, pitch, thr, lit, mt: c, down: x,
    kmh: c <= 0 || c >= FLIGHT.catch ? 0 : Math.max(series(D.booster.kmh, c), 0),
    engines: thr ? Math.round(3 * lit[0] + 10 * lit[1] + 20 * lit[2]) : 0,
    tank: curve(FLIGHT.boosterTanks, c),
  };
}

/* World x of something this far down range. Beyond 110 km the scene stops
 * stretching: the globe turns underneath instead (see `down`), which keeps the
 * numbers small enough to draw without jitter. */
const NEAR = 110000;
const FAR = 40000;
const squeeze = (d) => (Math.abs(d) <= NEAR ? d : Math.sign(d) * (NEAR + FAR * Math.tanh((Math.abs(d) - NEAR) / FAR)));
const ROUND = 40030000; // once round the Earth

const T_COAST = FLIGHT.launchEnd;
const T_DEORBIT = showTimeOf(FLIGHT.deorbit);
const T_ENTRY = showTimeOf(FLIGHT.entry - 20);
const entryX = (s) => {
  const L = D.landing;
  return FLIGHT.downrange + (s >= L.from ? series(L.x, s - L.from) : series(D.entry.x, s / D.entry.step));
};

export function shipAt(t) {
  const c = clockAt(t);
  const e = step(FLIGHT.shipEngines, c);
  const lit = e ? e.slice(1, 3) : [0, 0];
  const thr = e ? e[3] : 0;
  const out = { thr, lit, mt: c, engines: thr ? Math.round(3 * lit[0] + 3 * lit[1]) : 0, tank: curve(FLIGHT.shipTanks, c), heat: 0 };
  if (c <= SEP) {
    // rides the booster's nose
    const b = boosterAt(t);
    const p = b.pitch * D2R;
    out.down = b.east + STACK * Math.sin(p);
    return Object.assign(out, { east: out.down, alt: b.alt + STACK * Math.cos(p), pitch: b.pitch, kmh: b.kmh });
  }
  const s = c - FLIGHT.entry;
  if (t < T_COAST) {
    const down = series(D.ship.x, c);
    const pitch = curve([[SEP, D.climbPitch[SEP]], ...FLIGHT.shipPitch], c);
    return Object.assign(out, { east: squeeze(down), down, alt: series(D.ship.alt, c), pitch, kmh: series(D.ship.kmh, c) });
  }
  if (t < T_ENTRY) {
    // the coast: once round the Earth on screen, 14 times in the real flight
    const h = T_ENTRY - T_COAST;
    const u = clamp((t - T_COAST) / h);
    const v0 = series(D.ship.x, T_COAST) - series(D.ship.x, T_COAST - 1);
    const vRow = (D.entry.x[1] - D.entry.x[0]) / D.entry.step;
    const d0 = series(D.ship.x, T_COAST);
    const d1 = ROUND + entryX(0) - 20 * vRow;
    const v1 = vRow * (clockAt(T_ENTRY + 0.1) - clockAt(T_ENTRY)) * 10;
    const w = 1 - u;
    const down = lerp(d0, d1, smooth(u)) + h * u * w * (w * v0 - u * v1);
    const a0 = series(D.ship.alt, T_COAST);
    const a1 = D.entry.alt[0] + 2300;
    const alt = u < 0.35 ? lerp(a0, 275000, smooth(u / 0.35)) : lerp(275000, a1, smooth(clamp((u - 0.62) / 0.38)));
    const kmh = lerp(series(D.ship.kmh, T_COAST), D.entry.kmh[0], smooth(u));
    // it turns tail first for the deorbit burn
    const pitch = lerp(curve(FLIGHT.shipPitch, c), 270, smooth(clamp((t - (T_DEORBIT - 9)) / 8)));
    const p = c < 77770 ? pitch : curve(FLIGHT.entryPitch, s) + 360;
    return Object.assign(out, { east: u < 0.5 ? squeeze(down) : squeeze(down - ROUND), down, alt, pitch: p, kmh });
  }
  const L = D.landing;
  const fine = s >= L.from;
  const down = s < 0 ? entryX(0) + s * ((D.entry.x[1] - D.entry.x[0]) / D.entry.step) : entryX(s);
  const alt = fine ? series(L.alt, s - L.from) : s < 0 ? D.entry.alt[0] - s * 115 : series(D.entry.alt, s / D.entry.step);
  const kmh = fine ? series(L.kmh, s - L.from) : series(D.entry.kmh, Math.max(s, 0) / D.entry.step);
  const pitch = curve(FLIGHT.entryPitch, s);
  const [x, y] = aboutMiddle(squeeze(down), alt, 22, pitch, 0);
  return Object.assign(out, { east: x, down: down + ROUND, alt: Math.max(y, 0), pitch, kmh: Math.max(kmh, 0), heat: curve(FLIGHT.heat, s), landed: c >= FLIGHT.touchdown });
}

/** Everything about one moment. */
export function flightAt(t) {
  const clock = clockAt(t);
  return { t, clock, focus: step(FLIGHT.focus, clock)[1], separated: clock >= SEP, booster: boosterAt(t), ship: shipAt(t) };
}
