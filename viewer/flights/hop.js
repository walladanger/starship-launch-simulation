/* The flights of the prototypes that flew alone: up from a stand, across, and
 * down on a pad next to it. Pure functions of show time, no three.js.
 *
 * Real: peak height, time in the air and how it ended (sources on each ship's
 * page), and SN8's engine cut-offs at 1:40, 3:13 and 4:40. Worked out here: the
 * other ships' cut-offs, scaled from SN8's; the speed in between; and from the
 * motion, the weight and the air, the thrust and the propellant used.
 */
import { clamp, lerp, smooth, ramp, curve, series } from './curve.js';

const D2R = Math.PI / 180;
const G = 9.81;
const DT = 0.1;
const RAPTOR = (y) => 2.45e6 - 0.2e6 * Math.exp(-Math.max(y, 0) / 7400); // N, more as the air thins
const EXHAUST = 330 * G; // m/s

/** The hop site, on the flat ground south-east of the launch mount: x of the
 *  stand and the landing pad, their shared z, and the height of the concrete. */
export const SITE = { stand: 25, pad: 115, z: 100, top: 1.4, radius: 17, table: 6.4 };

/* peak: metres above the start. time: seconds to touchdown. down: m/s at touchdown. */
const HOPS = {
  starhopper: { peak: 150, time: 57 },
  sn5: { peak: 150, time: 51, crooked: 5 },
  sn6: { peak: 150, time: 52, crooked: 5 },
  sn8: { peak: 12500, time: 402, cuts: [100, 193, 280], flip: 10, real: { name: 'As it happened: too fast', down: 28, weak: true, burst: 0 } },
  sn9: { peak: 10000, time: 386, cuts: [96, 192, 268], flip: 10.5, real: { name: 'As it happened: one engine out', down: 36, over: -38, one: true, burst: 0 } },
  sn10: { peak: 10000, time: 380, cuts: [95, 191, 264], flip: 13, real: { name: 'As it happened: exploded later', down: 10, tilt: -3.5, burst: 480 } },
  sn11: { peak: 10000, time: 361, lost: 349, cuts: [90, 188, 251], flip: 14, real: { name: 'As it happened: lost in the air', burst: -12 } },
  sn15: { peak: 10000, time: 359, cuts: [89, 187, 249], flip: 14 },
};
export const hasHop = (id) => Object.hasOwn(HOPS, id);

const SAFE = { id: 'safe', name: 'A good landing' };
export function endingsOf(id) {
  const h = HOPS[id];
  return h.real ? [{ id: 'real', name: h.real.name }, SAFE] : [{ id: 'real', name: 'As it happened' }];
}

const air = (y) => 1.225 * Math.exp(-Math.max(y, 0) / 7600);

/** Speeds shaped like `shape` ([0..1, any scale]) that cover `distance` in `time`. */
function covering(shape, time, distance) {
  const n = Math.round(time / DT);
  const v = Array.from({ length: n + 1 }, (_, i) => curve(shape, i / n));
  const sum = v.reduce((s, x, i) => s + (i ? (x + v[i - 1]) / 2 : 0), 0) * DT;
  return v.map((x) => (x * distance) / sum);
}
/** Without a jerk at either end. */
const glide = (u) => u * u * u * (u * (6 * u - 15) + 10);

