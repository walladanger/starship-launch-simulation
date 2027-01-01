/* Heliotrope's flight: the climb, fall and landing of orbit.js with its own
 * thrust, exhaust speed and mass (ships/heliotrope.js), and what its petals,
 * legs and magnets do on the way. Pure functions of show time, no three.js.
 */
import { HELIO, radiated, flameTint, standoff } from '../ships/heliotrope.js';
import { SITE } from './hop.js';
import { orbitFlight, timeLapse, air } from './orbit.js';
import { ramp, series } from './curve.js';

const HEAT_STORE = 1e7; // J/K held by the four petals: about 20 t of metal
const FLIP = 12; // seconds from flat to standing on the pad

export function heliPlan({ body }, foot) {
  const { height, dry, prop } = body.ship;
  const BURN = 1300;
  const fly = orbitFlight({
    height, radius: HELIO.radius, dry, prop, foot, jet: HELIO.launch, maxG: 29.4, flip: FLIP,
    // the space engine: a small push for a long time
    burn: { after: 170, seconds: BURN, flow: HELIO.cruise.thrust / HELIO.cruise.ve },
  });
  const { A, B, C, F, T, cut, base, rest, half } = fly;

  /* Show time -> mission clock: real time for the start, the engines and the
   * landing, and a time-lapse for the long quiet parts. */
  const WARP = [
    [-12, -12], [40, 40], [50, 50], [84, A - 9], [95, A + 2], [111, A + 18], [119, B - 4], [126, B + 3], [160, B + BURN - 4], [167, B + BURN + 3],
    [181, C - 75], [193, C - 62], [201, C + 30], [262, F - 62], [270, F - 12], [273, F - 9], [273 + 9 + FLIP + 16, T + 16],
  ];
  const { end, clockAt, showAt } = timeLapse(WARP);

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

  /** What its light, legs, petals and magnets do. */
  const looks = (alt, thr, { open = 0, kelvin = 300, legs = 1, field = 0 }) => ({
    roll: Math.PI / 2, tint: { rgb: flameTint(Math.min(air(alt) / 1.225, 1)), share: 1 },
    open, heatOut: radiated(kelvin, open), rings: Math.max(0.15, 0.4 + 0.6 * thr * (thr > 0.02), field) * (thr > 0.02 || field ? 1 : 0.4), legsDown: legs,
  });

  function shipAt(t) {
    const c = clockAt(t);
    const { ship, q } = fly.stateAt(c);
    return {
      ...ship, shock: ship.heat > 0 ? standoff(q, HELIO.radius) : 0,
      ...looks(ship.alt, ship.thr, { open: openAt(c), kelvin: petalK(c), legs: 1 - ramp(4, 9, c) + ramp(F - 6, F - 1, c), field: ship.heat }),
    };
  }

  const E = (time, label, stage) => ({ time, label, stage, shipStage: stage, vehicle: 'ship' });
  const events = [
    E(-60, 'TANKS FULL', 'TERMINAL COUNT'), E(-10, 'GO FOR LAUNCH', 'GO FOR LAUNCH'), E(0, 'LIFTOFF', 'ASCENT ON ONE STAGE'), E(A, 'ORBIT', 'IN ORBIT, PETALS OPENING'),
    E(B, 'SPACE ENGINE', 'BRAKING WITH THE SPACE ENGINE'), E(B + BURN, 'ENGINE OFF', 'PETALS COOLING'), E(C, 'RE-ENTRY', 'MAGNETIC HEAT SHIELD'),
    E(F, 'FLIP', 'LANDING FLIP AND BURN'), E(T, 'TOUCHDOWN', 'ON THE PAD'),
  ];
  const s = { A: showAt(A), B: showAt(B), E: showAt(B + BURN), cut: showAt(cut), C: showAt(C), F: showAt(F), T: showAt(T) };
  return {
    id: 'heliotrope', ending: 'real', start: -12, end, touchdown: T, top: s.A, turn: s.F, clockAt, shipAt, pitchOf: (t) => fly.pitchAt(clockAt(t)), events, site: SITE, tall: true, rest, base,
    note: 'INVENTED SHIP · REAL PHYSICS', fuel: 'METHANE', burst: null, peakQ: fly.peakQ,
    dust: { from: [SITE.stand, SITE.z], to: [SITE.pad, SITE.z], lands: s.T - 3.4, size: 0.95 },
    takeOverAt: [[-12, 40], [s.F - 8.5, s.T - 6]],
    missions: [
      { id: 'orbit', aim: 'orbit', name: 'Fly to orbit', t: -12, goal: 'One stage, one flame. Lean over slowly and get the lowest point of your path above 100 km.' },
      { id: 'flip', aim: 'land', name: 'Flip and land', t: s.F - 8, goal: 'You are falling on your belly. Flip upright and set it down on the pad.' },
    ],
    pilot: {
      hop: null, upAt: 0, goalAt: (c) => (c < A ? 'orbit' : 'land'), pads: [[SITE.pad, SITE.z], [SITE.stand, SITE.z]], ground: foot, ref: fly.ref,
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
