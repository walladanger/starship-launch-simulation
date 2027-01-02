/* The rocket as a thing you fly: thrust, weight, air and engine steering.
 * Plain numbers and pure functions, no three.js and no DOM, so the same model
 * can be tested on its own and carried to another engine.
 *
 * step(state, command, dt) returns the next state. Axes are the scene's: x down
 * range (east), y up, z south. x follows the ground round the planet, so gravity
 * always points along -y and going fast enough sideways holds you up.
 *
 * Attitude is two angles: pitch, degrees from upright in the launch plane
 * (+ leans down range), and side, degrees out of that plane (+ leans south).
 *
 * Thrust, propellant and drag are set so that flying the real pitch programme
 * gives the speeds and heights on the Flight 15 chart (pilot.test.mjs checks
 * it). Masses are estimates.
 *
 * It turns only when something pushes off centre: the steering engines, swung
 * over by their rams; the air on the hull, flaps and grid fins; the small
 * thrusters. How that turns it follows from where the weight sits (steering.js).
 */
import { GIMBAL, GIMBAL_SPEED, FIN, balance, jetsOf, slimParts, turnOfAir } from './steering.js';
import { windAt, windOf } from './wind.js';
import { limitsFor, gAt, ION } from '../ships/ions.js';

const D2R = Math.PI / 180;
export const G0 = 9.80665;
export const EARTH_R = 6371000;
const MU = 3.986e14;
const SPIN = 405; // m/s the ground itself moves along the launch heading
let FRONT = Math.PI * 4.5 * 4.5; // m2 seen from the end

const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);
const lerp = (a, b, u) => a + (b - a) * u;

/* cg: the point x, y, z follows, metres from the base: about the middle of the
 * mass. Where the mass really is changes as the tanks empty: see steering.js.
 * side: area times drag coefficient seen from the side, for the ship without its
 * flaps (see FLAPS). turn: fastest turn the flight computer allows, deg/s. ease: how
 * fast it lets that build up, deg/s2, to spare the hull. */
export const BODY = {
  stack: { length: 121, cg: 45, side: 900, turn: 4, ease: 1.2 },
  booster: { length: 71, cg: 32, side: 420, turn: 12, ease: 9 },
  ship: { length: 50, cg: 22, side: 374, turn: 32, ease: 30 },
};

/* The ship's four flaps, in the order of s.flaps, which holds how far each is
 * folded back from flat, in degrees.
 * drag: area times drag coefficient of one flap held flat to the wind. y: metres
 * from the base. trim: fold while falling belly first, chosen so that hull and
 * flaps together push on the centre of mass. nose: 1 in front of it, -1 behind.
 * turn: which two, corner to corner, work together to swing the nose sideways.
 * From an airflow study of a 2019-21 prototype (drag coefficient 0.9 for the
 * hull; 1.2 for a flat flap is an estimate), on the areas of the ship drawn. */
/* Flaps as vehicle/ draws them, by `look`: [chord, length, taper at the low and
 * the high end, height of the hinge's middle from the base, or from the tip if
 * negative, degrees the hinge is set back from the widest part of the hull]. */
