/* The flights of Tomorrow's Rockets (ships/tomorrow.js). They climb, fall and
 * land by the same sums as every ship here (orbit.js) and differ in what they do
 * on the way.
 *
 * Besides what every ship has, a state may carry
 *   flame  how much of the thrust is an ordinary flame (default: all of it)
 *   fx     what the ship's own effect is doing: read by fx/exotics/ and by the
 *          model's pose(), which both get the whole state
 *   say    a line for the screen
 * Pure functions of show time, no three.js. */
import { SITE } from './hop.js';
import { orbitFlight, timeLapse, air } from './orbit.js';
import { lerp, ramp } from './curve.js';

const thin = (alt) => 1 - Math.min(air(alt) / 1.225, 1) ** 0.35; // 0 at the ground, 1 in space
const mix = (a, b, u) => a.map((v, i) => lerp(v, b[i], u));
const LEGS = (c, F) => 1 - ramp(4, 9, c) + ramp(F - 6, F - 1, c);
const E = (time, label, stage) => ({ time, label, stage, shipStage: stage, vehicle: 'ship' });
const pads = [[SITE.pad, SITE.z], [SITE.stand, SITE.z]];

export const BURST = 24; // metres below the plate where a bead goes off
/** Thunderhead's pulses, one a second of show time. u: seconds since the last
 *  one, n: its number, up: metres the plate has jumped, flash: 1 as it goes off. */
export function kick(t, power = 1) {
  const n = Math.floor(t);
  const u = t - n;
  const jump = u < 0.16 ? Math.sin((Math.PI / 2) * (u / 0.16)) : Math.cos((Math.PI / 2) * Math.min((u - 0.16) / 0.74, 1)) ** 1.5;
  return { n, u, up: 7 * Math.min(power, 1) ** 0.7 * jump, flash: power > 0.02 ? power * Math.exp(-u / 0.07) : 0 };
}

/** Real time where it matters, a time-lapse where it is quiet. `space`: seconds
 *  of show that the engine burns up there. */
function lapseOf({ A, B, E: off, C, F, T }, flip, space) {
  const rows = [[-12, -12], [40, 40], [50, 50], [78, A - 9], [88, A + 2], [102, A + 16], [110, B - 4], [117, B + 3]];
  let t = 117;
  const then = (dt, c) => rows.push([(t += dt), c]);
  then(space, off - 4);
  then(7, off + 3);
  then(13, C - 75);
  then(10, C - 62);
  then(8, C + 30);
  then(44, F - 62);
  then(8, F - 12);
  then(3, F - 9);
  then(9 + flip + 16, T + 16);
  return rows;
}

/* The film every one of them has: lift-off from the ground, along for the climb,
 * close to the engine, orbit, the fall and the landing. big: size against the 62 m
 * of Heliotrope; close: the engine shot; space: shots in orbit; wide: how far back
 * for the fall. */
