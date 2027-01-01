/* The flight director: at any moment, where the nose should point, how much
 * thrust to use and what to do next. The ring on the flight instruments shows
 * it, and the autopilot simply follows it. Pure functions, no three.js, no DOM.
 *
 * guide(s, plan) returns { aim: [pitch, side], lever, lit, act, say, phase }, and
 * while landing off: [x, z], how far it is from where it should be right now.
 * plan: { goal: 'orbit' | 'land', target: [x, y, z] of the base when down,
 *         ref: { pitch(t), alt(t) } the real flight, after liftoff and, for the
 *         ship, after separation }
 */
import { windOf } from './wind.js';
import { BODY, sideArea, G0, airDensity, massOf, thrustOf, enginesFor, leverFor, weightAt, fallsAt, stopsIn, FRONTAL, lowPoint, baseOf } from './physics.js';
import { swayOf } from './steering.js';

const D2R = Math.PI / 180;
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const BRAKE = 0.72; // share of the landing engines' thrust a booster plans its burn with
const near = (a, ref) => a + 360 * Math.round((ref - a) / 360); // same angle, nearest turn

export const ORBIT = 100000; // lowest point that counts as an orbit, metres
export const STAGING_TANK = 0.17; // booster propellant left when the ship should go

function climb(s, plan) {
  const [x, y] = baseOf(s);
  const h = y - plan.ref.alt(s.t);
  const early = Math.min(Math.max((s.t - 12) / 20, 0), 1);
  const pitch = plan.ref.pitch(s.t) + early * clamp(h * 0.0035, -7, 7);
  const side = clamp(-0.004 * s.z - 0.12 * s.vz, -4, 4) * early;
  const act = s.boosterTank < STAGING_TANK;
  return { phase: 'climb', aim: [pitch, side], lever: act ? 0 : 1, lit: true, act, say: act ? 'Let the ship go' : s.t < 12 ? 'Straight up' : 'Lean over slowly, follow the ring' };
}

function toOrbit(s, plan) {
  const low = lowPoint(s);
  if (low > ORBIT || s.shipTank <= 0) return { phase: 'orbit', aim: [90, 0], lever: 0, lit: false, say: '' };
  const since = s.t - (s.sep ?? s.t);
  const push = thrustOf(enginesFor('ship', 1, s.y), s.y) / massOf(s);
  const h = plan.ref.alt(since) - s.y;
  const rise = clamp(h * 0.012, -160, 160) + (plan.ref.alt(since + 1) - plan.ref.alt(since));
  // lift needed: what gravity still takes, plus closing in on the right height
  const lift = weightAt(s) + clamp((rise - s.vy) * 0.05, -4, 5);
  const up = Math.asin(clamp(lift / Math.min(push, 3 * G0), -0.35, 0.75)) / D2R;
  return { phase: 'orbit', aim: [90 - up, clamp(-0.002 * s.vz, -6, 6)], lever: 1, lit: true, say: 'Follow the ring and pick up speed' };
}

/** Tail first along the way it is moving through the air. */
function tailFirst(s) {
  const [east, south] = windOf(s.y);
  const v = Math.hypot(s.vx - east, s.vy, s.vz - south) || 1;
  return [near(Math.atan2(east - s.vx, -s.vy) / D2R, s.pitch), Math.asin(clamp((south - s.vz) / v, -1, 1)) / D2R];
}

/** Turn round and brake until the way down leads to the target. */
function comeBack(s, plan) {
  const [fx] = fallsAt(s, plan.target[1]);
  const over = fx - plan.target[0];
  if (over > 900 && s.y > 30000 && s.vy > -900 && s.boosterTank > 0.028) {
    const aim = near(-82, s.pitch);
    const facing = Math.abs(s.pitch - aim) < 60;
    return { phase: 'back', aim: [aim, clamp(0.15 * s.vz, -8, 8)], lever: !facing ? 0 : over > 9000 ? 1 : 0.25, lit: true, say: 'Turn round and burn back to the tower' };
  }
  return null;
}