const DRAWN = {
  v1: { aft: [7.6, 4.1, 0.25, 2.7, 6.4, 0], fwd: [5.6, 3.3, 0.3, 2.1, 39.6, 0] },
  v3: { aft: [11.4, 3.8, 0.05, 5, 6.7, 0], fwd: [6.4, 3.5, -0.1, 4.2, -6.8, 24] },
  proto: { aft: [8.4, 3.9, 0.1, 3.6, 5.4, 0], fwd: [5.4, 3.1, 0.2, 2.6, -10.7, 0] },
  s2019: { aft: [13, 4.6, 0.1, 7.5, 7.2, 0], fwd: [7, 3.4, 0.1, 4.6, 41.2, 0] },
};
DRAWN.v2 = DRAWN.v3;
DRAWN.big = DRAWN.v3; // twice the size
/** Flaps of a ship; none for the looks that have no four flaps. */
function flapsOf(look, length, dia, side) {
  const d = DRAWN[look];
  if (!d) return [];
  const k = dia / 9;
  const one = ([chord, len, low, high, y, back]) => ({
    drag: 1.2 * (chord - (low + high) / 2) * len * k * k * Math.cos(back * D2R) ** 2,
    y: y < 0 ? length + y * k : y * k,
  });
  const [aft, fwd] = [one(d.aft), one(d.fwd)];
  const cg = (22 / 50) * length;
  const front = 41;
  // the rear pair balances the hull and the front pair about the centre of mass
  const hold = (side * (HULL_PUSH * length - cg)) / 2 + fwd.drag * Math.cos(front * D2R) ** 2 * (fwd.y - cg);
  const rear = Math.acos(Math.sqrt(clamp(hold / (aft.drag * (cg - aft.y))))) / D2R;
  return [
    { name: 'FlapFwdA', ...fwd, trim: front, nose: 1, turn: 1 },
    { name: 'FlapFwdB', ...fwd, trim: front, nose: 1, turn: -1 },
    { name: 'FlapAftA', ...aft, trim: rear, nose: -1, turn: -1 },
    { name: 'FlapAftB', ...aft, trim: rear, nose: -1, turn: 1 },
  ];
}
export const HULL_PUSH = 23.2 / 50; // where the air pushes on the hull alone, share of its length
export let FLAPS = flapsOf('v1', BODY.ship.length, 9, BODY.ship.side);
const FOLDED = 80; // as far as they fold
const FLAP_SPEED = 60; // deg/s
/** Area times drag coefficient seen from the side, with the flaps as they are. */
export function sideArea(s) {
  if (s.body !== 'ship') return BODY[s.body].side;
  return s.flaps.reduce((a, fold, i) => a + FLAPS[i].drag * Math.cos(fold * D2R) ** 2, BODY.ship.side);
}

export const BOOSTER = { dry: 280e3, prop: 3650e3 };
export const SHIP = { dry: 165e3, prop: 1600e3 };
export let STACK_GAP = 71; // the ship's base above the booster's
/** Fly another vehicle: stages as in ships/catalogue.js. */
export function fitBodies({ look, booster, ship, dia, push: each = SEA_NOW }) {
  if (booster) Object.assign(BOOSTER, { dry: booster.dry, prop: booster.prop });
  Object.assign(SHIP, { dry: ship.dry, prop: ship.prop });
  STACK_GAP = booster?.height || 0;
  BODY.booster.length = booster?.height || ship.height; // unused by a ship that flies alone
  BODY.ship.length = ship.height;
  BODY.stack.length = STACK_GAP + ship.height;
  for (const [k, cg, area] of [['booster', 32 / 71, 420 / 639], ['ship', 22 / 50, (DRAWN[look] ? 374 : 400) / 450], ['stack', 45 / 121, 900 / 1089]]) {
    BODY[k].cg = cg * BODY[k].length;
    BODY[k].side = area * BODY[k].length * dia;
  }
  if (ship.wing) BODY.ship.side = ship.wing;
  FLAPS = flapsOf(look, ship.height, dia, BODY.ship.side);
  FRONT = (Math.PI * dia * dia) / 4;
  FIN.area = 48 * (dia / 9) ** 2; // as wide as the rest
  // a ship with a jet of its own instead of rocket engines
  const { jet } = ship;
  ION_SHIP = !!ship.ions;
  const share = jet ? jet.thrust / sum(ship.engines.map((e) => e[0])) : 0; // the jet's thrust is that of all its chambers
  SEA_ENGINE = jet ? { sl: share, vac: share, flow: share / jet.ve } : RAPTOR;
  TOGETHER = !!jet;
  LOWEST = jet ? 0.08 : 0.4;
  push = jet ? 1 : each / SEA_NOW;
  const of = (stage, kind) => stage.engines.filter((r) => (r[3] === 'vac') === (kind === 'vac')).map((r) => r[0]);
  RINGS = { booster: booster ? of(booster, 'sea') : [3, 10, 20], sea: of(ship, 'sea'), vac: sum(of(ship, 'vac')) };
  // engines a ship may land on: three, or more if it takes more to stop it
  RINGS.land = jet ? 1 : Math.max(3, Math.ceil((2.2 * G0 * (ship.dry + 0.055 * ship.prop)) / each));
}
const SEA_NOW = 2.25e6;
let ION_SHIP = false; // pushes itself sideways and round with small engines all over the hull
let push = 1; // thrust of one engine against the Raptor below
let RINGS = { booster: [3, 10, 20], sea: [3], vac: 3, land: 3 };
const RAPTOR = { sl: 2.25e6, vac: 2.45e6, flow: 2.45e6 / (350 * G0) };
let SEA_ENGINE = RAPTOR;
let TOGETHER = false; // all chambers burn at once, each as hard as the lever says
const VAC_ENGINE = { sl: 1.6e6, vac: 2.75e6, flow: 2.75e6 / (380 * G0) };
const PUSH_LIMIT = { stack: 2.15, ship: 3 }; // g; the engines ease off as the tanks empty
let LOWEST = 0.4; // an engine cannot run below this

