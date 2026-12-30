/* What can be heard at show time t from one place. Pure functions, no browser.
 *
 * Levels follow measurements of Starship (Flights 5, 6 and 9): 145.7 dB one
 * kilometre away, falling 6 dB each time the distance doubles; fewer engines
 * sound higher; the crackle comes from sharp spikes of pressure. The real span
 * of loudness would not fit any speaker, so it is squeezed into 0..1. Sources:
 * "reports/Starship launch plume deluge and sound.md".
 */
import { FLIGHT, T_START, boosterAt, shipAt, clockAt, showTimeOf, landing, flown } from '../flight.js';
import { T_IGNITION, boosterThrottle } from '../fx/launchState.js';
import { sprayAt } from '../fx/water.js';
import { TUNE } from '../fx/tuning.js';
import { mistAt } from '../fx/mist.js';
import { eventsFor, ACTIVE } from '../timeline.js';

const C = 350; // m/s
const clamp01 = (x) => Math.min(Math.max(x, 0), 1);
const air = (alt) => Math.exp(-Math.max(alt, 0) / 7800);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const PAD = [0, 15, 0];
const ENGINES = { booster: [3, 10, 20], ship: [3, 3] };
/** 0..1: how hard the deluge runs, as set in the effects menu. */
function waterOn(t) {
  const W = TUNE.water;
  if (!W.on || (t > 100 && !W.atCatch)) return 0;
  return sprayAt(t, W).press * clamp01((W.stop - (t > 100 ? t - 380 : t)) / 3);
}
const spot = (v) => [v.east, v.alt, v.z || 0];

/** Loudness 0..1 of `share` of the booster's full thrust, d metres away. */
export function loudness(share, d) {
  if (share <= 0) return 0;
  const dB = 145.7 + 10 * Math.log10(share) - 20 * Math.log10(Math.max(d, 60) / 1000);
  return Math.pow(clamp01((dB - 92) / 68), 1.7);
}

/** One vehicle's engines as heard at t; the sound left it some time before. */
function engines(who, t, ears, late) {
  const at = who === 'booster' ? boosterAt : shipAt;
  let then = t;
  let v = at(t);
  for (let i = 0; late && i < 3; i++) {
    then = Math.max(t - Math.min(dist(spot(v), ears) / C, 40), T_START);
    v = at(then);
  }
  const d = dist(spot(v), ears);
  const thr = who === 'booster' ? boosterThrottle(then, v.thr) : v.thr;
  const lit = ENGINES[who].reduce((n, k, i) => n + k * (v.lit?.[i] || 0), 0);
  const thin = Math.sqrt(air(v.alt) * air(ears[1]));
  const share = v.lost ? 0 : (thr * lit) / 33;
  return { d, share, lit, thin, loud: loudness(share, d) * thin, at: spot(v) };
}

/** Gains 0..1 of each layer, plus `cut` (Hz: far away only the deep part is
 *  left), `pitch` and `from` (where the loudest engines are). `tune` holds the
 *  settings of the effects menu. */
export function mixAt(t, ears, tune) {
  const both = ['booster', 'ship'].map((w) => engines(w, t, ears, tune.delay));
  const main = both[0].loud >= both[1].loud ? both[0] : both[1];
  const loud = Math.min(Math.hypot(both[0].loud, both[1].loud), 1);
  const toPad = dist(PAD, ears);
  const near = clamp01(1 - toPad / 2600) ** 2 * air(ears[1]);
  const back = tune.delay ? t - toPad / C : t;
  // in thin air nothing carries; what is left comes through the vehicle itself
  const hum = Math.max(...both.map((e) => clamp01(1 - e.d / 1500) * (1 - e.thin) * Math.sqrt(e.share)));
  const s = shipAt(t);
  const buffet = (s.heat || 0) * clamp01(1 - dist(spot(s), ears) / 1500);
  const m = mistAt(back);
  return {
    rumble: loud, roar: loud, crackle: loud * Math.exp(-main.d / 6000),
    cut: 320 + 9000 * Math.exp(-main.d / 1500),
    pitch: main.lit > 0 ? Math.min(Math.sqrt(33 / main.lit), 2.2) : 1,
    from: main.at,
    water: waterOn(back) * near,
    vents: Math.max(m.hull, 0.4 * m.farm) * near,
    wind: 0.6 * air(ears[1]) ** 3,
    hull: Math.min(hum + buffet, 1),
  };
}

