/* The flights of Tomorrow's Rockets (ships/tomorrow.js). Six of them climb, fall
 * and land by the same sums as every ship here (orbit.js) and differ in what
 * they do on the way. The last three go where they like.
 *
 * Besides what every ship has, a state may carry
 *   flame  how much of the thrust is an ordinary flame (default: all of it)
 *   fx     what the ship's own effect is doing: read by fx/exotics.js and by the
 *          model's pose(), which both get the whole state
 *   twin   a second copy of the same ship: { east, alt, z, pitch, ... }
 *   say    a line for the screen
 * Pure functions of show time, no three.js. */
import { SITE } from './hop.js';
import { orbitFlight, timeLapse, air } from './orbit.js';
import { clamp, lerp, ramp, curve, squeeze } from './curve.js';

const thin = (alt) => 1 - Math.min(air(alt) / 1.225, 1) ** 0.35; // 0 at the ground, 1 in space
const mix = (a, b, u) => a.map((v, i) => lerp(v, b[i], u));
const LEGS = (c, F) => 1 - ramp(4, 9, c) + ramp(F - 6, F - 1, c);
const E = (time, label, stage) => ({ time, label, stage, shipStage: stage, vehicle: 'ship' });
const pads = [[SITE.pad, SITE.z], [SITE.stand, SITE.z]];

/** Thunderhead's pulses, one a second of show time. u: seconds since the last
 *  one, n: its number, up: metres the plate has jumped, flash: 1 as it goes off. */
export function kick(t, power = 1) {
  const n = Math.floor(t);
  const u = t - n;
  const jump = u < 0.16 ? Math.sin((Math.PI / 2) * (u / 0.16)) : Math.cos((Math.PI / 2) * Math.min((u - 0.16) / 0.74, 1)) ** 1.5;
  return { n, u, up: 7 * Math.min(power, 1) ** 0.7 * jump, flash: power > 0.02 ? power * Math.exp(-u / 0.07) : 0 };
}

/* ------------------------------------------------------- the six that could be */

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
function filmOf(s, end, { big, tall, close, space, wide = 340, low = 2.5 }) {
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
    [s.F + 0.38 * (s.T - s.F), { az: 38, el: 2, dist: d(640), look: 2.8 * tall, fov: 38, tx: px, tz: z, cut: true }],
    [s.T - 2, { az: 36, el: 2, dist: d(330), look: 0.8 * tall, fov: 32, tx: px, tz: z }],
    [s.T + 5, { az: 28, el: 3, dist: d(240), look: 0.45 * tall, fov: 32, tx: px, tz: z }],
    [end, { az: 14, el: 5, dist: d(200), look: 0.42 * tall, fov: 32, tx: px, tz: z }],
  ];
}