function land(s, plan) {
  const ship = s.body === 'ship';
  const [tx, ty, tz] = plan.target;
  const cg = BODY[s.body].cg;
  const h = s.y - cg - ty; // height still to lose once upright
  const [dx, dz] = [s.x - tx, s.z - tz];
  const m = massOf(s);
  const full = thrustOf(enginesFor(s.body, 1, Math.min(s.y, 39000)), s.y) / m;
  // a light ship could stop in a few seconds, but it needs as long as a heavy one
  // to take out the slide that the flip gives it
  const spare = Math.min(full * (ship ? 0.62 : 0.72) - G0, ship ? 8 : Infinity);
  const down = Math.max(-s.vy, 0);
  const stop = ship ? (down * down) / (2 * spare) : s.burning ? 0 : stopsIn(s, BRAKE);
  const lead = ship ? 4.6 : 1.2;
  // where the way down leads, burn and all. If that is past the tower, an earlier
  // burn takes more off the speed sideways
  const [fx, fz] = ship || s.burning || s.y > 60000 ? [tx, tz] : fallsAt(s, ty + 300, BRAKE);
  const past = (fx - tx) * s.vx > 0 && Math.abs(fx - tx) > 200 && s.y < 18000 && s.vy < 0;
  if (!s.burning && h > stop + down * lead && !past) {
    if (ship && plan.upright) {
      const [p, q] = tailFirst(s);
      const k = s.vy < 0 ? 1 : 0;
      return { phase: 'fall', aim: [k * p + clamp((dx + s.vx * 6) * 0.02, -8, 8), k * q + clamp((dz + s.vz * 6) * 0.02, -8, 8)], lever: 0.8, lit: false, say: 'Let it fall, tail first' };
    }
    if (ship) {
      // belly first the air pushes square to the hull: nose up slides it tail
      // first, nose down slides it ahead
      const drift = clamp(-(dx + s.vx * 6) * 0.05, -12, 12);
      return { phase: 'fall', aim: [90 + drift, clamp((dz + s.vz * 6) * 0.05, -10, 10)], lever: 0.8, lit: false, say: 'Belly first, wait for the burn' };
    }
    const back = plan.fromSpace && comeBack(s, plan);
    if (back) return back;
    const [p, q] = tailFirst(s);
    // falling tail first the air pushes it away from the side it leans to
    const k = 0.03; // and the burn leaves it more time to drift, so aim short
    return { phase: 'fall', aim: s.vy > 0 ? [near(0, s.pitch), 0] : [p + clamp((fx - tx - 300) * k, -18, 18), q + clamp((fz - tz) * k, -14, 14)], lever: 0.8, lit: false, say: 'Let it fall, tail first' };
  }
  // burning: a speed for every height, and a lean that takes out the drift
  const off = Math.hypot(dx, dz);
  let fall = Math.min(Math.sqrt(2 * Math.max(spare * 0.8, 2) * Math.max(h, 0)), 1.4 + 0.42 * Math.max(h, 0));
  // stay above a cone over the target until it has lined up
  if (h < 160) fall = Math.min(fall, Math.max((h - 5 - Math.max(off - 2.5, 0) * 0.9) * 0.45, off > 3 ? 0 : 1.6));
  const ay = G0 + clamp((-fall - s.vy) * 1.3, -5, full);
  // only gentle leans near the target, unless it is still going past it
  const most = Math.tan((h > 170 ? 24 : h > 60 ? 18 : off > 5 || (h > 12 && Math.hypot(s.vx, s.vz) > 3) ? 13 : 6) * D2R) * ay;
  // what such a lean still gives once it hovers, and the engines only carry it
  const later = ship ? (most / ay) * G0 : most;
  // drift no faster towards it than can be stopped again in time
  const pull = (d, v) => {
    const want = -Math.sign(d) * Math.min(Math.abs(d) * 0.28, Math.sqrt(0.9 * Math.min(later * 0.6, h > 150 ? 8 : 4) * Math.abs(d)));
    const low = (want - v) * 0.9;
    // higher up: the push that ends the drift right there, by the time it is low
    const left = Math.max((2 * (h - 200)) / (down + 15), 1.5);
    const high = (-6 * d) / (left * left) - (4 * v) / left;
    const u = clamp((h - 600) / 800, 0, 1); // one turns into the other, so the lean never has to jump
    return clamp(low + (clamp(high, -most, most) - low) * u, -most, most);
  };
  // a booster comes in beside the tower, and slides over once it has slowed down
  const beside = ship ? 0 : 50 * clamp((h - 90) / 160, 0, 1);
  const [vx, vz] = swayOf(s);
  const [ax, az] = [pull(dx - beside, vx), pull(dz, vz)];
  const F = m * Math.hypot(ax, ay, az);
  // the air pushes back on a leaning hull, so look for the lean that really gives
  // that sideways push, with the wind and the thrust as they are
  const q = 0.5 * airDensity(s.y) * (s.vx ** 2 + s.vy ** 2 + s.vz ** 2);
  const area = sideArea(s);
  const [east, south] = windOf(s.y);
  const lean = (want, drift) => {
    const top = Math.atan(most / ay) / D2R;
    const wind = Math.atan2(-drift, down + 1) / D2R;
    // past this angle to the wind, leaning further only makes the air win
    const useful = Math.asin(clamp(F / (2 * q * area), 0, 1)) / D2R;
    let best = [Infinity, clamp(wind, -top, top)];
    for (let a = -top; a <= top; a += top / 24) {
      if (Math.abs(a - wind) > useful) continue;
      const c = Math.sin((a - wind) * D2R);
      const got = (F / m + (q * FRONTAL()) / m) * Math.sin(a * D2R) - ((q * area) / m) * c * Math.abs(c);
      const miss = Math.abs(got - want) + 0.004 * Math.abs(a);
      if (miss < best[0]) best = [miss, a];
    }
    return best[1];
  };
  const aim = q > 1500 ? [lean(ax * (Math.abs(ax) > 0.98 * most ? 2 : 1), s.vx - east), lean(az, s.vz - south)] : [Math.atan2(ax, ay) / D2R, Math.asin(az / Math.hypot(ax, ay, az)) / D2R];
  return {
    phase: 'burn', aim: [near(aim[0], ship && s.pitch > 60 ? 0 : s.pitch), aim[1]],
    lever: leverFor(s.body, F, s.y), lit: true, off: [dx - beside, dz],
    say: h < 45 && off > 3 ? 'Line up before you go lower' : h < 45 ? 'Gently down' : 'Landing burn: slow down and line up',
  };
}