function filmOf(s, end, { big, tall, close, space, wide = 340, low = 2.5, tail }) {
  const d = (x) => x * big;
  const [sx, px, z] = [SITE.stand, SITE.pad, SITE.z];
  return [
    [-12, { az: 28, el: 3, dist: d(230), look: 0.42 * tall, fov: 34, tx: sx + 10, tz: z }],
    [-3, { az: 38, el: low, dist: d(185), look: 0.45 * tall, fov: 34, tx: sx + 6, tz: z }],
    [5, { az: 40, el: low, dist: d(215), look: 0.72 * tall, fov: 38, tx: sx + 6, tz: z }],
    [15, { az: 30, el: -8, dist: d(300), fov: 36, follow: 'ship' }],
    [40, { az: -24, el: 6, dist: d(250), fov: 34, follow: 'ship' }],
    ...close(41),
    [54.1, { az: 150, el: 14, dist: d(300), fov: 34, follow: 'ship', cut: true }],
    [s.A + 2, { az: 195, el: 20, dist: d(210), fov: 34, follow: 'ship' }],
    ...space,
    [s.C - 1, { az: 20, el: 14, dist: d(190), fov: 38, follow: 'ship' }],
    [s.C + 12, { az: 18, el: 10, dist: wide * 1.1, fov: 38, follow: 'ship' }],
    [s.C + 30, { az: 58, el: 14, dist: wide, fov: 38, follow: 'ship' }],
    [s.C + 50, { az: 108, el: 16, dist: wide * 0.9, fov: 38, follow: 'ship' }],
    [s.F - 1, { az: 20, el: 8, dist: d(270), fov: 34, follow: 'ship' }],
    // a ship that comes down tail first brakes from much higher up
    ...(tail ? [[s.F + 0.5 * (s.T - s.F), { az: 30, el: -7, dist: d(230), fov: 36, follow: 'ship' }], [s.T - 5.2, { az: 38, el: 2, dist: d(460), look: 1.5 * tall, fov: 36, tx: px, tz: z, cut: true }]]
      : [[s.F + 0.38 * (s.T - s.F), { az: 38, el: 2, dist: d(640), look: 2.8 * tall, fov: 38, tx: px, tz: z, cut: true }]]),
    [s.T - 2, { az: 36, el: 2, dist: d(330), look: 0.8 * tall, fov: 32, tx: px, tz: z }],
    [s.T + 5, { az: 28, el: 3, dist: d(240), look: 0.45 * tall, fov: 32, tx: px, tz: z }],
    [end, { az: 14, el: 5, dist: d(200), look: 0.42 * tall, fov: 32, tx: px, tz: z }],
  ];
}

/** One of them. o: { fly: for orbitFlight, space, looks(k), names, film }.
 *  looks gets { c, t, alt, v, thr, heat, legs, f } and, by hand, { hand, topped }. */
function orbiter({ id, body }, foot, o) {
  const { height, dry, prop, jet } = body.ship;
  const { thr = 0.1, seconds = 40 } = o.fly.burn || {};
  const fly = orbitFlight({
    height, radius: body.dia / 2, dry, prop, foot, jet, longest: 1500, ...o.fly,
    burn: { after: 170, flow: (thr * jet.thrust) / jet.ve, seconds, thr, ...o.fly.burn },
  });
  const { A, B, E: off, C, F, T, cut, rest, base, half } = fly;
  const { end, clockAt, showAt } = timeLapse(lapseOf(fly, T - F, o.space || 20));
  const s = Object.fromEntries(Object.entries({ A, B, E: off, cut, C, F, T }).map(([k, c]) => [k, showAt(c)]));
  const { tail } = o.fly;
  const engines = body.ship.engines.reduce((n, r) => n + r[0], 0);
  const dressed = (k) => ({ roll: Math.PI / 2, legsDown: k.legs, ...o.looks({ ...k, f: fly }) });
  function shipAt(t) {
    const c = clockAt(t);
    const { ship, q } = fly.stateAt(c);
    const more = dressed({ c, t, q, alt: ship.alt, v: ship.kmh / 3.6, thr: ship.thr, heat: ship.heat, legs: LEGS(c, F), ground: c <= 0 || c >= T });
    // tail first, the fire stands under the base instead of round the belly
    return { ...ship, engines: ship.engines && engines, heat: tail ? 0 : ship.heat, ...more, fx: { ...more.fx, bow: tail ? ship.heat : 0 } };
  }
  return {
    id, ending: 'real', start: -12, end, touchdown: T, top: s.A, turn: s.F, clockAt, shipAt, pitchOf: (t) => fly.pitchAt(clockAt(t)), site: SITE, tall: true, rest, base, fly, shows: s,
    events: [
      E(-60, 'READY', 'TERMINAL COUNT'), E(-10, 'GO FOR LAUNCH', 'GO FOR LAUNCH'), E(0, 'LIFTOFF', o.names.climb), E(A, 'ORBIT', o.names.orbit),
      E(B, o.names.burn[0], o.names.burn[1]), E(off, 'ENGINE OFF', 'COASTING HOME'), E(C, 'RE-ENTRY', o.names.entry),
      E(F, tail ? 'LANDING BURN' : 'FLIP', tail ? 'LANDING BURN' : 'LANDING FLIP AND BURN'), E(T, 'TOUCHDOWN', 'ON THE PAD'),
    ],
    note: 'TOMORROW’S ROCKETS · INVENTED', fuel: o.names.fuel, burst: null, peakQ: fly.peakQ,
    dust: { from: [SITE.stand, SITE.z], to: [SITE.pad, SITE.z], lands: s.T - 3.4, size: o.dust ?? 0.95 },
    takeOverAt: [[-12, 40], [s.F - 8.5, s.T - 6]],
    missions: [
      { id: 'orbit', aim: 'orbit', name: 'Fly to orbit', t: -12, goal: o.names.up },
      { id: 'flip', aim: 'land', name: tail ? 'Land on the tail' : 'Flip and land', t: s.F - 8, goal: o.names.down },
    ],
    pilot: {
      hop: null, upAt: 0, goalAt: (c) => (c < A ? 'orbit' : 'land'), pads, ground: foot, ref: fly.ref, upright: !!tail,
      dress: (v, t1) => {
        const w = Math.hypot(v.vx, v.vy, v.vz);
        const legs = v.y < 1500 && (v.t > 60 || v.vy < 0) ? 1 : 1 - ramp(20, 300, v.y - half - rest);
        return dressed({ c: v.t, t: v.t, q: v.q, alt: v.y, v: w, thr: t1, heat: 0, legs, hand: true, topped: v.topped, ground: !!v.held || !!(v.end && v.end.kind !== 'orbit') });
      },
    },
    film: filmOf(s, end, { tall: height, tail, ...o.film(s) }),
  };
}

