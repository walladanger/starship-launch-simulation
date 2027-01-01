/* A single-stage ship's flight: from the pad to orbit, once round the Earth, and
 * back to the pad next to it. Worked out from the ship's own thrust, exhaust
 * speed, mass and size, with ordinary gravity and air. What each ship does on
 * the way is its own business: helio.js and tomorrow.js.
 * Pure functions, no three.js.
 */
import { SITE } from './hop.js';
import { clamp, lerp, smooth, ramp, curve, series, squeeze } from './curve.js';

const D2R = Math.PI / 180;
const R = 6371000;
const MU = 3.986e14;
const SPIN = 405; // m/s the ground moves with the Earth, along the way it flies
const ROUND = 40030000; // once round the Earth, metres
const HIGH = 160000;
const G = 9.81;
export const air = (y) => 1.225 * Math.exp(-Math.max(y, 0) / 7600);

/** Powered climb: full thrust, never more than `maxG`. */
function climb(o) {
  const DT = 0.1;
  const { jet, dry, prop, radius, maxG, steer, cd } = o;
  const { thrust } = jet;
  const rows = [];
  let [x, y, vx, vy, m, pitch, breathing] = [0, 0, 0, 0, dry + prop, 0, !!jet.air];
  for (let t = 0; t < o.longest; t += DT) {
    const r = R + y;
    const across = vx + SPIN;
    const full = thrust / m;
    const a = Math.min(full, maxG);
    const v = Math.hypot(vx, vy) || 1;
    breathing &&= v < jet.switchAt;
    const ve = breathing ? jet.air : jet.ve;
    rows.push({ x, y, v: Math.hypot(vx, vy), vy, m, pitch, thr: a / full, breathing: breathing ? 1 : 0 });
    if (across >= Math.sqrt(MU / r)) break;
    const g = MU / (r * r) - (across * across) / r;
    let lift = 0;
    let up;
    if (breathing) {
      // on its wings, which push up or down as needed: a height for every speed
      const wing = 1.5 * G * clamp((0.5 * air(y) * v * v) / 16000);
      const goal = jet.ceiling * smooth(clamp(v / jet.switchAt) ** 0.62);
      const need = g + clamp((clamp((goal - y) / 14, -40, 210) - vy) * 0.08, -12, 7);
      lift = clamp(need, -0.7 * wing, wing);
      up = Math.asin(clamp((need - lift) / a, -0.1, 1)) / D2R;
    } else {
      const rise = clamp(HIGH > y ? Math.sqrt(8 * (HIGH - y)) : (HIGH - y) / 40, -60, 800);
      up = Math.asin(clamp((g + clamp((rise - vy) * 0.04, -9, 7)) / a, -0.2, 1)) / D2R;
    }
    // a wing lifts when it meets the air a little nose up
    const askew = lift ? Math.asin(clamp((lift * m) / Math.max(0.5 * air(y) * v * v * o.wing, 1), -0.3, 0.3)) / D2R : 0;
    const want = steer({ t, y, v, up: up + askew, breathing });
    pitch += clamp(want - pitch, -o.turn * DT, o.turn * DT);
    const drag = (0.5 * air(y) * v * v * cd * Math.PI * radius ** 2) / m;
    vx += (a * Math.sin(pitch * D2R) - (drag * vx) / v - (across * vy) / r) * DT;
    vy += (a * Math.cos(pitch * D2R) - (drag * vy) / v - g + lift) * DT;
    x += vx * DT * (R / r);
    y += vy * DT;
    m -= ((a / full) * thrust * DT) / ve;
  }
  return { DT, rows, time: (rows.length - 1) * DT };
}
/* Leaning over steadily through the thick air; these numbers leave the most
 * propellant of the few thousand combinations tried. */
const LEAN = ({ t, y, up }) => (y > 45000 ? Math.max(90 - up, 55) : Math.min(Math.max(t - 9, 0) * 0.5, 55));

/** Unpowered, from the edge of the air to where the landing begins: belly to the
 *  wind, or tail first. */
