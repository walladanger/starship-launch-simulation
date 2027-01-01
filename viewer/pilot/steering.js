/* How a rocket turns: where its weight sits, what swings it, and what the air
 * does to it. physics.js flies with this, and the replay works its engine angles
 * out from it (filmSteering). Plain numbers, no three.js and no DOM.
 *
 * Axes of a turn: [pitch, side], as in physics.js. An engine angle is positive
 * when it raises that angle: the exhaust goes to the side the nose will go to.
 *
 * Known: engines on the middle rings swing up to 15 degrees; tank order; sizes.
 * Estimated: how fast they swing, how dry weight is spread, tank ends, thrusters,
 * how hard grid fins push.
 */
import { BODY, BOOSTER, SHIP, FLAPS, STACK_GAP, HULL_PUSH, airOn, fromBase, turnPower, filmThrust, FRONTAL } from './physics.js';

const D2R = Math.PI / 180;
export const GIMBAL = 15 * D2R;
export const GIMBAL_SPEED = 25 * D2R; // a second
/** Thrusters, N m, for vehicles of these lengths; longer ones have more. */
const THRUSTERS = { stack: [3e6, 121], booster: [2.6e6, 71], ship: [1.3e6, 50] };
export const jetsOf = (body) => { const [m, l] = THRUSTERS[body]; return m * (BODY[body].length / l) ** 4; };
/** Grid fins: area together as it counts sideways, height as a share of the
 *  booster, how far they turn and how fast. */
export const FIN = { area: 48, at: 0.93, most: 22 * D2R, speed: 45 * D2R };

/* Where things are, as shares of the length: engines and their frame (share of
 * the dry weight, height), and both tanks when full [from, to, share of the
 * propellant]: oxygen below, methane above, each draining from the top. */
const LAYOUT = {
  booster: { engines: [0.2, 0.03], tanks: [[0.07, 0.59, 0.78], [0.6, 0.96, 0.22]] },
  ship: { engines: [0.13, 0.04], tanks: [[0.1, 0.43, 0.78], [0.44, 0.69, 0.22]] },
};
const LANDING = 0.055; // of a ship's propellant: in small tanks of its own, placed so that it balances

/** Lumps of mass: [kg, height of its middle, its own m2 about that]. */
function lumps(kind, tank) {
  const { length: L, cg } = BODY[kind];
  const M = kind === 'ship' ? SHIP : BOOSTER;
  const { engines: [share, at], tanks } = LAYOUT[kind];
  const out = [[M.dry * share, at * L, 4], [M.dry * (1 - share), 0.5 * L, (L * L) / 12 + 10]];
  let left = tank;
  if (kind === 'ship') {
    const small = Math.min(tank, LANDING);
    out.push([M.prop * small, cg, (0.25 * L) ** 2]);
    left = tank - small;
  }
  for (const [a, b, k] of tanks) {
    const h = (b - a) * L * left;
    out.push([M.prop * left * k, a * L + h / 2, (h * h) / 12 + 5]);
  }
  return out;
}

/** Centre of mass, metres from the base, and kg m2 about it. */
export function balance(s) {
  let list;
  if (s.body === 'stack') list = [...lumps('booster', s.boosterTank), ...lumps('ship', s.shipTank).map(([m, y, k]) => [m, y + STACK_GAP, k])];
  else list = lumps(s.body, s.body === 'ship' ? s.shipTank : s.boosterTank);
  let m = 0, my = 0;
  for (const [kg, y] of list) { m += kg; my += kg * y; }
  const cg = my / m;
  let I = 0;
  for (const [kg, y, k] of list) I += kg * (k + (y - cg) ** 2);
  return { m, cg, I };
}

/** Sideways speed [x, z] as the flight computer should judge it. Swinging the
 *  engines first pushes the whole rocket the wrong way; only one point, above the
 *  centre of mass, does not feel that (the centre of percussion). Steering by the
 *  speed of any other point makes it rock. ahead: seconds of the present lean to
 *  count in, about what it takes to lean back. */
export function swayOf(s) {
  if (!s.lit || s.body === 'stack') return [s.vx, s.vz];
  const B = balance(s);
  const tilt = Math.hypot(s.pitch, s.side);
  // half the time it takes to come upright: it must get turning, and stop again
  const ahead = 0.3 + 0.5 * Math.max(tilt / BODY[s.body].turn, 2 * Math.sqrt(tilt / turnPower(s)));
  const up = (B.I / (B.m * B.cg) + B.cg - BODY[s.body].cg) * D2R;
  const [cp, sp] = [Math.cos(s.pitch * D2R), Math.sin(s.pitch * D2R)];
  const [cq, sq] = [Math.cos(s.side * D2R), Math.sin(s.side * D2R)];
  // what a lean gives: the push of the engines, less what the air takes away again
  const push = Math.min(s.gforce, 8) * 9.8;
  const gain = Math.max(push - (s.q * BODY[s.body].side) / (2 * B.m), 0) * ahead * Math.max(cp, 0);
  return [s.vx + up * (s.wp * cp - s.ws * sp * sq) + gain * sp * cq, s.vz + up * s.ws * cq + gain * sq];
}

