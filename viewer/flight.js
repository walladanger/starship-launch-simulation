/* Where both vehicles are, and what they are doing, at any moment of the show.
 * Pure functions of show time, no three.js, so recordings, scrubbing and other
 * engines all agree. The flight itself is data: see viewer/flights/.
 *
 * Show time t is the mission clock until the launch is over, then runs faster
 * through the coast. Both vehicles always share one clock.
 */
import { FLIGHT15 } from './flights/flight15.js';
import { boosterEngines as startUp } from './fx/launchState.js';
import { takeOver, MISSIONS, STAND_MISSIONS } from './pilot/pilot.js';
import { fitBodies } from './pilot/physics.js';
import { filmSteering } from './pilot/steering.js';
import { stackingAt, fitArms, setArms, STACK_END } from './arms.js';
import { BARGE } from './ocean/seastate.js';
import { clamp, lerp, smooth, curve, series, squeeze } from './flights/curve.js';
import { hopPlan, endingsOf, hasHop } from './flights/hop.js';
import { heliPlan } from './flights/helio.js';
import { hasPlan, tomorrowPlan } from './flights/tomorrow.js';

export { smooth };

/** The two endings: the ship on the barge, or both vehicles in the towers' arms. */
const LANDINGS = [
  { id: 'barge', name: 'Barge landing' },
  { id: 'tower', name: 'Double tower catch' },
];
const PERCH = 27; // the booster's base when it hangs from the arms
export const landings = () => (SOLO ? SOLO.endings : BODY?.stand ? LANDINGS.slice(0, 1) : LANDINGS);
const PLANS = { barge: { ...FLIGHT15, perch: PERCH }, tower: { ...FLIGHT15, ...FLIGHT15.tower, perch: PERCH } };
// these change with the ending; importers always see the current value
export let landing = 'barge';
export let FLIGHT = PLANS.barge;
export let T_END = lastOf(FLIGHT.warp);
export let T_START = FLIGHT.warp[0][0];
function lastOf(table) { return table[table.length - 1][0]; }
/** Pick the ending. Returns false when it is not one we know. */
export function setLanding(id) {
  if (SOLO) {
    if (!SOLO.endings.some((e) => e.id === id)) return false;
    landing = id;
    SOLO = { ...SOLO.make(id), endings: SOLO.endings, make: SOLO.make };
    T_START = SOLO.start;
    T_END = SOLO.end;
    return true;
  }
  if (!Object.hasOwn(PLANS, id) || (BODY?.stand && id === 'tower')) return false;
  landing = id;
  FLIGHT = PLANS[id];
  T_END = lastOf(FLIGHT.warp);
  return true;
}
export let STACK = 71; // the ship's base above the booster's
/* The tracks were worked out for a 71 m booster held 67.4 m up and a ship held
 * 34.6 m up. Another vehicle hangs from the same arms, so its base ends up a
 * little higher or lower. */
const HANG = FLIGHT15.tower.hang;
let boosterRise = 0;
/** Take off and land as this vehicle: `body` as in ships/catalogue.js. */
export let BODY = null;
/** The three known versions are all about this tall; the cameras stand back by as much as another is taller. */
export let SCALE = 1;
let midBooster = 32;
let midShip = 22;
/** The plan of a ship that flies alone (flights/hop.js), or null. */
export let SOLO = null;
export function fitSolo(ship) {
  BODY = ship.body;
  SCALE = 1;
  setArms(false);
  fitBodies(ship.body);
  const foot = ship.body.foot || 0;
  SOLO = hasHop(ship.id)
    ? { endings: endingsOf(ship.id), make: (ending) => hopPlan(ship, ending, foot) }
    : { endings: [{ id: 'real', name: 'To orbit and back' }], make: () => (hasPlan(ship.id) ? tomorrowPlan : heliPlan)(ship, foot) };
  setLanding(SOLO.endings[0].id);
}
export function fitFlight(body) {
  if (SOLO) { SOLO = null; setLanding('barge'); }
  const { booster, ship, pins, grip = 34.6, stand } = body;
  BODY = body;
  STACK = booster.height;
  SCALE = Math.max((booster.height + ship.height) / 124.4, 1);
  midBooster = 0.45 * booster.height;
  midShip = 0.44 * ship.height;
  boosterRise = stand ? D.booster.alt[0] - PERCH : 67.4 - pins; // back on its stand, or by its pins in the arms
  if (stand) setLanding('barge');
  T_START = stand ? STACK_END : PLANS.barge.warp[0][0]; // no arms to stack it with
  setArms(!stand);
  const hang = HANG + 34.6 - grip;
  PLANS.tower.hang = hang;
  for (const p of Object.values(PLANS)) p.perch = PERCH + boosterRise;
  fitArms(hang, D.booster.alt[0] + STACK);
  fitBodies(body);
}