function fall(m, rest, { height, radius, belly = 1.25 * height * 2 * radius, tail, flip }) {
  const DT = 0.5;
  const rows = [];
  let y = 120000;
  let x = 0;
  const v0 = Math.sqrt(MU / (R + y));
  let vx = v0 * Math.cos(1.1 * D2R) - SPIN;
  let vy = -v0 * Math.sin(1.1 * D2R);
  for (let t = 0; t < 3000; t += DT) {
    const v = Math.hypot(vx, vy);
    const path = Math.atan2(vy, vx) / D2R;
    const tilt = lerp(90, 60, ramp(300, 1500, v)); // of the hull against the wind
    const q = 0.5 * air(y) * v * v;
    rows.push({ x, y, v, vx, vy, q, path, pitch: tail ? -90 - path : 90 - tilt - path, heat: Math.sqrt(air(y)) * v ** 3 });
    if (y - rest <= ((-vy + 1.4) / 2) * flip) break;
    const r = R + y;
    const across = vx + SPIN;
    const g = MU / (r * r) - (across * across) / r;
    const s = tail ? 1 : Math.sin(tilt * D2R);
    const D = tail ? (q * tail) / m : (q * belly * s * s * s) / m;
    // tail first it flies a little askew, which holds it up in the thin air
    const L = tail ? 0.22 * D * ramp(1500, 4000, v) : (q * belly * s * s * Math.cos(tilt * D2R)) / m;
    vx += ((-D * vx - L * vy) / v - (across * vy) / r) * DT;
    vy += ((-D * vy + L * vx) / v - g) * DT;
    x += vx * DT * (R / r);
    y += vy * DT;
  }
  return { DT, rows, time: (rows.length - 1) * DT };
}

/** o: { height, radius, dry, prop, foot, jet: { thrust, ve, air, ceiling, switchAt },
 *  burn: { after, seconds, flow, thr }  the push in space, `after` seconds from orbit
 *  tail: drag area of a ship that comes home tail first
 *  flip: seconds the landing takes, drop: cargo left in orbit, steer: where the nose goes,
 *  turn: how fast, deg/s, maxG, cd, longest } */