/** One of the six. o: { fly: for orbitFlight, space, looks(k), names, film }.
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
  const dressed = (k) => ({ roll: Math.PI / 2, legsDown: k.legs, ...o.looks({ ...k, f: fly }) });
  function shipAt(t) {
    const c = clockAt(t);
    const { ship, q } = fly.stateAt(c);
    const more = dressed({ c, t, q, alt: ship.alt, v: ship.kmh / 3.6, thr: ship.thr, heat: ship.heat, legs: LEGS(c, F), breathing: fly.breathing(c), ground: c <= 0 || c >= T });
    // tail first, the fire stands under the base instead of round the belly
    return { ...ship, heat: tail ? 0 : ship.heat, ...more, fx: { ...more.fx, bow: tail ? ship.heat : 0 } };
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
        return dressed({ c: v.t, t: v.t, q: v.q, alt: v.y, v: w, thr: t1, heat: 0, legs, hand: true, topped: v.topped, breathing: !!jet.air && v.y < jet.ceiling + 3000 && w < jet.switchAt, ground: !!v.held || !!(v.end && v.end.kind !== 'orbit') });
      },
    },
    film: filmOf(s, end, { tall: height, ...o.film(s) }),
  };
}

const spaceShots = (s, list) => list.map(([t, c], i) => [t, { follow: 'ship', fov: 38, ...c, cut: i === 0 || !!c.cut }]);

const SIX = {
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
        [s.B - 6, { az: 84, el: 22, dist: 230 }],
        [s.B + 1, { az: 58, el: 10, dist: 320, at: 0.1 }],
        [(s.B + s.E) / 2, { az: 110, el: 4, dist: 300, at: 0 }],
        [s.cut - 0.1, { az: 176, el: 20, dist: 300 }],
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
        [s.B - 4, { az: 84, el: 8, dist: 90, at: 0.3 }],
        [(s.B + s.E) / 2, { az: 128, el: -8, dist: 120, at: 0.2 }],
        [s.cut - 0.1, { az: 186, el: 24, dist: 190 }],
        [s.cut, { az: 40, el: 18, dist: 170, cut: true }],
      ]),
      wide: 330,
    }),
  }),

  stormpetrel: (ship, foot) => orbiter(ship, foot, {
    fly: {
      flip: 12, belly: 620, wing: ship.body.ship.wing, cd: 0.35, turn: 4, burn: { seconds: 40, thr: 0.03 },
      steer: ({ t, up, breathing }) => (breathing ? (t < 6 ? 0 : 90 - up) : Math.max(90 - up, 45)),
    },
    names: {
      climb: 'BREATHING AIR', orbit: 'IN ORBIT', burn: ['BRAKING', 'BRAKING BURN'], entry: 'ON ITS WINGS', fuel: 'SLUSH HYDROGEN',
      up: 'Stay low while it breathes: it goes six times as far on free oxygen. At Mach 5.5 pull up and go.', down: 'You are falling on your wings. Flip upright and set it down on the pad.',
    },
    looks: ({ alt, v, thr, heat, breathing }) => {
      const mach = v / lerp(340, 296, clamp(alt / 11000));
      const wet = Math.min(air(alt) / 1.225, 1);
      return {
        tint: { rgb: breathing ? [0.62, 0.72, 1] : mix([0.9, 0.86, 1], [0.66, 0.8, 1], thin(alt)), share: 0.75 },
        fx: { mach, vapour: thr > 0.1 ? Math.exp(-(((mach - 1.06) / 0.20) ** 2)) * wet ** 0.4 : 0, breath: breathing ? 1 : 0, edge: Math.max(heat, 0.55 * clamp((mach - 3) / 3) * wet ** 0.25) },
      };
    },
    film: (s) => ({
      big: 0.98,
      close: (t) => [
        [t, { az: 140, el: 16, dist: 92, fov: 46, follow: 'ship', at: 0.2, cut: true }],
        [t + 13, { az: 190, el: 8, dist: 120, fov: 44, follow: 'ship', at: 0.3 }],
      ],
      space: spaceShots(s, [
        [s.A + 2.1, { az: 120, el: 32, dist: 120 }],
        [s.B - 4, { az: 70, el: 24, dist: 110 }],
        [(s.B + s.E) / 2, { az: 20, el: 14, dist: 130 }],
        [s.cut - 0.1, { az: -40, el: 24, dist: 160 }],
        [s.cut, { az: 40, el: 24, dist: 150, cut: true }],
      ]),
      wide: 290,
    }),
  }),

  ariadne: (ship, foot) => orbiter(ship, foot, {
    fly: { tail: 1.3 * Math.PI * 100, flip: 14, burn: { seconds: 40, thr: 0.1, after: 300 } },
    names: {
      climb: 'RIDING THE BEAM', orbit: 'IN ORBIT, SAIL OPENING', burn: ['BEAM FROM ABOVE', 'BRAKING ON A SPACE MIRROR'], entry: 'MIRROR FIRST', fuel: 'WATER',
      up: 'The beam follows you. Lean over slowly and get the lowest point of your path above 100 km.', down: 'You are falling mirror first. Call the beam, slow down and set it on the pad.',
    },
    dust: 0.7,
    space: 16,
    looks: ({ c, alt, thr, hand, f }) => {
      const sail = hand ? 0 : ramp(f.A + 6, f.A + 74, c) * (1 - ramp(f.B - 62, f.B - 14, c));
      return { flame: 0, tint: { rgb: [0.55, 1, 0.72], share: 1 }, fx: { beam: Math.max(Math.min(thr * 1.3, 1), sail > 0.9 ? 0.5 : 0), ring: thr, sail, air: 1 - thin(alt) } };
    },
    film: (s) => ({
      big: 0.60,
      close: (t) => [
        [t, { az: 30, el: -20, dist: 46, fov: 48, follow: 'ship', at: 0, cut: true }],
        [t + 13, { az: 70, el: 6, dist: 66, fov: 46, follow: 'ship', at: 0.2 }],
      ],
      space: spaceShots(s, [
        [s.A + 2.1, { az: 128, el: 26, dist: 130, at: 0.8 }],
        [s.A + 10, { az: 104, el: 30, dist: 330, at: 2, fov: 40 }],
        [s.B - 5, { az: 62, el: 16, dist: 300, at: 2, fov: 40 }],
        [(s.B + s.E) / 2, { az: 110, el: 4, dist: 90 }],
        [s.cut - 0.1, { az: 176, el: 24, dist: 110 }],
        [s.cut, { az: 40, el: 18, dist: 100, cut: true }],
      ]),
      wide: 170, low: 3,
    }),
  }),

  vesper: (ship, foot) => orbiter(ship, foot, {
    fly: { flip: 13, burn: { seconds: 240, thr: 1, flow: 0.001 } },
    names: {
      climb: 'RISING ON STEAM', orbit: 'IN ORBIT, CURTAINS OPENING', burn: ['BEAM CORE', 'A THIRD OF LIGHT SPEED'], entry: 'BELLY FIRST', fuel: 'WATER',
      up: 'Steam near the ground, light above it. Lean over slowly and get the lowest point of your path above 100 km.', down: 'You are falling on your belly. Flip upright and set it down on the pad.',
    },
    space: 30,
    looks: ({ c, alt, thr, hand, f }) => {
      const curtain = hand ? 0 : ramp(f.A + 10, f.A + 60, c) * (1 - ramp(f.E + 60, f.E + 110, c));
      const hot = hand ? 0 : ramp(f.B, f.B + 20, c) * (1 - ramp(f.E, f.E + 60, c));
      const up = thin(alt);
      return {
        flame: thr * (1 - ramp(0.80, 0.99, up)), tint: { rgb: mix([1, 0.92, 0.80], [1, 0.72, 0.28], up), share: 0.9 },
        fx: { needle: thr * ramp(0.35, 0.95, up), curtain, hot: 0.35 + 0.65 * hot },
      };
    },
    film: (s) => ({
      big: 1.5,
      close: (t) => [
        [t, { az: 30, el: -18, dist: 84, fov: 46, follow: 'ship', at: 0.04, cut: true }],
        [t + 13, { az: 70, el: -4, dist: 130, fov: 44, follow: 'ship', at: 0.2 }],
      ],
      space: spaceShots(s, [
        [s.A + 2.1, { az: 124, el: 32, dist: 190 }],
        [s.B - 3, { az: 78, el: 26, dist: 170 }],
        [s.B + 9, { az: 52, el: 16, dist: 200, at: 0.3 }],
        [s.E - 6, { az: 136, el: 30, dist: 180, at: 0.3 }],
        [s.cut - 0.1, { az: 186, el: 24, dist: 210 }],
        [s.cut, { az: 40, el: 18, dist: 200, cut: true }],
      ]),
      wide: 400,
    }),
  }),
};

/* ------------------------------------------------ the three that could not be */