/** Parts that the air pushes sideways in step with a small angle to the wind:
 *  [area times slope, height]. The nose, if it goes first, and the grid fins. The
 *  blunt engine end gets next to none of this. */
export function slimParts(s, nose, FRONT) {
  const L = BODY[s.body].length;
  const list = nose ? [[2 * FRONT, 0.92 * L]] : [];
  if (s.body !== 'ship') list.push([2 * FIN.area, FIN.at * (s.body === 'stack' ? STACK_GAP : L)]);
  return list;
}

/** What the air does to turn it, N m [pitch, side]: now, with the flaps as they
 *  are, and still, with the flaps where they rest. air: from airOn. */
export function turnOfAir(s, air, B, FLAPS, FRONT) {
  const none = { now: [0, 0], still: [0, 0] };
  if (!air.q) return none;
  const cross = Math.sqrt(Math.max(1 - air.along * air.along, 0));
  const { length: L, side } = BODY[s.body];
  const hull = side * ((s.body === 'ship' ? HULL_PUSH : 0.5) * L - B.cg);
  const slim = slimParts(s, air.along > 0, FRONT);
  const lean = slim.reduce((n, [a, y]) => n + a * (y - B.cg), 0) * Math.abs(air.along);
  // turning makes a wind of its own, which slows the turn
  const rhoV = (2 * air.q) / air.v;
  const brake = rhoV * ((cross * side * L * L) / 12 + slim.reduce((n, [a, y]) => n + (a * (y - B.cg) ** 2) / 2, 0)) * D2R;
  const flaps = s.body === 'ship' ? s.flaps : [];
  const fold = (rest) => {
    let pitch = 0, yaw = 0;
    flaps.forEach((now, i) => {
      const f = FLAPS[i];
      const a = f.drag * Math.cos((rest && s.trimmed ? f.trim : now) * D2R) ** 2;
      pitch += a * (f.y - B.cg);
      yaw -= f.turn * a * Math.abs(f.y - B.cg) * 0.4;
    });
    return [
      -air.q * air.across[0] * (cross * (hull + pitch) + lean) - brake * s.wp,
      -air.q * air.across[1] * (cross * hull + lean) + air.q * cross * cross * yaw - brake * s.ws,
    ];
  };
  return { now: fold(false), still: fold(true) };
}

/** The engine angles the film's own flight must have had: [pitch, side], tan of the
 *  angle. The film says how fast the vehicle turns; from its mass and what the air
 *  did to it follows the push that took.
 *    at(t)   the vehicle as flight.js describes it
 *    shipTank, boosterTank   how full they are
 *    hold    1 while the launch clamps have it, 0 once free */
export function filmSteering(at, t, { body, shipTank, boosterTank, hold = 0 }) {
  const now = at(t);
  const STILL = [0, 0];
  if (!(now.thr > 0) || hold >= 1) return STILL;
  const h = 0.6;
  const [a, b] = [at(t - h), at(t + h)];
  const clock = (v, u) => v.mt ?? u;
  const [ma, m, mb] = [clock(a, t - h), clock(now, t), clock(b, t + h)];
  if (m - ma < 0.05 || mb - m < 0.05) return STILL; // its clock stands still
  const sideOf = (v) => v.lean || v.side || 0;
  const turn = (f) => {
    const [x, y] = [(f(now) - f(a)) / (m - ma), (f(b) - f(now)) / (mb - m)];
    return [(f(b) - f(a)) / (mb - ma), (y - x) / ((mb - ma) / 2)]; // deg/s, deg/s2
  };
  const [wp, ap] = turn((v) => v.pitch);
  const [ws, as] = turn(sideOf);
  const place = (v) => fromBase(body, [v.down, v.alt, v.z || 0], v.pitch, sideOf(v));
  const [p, q, r] = [place(a), place(now), place(b)];
  const speed = (k) => (r[k] - p[k]) / (mb - ma);
  const s = {
    t: m, body, ...q, vx: speed('x'), vy: speed('y'), vz: speed('z'), pitch: now.pitch, side: sideOf(now), wp, ws,
    shipTank, boosterTank, lit: true, spool: 1, trimmed: false, flaps: Array.isArray(now.flaps) ? now.flaps : FLAPS.map(() => 0),
  };
  const B = balance(s);
  const air = airOn(s);
  const wind = turnOfAir(s, air, B, FLAPS, FRONTAL());
  const push = filmThrust(body, now.lit, now.thr, s.y) * Math.sin(GIMBAL) * B.cg;
  if (!(push > 0)) return STILL;
  const top = FIN.at * BODY[body].length - B.cg;
  return [[ap, 0], [as, 1]].map(([acc, i]) => {
    // its grid fins lie in the wind, as when someone flies it
    const fins = body === 'booster' ? air.q * FIN.area * Math.abs(air.along) * Math.sin(2 * Math.min(Math.max(air.across[i], -FIN.most), FIN.most)) * top : 0;
    const share = (acc * D2R * B.I - wind.still[i] - fins) / push;
    return Math.tan(Math.min(Math.max(share, -1), 1) * GIMBAL) * (1 - hold) * Math.min(now.thr / 0.3, 1); // back to the middle as they die away
  });
}
