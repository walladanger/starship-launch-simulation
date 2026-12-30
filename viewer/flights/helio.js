/* Heliotrope's flight: from the pad to orbit, once round the Earth, and back to
 * the pad next to it. Worked out when the ship is chosen, from its own thrust,
 * exhaust speed, mass and size (ships/heliotrope.js) and ordinary gravity and air.
 * Pure functions of show time, no three.js.
 */
import { HELIO, radiated, flameTint, standoff } from '../ships/heliotrope.js';
import { SITE } from './hop.js';
import { clamp, lerp, smooth, ramp, curve, series, squeeze } from './curve.js';

const D2R = Math.PI / 180;
const R = 6371000;
const MU = 3.986e14;
const SPIN = 405; // m/s the ground moves with the Earth, along the way it flies
const ROUND = 40030000; // once round the Earth, metres
const HIGH = 160000;
const air = (y) => 1.225 * Math.exp(-Math.max(y, 0) / 7600);
const FLIP = 12; // seconds from flat to standing on the pad
const HEAT_STORE = 1e7; // J/K held by the four petals: about 20 t of metal

/** Powered climb: full thrust, never more than 3 g. */
function climb(mass0) {
  const DT = 0.1;
  const { thrust, ve } = HELIO.launch;
  const rows = [];
  let [x, y, vx, vy, m, pitch] = [0, 0, 0, 0, mass0, 0];
  for (let t = 0; t < 900; t += DT) {
    const r = R + y;
    const across = vx + SPIN;
    const full = thrust / m;
    const a = Math.min(full, 29.4);
    rows.push({ x, y, v: Math.hypot(vx, vy), vy, m, pitch, thr: a / full });
    if (across >= Math.sqrt(MU / r)) break;
    const g = MU / (r * r) - (across * across) / r;
    const rise = clamp(HIGH > y ? Math.sqrt(8 * (HIGH - y)) : (HIGH - y) / 40, -60, 800);
    const up = Math.asin(clamp((g + clamp((rise - vy) * 0.04, -9, 7)) / a, -0.2, 1)) / D2R;
    // leaning over steadily through the thick air; these numbers leave the most
    // propellant of the few thousand combinations tried
    const want = y > 45000 ? Math.max(90 - up, 55) : Math.min(Math.max(t - 9, 0) * 0.5, 55);
    pitch += clamp(want - pitch, -1.5 * DT, 1.5 * DT);
    const v = Math.hypot(vx, vy) || 1;
    const drag = (0.5 * air(y) * v * v * 0.3 * Math.PI * HELIO.radius ** 2) / m;
    vx += (a * Math.sin(pitch * D2R) - (drag * vx) / v - (across * vy) / r) * DT;
    vy += (a * Math.cos(pitch * D2R) - (drag * vy) / v - g) * DT;
    x += vx * DT * (R / r);
    y += vy * DT;
    m -= ((a / full) * thrust * DT) / ve;
  }
  return { DT, rows, time: (rows.length - 1) * DT };
}

/** Unpowered, belly to the wind, from the edge of the air to where the flip begins. */
function fall(m, rest) {
  const DT = 0.5;
  const belly = 1.25 * HELIO.height * 2 * HELIO.radius; // drag area, m2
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
    rows.push({ x, y, v, vx, vy, q, path, pitch: 90 - tilt - path, heat: Math.sqrt(air(y)) * v ** 3 });
    if (y - rest <= ((-vy + 1.4) / 2) * FLIP) break;
    const r = R + y;
    const across = vx + SPIN;
    const g = MU / (r * r) - (across * across) / r;
    const s = Math.sin(tilt * D2R);
    const D = (q * belly * s * s * s) / m;
    const L = (q * belly * s * s * Math.cos(tilt * D2R)) / m;
    vx += ((-D * vx - L * vy) / v - (across * vy) / r) * DT;
    vy += ((-D * vy + L * vx) / v - g) * DT;
    x += vx * DT * (R / r);
    y += vy * DT;
  }
  return { DT, rows, time: (rows.length - 1) * DT };
}