const D2R = Math.PI / 180;

const step = (table, t) => {
  let r = null;
  for (const row of table) if (t >= row[0]) r = row;
  return r;
};

/* ------------------------------------------------------------ the clock */

const showClock = (t) => (SOLO ? SOLO.clockAt(t) : curve(FLIGHT.warp, t));
export const clockAt = (t) => flown?.track.clockAt(t) ?? showClock(t);

/** Show time at which the clock reads `clock`. */
export function showTimeOf(clock) {
  let lo = T_START;
  let hi = T_END;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (showClock(mid) < clock) lo = mid;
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

/** The booster's own clock: the mission clock, unless the ending holds it back
 *  so that both vehicles come home together. */
const boosterClock = (t) => (FLIGHT.boosterClock && t > T_START ? curve(FLIGHT.boosterClock, t) : showClock(t));

/** Engines burning, from the lit share of each ring. */
const running = (stage, lit, counts) => Math.round((stage ? stage.engines.map((r) => r[0]) : counts).reduce((n, c, k) => n + c * (lit[k] || 0), 0));

function showBooster(t) {
  if (SOLO) return { ...SOLO.shipAt(t), thr: 0, lit: [0, 0, 0], engines: 0, tank: 0, kmh: 0, lost: true, burst: false };
  const c = boosterClock(t);
  let x = c < 0 ? 0 : series(D.booster.x, c);
  let alt = c < 0 ? D.booster.alt[0] : Math.max(series(D.booster.alt, c), D.booster.alt[0]);
  let pitch;
  if (c <= SEP) pitch = c < 0 ? 0 : series(D.climbPitch, c);
  else {
    const p0 = D.climbPitch[SEP];
    pitch = curve([[SEP, p0], ...FLIGHT.boosterPitch], c);
    [x, alt] = aboutMiddle(x, alt, midBooster, pitch, p0 * (1 - smooth(clamp((c - SEP) / 40))));
  }
  alt += boosterRise * smooth(clamp((c - 300) / 60));
  const e = step(FLIGHT.boosterEngines, c);
  const lit = !e ? [0, 0, 0] : c < 60 ? startUp(c) : e.slice(1, 4);
  const thr = e ? e[4] : 0;
  return {
    east: x, alt, pitch, thr, lit, mt: c, down: x,
    kmh: c <= 0 || c >= FLIGHT.catch ? 0 : Math.max(series(D.booster.kmh, c), 0),
    engines: thr ? running(BODY?.booster, lit, [3, 10, 20]) : 0,
    tank: curve(FLIGHT.boosterTanks, c),
    hover: thr ? smooth(clamp((c - 382) / 6)) : 0, // how much its engines trim one by one
  };
}

const ROUND = 40030000; // once round the Earth

const T_COAST = FLIGHT.launchEnd;
const T_DEORBIT = showTimeOf(FLIGHT.deorbit);
const T_ENTRY = showTimeOf(FLIGHT.entry - 20);
const entryX = (s) => {
  const L = D.landing;
  return FLIGHT.downrange + (s >= L.from ? series(L.x, s - L.from) : series(D.entry.x, s / D.entry.step));
};

/* ---- the last seconds before Tower 2's arms take the ship
 * It comes down in front of the tower, slides in between the open arms and
 * hunts for the middle in ever smaller corrections. */
const SLIDE = 24; // metres it starts out from the catch point
const G = 9.81;
/** Starts and ends without a jerk, so the lean it asks for builds up smoothly. */
const glide = (u) => u * u * u * (u * (6 * u - 15) + 10);
/** Where the ship's middle is, metres from the catch point: [x, z]. */
function approach(s) {
  const a = FLIGHT.facing * D2R;
  const env = glide(clamp((s - 1299) / 5)) * (1 - glide(clamp((s - 1311) / 6)));
  const out = SLIDE * (1 - glide(clamp((s - 1302) / 9))) + env * (0.5 * Math.sin(1.1 * s) + 0.06 * Math.sin(2.7 * s + 1));
  const side = env * (0.75 * Math.sin(0.9 * s + 2) + 0.07 * Math.sin(2.3 * s));
  return [out * Math.sin(a) + side * Math.cos(a), out * Math.cos(a) - side * Math.sin(a)];
}
/** Tilt that makes the thrust push it along that path, degrees: [x, z]. */
function approachLean(s) {
  const h = 0.25;
  const [p, q, r] = [approach(s - h), approach(s), approach(s + h)];
  return [0, 1].map((i) => Math.atan((r[i] - 2 * q[i] + p[i]) / (h * h * G)) / D2R);
}
/** Height above the catch: the telemetry's landing until the hover takes over. */
let hoverPath = null;
function heightOver(s, table) {
  const first = FLIGHT.hover[0][0];
  if (s <= first - 2) return table(s);
  hoverPath ||= [[first - 3, table(first - 3)], [first - 2, table(first - 2)], [first - 1, table(first - 1)], ...FLIGHT.hover];
  return curve(hoverPath, s);
}

function showShip(t) {
  if (SOLO) return SOLO.shipAt(t);
  const c = showClock(t);
  const e = step(FLIGHT.shipEngines, c);
  const lit = e ? e.slice(1, 3) : [0, 0];
  const thr = e ? e[3] : 0;
  const out = { thr, lit, mt: c, engines: thr ? running(BODY?.ship, lit, [3, 3]) : 0, tank: curve(FLIGHT.shipTanks, c), heat: 0, hover: 0, z: 0, lean: 0 };
  if (c <= SEP) {
    // rides the booster's nose
    const b = showBooster(t);
    const p = b.pitch * D2R;
    out.down = b.east + STACK * Math.sin(p);
    Object.assign(out, { east: out.down, alt: b.alt + STACK * Math.cos(p), pitch: b.pitch, kmh: b.kmh });
    const k = stackingAt(t); // or still hangs in the tower's arms
    return k ? Object.assign(out, { east: k.x, down: k.x, alt: k.base, z: k.z, turn: k.turn }) : out;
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
    const v1 = vRow * (showClock(T_ENTRY + 0.1) - showClock(T_ENTRY)) * 10;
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
  let alt = fine ? series(L.alt, s - L.from) : s < 0 ? D.entry.alt[0] - s * 115 : series(D.entry.alt, s / D.entry.step);
  let kmh = fine ? series(L.kmh, s - L.from) : series(D.entry.kmh, Math.max(s, 0) / D.entry.step);
  let pitch = curve(FLIGHT.entryPitch, s);
  out.hover = thr ? smooth(clamp((s - 1295) / 6)) : 0;
  let [across, lean, slide] = [0, 0, 0];
  if (FLIGHT.hover) {
    const table = (x) => series(L.alt, x - L.from);
    if (fine) {
      alt = heightOver(s, table);
      const [dx, dz] = approach(s);
      const [px, pz] = approachLean(s);
      slide = dx;
      pitch += px;
      lean = pz;
      // off the pad's axis only while it is high enough for nobody to see it move
      across = (FLIGHT.across + dz) * smooth(clamp((s - 400) / 600)) - midShip * Math.sin(lean * D2R);
      if (s > FLIGHT.hover[0][0]) {
        const v = [approach(s + 0.1), approach(s - 0.1)];
        kmh = 18 * Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1], heightOver(s + 0.1, table) - heightOver(s - 0.1, table));
      }
      out.thr *= 1 + 0.07 * out.hover * Math.sin(2.1 * s) * Math.sin(0.7 * s + 1);
    }
    alt += FLIGHT.hang * smooth(clamp(s / 600));
  }
  const [x, y] = aboutMiddle(squeeze(down + slide), alt, midShip, pitch, 0);
  return Object.assign(out, {
    east: x, down: down + ROUND, alt: Math.max(y, 0), pitch, kmh: Math.max(kmh, 0), heat: curve(FLIGHT.heat, s), landed: c >= FLIGHT.touchdown,
    z: across, lean, // metres south of the pad's axis, and the tilt that way
  });
}