/** Show time at which a vehicle drops below the speed of sound on its way down. */
function slowsDown(at, from, to) {
  for (let t = from; t < to; t += 0.1) if (at(t).kmh > 1235 && at(t + 0.1).kmh <= 1235) return t;
  return null;
}
let found = null;
/** Single bangs of the film: { t, kind, at, power }, at the place and time they happen. */
export function bangs() {
  if (found?.landing === landing) return found.list;
  const list = [0.15, 0.6, 1.05].map((d, i) => ({ t: T_IGNITION + d, kind: 'thump', at: PAD, power: 0.7 + 0.15 * i }));
  const stage = showTimeOf(141);
  list.push({ t: stage, kind: 'thump', at: spot(boosterAt(stage)), power: 1, close: true });
  const caught = landing === 'tower' ? showTimeOf(FLIGHT.touchdown) : FLIGHT.catch;
  for (const [at, from, to] of [[boosterAt, caught - 70, caught], [shipAt, showTimeOf(FLIGHT.touchdown) - 260, showTimeOf(FLIGHT.touchdown)]]) {
    const b = slowsDown(at, from, to);
    if (b !== null) list.push({ t: b, kind: 'boom', at: spot(at(b)), power: 1 });
  }
  list.push({ t: caught, kind: 'clunk', at: [-10, 70, 0], power: 1 });
  found = { landing, list };
  return list;
}
/** The bangs whose sound reaches the ears between two show times. */
export function bangsHeard(t0, t1, ears, tune) {
  if (flown) return [];
  return bangs().map((b) => {
    const d = dist(b.at, ears);
    const reach = { thump: 6000, boom: 40000, clunk: 1500 }[b.kind];
    const gain = b.power * clamp01(1 - d / reach) ** 0.7 * (b.close ? clamp01(1 - d / 2000) : Math.sqrt(air(ears[1])));
    return { kind: b.kind, gain, t: b.t + (tune.delay ? d / C : 0) };
  }).filter((b) => b.gain > 0.02 && b.t > t0 && b.t <= t1);
}

/* ------------------------------------------------------------ radio calls
 * Our own short wording for what a launch commentary announces at each event. */
const SAY = {
  'SHIP LIFT': 'The tower is lifting the ship onto the booster.',
  'SHIP STACKED': 'Ship is stacked. Propellant loading has begun.',
  'WATER DELUGE': null, // the count is running
  LIFTOFF: 'Liftoff!',
  'MAX Q': 'Passing through max Q, maximum pressure on the vehicle.',
  MECO: 'Booster engine cutoff.',
  'HOT-STAGING': 'Hot staging confirmed. Ship engines are lit.',
  'BOOSTBACK BURN': 'Booster boostback burn has started.',
  'BOOSTBACK END': 'Boostback complete. The booster is coming home.',
  'LANDING BURN': 'Booster landing burn.',
  'BOOSTER CATCH': 'The booster is caught!',
  SECO: 'Ship engine cutoff.',
  'IN ORBIT': 'Ship is in orbit.',
  'DEORBIT BURN': 'Deorbit burn.',
  'RE-ENTRY': 'Ship is entering the atmosphere.',
  TRANSONIC: 'Ship is transonic.',
  'LANDING FLIP': 'Landing flip.',
  'BARGE LANDING': 'Touchdown! The ship is on deck.',
  'ARMS RISE': 'Tower arms are rising.',
  'BOOSTER LANDING BURN': 'Booster landing burn.',
  'DOUBLE CATCH': 'Both vehicles are caught!',
};
const COUNT = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
/** The calls of the film: [{ t, text }] in show time. */
export function calls() {
  const out = COUNT.map((text, i) => ({ t: -(i + 1), text }));
  out.push({ t: -14, text: 'Starship is go for launch.' });
  for (const e of eventsFor(ACTIVE, landing)) {
    if (!SAY[e.label] || e.time < clockAt(T_START)) continue;
    out.push({ t: Math.max(showTimeOf(e.time), T_START + 0.5), text: SAY[e.label] });
  }
  return out.sort((a, b) => a.t - b.t);
}