const spaceShots = (s, list) => list.map(([t, c], i) => [t, { follow: 'ship', fov: 38, ...c, cut: i === 0 || !!c.cut }]);

const PLANS = {
  emberlance: (ship, foot) => orbiter(ship, foot, {
    fly: { tail: 1.2 * Math.PI * 49, flip: 18, drop: 120e3, burn: { seconds: 45, thr: 0.1 } },
    names: {
      climb: 'ASCENT ON ONE STAGE', orbit: 'IN ORBIT, NOSE OPENING', burn: ['BRAKING', 'BRAKING ON METAL HYDROGEN'], entry: 'TAIL FIRST ON THE PLUG', fuel: 'METAL HYDROGEN',
      up: 'One stage, one ring of fire. Lean over slowly and get the lowest point of your path above 100 km.', down: 'You are falling tail first. Light the ring, slow down and set it on the pad.',
    },
    looks: ({ c, alt, thr, heat, hand, topped, f }) => {
      const open = hand ? 0 : ramp(f.A + 4, f.A + 16, c) * (1 - ramp(f.B - 34, f.B - 16, c));
      const out = hand ? (topped ? 999 : 0) : c < f.A + 20 ? 0 : 0.9 * (c - f.A - 20) ** 1.15;
      return { tint: { rgb: mix([1, 0.36, 0.30], [1, 0.11, 0.22], thin(alt)), share: 0.9 }, fx: { open, out, plug: Math.max(Math.min(thr * 1.4, 1), heat), spark: thr } };
    },
    film: (s) => ({
      big: 0.82,
      close: (t) => [
        [t, { az: 30, el: -24, dist: 44, fov: 48, follow: 'ship', at: 0.02, cut: true }],
        [t + 13, { az: 74, el: -14, dist: 60, fov: 46, follow: 'ship', at: 0.05 }],
      ],
      space: spaceShots(s, [
        [s.A + 2.1, { az: 128, el: 34, dist: 120, at: 0.8 }],
        [s.B - 7, { az: 78, el: 26, dist: 105, at: 0.95 }],
        [s.B - 1, { az: 60, el: 8, dist: 130 }],
        [(s.B + s.E) / 2, { az: 128, el: -4, dist: 120, at: 0.2 }],
        [s.cut - 0.1, { az: 180, el: 22, dist: 150 }],
        [s.cut, { az: 40, el: 18, dist: 140, cut: true }],
      ]),
      wide: 210,
    }),
  }),

  thunderhead: (ship, foot) => orbiter(ship, foot, {
    fly: { tail: 1.5 * Math.PI * 169, flip: 26, drop: 900e3, burn: { seconds: 30, thr: 0.25 } },
    names: {
      climb: 'ONE PULSE EVERY SECOND', orbit: 'IN ORBIT, CARGO AWAY', burn: ['QUARTER CHARGES', 'BRAKING ON QUARTER CHARGES'], entry: 'PLATE FIRST', fuel: 'PULSE UNITS',
      up: 'You ride on one blast a second. Lean over slowly and get the lowest point of your path above 100 km.', down: 'You are falling plate first. Start the pulses, slow down and set it on the pad.',
    },
    dust: 1.5,
    looks: ({ c, alt, thr, hand, topped, f }) => {
      const out = hand ? (topped ? 999 : 0) : c < f.A + 24 ? 0 : 0.35 * (c - f.A - 24) ** 1.4;
      return { flame: 0, tint: { rgb: [0.78, 0.62, 1], share: 1 }, fx: { pulse: thr, out, air: 1 - thin(alt) } };
    },
    film: (s) => ({
      big: 1.45,
      close: (t) => [
        [t, { az: 34, el: -6, dist: 150, fov: 44, follow: 'ship', at: 0.1, cut: true }],
        [t + 13, { az: 66, el: 4, dist: 185, fov: 42, follow: 'ship', at: 0.1 }],
      ],
      space: spaceShots(s, [
        [s.A + 2.1, { az: 128, el: 30, dist: 190, at: 0.6 }],
        [s.B - 6, { az: 150, el: 16, dist: 220 }],
        [s.B + 1, { az: 168, el: 10, dist: 300, at: 0.1 }],
        [(s.B + s.E) / 2, { az: 200, el: 6, dist: 290, at: 0 }],
        [s.cut - 0.1, { az: 222, el: 18, dist: 300 }],
        [s.cut, { az: 40, el: 18, dist: 240, cut: true }],
      ]),
      wide: 420, low: 2,
    }),
  }),

  lantern: (ship, foot) => orbiter(ship, foot, {
    fly: { flip: 13, burn: { seconds: 60, thr: 0.07 } },
    names: {
      climb: 'SEVEN REACTORS LIT', orbit: 'IN ORBIT, LAMPS LOW', burn: ['TWO LAMPS UP', 'BRAKING ON LIGHT'], entry: 'SHUTTERS CLOSED', fuel: 'HYDROGEN',
      up: 'Seven stars behind glass. Lean over slowly and get the lowest point of your path above 100 km.', down: 'You are falling on your belly. Flip upright and set it down on the pad.',
    },
    looks: ({ c, alt, thr, heat, hand, f }) => {
      const shut = hand ? 0 : ramp(f.C - 60, f.C - 40, c) * (1 - ramp(f.F - 16, f.F - 8, c));
      return { tint: { rgb: mix([0.72, 0.66, 1], [0.56, 0.36, 1], thin(alt)), share: 0.92 }, fx: { lamp: Math.max(0.10, Math.min(thr * 1.15 + (thr > 0.02 ? 0.25 : 0), 1)) * (1 - shut), shut, heat } };
    },
    film: (s) => ({
      big: 1.18,
      close: (t) => [
        [t, { az: 24, el: -4, dist: 74, fov: 44, follow: 'ship', at: 0.27, cut: true }],
        [t + 13, { az: 82, el: 8, dist: 92, fov: 42, follow: 'ship', at: 0.3 }],
      ],
      space: spaceShots(s, [
        [s.A + 2.1, { az: 120, el: 20, dist: 150 }],
        [s.B - 4, { az: 146, el: 8, dist: 100, at: 0.3 }],
        [(s.B + s.E) / 2, { az: 158, el: -6, dist: 120, at: 0.2 }],
        [s.cut - 0.1, { az: 186, el: 24, dist: 190 }],
        [s.cut, { az: 40, el: 18, dist: 170, cut: true }],
      ]),
      wide: 330,
    }),
  }),
};

export const hasPlan = (id) => Object.hasOwn(PLANS, id);
export const tomorrowPlan = (ship, foot) => PLANS[ship.id](ship, foot);