/* ------------------------------------------------------ flying it yourself
 * While someone flies, their log answers instead of the film: see viewer/pilot. */
export const missions = () => (SOLO ? SOLO.missions : BODY?.stand ? STAND_MISSIONS : MISSIONS);
export let flown = null;
/** from: { t, keep, who }. Returns the flight in progress (pilot/pilot.js). */
export function startFlying(from) {
  flown = null;
  flown = takeOver({
    FLIGHT, solo: SOLO, stand: BODY?.stand, clockAt: showClock, boosterAt: showBooster, shipAt: showShip, squeeze,
    deck: [BARGE.halfL - 4, BARGE.halfB - 4],
    towers: [[-30.5, 9.5], [-376.3, -18]], // the two towers' columns (viewer/assets/site/structures.json)
  }, { ...from, home: landing === 'tower' ? 'arms' : 'barge' });
  return flown;
}
export function stopFlying() { flown = null; }
/** The clock runs in real time here, so a pilot can take over. */
export const canTakeOver = (t) => (SOLO ? t >= T_START && SOLO.takeOverAt.some(([a, b]) => t >= a && t <= b) : t >= -12 && t <= 500) || (!SOLO && t >= 678 && t < T_END - 40);

export const boosterAt = (t) => flown?.track.vehicleAt('booster', t) ?? showBooster(t);
export const shipAt = (t) => flown?.track.vehicleAt('ship', t) ?? showShip(t);