export const airDensity = (y) => 1.225 * Math.exp(-Math.max(y, 0) / 7600);
const airShare = (y) => Math.exp(-Math.max(y, 0) / 7400);

export function massOf(s) {
  const ship = SHIP.dry + SHIP.prop * s.shipTank;
  const booster = BOOSTER.dry + BOOSTER.prop * s.boosterTank;
  return s.body === 'stack' ? ship + booster : s.body === 'ship' ? ship : booster;
}

const sum = (list) => list.reduce((n, c) => n + c, 0);
/** Lit share of each ring with n engines burning, from the middle outwards. */
const filled = (rings, n) => rings.map((c, k) => clamp((n - sum(rings.slice(0, k))) / c));

/** Which engines burn, and how hard, for a throttle lever at 0..1.
 *  The lever covers everything from one or three engines at their lowest to all
 *  of them, and the engine count follows it.
 *  { lit: share of each ring, thr, n, sea, vac: engines of each kind } */
export function enginesFor(body, lever, y) {
  const { booster, sea, vac } = RINGS;
  const all = sum(booster);
  if (body === 'stack') return { lit: booster.map(() => 1), thr: lerp(LOWEST, 1, clamp(lever)), sea: all, vac: 0, n: all };
  if (body === 'ship') {
    const most = sum(sea);
    if (y > 40000) return { lit: vac ? [...sea.map(() => 1), 1] : sea.map(() => 1), thr: lerp(LOWEST, 1, clamp(lever)), sea: most, vac, n: most + vac };
    if (TOGETHER) return { lit: sea.map(() => 1), thr: LOWEST * (1 / LOWEST) ** clamp(lever), sea: most, vac: 0, n: most };
    const want = LOWEST * (Math.min(most, RINGS.land) / LOWEST) ** clamp(lever);
    const n = Math.max(Math.ceil(want - 1e-9), 1);
    return { lit: vac ? [...filled(sea, n), 0] : filled(sea, n), thr: clamp(want / n, LOWEST, 1), sea: n, vac: 0, n };
  }
  // three, twice as many until the middle ring burns, a few more, all that steer, or everything
  const [a, b] = booster;
  const most = y > 40000 ? all : a + b;
  const steps = [3, 6, 12].filter((k) => k < a).concat(a, a + Math.round(0.2 * b), a + b);
  const low = Math.min(a, 3) * LOWEST;
  const want = low * (most / low) ** clamp(lever);
  const n = steps.find((k) => want <= k) ?? all;
  return { lit: filled(booster, n), thr: clamp(want / n, LOWEST, 1), sea: n, vac: 0, n };
}