export function heliPlan({ body }, foot) {
  const { height, dry, prop } = body.ship;
  const half = 0.44 * height;
  const rest = SITE.top + foot;
  const base = rest; // it starts standing on its own legs
  const col = (a, k) => a.map((r) => r[k]);

  const UP = climb(dry + prop);
  const up = Object.fromEntries(['x', 'y', 'v', 'vy', 'm', 'pitch', 'thr'].map((k) => [k, col(UP.rows, k)]));
  const A = UP.time; // in orbit
  const end0 = UP.rows.at(-1);
  // the space engine: a small push for a long time, against the way it is going
  const B = A + 170;
  const BURN = 1300;
  const cruiseFlow = HELIO.cruise.thrust / HELIO.cruise.ve;
  const home = end0.m - cruiseFlow * BURN;
  const IN = fall(home, rest);
  const dn = Object.fromEntries(['x', 'y', 'v', 'vx', 'vy', 'q', 'path', 'pitch', 'heat'].map((k) => [k, col(IN.rows, k)]));
  const last = IN.rows.at(-1);
  const ease = (last.vx * FLIP) / 2; // metres it still slides on during the flip
  // one turn round the Earth in all, so it coasts for what is left of it
  const coast = (ROUND - (SITE.stand - SITE.pad) - end0.x - last.x - ease) / 7170;
  const C = A + coast; // back at the edge of the air
  const F = C + IN.time; // the flip
  const T = F + FLIP;

  /* Show time -> mission clock: real time for the start, the engines and the
   * landing, and a time-lapse for the long quiet parts. */
  const WARP = [
    [-12, -12], [40, 40], [50, 50], [84, A - 9], [95, A + 2], [111, A + 18], [119, B - 4], [126, B + 3], [160, B + BURN - 4], [167, B + BURN + 3],
    [181, C - 75], [193, C - 62], [201, C + 30], [262, F - 62], [270, F - 12], [273, F - 9], [273 + 9 + FLIP + 16, T + 16],
  ];
  const end = WARP.at(-1)[0];
  const clockAt = (t) => curve(WARP, t);
  const showAt = (c) => {
    let [a, b] = [WARP[0][0], end];
    for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (clockAt(m) < c) a = m; else b = m; }
    return b;
  };
  const cut = B + BURN + 40; // the film cuts here, and it goes on from the other side of the Earth

  const openAt = (c) => ramp(A + 4, A + 17, c) * (1 - ramp(C - 74, C - 63, c));
  // heat of the petals: 400 MW go in while the space engine runs, light carries it out
  const temps = [];
  let K = 300;
  for (let c = A; c <= C; c += 1) {
    temps.push(K);
    const inflow = c > B && c < B + BURN ? HELIO.cruise.heat : 0;
    for (let i = 0; i < 4; i++) K = Math.max(K + ((inflow - radiated(K, openAt(c))) / HEAT_STORE) * 0.25, 300);
  }
  const petalK = (c) => (c <= A || c >= C ? 300 : series(temps, c - A));
  const peak = Math.max(...dn.heat);

  function pitchAt(c) {
    if (c <= 0 || c >= T) return 0;
    if (c < A) return series(up.pitch, c / UP.DT);
    const flat = lerp(end0.pitch, 90, ramp(A, A + 30, c));
    // round to fly tail first, and back to meet the air
    if (c < C) return lerp(lerp(flat, -90, ramp(A + 22, B - 12, c)), dn.pitch[0], ramp(B + BURN + 60, C - 80, c));
    if (c < F) return series(dn.pitch, (c - C) / IN.DT);
    const u = c - F;
    return last.pitch * (1 - ramp(0.3, 7.5, u)) - 6 * Math.sin(Math.PI * clamp((u - 6) / 5));
  }
  const altAt = (c) => {
    if (c <= 0) return base;
    if (c < A) return base + series(up.y, c / UP.DT);
    if (c < C) return lerp(base + end0.y, 120000, ((c - A) / (C - A)) ** 2 * (1 + (1 - (c - A) / (C - A)) * 0.4));
    if (c < F) return series(dn.y, (c - C) / IN.DT);
    if (c >= T) return rest;
    const u = (c - F) / FLIP;
    // speed goes smoothly from the fall's to a walking pace
    const lost = FLIP * (-last.vy * u + (last.vy + 1.4) * (u ** 3 - u ** 4 / 2));
    return rest + (last.y - rest) * (1 - lost / (FLIP * ((-last.vy + 1.4) / 2)));
  };
  /** Metres down range of the launch site; it comes back from the other side. */
  const downAt = (c) => {
    if (c <= 0) return SITE.stand;
    if (c < A) return SITE.stand + series(up.x, c / UP.DT);
    if (c < C) return SITE.stand + end0.x + (c - A) * 7170 - (c > cut ? ROUND : 0);
    const left = last.x + ease;
    if (c < F) return SITE.pad - left + series(dn.x, (c - C) / IN.DT);
    if (c >= T) return SITE.pad;
    const u = (c - F) / FLIP;
    return SITE.pad - ease + last.vx * FLIP * (u - u ** 3 + u ** 4 / 2);
  };
  const cruising = (c) => c > B && c < B + BURN;
  const massAt = (c) => (c <= 0 ? dry + prop : c < A ? series(up.m, c / UP.DT) : c < B ? end0.m : c < B + BURN ? end0.m - cruiseFlow * (c - B) : home);
  const G = 9.81;
  const landThr = (c) => {
    if (c < F + 0.4 || c >= T) return 0;
    const dv = (altAt(c + 0.3) - 2 * altAt(c) + altAt(c - 0.3)) / 0.09;
    return clamp((home * (G + dv)) / HELIO.launch.thrust, 0.08, 1) * (c > T - 0.4 ? (T - c) / 0.4 : 1);
  };
  const landUsed = [0];
  for (let c = F; c < T; c += 0.1) landUsed.push(landUsed.at(-1) + (landThr(c) * HELIO.launch.thrust * 0.1) / HELIO.launch.ve);

  const thrAt = (c) => {
    if (c < -2.5) return 0;
    if (c < 0) return 0.5 * ramp(-2.5, -0.3, c);
    if (c < A) return series(up.thr, c / UP.DT) * (1 - ramp(A - 0.6, A, c));
    if (cruising(c)) return ramp(B, B + 1.5, c) * (1 - ramp(B + BURN - 1.5, B + BURN, c));
    return landThr(c);
  };

  /** What its light, legs, petals and magnets do. */
  const looks = (alt, thr, { open = 0, kelvin = 300, legs = 1, field = 0 }) => ({
    roll: Math.PI / 2, tint: { rgb: flameTint(Math.min(air(alt) / 1.225, 1)), share: 1 },
    open, heatOut: radiated(kelvin, open), rings: Math.max(0.15, 0.4 + 0.6 * thr * (thr > 0.02), field) * (thr > 0.02 || field ? 1 : 0.4), legsDown: legs,
  });

  function shipAt(t) {
    const c = clockAt(t);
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
      east: squeeze(down), down, alt, z: SITE.z, pitch, lean: 0, kmh: 3.6 * v, rise: 0, thr, engines: thr > 0.02 ? 1 : 0, lit: [1],
      tank: clamp((massAt(c) - burnt - dry) / prop), heat, shock: heat > 0 ? standoff(q, HELIO.radius) : 0, wind: [-Math.cos(path), -Math.sin(path), 0],
      hover: 0, mt: c, flat: 0, lost: false, landed: c >= T, done: c >= T,
      ...looks(alt, thr, { open: openAt(c), kelvin: petalK(c), legs: 1 - ramp(4, 9, c) + ramp(F - 6, F - 1, c), field: heat }),
    };
  }

  const E = (time, label, stage) => ({ time, label, stage, shipStage: stage, vehicle: 'ship' });
  const events = [
    E(-60, 'TANKS FULL', 'TERMINAL COUNT'), E(-10, 'GO FOR LAUNCH', 'GO FOR LAUNCH'), E(0, 'LIFTOFF', 'ASCENT ON ONE STAGE'), E(A, 'ORBIT', 'IN ORBIT, PETALS OPENING'),
    E(B, 'SPACE ENGINE', 'BRAKING WITH THE SPACE ENGINE'), E(B + BURN, 'ENGINE OFF', 'PETALS COOLING'), E(C, 'RE-ENTRY', 'MAGNETIC HEAT SHIELD'),
    E(F, 'FLIP', 'LANDING FLIP AND BURN'), E(T, 'TOUCHDOWN', 'ON THE PAD'),
  ];
  const s = { A: showAt(A), B: showAt(B), E: showAt(B + BURN), cut: showAt(cut), C: showAt(C), F: showAt(F), T: showAt(T) };
  const ref = { alt: (dt) => altAt(Math.min(dt, A)), pitch: (c) => series(up.pitch, clamp(c, 0, A) / UP.DT) };
  return {
    id: 'heliotrope', ending: 'real', start: -12, end, touchdown: T, top: s.A, turn: s.F, clockAt, shipAt, pitchOf: (t) => pitchAt(clockAt(t)), events, site: SITE, tall: true, rest, base,
    note: 'INVENTED SHIP · REAL PHYSICS', fuel: 'METHANE', burst: null, peakQ: Math.max(...dn.q),
    dust: { from: [SITE.stand, SITE.z], to: [SITE.pad, SITE.z], lands: s.T - 3.4, size: 0.95 },
    takeOverAt: [[-12, 40], [s.F - 8.5, s.T - 6]],
    missions: [
      { id: 'orbit', aim: 'orbit', name: 'Fly to orbit', t: -12, goal: 'One stage, one flame. Lean over slowly and get the lowest point of your path above 100 km.' },
      { id: 'flip', aim: 'land', name: 'Flip and land', t: s.F - 8, goal: 'You are falling on your belly. Flip upright and set it down on the pad.' },
    ],
    pilot: {
      hop: null, upAt: 0, goalAt: (c) => (c < A ? 'orbit' : 'land'), pads: [[SITE.pad, SITE.z], [SITE.stand, SITE.z]], ground: foot, ref,
      dress: (v, thr) => looks(v.y, thr, { legs: v.y < 1500 && (v.t > 60 || v.vy < 0) ? 1 : 1 - ramp(20, 300, v.y - half - rest) }),
    },
    film: heliFilm(s, end),
  };
}