/** Heights and speeds of the whole flight, every DT seconds, from the ground up. */
function profile(h, end, start, rest) {
  const speeds = [];
  if (!h.cuts) {
    const up = h.time * 0.5;
    speeds.push(...covering([[0, 0], [0.22, 1], [0.7, 0.95], [1, 0]], up, h.peak));
    speeds.push(...covering([[0, 0], [0.25, 1], [0.7, 0.9], [0.92, 0.2], [1, 0.1]], h.time - up, -(h.peak + start - rest)).slice(1));
  } else {
    const top = h.cuts[2];
    const turn = h.time - h.flip;
    const down = end.down ?? 1.5;
    speeds.push(...covering([[0, 0], [0.12, 0.7], [0.33, 1], [0.6, 0.72], [0.85, 0.36], [1, 0]], top, h.peak));
    // falling flat against the air; `hold` is chosen so that it is as low as the
    // flip needs when the flip begins
    const n = Math.round((turn - top) / DT);
    const fall = (hold) => {
      const v = [];
      let y = h.peak + start;
      let s = 0;
      for (let i = 0; i < n; i++) {
        s += (-G + hold * air(y) * s * s) * DT;
        y += s * DT;
        v.push(s);
      }
      return { v, y, s };
    };
    let [lo, hi] = [1e-5, 1e-2];
    for (let i = 0; i < 50; i++) {
      const mid = Math.sqrt(lo * hi);
      const f = fall(mid);
      if (f.y < rest + ((-f.s + down) / 2) * h.flip) lo = mid;
      else hi = mid;
    }
    const f = fall(hi);
    speeds.push(...f.v);
    const m = Math.round(h.flip / DT);
    for (let i = 1; i <= m; i++) speeds.push(lerp(f.s, -down, smooth(i / m)));
  }
  const y = [start];
  for (let i = 1; i < speeds.length; i++) y.push(y[i - 1] + ((speeds[i] + speeds[i - 1]) / 2) * DT);
  // rounding: spread the last centimetres over the way down
  const from = Math.round((h.cuts ? h.cuts[2] : h.time * 0.5) / DT);
  const miss = rest - y[y.length - 1];
  for (let i = from; i < y.length; i++) y[i] += (miss * (i - from)) / (y.length - 1 - from);
  return { y, v: speeds };
}

/** ship: id and body from ships/catalogue.js. foot: how far its legs reach below
 *  the hull. Returns the plan flight.js runs on: { start, end, clockAt(t),
 *  shipAt(t), events, film, burst, ... }. */