/** The engines of a vehicle in flight: as above, eased off to spare the hull. */
export function enginesOf(s) {
  const e = enginesFor(s.body, s.lever, s.y);
  const most = (PUSH_LIMIT[s.body] || 99) * G0 * massOf(s);
  const F = thrustOf(e, s.y);
  return F > most ? { ...e, thr: (e.thr * most) / F } : e;
}

/** Lever position that gives a thrust, in newtons. */
export function leverFor(body, thrust, y) {
  let lo = 0;
  let hi = 1;
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    if (thrustOf(enginesFor(body, mid, y), y) < thrust) lo = mid;
    else hi = mid;
  }
  return hi;
}
export function thrustOf(e, y) {
  const air = airShare(y);
  return push * e.thr * (e.sea * lerp(SEA_ENGINE.vac, SEA_ENGINE.sl, air) + e.vac * lerp(VAC_ENGINE.vac, VAC_ENGINE.sl, air));
}

/** Direction of the nose. */
export function noseOf(pitch, side) {
  const [p, q] = [pitch * D2R, side * D2R];
  return [Math.sin(p) * Math.cos(q), Math.cos(p) * Math.cos(q), Math.sin(q)];
}

/** The ways the nose moves when pitch and side grow. */
export function leansOf(pitch, side) {
  const [sp, cp, sq, cq] = [Math.sin(pitch * D2R), Math.cos(pitch * D2R), Math.sin(side * D2R), Math.cos(side * D2R)];
  return [[cp, -sp, 0], [-sp * sq, -cp * sq, cq]];
}

/** Height of the lowest point of the path you are on, metres above the ground. */
export function lowPoint(s) {
  const r = EARTH_R + s.y;
  const across = Math.hypot(s.vx + SPIN, s.vz);
  const e = (across * across + s.vy * s.vy) / 2 - MU / r;
  if (e >= 0) return Infinity;
  const h = r * across;
  const ecc = Math.sqrt(Math.max(1 + (2 * e * h * h) / (MU * MU), 0));
  return (h * h) / MU / (1 + ecc) - EARTH_R;
}

/** Pull of gravity left over at this speed: none of it once in orbit. */
export function weightAt(s) {
  const r = EARTH_R + s.y;
  return MU / (r * r) - ((s.vx + SPIN) ** 2) / r;
}

/** Push of the air on the vehicle, and how it is flying through it. */
export function airOn(s) {
  const [east, south] = windAt(s.y, s.t || 0);
  const [rx, rz] = [s.vx - east, s.vz - south]; // what counts is the speed through the air
  const v = Math.hypot(rx, s.vy, rz);
  const rho = airDensity(s.y);
  const q = 0.5 * rho * v * v;
  const nose = noseOf(s.pitch, s.side);
  if (v < 0.5 || s.y > 120000) return { q: 0, load: 0, force: [0, 0, 0], v, along: 0, across: [0, 0] };
  const w = [rx / v, s.vy / v, rz / v];
  const along = nose[0] * w[0] + nose[1] * w[1] + nose[2] * w[2]; // 1 nose first, -1 tail first
  const mach = v / lerp(340, 296, clamp(s.y / 11000));
  const bump = Math.exp(-(((mach - 1.15) / 0.45) ** 2));
  const cd = along > 0 ? 0.24 + 0.26 * bump + (mach > 1.15 ? 0.06 : 0) : (s.body === 'booster' ? 0.95 : 0.85) + 0.4 * bump;
  const cross = Math.sqrt(Math.max(1 - along * along, 0));
  const axial = -q * cd * FRONT * along * Math.abs(along);
  const slim = slimParts(s, along > 0, FRONT).reduce((n, [a]) => n + a, 0);
  const normal = q * (sideArea(s) * cross + slim * Math.abs(along)); // times cross again, in the vector below
  const out = w.map((c, i) => c - along * nose[i]); // the part of the wind across the hull
  const [tp, ts] = leansOf(s.pitch, s.side);
  const across = [tp, ts].map((t) => out[0] * t[0] + out[1] * t[1] + out[2] * t[2]);
  return { q, v, along, across, load: q * cross, force: nose.map((n, i) => axial * n - normal * out[i]) };
}