const heliFilm = (s, end) => [
  [-12, { az: 28, el: 3, dist: 230, look: 26, fov: 34, tx: SITE.stand + 10, tz: SITE.z }],
  [-3, { az: 38, el: 2.5, dist: 185, look: 28, fov: 34, tx: SITE.stand + 6, tz: SITE.z }],
  [5, { az: 40, el: 2.5, dist: 210, look: 44, fov: 38, tx: SITE.stand + 6, tz: SITE.z }],
  [15, { az: 30, el: -8, dist: 300, fov: 36, follow: 'ship' }],
  [40, { az: -24, el: 6, dist: 250, fov: 34, follow: 'ship' }],
  // close to the magnets that hold the flame
  [41, { az: 30, el: -20, dist: 62, fov: 46, follow: 'ship', at: 0.05, cut: true }],
  [54, { az: 60, el: -12, dist: 76, fov: 46, follow: 'ship', at: 0.05 }],
  [54.1, { az: 150, el: 14, dist: 300, fov: 34, follow: 'ship', cut: true }],
  [s.A + 2, { az: 195, el: 20, dist: 210, fov: 34, follow: 'ship' }],
  // the petals open
  [s.A + 2.1, { az: 118, el: 24, dist: 165, fov: 36, follow: 'ship', cut: true }],
  [s.B - 6, { az: 80, el: 28, dist: 150, fov: 38, follow: 'ship' }],
  [s.B + 6, { az: 52, el: 20, dist: 165, fov: 38, follow: 'ship' }],
  [(s.B + s.E) / 2, { az: 140, el: 12, dist: 145, fov: 40, follow: 'ship' }],
  [s.cut - 0.1, { az: 190, el: 26, dist: 170, fov: 38, follow: 'ship' }],
  [s.cut, { az: 40, el: 18, dist: 150, fov: 38, follow: 'ship', cut: true }],
  [s.C - 1, { az: 20, el: 14, dist: 190, fov: 38, follow: 'ship' }],
  [s.C + 12, { az: 18, el: 10, dist: 400, fov: 38, follow: 'ship' }],
  [s.C + 34, { az: 58, el: 14, dist: 380, fov: 38, follow: 'ship' }],
  [s.C + 54, { az: 118, el: 18, dist: 340, fov: 38, follow: 'ship' }],
  [s.F - 1, { az: 20, el: 8, dist: 260, fov: 34, follow: 'ship' }],
  [s.F + 4.5, { az: 38, el: 2, dist: 640, look: 175, fov: 38, tx: SITE.pad, tz: SITE.z, cut: true }],
  [s.T - 2, { az: 36, el: 2, dist: 330, look: 50, fov: 32, tx: SITE.pad, tz: SITE.z }],
  [s.T + 5, { az: 28, el: 3, dist: 240, look: 28, fov: 32, tx: SITE.pad, tz: SITE.z }],
  [end, { az: 14, el: 5, dist: 200, look: 26, fov: 32, tx: SITE.pad, tz: SITE.z }],
];