const RAMS = [0, 0.15, 0.3, 0.45, 0.6];
/** How far the engines swing to steer: tan of the angle [along the flight, to the
 *  side]. Flown by hand it is what the pilot's engines do; in the film it is worked
 *  out from how the vehicle turns (pilot/steering.js). */
export function steeringAt(who, t) {
  const at = who === 'ship' ? shipAt : boosterAt;
  const now = at(t);
  if (now.gim) return now.gim;
  if (now.lost || (SOLO && who === 'booster')) return [0, 0];
  if (!(now.thr > 0)) return [0, 0];
  // the rams take a moment: the mean of the last 0.6 seconds
  const sum = [0, 0];
  for (const ago of RAMS) {
    const v = ago ? at(t - ago) : now;
    const one = !SOLO && (v.mt ?? t) < SEP;
    const g = one && who === 'ship' ? [0, 0] : filmSteering(at, t - ago, {
      body: one ? 'stack' : who, shipTank: SOLO ? v.tank : one ? 1 : shipAt(t).tank, boosterTank: v.tank,
      hold: 1 - smooth(clamp((v.mt ?? t) / 1.5)), // the clamps let go at zero
    });
    sum[0] += g[0] / RAMS.length;
    sum[1] += g[1] / RAMS.length;
  }
  return sum;
}

/** Everything about one moment. */
export function flightAt(t) {
  const clock = clockAt(t);
  if (flown) return { t, clock, focus: SOLO ? 'ship' : flown.track.flownAt(t), separated: !!SOLO || flown.track.separatedAt(t), booster: boosterAt(t), ship: shipAt(t) };
  if (SOLO) return { t, clock, focus: 'ship', separated: true, booster: boosterAt(t), ship: shipAt(t) };
  return { t, clock, focus: step(FLIGHT.focus, clock)[1], separated: clock >= SEP, booster: boosterAt(t), ship: shipAt(t) };
}