/** How fast a turn may build up, deg/s2: gently with full tanks. */
const easeOf = (s) => (s.body === 'ship' ? lerp(BODY.ship.ease, 4, clamp((s.shipTank - 0.08) / 0.2)) : s.body === 'booster' ? lerp(BODY.booster.ease, 5, clamp((s.boosterTank - 0.05) / 0.1)) : BODY.stack.ease);

/** Thrust of the engines that steer, N. */
function steeringThrust(s, e) {
  const some = s.body === 'ship' ? e.sea : Math.min(e.sea, RINGS.booster[0] + RINGS.booster[1]);
  return thrustOf({ ...e, sea: some, vac: 0 }, s.y);
}

/** The same from what the film says: the lit share of each ring, and the throttle. */
export function filmThrust(body, lit, thr, y) {
  const rings = body === 'ship' ? RINGS.sea : RINGS.booster.slice(0, 2);
  return thrustOf({ sea: rings.reduce((n, c, k) => n + c * (lit[k] || 0), 0), vac: 0, thr }, y);
}

/** What can turn it right now, in N m each, and how the mass lies.
 *  { B, air, e, steer: thrust of the steering engines, engines, fins, flaps, jets, all } */
function helm(s, air = airOn(s), e = enginesOf(s)) {
  const B = balance(s);
  const steer = s.lit || s.spool > 0 ? steeringThrust(s, e) * (s.lit ? 1 : s.spool) : 0;
  const engines = s.lit ? steer * Math.sin(GIMBAL) * B.cg : 0;
  // with engines lit they do the turning, and the fins just lie in the wind
  const fins = s.body === 'booster' && !s.lit ? air.q * FIN.area * Math.sin(2 * FIN.most) * Math.abs(air.along) * (FIN.at * BODY.booster.length - B.cg) : 0;
  const flaps = s.trimmed && s.flaps.length ? air.q * (1 - air.along ** 2) * FLAPS.reduce((n, f) => n + 0.4 * f.drag * Math.abs(f.y - B.cg), 0) : 0;
  const jets = jetsOf(s.body);
  return { B, air, e, steer, engines, fins, flaps, jets, all: engines + fins + flaps + jets };
}
/** Turning power right now, deg/s2. */
export function turnPower(s) {
  const h = helm(s);
  return Math.min(h.all / h.B.I / D2R, easeOf(s));
}

/** Turn rates it will have once the engines have swung back to the middle. */
export function rateSoon(s, h = helm(s)) {
  return [s.wp, s.ws].map((w, i) => w + ((h.steer * Math.sin(s.gim[i]) * h.B.cg) / h.B.I / D2R) * (Math.abs(s.gim[i]) / (2 * GIMBAL_SPEED) + 0.06));
}

/** Where the flaps are one step later. They hold the ship belly first and do the
 *  steering there; flat, as drawn, until it first falls into the air. */