export function hopPlan({ id, body }, ending, foot = 0) {
  const h = HOPS[id];
  const tall = !!h.cuts;
  const real = ending === 'real' && h.real ? h.real : {};
  const { height, dry, prop, engines } = body.ship;
  const count = engines[0][0];
  const half = 0.44 * height; // its middle, about which it turns
  const start = foot ? SITE.table : SITE.top;
  const rest = SITE.top + foot;
  const P = profile(h, real, start, rest);
  const T = h.time;
  const turn = tall ? T - h.flip : null;
  const burstClock = real.burst === undefined ? Infinity : T + real.burst;

  // across: its middle, metres down range
  const far = tall ? h.peak * 0.035 : 0;
  const across = (c) => {
    if (!tall) return lerp(SITE.stand, SITE.pad, glide(clamp((c - 0.2 * T) / (0.62 * T))));
    const out = SITE.stand + far * glide(clamp((c - 12) / (h.cuts[2] - 12)));
    return out + (SITE.pad - SITE.stand - far) * glide(clamp((c - h.cuts[2] - 8) / (T - 2 - h.cuts[2] - 8)));
  };
  const speedUp = (f, c) => (f(c + 0.3) - 2 * f(c) + f(c - 0.3)) / 0.09;
  const rise = (c) => series(P.v, c / DT);
  const height0 = (c) => (c <= 0 ? start : c >= T ? rest : series(P.y, c / DT));

  /** Nose angle: leans to push itself across, or lies flat and flips upright. */
  const lean = (c) => (c <= 0 || c >= T ? 0 : (Math.atan(speedUp(across, c) / (G + (rise(c + 0.2) - rise(c - 0.2)) / 0.4)) / D2R));
  const crooked = (c) => (h.crooked ? h.crooked * ramp(1.5, 7, c) * (1 - ramp(T - 7, T - 1, c)) : 0);
  const pitchAt = (c) => {
    if (!tall) return lean(c) + crooked(c);
    const top = h.cuts[2];
    if (c < top) return lean(c) * (1 - ramp(top - 6, top, c));
    if (c < turn) return 90 * ramp(top, top + 11, c) + (1.6 * Math.sin(c * 0.9) + 0.8 * Math.sin(c * 2.3)) * ramp(top + 11, top + 16, c) * (1 - ramp(turn - 4, turn, c));
    const u = c - turn;
    const stop = Math.min(h.flip * 0.62, 7.5);
    if (real.over) return lerp(90, real.over, ramp(0, h.flip, u));
    // a little past upright and back
    return 90 * (1 - ramp(0.3, stop, u)) - 7 * Math.sin(Math.PI * clamp((u - stop * 0.8) / (h.flip - stop * 0.8 - 0.6))) + (real.tilt || 0) * ramp(h.flip - 0.6, h.flip + 1.5, u);
  };

  /** Engines burning. */
  const burning = (c) => {
    if (c < -2.2 || c >= T || c >= burstClock) return 0;
    if (!tall) return 1;
    const [a, b, d] = h.cuts;
    if (c < d) return c < a ? 3 : c < b ? 2 : 1;
    if (c < turn - 0.4) return 0;
    if (real.one) return 1;
    const left = T - c;
    return c < turn + 0.5 ? 1 : left > h.flip * 0.42 ? (id === 'sn8' ? 2 : 3) : left > h.flip * 0.12 ? 2 : 1;
  };

  // thrust from the motion: weight, speeding up, and the air; propellant follows
  const throttles = [];
  const tanks = [];
  let mass = dry + prop;
  for (let i = 0; i * DT <= T; i++) {
    const c = i * DT;
    const n = burning(c);
    const v = P.v[i];
    const up = (P.v[Math.min(i + 1, P.v.length - 1)] - P.v[Math.max(i - 1, 0)]) / (2 * DT);
    const flat = Math.abs(Math.sin(pitchAt(c) * D2R));
    const drag = 0.5 * air(P.y[i]) * v * Math.abs(v) * lerp(35, 1.1 * height * body.dia, flat);
    let thr = n ? clamp((mass * (G + up) + drag) / Math.max(Math.cos(pitchAt(c) * D2R), 0.5) / (n * RAPTOR(P.y[i])), 0.4, 1) : 0;
    if (real.weak && c > T - 6) thr = Math.min(thr, lerp(0.8, 0.22, clamp((c - T + 6) / 4)));
    throttles.push(thr);
    tanks.push(clamp((mass - dry) / prop));
    mass = Math.max(mass - (n * thr * RAPTOR(P.y[i]) * DT) / EXHAUST, dry);
  }

  // SN10 stood for eight minutes; the show runs through them
  const roll = h.crooked ? Math.PI / 2 - engines[0][2] : tall ? Math.PI / 2 : 0;
  const waits = real.burst > 60;
  const warp = [[T + 7, T + 7], [T + 17, burstClock - 4]];
  const lateBurst = waits ? T + 21 : burstClock;
  const clockAt = (t) => (!waits || t <= T + 7 ? t : t >= T + 17 ? burstClock - 4 + t - T - 17 : curve([[T, T], ...warp, [T + 30, burstClock + 9]], t));
  const end = Number.isFinite(burstClock) ? lateBurst + 11 : T + 14;

  const pitchOf = (t) => pitchAt(clockAt(t));
  function shipAt(t) {
    const c = clockAt(t);
    const n = burning(c);
    const i = clamp(c, 0, T) / DT;
    const thr = !n ? 0 : c < 0 ? 0.55 * ramp(-2.2, -0.3, c) : series(throttles, i) * (c > T - 0.5 ? (T - c) / 0.5 : 1);
    const pitch = pitchAt(c);
    // on the ground it stands on its base; in the air it turns about its middle
    const grounded = ramp(T - 0.8, T, c);
    const mid = height0(c) + half;
    const x = across(c);
    const s = Math.sin(pitch * D2R);
    const base = mid - half * lerp(Math.cos(pitch * D2R), 1, grounded);
    const lost = c >= burstClock;
    const vx = c > 0 && c < T ? (across(c + 0.05) - across(c - 0.05)) / 0.1 : 0;
    return {
      east: x - half * s, down: x - half * s, alt: base, z: SITE.z, pitch, lean: 0, roll,
      kmh: c <= 0 || c >= T || lost ? 0 : 3.6 * Math.hypot(rise(c), vx), rise: c > 0 && c < T ? rise(c) : 0,
      thr: lost ? 0 : thr, engines: thr > 0.02 ? n : 0, lit: [n / count], tank: series(tanks, i), trim: Math.tan(crooked(c) * D2R),
      heat: 0, hover: 0, mt: c, flat: tall ? ramp(h.cuts[2] + 2, h.cuts[2] + 10, c) * (1 - ramp(T - h.flip * 0.5, T, c)) : 0,
      green: real.weak ? ramp(T - 5, T - 2, c) : 0, lost, landed: c >= T && !lost, done: c >= T,
    };
  }

  const E = (time, label, stage) => ({ time, label, stage, shipStage: stage, vehicle: 'ship' });
  const crash = Number.isFinite(burstClock);
  const events = [
    E(-60, 'TANKS FULL', 'TERMINAL COUNT'), E(-10, 'GO FOR LAUNCH', 'GO FOR LAUNCH'), E(-2, 'IGNITION', 'ENGINE IGNITION'), E(0, 'LIFTOFF', 'ASCENT'),
    ...(tall ? [
      E(h.cuts[0], 'FIRST ENGINE OFF', 'ASCENT ON TWO ENGINES'), E(h.cuts[1], 'SECOND ENGINE OFF', 'ASCENT ON ONE ENGINE'),
      E(h.cuts[2], 'HIGHEST POINT', 'TIPPING OVER'), E(h.cuts[2] + 12, 'BELLY FLOP', 'FALLING ON ITS BELLY'), E(turn, 'FLIP', 'LANDING FLIP AND BURN'),
    ] : [E(T * 0.5, 'HIGHEST POINT', 'COMING DOWN')]),
    ...(id === 'sn11' && crash ? [E(burstClock, 'CONTACT LOST', 'SHIP LOST')]
      : crash && !waits ? [E(T, 'IMPACT', 'SHIP LOST')]
        : [E(T, 'TOUCHDOWN', waits ? 'ON THE PAD, ON FIRE' : 'ON THE PAD'), ...(waits ? [E(burstClock, 'EXPLOSION', 'SHIP LOST')] : [])]),
  ];
  const top = tall ? h.cuts[2] : T * 0.5;
  return {
    id, ending, start: -12, end, touchdown: T, top, turn, clockAt, shipAt, pitchOf, events, site: SITE, tall,
    takeOverAt: [[-12, h.lost ? h.lost - 6 : T - 6]],
    missions: [
      { id: 'hop', name: tall ? 'Fly the high flight' : 'Fly the hop', t: -12, goal: tall ? `Climb to ${h.peak / 1000} km, fall on your belly, then flip and land on the pad.` : 'Go up 150 metres, across, and down on the other pad.' },
      ...(tall ? [{ id: 'flip', name: 'Flip and land', t: turn - 14, goal: 'You are falling on your belly. Flip upright and set it down on the pad.' }] : []),
    ],
    pilot: { hop: { peak: start + h.peak, up: tall ? 95 : 11, tall }, goalAt: () => 'land', upAt: top, pads: foot ? [[SITE.pad, SITE.z]] : [[SITE.pad, SITE.z], [SITE.stand, SITE.z]], ground: foot, dress: () => ({ roll }) }, burst: crash ? { t: lateBurst, size: 0.55 } : null,
    // when dust is blown up: at the start, and as the flame gets near the pad
    dust: { from: [SITE.stand, SITE.z], to: [SITE.pad, SITE.z], lands: crash && real.burst < 0 ? Infinity : T - (tall ? 3.2 : 7), size: count > 1 ? 0.62 : 0.42 },
    note: { starhopper: 'STARHOPPER 150 M HOP' }[id] || (tall ? 'HIGH-ALTITUDE TEST FLIGHT' : '150 M HOP'),
    rest, base: start, film: tall ? tallFilm(h, T, turn, lateBurst, crash, end) : lowFilm(T, end),
  };
}