/** What they share. o: { start, end, clock, place(t): { alt, down, z, pitch },
 *  looks(t), events, film, missions, dress, tank(t) } */
function wonder({ id, body }, foot, o) {
  const rest = SITE.top + foot;
  const clockAt = o.clock || ((t) => t);
  function shipAt(t) {
    const p = { z: SITE.z, pitch: 0, ...o.place(t, rest) };
    const n = o.place(t + 0.05, rest);
    const jumped = Math.abs(n.alt - p.alt) > 2e4;
    const landed = t >= o.touch;
    const idle = t <= 0 || landed;
    const v = idle || jumped ? 0 : Math.hypot(n.alt - p.alt, n.down - p.down) / 0.05;
    return {
      roll: Math.PI / 2, ...p, east: squeeze(p.down), lean: 0, kmh: 3.6 * v, rise: 0, thr: 0, engines: 0, lit: [1], tank: 1, heat: 0, shock: 0, wind: [-1, 0, 0],
      hover: 0, mt: clockAt(t), flat: 0, lost: false, landed, done: landed, flame: 0, legsDown: 1, ...o.looks(t, p),
    };
  }
  const half = 0.44 * body.ship.height;
  // by hand: a climb at 3 g that leans over at a steady rate
  const { thrust } = body.ship.jet;
  const fly = orbitFlight({ height: body.ship.height, radius: body.dia / 2, dry: body.ship.dry, prop: body.ship.prop, foot, jet: body.ship.jet, longest: 1500, burn: { after: 170, seconds: 40, flow: 0, thr: 0 } });
  return {
    id, ending: 'real', start: o.start ?? -12, end: o.end, touchdown: clockAt(o.touch), top: o.top, turn: o.turn, clockAt, shipAt, pitchOf: (t) => shipAt(t).pitch, site: SITE, tall: true, rest, base: rest,
    events: o.events, note: 'TOMORROW’S ROCKETS · IMPOSSIBLE', fuel: 'FIELD CHARGE', burst: null, peakQ: 0, thrust,
    dust: { from: [SITE.stand, SITE.z], to: [SITE.pad, SITE.z], lands: o.touch - 3, size: 0.45 },
    takeOverAt: o.takeOverAt,
    missions: [
      { id: 'orbit', aim: 'orbit', name: 'Fly to orbit', t: -12, goal: o.up },
      { id: 'flip', aim: 'land', name: 'Bring it down', t: o.takeOverAt[1][0] + 0.5, goal: o.down },
    ],
    pilot: {
      hop: null, upAt: 0, goalAt: (c) => (c < 40 ? 'orbit' : 'land'), pads, ground: foot, ref: fly.ref, upright: true,
      dress: (v, t1) => ({ roll: Math.PI / 2, flame: 0, legsDown: v.y < 1500 ? 1 : 1 - ramp(20, 300, v.y - half - rest), ...o.dress(v, t1) }),
    },
    film: o.film,
  };
}