export function orbitFlight(given) {
  const o = { maxG: 3 * G - 0.03, steer: LEAN, cd: 0.3, tail: 0, flip: 12, longest: 900, turn: 1.5, drop: 0, wing: 600, ...given };
  const { height, dry, prop, foot, jet, burn, flip, tail } = o;
  const half = 0.44 * height;
  const rest = SITE.top + foot;
  const base = rest; // it starts standing on its own legs
  const col = (a, k) => a.map((r) => r[k]);

  const UP = climb(o);
  const up = Object.fromEntries(['x', 'y', 'v', 'vy', 'm', 'pitch', 'thr', 'breathing'].map((k) => [k, col(UP.rows, k)]));
  const A = UP.time; // in orbit
  const end0 = UP.rows.at(-1);
  // the engine in space: a push against the way it is going
  const B = A + burn.after;
  const BURN = burn.seconds;
  const empty = end0.m - burn.flow * BURN;
  const home = empty - o.drop; // what it weighs without the cargo it leaves up there
  const IN = fall(home, rest, o);
  const dn = Object.fromEntries(['x', 'y', 'v', 'vx', 'vy', 'q', 'path', 'pitch', 'heat'].map((k) => [k, col(IN.rows, k)]));
  const last = IN.rows.at(-1);
  const ease = (last.vx * flip) / 2; // metres it still slides on during the landing
  // one turn round the Earth in all, so it coasts for what is left of it
  const coast = (ROUND - (SITE.stand - SITE.pad) - end0.x - last.x - ease) / 7170;
  const C = A + coast; // back at the edge of the air
  const F = C + IN.time; // the landing
  const T = F + flip;
  const cut = B + BURN + 40; // the film cuts here, and it goes on from the other side of the Earth
  const peak = Math.max(...dn.heat);

  function pitchAt(c) {
    if (c <= 0 || c >= T) return 0;
    if (c < A) return series(up.pitch, c / UP.DT);
    const flat = lerp(end0.pitch, 90, ramp(A, A + 30, c));
    // round to fly tail first, and back to meet the air
    if (c < C) return lerp(lerp(flat, -90, ramp(A + 22, B - 12, c)), dn.pitch[0], ramp(B + BURN + 60, C - 80, c));
    if (c < F) return series(dn.pitch, (c - C) / IN.DT);
    const u = c - F;
    return last.pitch * (1 - ramp(0.3, 7.5, u)) - (tail ? 0 : 6 * Math.sin(Math.PI * clamp((u - 6) / 5)));
  }
  const altAt = (c) => {
    if (c <= 0) return base;
    if (c < A) return base + series(up.y, c / UP.DT);
    if (c < C) return lerp(base + end0.y, 120000, ((c - A) / (C - A)) ** 2 * (1 + (1 - (c - A) / (C - A)) * 0.4));
    if (c < F) return series(dn.y, (c - C) / IN.DT);
    if (c >= T) return rest;
    const u = (c - F) / flip;
    // speed goes smoothly from the fall's to a walking pace
    const lost = flip * (-last.vy * u + (last.vy + 1.4) * (u ** 3 - u ** 4 / 2));
    return rest + (last.y - rest) * (1 - lost / (flip * ((-last.vy + 1.4) / 2)));
  };
  /** Metres down range of the launch site; it comes back from the other side. */
  const downAt = (c) => {
    if (c <= 0) return SITE.stand;
    if (c < A) return SITE.stand + series(up.x, c / UP.DT);
    if (c < C) return SITE.stand + end0.x + (c - A) * 7170 - (c > cut ? ROUND : 0);
    const left = last.x + ease;
    if (c < F) return SITE.pad - left + series(dn.x, (c - C) / IN.DT);
    if (c >= T) return SITE.pad;
    const u = (c - F) / flip;
    return SITE.pad - ease + last.vx * flip * (u - u ** 3 + u ** 4 / 2);
  };
  const burning = (c) => c > B && c < B + BURN;
  const massAt = (c) => (c <= 0 ? dry + prop : c < A ? series(up.m, c / UP.DT) : c < B ? end0.m : c < B + BURN ? end0.m - burn.flow * (c - B) : empty);
  /** Share of full thrust that the landing asks for, before any limit. */
  const landNeed = (c) => (home * (G + (altAt(c + 0.3) - 2 * altAt(c) + altAt(c - 0.3)) / 0.09)) / jet.thrust;
  const landThr = (c) => {
    if (c < F + 0.4 || c >= T) return 0;
    return clamp(landNeed(c), 0.08, 1) * (c > T - 0.4 ? (T - c) / 0.4 : 1);
  };
  const landUsed = [0];
  for (let c = F; c < T; c += 0.1) landUsed.push(landUsed.at(-1) + (landThr(c) * jet.thrust * 0.1) / jet.ve);

  const thrAt = (c) => {
    if (c < -2.5) return 0;
    if (c < 0) return 0.5 * ramp(-2.5, -0.3, c);
    if (c < A) return series(up.thr, c / UP.DT) * (1 - ramp(A - 0.6, A, c));
    if (burning(c)) return (burn.thr ?? 1) * ramp(B, B + 1.5, c) * (1 - ramp(B + BURN - 1.5, B + BURN, c));
    return landThr(c);
  };

  /** Everything about the ship at mission clock c, before its own extras. */
  function stateAt(c) {
    const pitch = pitchAt(c);
    const thr = thrAt(c);
    const alt0 = altAt(c);
    const down0 = downAt(c);
    // the curves are of its base while it stands upright; it turns about its middle
    const lift = half * (1 - Math.cos(pitch * D2R));
    const slide = half * Math.sin(pitch * D2R);
    const near = c > 0 && c < A ? Math.min(alt0 / 500, 1) : 1;
    const down = down0 - slide * near;
    const alt = alt0 + lift * near;
    const entry = c >= C && c < F;
    const i = (c - C) / IN.DT;
    // below some 3 km/s the shock is not hot enough to make the air conduct and glow
    const heat = entry ? smooth(clamp((series(dn.heat, i) / peak - 0.03) / 0.6)) * ramp(2200, 4200, series(dn.v, i)) : 0;
    const q = entry ? series(dn.q, i) : 0;
    const v = c <= 0 || c >= T ? 0 : c < A ? series(up.v, c / UP.DT) : c < C ? lerp(end0.v, IN.rows[0].v, (c - A) / (C - A)) : entry ? series(dn.v, i) : Math.hypot((altAt(c + 0.05) - altAt(c - 0.05)) / 0.1, (downAt(c + 0.05) - downAt(c - 0.05)) / 0.1);
    const burnt = c >= F ? series(landUsed, (Math.min(c, T) - F) / 0.1) : 0;
    const path = entry ? series(dn.path, i) * D2R : 0;
    return {
      q,
      ship: {
        east: squeeze(down), down, alt, z: SITE.z, pitch, lean: 0, kmh: 3.6 * v, rise: 0, thr, engines: thr > 0.02 ? 1 : 0, lit: [1],
        tank: clamp((massAt(c) - burnt - dry) / prop), heat, shock: 0, wind: [-Math.cos(path), -Math.sin(path), 0],
        hover: 0, mt: c, flat: 0, lost: false, landed: c >= T, done: c >= T,
      },
    };
  }

  const ref = { alt: (dt) => altAt(Math.min(dt, A)), pitch: (c) => series(up.pitch, clamp(c, 0, A) / UP.DT) };
  return {
    A, B, E: B + BURN, cut, C, F, T, base, rest, half, home, up, dn, UP, IN, last, ref, peakQ: Math.max(...dn.q),
    pitchAt, altAt, downAt, massAt, thrAt, landNeed, stateAt, breathing: (c) => c > 0 && c < A && series(up.breathing, c / UP.DT) > 0.5,
  };
}

/** Show time -> mission clock through [show, clock] points, and back again. */
export function timeLapse(WARP) {
  const end = WARP.at(-1)[0];
  const clockAt = (t) => curve(WARP, t);
  const showAt = (c) => {
    let [a, b] = [WARP[0][0], end];
    for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (clockAt(m) < c) a = m; else b = m; }
    return b;
  };
  return { end, clockAt, showAt };
}