function moveFlaps(n, s, dt) {
  const now = s.flaps;
  if (n.body !== 'ship' || !(s.trimmed || (s.vy < -20 && s.y < 60000))) return now;
  n.trimmed = true;
  const v = Math.hypot(s.vx, s.vy, s.vz) || 1;
  const [sp, cp] = [Math.sin(s.pitch * D2R), Math.cos(s.pitch * D2R)];
  // a flap is pushed away from the wind, so which pair turns the nose the way
  // that is wanted depends on where the wind comes from
  const up = clamp((-1.5 * (s.vx * cp - s.vy * sp)) / v, -1, 1);
  const across = Math.abs(up); // little wind across the hull, little to steer with
  return FLAPS.map((f, i) => {
    // less fold is more push at that corner
    const ask = clamp(n.pushP * up * f.nose - n.pushS * across * f.turn, -1, 1);
    const goal = ask > 0 ? f.trim * (1 - ask) : f.trim - (FOLDED - f.trim) * ask;
    return now[i] + clamp(goal - now[i], -FLAP_SPEED * dt, FLAP_SPEED * dt);
  });
}

/** command: { pitch, side } wanted turn rates as -1..1 of the fastest, or
 *  { aim: [pitch, side] } to go to an attitude; lever 0..1; lit. A ship with ion
 *  engines also takes slide: [right, away] -1..1, and empty: nobody aboard. */
