/* The smoke and gas simulation in plain numbers: what the engines and the water
 * put into the air, how large a box of air is worked out, and in what steps.
 * gas.js solves the flow on the graphics card; the tests run this file alone.
 *
 * From published figures: 33 engines, 74.4 MN, exhaust at 3,210 m/s, so about
 * 23 tonnes of gas a second; 422,000 gallons of water at 650,000 a minute (FAA,
 * and the reported flow).  A free jet slows with distance as 7.4 sqrt(K) / x and
 * widens by 0.085 x, where K is its push divided by the density of the air
 * (Rajaratnam, Turbulent Jets, 1976).
 *
 * Estimated: how hot the gas is once water and air have mixed in, how much of the
 * push is lost turning through the trench, how much dust the blast lifts, and how
 * fast the droplets dry.
 */
import { T_IGNITION, T_DELUGE, T_CATCH_BURN, boosterThrottle, hopPlan } from './launchState.js';

export const THRUST = 74.4e6; // N, all 33 engines at sea level
export const SPEED = 3210; // m/s out of the bells
export const FLOW = THRUST / SPEED; // kg/s
export const AIR = 1.2; // kg/m3
const R_GAS = 8.314;
const MOLE = 0.022; // kg, burnt methane and oxygen with some methane left over
const HOT = 1200; // K, exhaust once it has met water and air on the way out (estimate)
const BOILED = 0.55; // share of the exhaust's mass again that boils off the water (estimate)

/** Gas that reaches the open air each second at full thrust, m3/s. */
export const VOLUME = (R_GAS / 101325) * ((FLOW / MOLE) * HOT + ((FLOW * BOILED) / 0.018) * 400);

/** Speed in the middle of the whole jet, s metres below the engines, m/s. The
 *  grid cannot carry supersonic flow, so close in it is held at `most`. */
export const jetSpeed = (s, thrust, most = 300) => Math.min((7.4 * Math.sqrt((THRUST * thrust) / AIR)) / Math.max(s, 1), most);

const clamp = (x, a, b) => Math.min(Math.max(x, a), b);
const ss = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };

/** The two clouds of the film: liftoff, and the booster's catch. */
export const LIFE = { launch: 300, catch: 110 };
/** Which cloud is in the air at show time t, and when it began; null for none. */
export function cloudOf(t) {
  const hop = hopPlan();
  const from = hop ? T_IGNITION - 1 : T_DELUGE + 1;
  // a short hop lands in the dust of its own liftoff
  const one = hop && T_CATCH_BURN < from + LIFE.launch;
  if (t >= T_CATCH_BURN && !one) return t < T_CATCH_BURN + LIFE.catch ? { id: 'catch', from: T_CATCH_BURN } : null;
  return t >= from && t < (one ? T_CATCH_BURN + LIFE.catch : from + LIFE.launch) ? { id: 'launch', from } : null;
}

/* ----------------------------------------------------------------- steps
 * Short while the gas is fast and the cells are small, longer once it drifts. */
const SPANS = [[0, 1], [22, 2], [70, 4]]; // from this age on: steps this many times longer
/** Step n of a cloud begins at this age, s. rate: steps a second at the start. */
export function ageOf(n, rate) {
  let age = 0, left = n;
  for (let i = 0; i < SPANS.length; i++) {
    const dt = SPANS[i][1] / rate;
    const here = i + 1 < SPANS.length ? Math.round((SPANS[i + 1][0] - SPANS[i][0]) / dt) : Infinity;
    if (left <= here) return age + left * dt;
    age += here * dt; left -= here;
  }
  return age;
}
/** The last step that begins no later than this age. */
export function stepAt(age, rate) {
  if (age <= 0) return 0;
  let n = 0;
  for (let i = 0; i < SPANS.length; i++) {
    const dt = SPANS[i][1] / rate;
    const len = (SPANS[i + 1]?.[0] ?? Infinity) - SPANS[i][0];
    if (age < len) return n + Math.floor(age / dt + 1e-6);
    age -= len; n += Math.round(len / dt);
  }
  return n;
}

/* ------------------------------------------------------------------- box
 * It widens ahead of the smoke, so the cells are about 2 m across at liftoff and
 * larger once the cloud is hundreds of metres wide.  size: root of the thrust
 * against 33 engines, for the other ships. */