/* ------------------------------------------------------------ film cameras
 * Same keys as in anim.js. */
const MIDDLE = (SITE.stand + SITE.pad) / 2;
const lowFilm = (T, end) => [
  [-12, { az: 24, el: 3.5, dist: 125, look: 6, fov: 34, tx: SITE.stand + 6, tz: SITE.z }],
  [-3, { az: 34, el: 3, dist: 100, look: 7, fov: 34, tx: SITE.stand + 4, tz: SITE.z }],
  [3, { az: 36, el: 2.5, dist: 108, look: 14, fov: 38, tx: SITE.stand + 4, tz: SITE.z }],
  [T * 0.3, { az: 30, el: -4, dist: 190, fov: 34, follow: 'ship' }],
  [T * 0.5, { az: 8, el: 3, dist: 175, fov: 34, follow: 'ship' }],
  [T * 0.62, { az: -12, el: 12, dist: 190, fov: 34, follow: 'ship' }],
  [T * 0.62 + 0.1, { az: 40, el: 1.6, dist: 330, look: 62, fov: 34, tx: MIDDLE + 12, tz: SITE.z, cut: true }],
  [T - 5, { az: 34, el: 2.5, dist: 200, look: 20, fov: 34, tx: SITE.pad - 8, tz: SITE.z }],
  [end, { az: 22, el: 4, dist: 120, look: 7, fov: 34, tx: SITE.pad - 4, tz: SITE.z }],
];
const tallFilm = (h, T, turn, bang, crash, end) => {
  const [a, b, c] = h.cuts;
  const hit = [
    [turn - 0.1, { az: 64, el: 9, dist: 230, fov: 34, follow: 'ship', cut: true }],
    [turn + 3, { az: 40, el: 2, dist: 700, look: 190, fov: 38, tx: SITE.pad, tz: SITE.z, cut: true }],
    [T - 2, { az: 36, el: 1.6, dist: 420, look: 62, fov: 30, tx: SITE.pad, tz: SITE.z }],
  ];
  return [
    [-12, { az: 26, el: 3, dist: 215, look: 24, fov: 34, tx: SITE.stand + 10, tz: SITE.z }],
    [-3, { az: 36, el: 2, dist: 170, look: 24, fov: 34, tx: SITE.stand + 6, tz: SITE.z }],
    [4, { az: 38, el: 2, dist: 185, look: 34, fov: 38, tx: SITE.stand + 6, tz: SITE.z }],
    [16, { az: 30, el: -6, dist: 260, fov: 36, follow: 'ship' }],
    [a - 6, { az: -20, el: 10, dist: 210, fov: 34, follow: 'ship' }],
    // close to the engines as they shut down one by one
    [a - 5, { az: 28, el: -30, dist: 40, fov: 46, follow: 'ship', at: 0.08, cut: true }],
    [a + 9, { az: 48, el: -24, dist: 46, fov: 46, follow: 'ship', at: 0.08 }],
    [a + 9.1, { az: 150, el: 8, dist: 210, fov: 34, follow: 'ship', cut: true }],
    [b, { az: 90, el: 14, dist: 230, fov: 34, follow: 'ship' }],
    [c - 12, { az: 24, el: 6, dist: 190, fov: 34, follow: 'ship' }],
    [c + 12, { az: 14, el: 4, dist: 170, fov: 34, follow: 'ship' }],
    [c + 13, { az: 40, el: 26, dist: 200, fov: 34, follow: 'ship', cut: true }],
    [(c + turn) / 2, { az: -30, el: 12, dist: 175, fov: 34, follow: 'ship' }],
    [turn - 0.2, { az: 10, el: 5, dist: 210, fov: 34, follow: 'ship' }],
    ...hit,
    [T + 4, { az: 30, el: 2.6, dist: crash && bang < T + 5 ? 420 : 210, look: crash && bang < T + 5 ? 45 : 22, fov: 32, tx: SITE.pad, tz: SITE.z }],
    [end, { az: 20, el: 4, dist: crash ? 430 : 190, look: crash ? 45 : 22, fov: 32, tx: SITE.pad, tz: SITE.z }],
  ];
};