export function step(s, cmd, dt) {
  const n = { ...s, t: s.t + dt, lever: clamp(cmd.lever ?? s.lever), lit: cmd.lit ?? s.lit };
  const tank = s.body === 'ship' ? 'shipTank' : 'boosterTank';
  if (n[tank] <= 0) n.lit = false;

  const ions = ION_SHIP && s.body === 'ship' ? limitsFor(massOf(s), { crew: !cmd.empty }) : null;
  const air = airOn(s);
  const e = enginesOf({ ...s, lever: n.lever });
  const goal = n.lit ? 1 : 0;
  n.spool = clamp(s.spool + clamp(goal - s.spool, -dt / 0.25, dt / 0.5)); // engines take a moment

  // The flight computer: what turn is wanted, what push that takes on top of what
  // the air does already, and everything that steers does its share of it.
  const h = helm(n, air, e);
  const { B } = h;
  const all = Math.max(h.all, ions ? ions.turn * B.I : 1); // N m
  const power = Math.min(all / B.I / D2R, ions ? Infinity : easeOf(s)); // deg/s2
  const most = ions && cmd.empty ? 150 : BODY[s.body].turn;
  const wind = turnOfAir(s, air, B, FLAPS, FRONT); // N m, [pitch, side]
  const reach = FIN.at * BODY[s.body].length - B.cg;
  const vane = s.fin.map((a) => air.q * FIN.area * Math.abs(air.along) * Math.sin(2 * a)); // N, at the top
  const own = n.lit ? 1 : 0; // what the fins do is for the engines to hold, or else it is their own work
  const [soonP, soonS] = ions ? [s.wp, s.ws] : rateSoon(s, h);
  const ask = (angle, rate, want, aim, by) => {
    let to = want * most;
    if (aim != null) {
      const off = aim - angle;
      to = Math.sign(off) * Math.min(most, Math.abs(off) * 1.6, Math.sqrt(1.2 * power * Math.abs(off)));
    }
    const a = clamp((to - rate) / 0.35, -power, power); // deg/s2 wanted
    return [a, clamp((a * D2R * B.I - by) / all, -1, 1)];
  };
  const [aP, wantP] = ask(s.pitch, soonP, cmd.pitch || 0, cmd.aim && cmd.aim[0], wind.still[0] + own * vane[0] * reach);
  const [aS, wantS] = ask(s.side, soonS, cmd.side || 0, cmd.aim && cmd.aim[1], wind.still[1] + own * vane[1] * reach);
  [n.pushP, n.pushS] = [wantP, wantS];
  const ram = (now, to, speed, quick) => now + clamp((to - now) * Math.min(dt / quick, 1), -speed * dt, speed * dt);
  n.gim = [wantP, wantS].map((w, i) => ram(s.gim[i], n.lit ? w * GIMBAL : 0, GIMBAL_SPEED, 0.06));
  n.fin = [wantP, wantS].map((w, i) => ram(s.fin[i], s.body !== 'booster' ? 0 : n.lit ? clamp(air.across[i], -FIN.most, FIN.most) : w * FIN.most, FIN.speed, 0.08));
  const swing = [[wantP, aP], [wantS, aS]].map(([w, a], i) => (ions
    ? a // its small engines answer at once
    : (h.steer * Math.sin(n.gim[i]) * B.cg + vane[i] * reach + h.jets * w + wind.now[i]) / B.I / D2R));
  n.wp = s.wp + swing[0] * dt;
  n.ws = s.ws + swing[1] * dt;
  n.pitch = s.pitch + ((s.wp + n.wp) / 2) * dt;
  n.side = s.side + ((s.ws + n.ws) / 2) * dt;
  if (Math.abs(n.side) > 75) { n.side = Math.sign(n.side) * 75; n.ws = 0; }

  n.flaps = moveFlaps(n, s, dt);

  // forces
  const m = massOf(s);
  const nose = noseOf(n.pitch, n.side);
  const F = thrustOf(e, s.y) * n.spool;
  const r = EARTH_R + s.y;
  const u = s.vx + SPIN;
  // swung engines also push the tail sideways, away from where the nose will go,
  // and the grid fins the top
  const [tp, ts] = leansOf(n.pitch, n.side);
  const kick = n.gim.map((g) => -h.steer * (n.lit ? n.spool : 1) * Math.sin(g));
  const lost = h.steer * (n.lit ? n.spool : 1) * (1 - Math.cos(Math.hypot(...n.gim)));
  const T = nose.map((c, i) => (F - lost) * c + (kick[0] + vane[0]) * tp[i] + (kick[1] + vane[1]) * ts[i]);
  const ax = (T[0] + air.force[0]) / m - (u * s.vy) / r;
  const ay = (T[1] + air.force[1]) / m - MU / (r * r) + (u * u) / r;
  const az = (T[2] + air.force[2]) / m;
  let slip = [0, 0, 0];
  if (ions) {
    // across the hull: right in the launch plane, and south
    const [sp, cp, sq, cq] = [Math.sin(n.pitch * D2R), Math.cos(n.pitch * D2R), Math.sin(n.side * D2R), Math.cos(n.side * D2R)];
    const ease = Math.min(dt / 0.1, 1); // the engines take a moment
    const was = s.ions || [0, 0, 0, 0];
    const want = [...(cmd.slide || [0, 0]).map((v) => v * ions.push), ((n.wp - s.wp) / dt) * D2R, ((n.ws - s.ws) / dt) * D2R];
    n.ions = was.map((v, i) => v + (want[i] - v) * ease);
    const [a, b] = n.ions;
    slip = [a * cp - b * sp * sq, -a * sp - b * cp * sq, b * cq];
  }
  n.vx = s.vx + (ax + slip[0]) * dt;
  n.vy = s.vy + (ay + slip[1]) * dt;
  n.vz = s.vz + (az + slip[2]) * dt;
  // x, y, z is not quite where the mass is, and swings round that point
  const arm = (BODY[s.body].cg - B.cg) * D2R;
  const [dp, ds] = [(n.wp - s.wp) * arm, (n.ws - s.ws) * arm];
  n.vx += dp * tp[0] + ds * ts[0];
  n.vy += dp * tp[1] + ds * ts[1];
  n.vz += dp * tp[2] + ds * ts[2];
  n.x = s.x + ((s.vx + n.vx) / 2) * dt * (EARTH_R / r);
  n.y = s.y + ((s.vy + n.vy) / 2) * dt;
  n.z = s.z + ((s.vz + n.vz) / 2) * dt;
  n.q = air.q;
  n.load = air.load;
  n.gforce = Math.hypot(T[0] + air.force[0], T[1] + air.force[1], T[2] + air.force[2]) / m / G0;
  if (ions) n.cabin = Math.hypot(n.gforce, gAt(ION.cabin, { push: [n.ions[0], n.ions[1]], turn: [n.ions[3], -n.ions[2]], rate: Math.hypot(n.wp, n.ws) * D2R }));
  const flow = push * n.spool * e.thr * (e.sea * SEA_ENGINE.flow + e.vac * VAC_ENGINE.flow);
  n[tank] = Math.max(n[tank] - (flow * dt) / (s.body === 'ship' ? SHIP.prop : BOOSTER.prop), 0);
  return n;
}