const FAR = 400000; // the height the scene is kept at while the ship is somewhere else
/** Angle turned by something whose speed is rate(t), from a table. */
function turning(rate, from, to) {
  const DT = 0.1;
  const sum = [0];
  for (let t = from; t < to; t += DT) sum.push(sum.at(-1) + rate(t) * DT);
  return (t) => { const i = clamp((t - from) / DT, 0, sum.length - 1.001); const k = Math.floor(i); return lerp(sum[k], sum[k + 1], i - k); };
}

const THREE_MORE = {
  halcyon(ship, foot) {
    // the jump out, Saturn, the jump back, and the landing
    const [OUT, THERE, BACK, HOME, TOUCH, END] = [76, 89, 114, 125, 162, 178];
    const up = [[0, 0], [2, 2.5], [8, 62], [20, 900], [34, 12000], [48, 90000], [62, FAR], [70, FAR + 2000]];
    // slow enough that somebody who takes over can still stop it
    const downward = [[HOME, 5400], [HOME + 9, 2700], [HOME + 17, 1350], [HOME + 25, 480], [TOUCH - 6, 105], [TOUCH - 2, 5], [TOUCH, 0]];
    const power = (t) => ramp(-10, -1, t) * (1 - ramp(TOUCH, TOUCH + 8, t));
    const warp = (t) => ramp(OUT, OUT + 2.5, t) * (1 - ramp(THERE - 0.6, THERE + 0.6, t)) + ramp(BACK, BACK + 2.5, t) * (1 - ramp(HOME - 0.6, HOME + 0.6, t));
    const bubble = (t) => ramp(62, 74, t) * (1 - ramp(HOME + 4, HOME + 14, t));
    const spin = turning((t) => 0.25 + 1.5 * power(t) + 4 * bubble(t) + 9 * warp(t), -12, END + 1);
    const look = (t, c = {}) => ({ spin: spin(t), power: power(t), bubble: bubble(t), warp: warp(t), saturn: t >= THERE && t < BACK + 2 ? 1 : 0, away: clamp((t - THERE) / (BACK - THERE)), ...c });
    return wonder(ship, foot, {
      end: END, touch: TOUCH, top: 62, turn: HOME + 2,
      place: (t, rest) => ({
        alt: rest + (t <= 0 ? 0 : t < HOME ? curve(up, t) : curve(downward, t)),
        down: t < HOME ? SITE.stand + 260000 * ramp(20, 80, t) : SITE.pad,
        pitch: t < HOME ? 90 * ramp(50, 68, t) : 90 * (1 - ramp(HOME + 1, HOME + 9, t)),
      }),
      looks: (t) => ({
        thr: power(t) * (t < 62 || t > HOME ? 0.9 : 0.25), engines: power(t) > 0.05 ? 1 : 0, tank: 1 - 0.3 * ramp(0, 60, t) - 0.3 * ramp(OUT, THERE, t) - 0.3 * ramp(BACK, HOME, t),
        legsDown: 1 - ramp(4, 12, t) + ramp(TOUCH - 14, TOUCH - 6, t), fx: look(t),
        say: t >= OUT + 1 && t < THERE ? '440 TIMES THE SPEED OF LIGHT' : t >= THERE && t < BACK ? 'SATURN · 1.4 BILLION KM FROM HOME' : t >= BACK && t < HOME ? 'GOING HOME' : null,
      }),
      events: [
        E(-60, 'READY', 'RINGS TURNING'), E(-10, 'GO FOR LAUNCH', 'GO FOR LAUNCH'), E(0, 'LIFTOFF', 'SILENT ASCENT'), E(62, 'BUBBLE', 'BUBBLE CLOSING'), E(OUT, 'JUMP', 'FOLDING SPACE'),
        E(THERE, 'SATURN', 'AT SATURN'), E(BACK, 'JUMP HOME', 'FOLDING SPACE'), E(HOME, 'ARRIVAL', 'SINKING TO THE PAD'), E(TOUCH, 'TOUCHDOWN', 'ON THE PAD'),
      ],
      takeOverAt: [[-12, 30], [TOUCH - 22, TOUCH - 6]],
      up: 'No flame, no noise. Lean over slowly and get the lowest point of your path above 100 km.', down: 'You are sinking towards the pad. Set it down gently.',
      dress: (v, thr) => ({ fx: { spin: v.t * 2.2, power: thr > 0.02 ? 0.4 + 0.6 * thr : 0.2, bubble: 0.35 * ramp(20000, 60000, v.y), warp: 0, saturn: 0, away: 0 } }),
      film: [
        [-12, { az: 26, el: 3, dist: 265, look: 38, fov: 34, tx: 35, tz: SITE.z }],
        [0, { az: 40, el: 3, dist: 230, look: 42, fov: 34, tx: 31, tz: SITE.z }],
        [10, { az: 48, el: -4, dist: 250, fov: 38, follow: 'ship' }],
        [26, { az: 10, el: -20, dist: 150, fov: 44, follow: 'ship' }],
        [40, { az: -30, el: 10, dist: 260, fov: 36, follow: 'ship' }],
        [40.1, { az: 140, el: 18, dist: 240, fov: 36, follow: 'ship', cut: true }],
        [62, { az: 200, el: 22, dist: 200, fov: 38, follow: 'ship' }],
        [OUT - 2, { az: 236, el: 12, dist: 230, fov: 40, follow: 'ship' }],
        [OUT + 3, { az: 262, el: 6, dist: 250, fov: 58, follow: 'ship' }],
        [THERE - 0.1, { az: 246, el: 10, dist: 210, fov: 62, follow: 'ship' }],
        [THERE, { az: 232, el: 7, dist: 420, fov: 46, follow: 'ship', cut: true }],
        [BACK - 8, { az: 286, el: 14, dist: 260, fov: 44, follow: 'ship' }],
        [BACK, { az: 320, el: 18, dist: 230, fov: 46, follow: 'ship' }],
        [BACK + 3, { az: 300, el: 8, dist: 240, fov: 60, follow: 'ship' }],
        [HOME - 0.1, { az: 250, el: 6, dist: 210, fov: 62, follow: 'ship' }],
        [HOME, { az: 60, el: 16, dist: 330, fov: 40, follow: 'ship', cut: true }],
        [HOME + 20, { az: 20, el: 4, dist: 260, fov: 36, follow: 'ship' }],
        [HOME + 20.1, { az: 40, el: 2.5, dist: 560, look: 210, fov: 44, tx: SITE.pad, tz: SITE.z, cut: true }],
        [TOUCH - 4, { az: 36, el: 2.5, dist: 330, look: 56, fov: 34, tx: SITE.pad, tz: SITE.z }],
        [END, { az: 16, el: 5, dist: 250, look: 38, fov: 34, tx: SITE.pad, tz: SITE.z }],
      ],
    });
  },

  threshold(ship, foot) {
    // through the door, past the black hole, and out of the other door
    const [OPEN, THROUGH, LEAVE, TOUCH, END] = [22, 42, 86, 122, 136];
    const H = ship.body.ship.height;
    const DOOR = [70, 760, SITE.z];
    const LAST = [SITE.pad, 900, SITE.z];
    const up = [[0, 0], [3, 4], [10, 70], [22, 300], [32, 480], [THROUGH, DOOR[1] + 20]];
    const back = [[LEAVE, LAST[1]], [LEAVE + 8, 640], [LEAVE + 20, 190], [TOUCH - 7, 34], [TOUCH - 2, 2.5], [TOUCH, 0]];
    const power = (t) => ramp(-10, -2, t) * (1 - ramp(TOUCH, TOUCH + 7, t));
    const spin = turning((t) => 0.2 + 1.1 * power(t) + 2.2 * ramp(OPEN - 2, OPEN + 6, t) * (1 - ramp(THROUGH + 2, THROUGH + 10, t)) + 2.2 * ramp(LEAVE - 12, LEAVE - 4, t) * (1 - ramp(LEAVE + 2, LEAVE + 8, t)), -12, END + 1);
    /** The door in the scene: [x, y, z, radius], radius 0 when there is none. */
    function door(t) {
      if (t < OPEN || t > LEAVE + 7) return [0, 0, 0, 0];
      if (t < THROUGH) return [...DOOR, 42 * ramp(OPEN, OPEN + 7, t)];
      if (t < LEAVE) {
        // on the other side: the one it came out of, then the one it goes home by
        const first = t < (THROUGH + LEAVE) / 2;
        return first ? [squeeze(0), FAR - 30, SITE.z, 42 * (1 - ramp(THROUGH + 9, THROUGH + 15, t))] : [squeeze(2600), FAR + 190, SITE.z, 42 * ramp(LEAVE - 15, LEAVE - 8, t)];
      }
      return [...LAST.slice(0, 1), LAST[1] + 30, LAST[2], 42 * (1 - ramp(LEAVE + 2, LEAVE + 7, t))];
    }
    const over = [[THROUGH, -26], [THROUGH + 8, 190], [LEAVE - 16, 2160], [LEAVE - 6, 2480], [LEAVE, 2620]];
    return wonder(ship, foot, {
      end: END, touch: TOUCH, top: THROUGH + 2, turn: LEAVE,
      place: (t, rest) => {
        if (t < THROUGH) return { alt: rest + (t <= 0 ? 0 : curve(up, t)), down: lerp(SITE.stand, DOOR[0], ramp(8, 34, t)) };
        if (t < LEAVE) return { alt: FAR + 190 * ramp(LEAVE - 20, LEAVE - 6, t) - 8 * (1 - ramp(THROUGH, THROUGH + 10, t)), down: curve(over, t), pitch: 90 };
        return { alt: rest + curve(back, t), down: SITE.pad };
      },
      looks: (t) => ({
        thr: power(t) * 0.6, engines: power(t) > 0.05 ? 1 : 0, tank: 1 - 0.45 * ramp(OPEN, THROUGH, t) - 0.45 * ramp(LEAVE - 15, LEAVE, t),
        legsDown: 1 - ramp(6, 14, t) + ramp(LEAVE + 8, LEAVE + 16, t),
        fx: { spin: spin(t), power: power(t), cage: ramp(OPEN - 2, OPEN + 4, t) * (1 - ramp(LEAVE + 3, LEAVE + 10, t)), door: door(t), other: t >= THROUGH && t < LEAVE ? 1 : 0, hole: clamp((t - THROUGH) / (LEAVE - THROUGH)) },
        say: t >= OPEN && t < THROUGH ? 'DOOR OPEN · 84 METRES WIDE' : t >= THROUGH && t < LEAVE ? 'SOMEWHERE ELSE · 100 MILLION SUNS IN ONE HOLE' : null,
      }),
      events: [
        E(-60, 'READY', 'CAGE TURNING'), E(-10, 'GO FOR LAUNCH', 'GO FOR LAUNCH'), E(0, 'LIFTOFF', 'FALLING UP'), E(OPEN, 'DOOR', 'DOOR OPENING'), E(THROUGH, 'THROUGH', 'ON THE OTHER SIDE'),
        E(LEAVE - 15, 'WAY HOME', 'OPENING THE WAY HOME'), E(LEAVE, 'HOME', 'OVER THE PAD'), E(TOUCH, 'TOUCHDOWN', 'ON THE PAD'),
      ],
      takeOverAt: [[-12, 20], [LEAVE + 8, TOUCH - 6]],
      up: 'It falls up. Lean over slowly and get the lowest point of your path above 100 km, the long way round.', down: 'You came out of the door over the pad. Set it down gently.',
      dress: (v, thr) => ({ fx: { spin: v.t * 1.5, power: thr > 0.02 ? 0.4 + 0.6 * thr : 0.2, cage: 0.2, door: [0, 0, 0, 0], other: 0, hole: 0 } }),
      film: [
        [-12, { az: 30, el: 4, dist: 170, look: 26, fov: 34, tx: 32, tz: SITE.z }],
        [2, { az: 44, el: 3, dist: 150, look: 28, fov: 36, tx: 28, tz: SITE.z }],
        [13, { az: 54, el: -6, dist: 190, fov: 42, follow: 'ship' }],
        [OPEN - 2, { az: 58, el: -12, dist: 260, fov: 50, follow: 'ship' }],
        [OPEN - 1.9, { az: 24, el: 1.5, dist: 900, look: 420, fov: 58, tx: 65, tz: SITE.z, cut: true }],
        [OPEN + 9, { az: 34, el: 1.5, dist: 820, look: 560, fov: 50, tx: 68, tz: SITE.z }],
        [OPEN + 9.1, { az: 62, el: -14, dist: 230, fov: 62, follow: 'ship', at: 2, cut: true }],
        [THROUGH - 0.1, { az: 76, el: -20, dist: 190, fov: 64, follow: 'ship', at: 1 }],
        [THROUGH, { az: 262, el: 6, dist: 190, fov: 60, follow: 'ship', cut: true }],
        [THROUGH + 16, { az: 288, el: 9, dist: 150, fov: 58, follow: 'ship' }],
        [THROUGH + 27, { az: 244, el: 3, dist: 320, fov: 46, follow: 'ship' }],
        [LEAVE - 14, { az: 300, el: -6, dist: 220, fov: 56, follow: 'ship' }],
        [LEAVE - 0.1, { az: 236, el: -14, dist: 230, fov: 60, follow: 'ship' }],
        [LEAVE, { az: 40, el: -16, dist: 330, fov: 54, follow: 'ship', cut: true }],
        [LEAVE + 12, { az: 24, el: -4, dist: 250, fov: 44, follow: 'ship' }],
        [LEAVE + 12.1, { az: 38, el: 2.5, dist: 420, look: 150, fov: 46, tx: SITE.pad, tz: SITE.z, cut: true }],
        [TOUCH - 3, { az: 34, el: 3, dist: 210, look: 34, fov: 36, tx: SITE.pad, tz: SITE.z }],
        [END, { az: 14, el: 6, dist: 165, look: 26, fov: 34, tx: SITE.pad, tz: SITE.z }],
      ],
    });
  },

  ouroboros(ship, foot) {
    /* Two clocks. `site` is the one on the ground; the ship's own always runs on.
     * young(site) is the ship before its loop, old(site) the same ship after it. */
    const [UP, LOOP, LATE, TOUCH, AGAIN, END] = [46, 52, 72, 102, 116, 138];
    const LANDED = -34; // on the site's clock: 34 seconds before it leaves
    const rest = SITE.top + foot;
    const early = [[-34, -56], [-24, -38], [-20, LANDED], [-16, -24], [-12, -12], [60, 60]]; // show -> site
    const later = [[LATE, -66], [TOUCH - 12, -46], [TOUCH, LANDED], [TOUCH + 9, -8], [AGAIN, 0], [END, END - AGAIN]];
    const siteAt = (t) => (t < (LOOP + LATE) / 2 ? curve(early, Math.min(t, 60)) : curve(later, t)); // turns over with `place`, inside the loop
    const rise = [[0, 0], [1, 3], [3, 34], [8, 330], [16, 2600], [26, 22000], [36, 120000], [UP, FAR]];
    const sink = [[-66, 3800], [-58, 2000], [-50, 860], [-42, 200], [-37, 14], [LANDED, 0]];
    const young = (s) => ({ alt: rest + (s <= 0 ? 0 : curve(rise, s)), down: SITE.stand + 30000 * ramp(18, 50, s), pitch: 0, z: SITE.z });
    const old = (s) => ({ alt: rest + (s >= LANDED ? 0 : curve(sink, s)), down: SITE.pad, pitch: 0, z: SITE.z });
    const loop = (t) => ramp(LOOP - 3, LOOP + 3, t) * (1 - ramp(LATE - 4, LATE + 2, t));
    const push = (s, down) => (down ? ramp(-70, -60, s) * (1 - ramp(LANDED, LANDED + 4, s)) : ramp(-4, 0, s));
    const spinUp = turning((t) => 0.5 + 2.2 * ramp(-4, 2, t) + 7 * loop(t) - 2 * ramp(TOUCH, TOUCH + 6, t), -40, END + 1);
    const fxOf = (t, s, down) => ({ spin: spinUp(t), lift: push(s, down), loop: loop(t), sky: t > LOOP - 3 && t < LATE + 2 ? 1 : 0, turn: clamp((t - LOOP) / (LATE - LOOP)), apart: 0.35 + 0.65 * Math.max(push(s, down), loop(t)) });
    return wonder(ship, foot, {
      start: -34, end: END, touch: TOUCH, top: UP, turn: LATE,
      // the ship's own clock: the site's, and after the loop its own time since lift-off
      clock: (t) => curve([[-34, -56], [-24, -38], [-20, LANDED], [-16, -24], [-12, -12], [20, 20], [UP, 120], [LATE, 720], [TOUCH, 752], [END, 788]], t),
      place: (t) => (t < (LOOP + LATE) / 2 ? young(siteAt(t)) : old(siteAt(t))),
      looks: (t) => {
        const after = t >= (LOOP + LATE) / 2;
        const s = siteAt(t);
        // the other one: also there until this one is in orbit, and again once it is back
        const both = after ? t > LATE - 1 : t < UP - 4;
        const other = after ? young(s) : old(s);
        const stamp = `${s < 0 ? '-' : '+'}0:${String(Math.floor(Math.abs(s)) % 60).padStart(2, '0')}`;
        return {
          thr: push(s, after) * 0.8, engines: push(s, after) > 0.05 ? 1 : 0, tank: 1 - 0.4 * ramp(0, UP, t) - 0.4 * ramp(LOOP, LATE, t), fx: fxOf(t, s, after),
          twin: both ? { ...other, east: squeeze(other.down), roll: Math.PI / 2, legsDown: 1, fx: fxOf(t, s, !after) } : null,
          say: t < -12 ? 'THE SHIP THAT LANDS HAS NOT LEFT YET' : loop(t) > 0.5 ? 'GOING BACK TWELVE MINUTES' : after && t < END ? `SITE CLOCK T${stamp} · BOTH ARE THE SAME SHIP` : null,
        };
      },
      events: [
        E(LANDED, 'IT LANDS', 'IT LANDS BEFORE IT LEAVES'), E(-10, 'GO FOR LAUNCH', 'GO FOR LAUNCH'), E(0, 'LIFTOFF', 'FALLING UP'), E(120, 'ORBIT', 'IN ORBIT'), E(260, 'LOOP', 'GOING BACK TWELVE MINUTES'),
        E(720, 'BEFORE', '66 SECONDS BEFORE LIFT-OFF'), E(752, 'TOUCHDOWN', 'DOWN, AND NOT YET GONE'), E(770, 'IT LEAVES', 'WATCHING ITSELF LEAVE'),
      ],
      takeOverAt: [[-12, 14], [TOUCH - 20, TOUCH - 7]],
      up: 'It falls up at whatever speed you like. Lean over slowly and get the lowest point of your path above 100 km.', down: 'You are back before you left. Set it down next to yourself.',
      dress: (v, thr) => ({ fx: { spin: v.t * 2.5, lift: thr > 0.02 ? 0.4 + 0.6 * thr : 0, loop: 0, sky: 0, turn: 0, apart: 0.35 + 0.5 * (thr > 0.02) } }),
      film: [
        [-34, { az: 30, el: 2, dist: 620, look: 330, fov: 50, tx: 72, tz: SITE.z }],
        [-22, { az: 36, el: 2.5, dist: 330, look: 46, fov: 38, tx: 72, tz: SITE.z }],
        [-10, { az: 20, el: 4, dist: 250, look: 32, fov: 38, tx: 70, tz: SITE.z }],
        [0, { az: 34, el: 2.5, dist: 230, look: 38, fov: 40, tx: 62, tz: SITE.z }],
        [6, { az: 40, el: 2, dist: 260, look: 74, fov: 46, tx: 56, tz: SITE.z }],
        [14, { az: 30, el: -10, dist: 210, fov: 40, follow: 'ship' }],
        [28, { az: -40, el: 8, dist: 150, fov: 44, follow: 'ship' }],
        [UP, { az: -90, el: 18, dist: 170, fov: 42, follow: 'ship' }],
        [LOOP, { az: -120, el: 10, dist: 150, fov: 50, follow: 'ship' }],
        [(LOOP + LATE) / 2, { az: -200, el: 24, dist: 120, fov: 62, follow: 'ship' }],
        [(LOOP + LATE) / 2 + 0.1, { az: -200, el: 24, dist: 120, fov: 62, follow: 'ship', cut: true }],
        [LATE - 1, { az: -290, el: 8, dist: 170, fov: 52, follow: 'ship' }],
        [LATE + 10, { az: -330, el: -4, dist: 220, fov: 42, follow: 'ship' }],
        // the same landing as at the start, from the other side
        [LATE + 10.1, { az: 212, el: 3, dist: 430, look: 120, fov: 44, tx: 76, tz: SITE.z, cut: true }],
        [TOUCH, { az: 206, el: 4, dist: 260, look: 36, fov: 38, tx: 74, tz: SITE.z }],
        [AGAIN - 2, { az: 232, el: 4, dist: 220, look: 38, fov: 40, tx: 66, tz: SITE.z }],
        [AGAIN + 7, { az: 240, el: 1.5, dist: 250, look: 96, fov: 58, tx: 62, tz: SITE.z }],
        [END, { az: 200, el: 4, dist: 190, look: 30, fov: 38, tx: SITE.pad - 6, tz: SITE.z }],
      ],
    });
  },
};

export const PLANS = { ...SIX, ...THREE_MORE };
export const hasPlan = (id) => Object.hasOwn(PLANS, id);
export const tomorrowPlan = (ship, foot) => PLANS[ship.id](ship, foot);