/** A ship on its own: up to the height of the flight, and over to the pad. */
function hop(s, { hop: { peak, up, tall }, target }) {
  const y = baseOf(s)[1];
  const left = peak - y;
  const m = massOf(s);
  const rise = clamp(left * 0.3, 1.5, up);
  const ay = G0 + clamp((rise - s.vy) * 0.7, -5, 9);
  const go = !tall && left < peak * 0.55 ? clamp((target[0] - s.x) * 0.15, -6, 6) : 0;
  const lean = Math.tan(8 * D2R) * ay;
  const [ax, az] = [clamp((go - s.vx) * 0.6, -lean, lean), clamp((clamp((target[2] - s.z) * 0.15, -4, 4) - s.vz) * 0.6, -lean, lean)];
  const F = m * Math.hypot(ax, ay, az);
  return {
    phase: 'climb', aim: [Math.atan2(ax, ay) / D2R, Math.asin((m * az) / F) / D2R], lever: leverFor('ship', F, s.y), lit: true,
    top: left < 4, say: left > peak * 0.6 ? 'Straight up' : tall ? 'Slow down towards the top' : 'Slow down and move over to the pad',
  };
}

/** One stage all the way: out of the thick air first, then sideways. */
function alone(s, plan) {
  if (s.y > 60000) return toOrbit(s, plan);
  const h = s.y - plan.ref.alt(s.t);
  return { phase: 'climb', aim: [Math.max(plan.ref.pitch(s.t) + clamp(h * 0.0035, -7, 7), 0), clamp(-0.004 * (s.z - plan.home[2]) - 0.12 * s.vz, -4, 4)], lever: 1, lit: true, say: s.t < 12 ? 'Straight up' : 'Lean over slowly, follow the ring' };
}

export function guide(s, plan) {
  if (plan.hop && !s.topped) return hop(s, plan);
  if (plan.home && plan.goal === 'orbit') return alone(s, plan);
  if (s.body === 'stack') return climb(s, plan);
  return plan.goal === 'orbit' ? toOrbit(s, plan) : land(s, plan);
}