/** Where the bottom of the vehicle is. */
export function baseOf(s) {
  const nose = noseOf(s.pitch, s.side);
  const h = BODY[s.body].cg;
  return [s.x - h * nose[0], s.y - h * nose[1], s.z - h * nose[2]];
}
export function fromBase(body, base, pitch, side) {
  const nose = noseOf(pitch, side);
  const h = BODY[body].cg;
  return { x: base[0] + h * nose[0], y: base[1] + h * nose[1], z: base[2] + h * nose[2] };
}

/** Let the two stages go: the one you keep flying, in its own state. */
export function separate(s, keep) {
  const base = baseOf(s);
  const nose = noseOf(s.pitch, s.side);
  const at = keep === 'ship' ? base.map((v, i) => v + STACK_GAP * nose[i]) : base;
  return { ...s, ...fromBase(keep, at, s.pitch, s.side), body: keep, sep: s.t, spool: keep === 'ship' ? 0.6 : 0.2, lit: true, lever: keep === 'ship' ? 1 : 0.2, gim: [0, 0], fin: [0, 0] };
}

export const FRONTAL = () => FRONT;

/** Height it takes to stop, falling tail first with the landing engines at that
 *  share of their thrust; the air brakes along. m. */
export function stopsIn(s, share) {
  const m = massOf(s);
  let [y, v] = [s.y, Math.max(-s.vy, 0)];
  while (v > 0 && y > -5000) {
    const dt = v > 300 ? 0.5 : 0.25;
    const a = (share * thrustOf(enginesFor(s.body, 1, Math.min(y, 39000)), y)) / m + (airDensity(y) * v * v * (s.body === 'booster' ? 0.95 : 0.85) * FRONT) / 2 / m - G0;
    if (a <= 0.5) return Infinity;
    y -= v * dt;
    v -= a * dt;
  }
  return s.y - y;
}

/** Where it would come down with the engines off: [x, z, seconds]. burn: share of
 *  the landing engines' thrust to brake with, straight against its path, as late as
 *  that still stops it. */
export function fallsAt(s, floor = 30, burn = 0) {
  let p = { ...s, lit: false, spool: 0 };
  let t = 0;
  let brake = false;
  // it falls tail first, like a booster held by its fins
  while (p.y > floor && t < 900) {
    const [east, south] = windOf(p.y);
    const v = Math.hypot(p.vx - east, p.vy, p.vz - south);
    const dt = p.y > 60000 ? 4 : p.y > 25000 ? 1 : 0.5;
    const drag = (airDensity(p.y) * v * (p.body === 'booster' ? 1.05 : 0.9) * FRONT) / 2 / massOf(p);
    const g = weightAt(p);
    brake ||= burn && p.y < 30000 && p.vy < 0 && p.y - floor < stopsIn(p, burn) - 1.2 * p.vy;
    if (brake && v < 40) break;
    const k = 1 / (1 + (drag + (brake ? (burn * thrustOf(enginesFor(p.body, 1, Math.min(p.y, 39000)), p.y)) / massOf(p) / v : 0)) * dt);
    const [vx, vy, vz] = [east + (p.vx - east) * k, (p.vy - g * dt) * k, south + (p.vz - south) * k];
    p = { ...p, x: p.x + ((p.vx + vx) / 2) * dt, y: p.y + ((p.vy + vy) / 2) * dt, z: p.z + ((p.vz + vz) / 2) * dt, vx, vy, vz };
    t += dt;
  }
  return [p.x, p.z, t];
}