export function boxAt(age, { id = 'launch', x = 0, z = 0, wind = [0, 0], room = 1, size = 1 } = {}) {
  const a = Math.max(age - (id === 'launch' ? 4 : 0), 0);
  const big = (id === 'launch' ? 1 : 0.55) * size;
  const half = (95 * Math.min(0.4 + 0.6 * size, 1) + big * (620 * (1 - Math.exp(-a / 15)) + 260 * (1 - Math.exp(-a / 90)))) * room;
  const tall = (70 * Math.min(0.4 + 0.6 * size, 1) + big * (400 * (1 - Math.exp(-a / 17)) + 140 * (1 - Math.exp(-a / 80)))) * Math.sqrt(room);
  // it goes along with the smoke, at part of the wind, as the ground holds it back
  const go = 0.75 * Math.max(a - 3, 0);
  const cx = x + wind[0] * go, cz = z + wind[1] * go;
  return { lo: [cx - half, 0, cz - half], span: [2 * half, tall, 2 * half] };
}

/* ---------------------------------------------------------------- source */
/** N from one engine of the stage that lifts off. A ship with a jet gives the thrust
 *  of all its chambers together, however many there are. */
export function pushOfOne(body) {
  const { jet, engines } = body.booster || body.ship;
  return jet ? jet.thrust / engines.reduce((n, r) => n + r[0], 0) : body.push || 2.25e6;
}
/** What blows at show time t.  v: { alt, thrust (N), x, z } of the lowest stage
 *  then; ground: height of its engines before liftoff; solo: a ship without a
 *  booster, which stands on a plain pad.
 *  power: thrust against 33 engines; climb: m risen; trench: speed left along the
 *  trench, 0..1; reach: share of the plume that gets down to the pad; pad: share
 *  spilling over the pad; water: 0..1. */
export function sourceAt(t, v, { ground = 0, id = 'launch', solo = false } = {}) {
  const power = Math.max((v.thrust / THRUST) * (id === 'launch' && !solo ? boosterThrottle(t, 1) : 1), 0);
  const climb = Math.max(v.alt - ground, 0);
  const over = Math.hypot(v.x || 0, v.z || 0); // m beside the trench
  const late = id === 'launch' ? t : t - T_CATCH_BURN + T_IGNITION;
  const far = Math.sqrt(Math.max(power, 0.02)); // a stronger jet reaches further
  return {
    power, climb,
    x: v.x || 0, z: v.z || 0,
    trench: power > 0 && !solo ? Math.sqrt(power / (1 + (climb / 55) ** 2)) * (1 - ss(6, 14, over)) : 0,
    // higher up it has slowed to a breeze before it gets down here, and the rocket leans away
    reach: 1 - ss(500 * far, 1400 * far, climb),
    pad: power > 0 ? (solo ? 1 : 0.34 + 0.66 * ss(0.5, 12, climb)) : 0,
    water: solo ? 0 : ss(T_DELUGE, T_DELUGE + 2.5, late) * (1 - ss(20, 24, late)),
  };
}

/* ------------------------------------------------------- billows carried along
 * The grid is too coarse for the small folds, so those are a pattern painted on
 * the gas and carried by it.  Gas stretches a pattern out of shape in time, so two
 * overlap and each is painted afresh while the other one shows. */
const fresh = (age) => 1.35 * Math.log(1 + Math.max(age - 4, 0) / 1.1) + Math.max(age, 0) / 14;
/** [{ id, w, scale }, ...]: slot i shows pattern `id` with weight w (they add to
 *  1); scale: size of its folds against the full-grown cloud. */
export function patternsAt(age) {
  const s = fresh(age);
  const k = Math.floor(s);
  const w = ss(0.1, 0.9, s - k);
  const at = (id) => {
    // the age at which this pattern was painted
    let lo = 0, hi = 400;
    for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (fresh(m) < id - 1) lo = m; else hi = m; }
    return 0.3 + 0.7 * (1 - Math.exp(-Math.max(lo - 4, 0) / 7));
  };
  const two = [k, k + 1];
  const out = [];
  for (const id of two) out[id % 2] = { id, w: id === k ? 1 - w : w, scale: at(id) };
  return out;
}

/** Ages at which the whole state is kept, so going back in time is quick. */
export const keptAges = (n) => Array.from({ length: n }, (_, i) => 4 + 150 * ((i + 1) / n) ** 2);
