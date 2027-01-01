/* Which keys to press. Turns the flight director's advice into key presses a
 * person could make: a key is up or down, never half way, and is held for a
 * moment. The autopilot flies with these and nothing else, so what the key
 * guide shows is what is really flying the rocket.
 * Pure functions, no three.js, no DOM.
 *
 * press(s, g, hold) -> { pitch, side, throttle: -1 | 0 | 1, go, ... }
 *   s     pilot state; s.press is the answer from the step before
 *   g     advice from guide.js
 *   hold  with landing help: [pitch, side], the share of a held key wanted,
 *         -1..1, else null: the keys turn the nose
 */
import { BODY, turnPower, rateSoon } from './physics.js';

export const THROTTLE = 0.6; // of the lever, per second
const SHORTEST = 0.25; // seconds a key stays down or up at least
const LEAD = 0.3; // seconds
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
/** With landing help a key moves an unseen stick there and back, so a short tap
 *  is a small nudge. at, key: -1..1 */
export const follow = (at, key, dt) => at + clamp(key - at, -3.5 * dt, 3.5 * dt);
const NONE = { pitch: 0, side: 0, throttle: 0, go: false, owed: [0, 0], stick: [0, 0], want: null, trend: 0, since: [1, 1, 1], went: 9 };

/** Turn to an angle: press until it will coast there by itself. */
function turnTo(want, angle, rate, was, power, slack) {
  // letting go: a hard stop at full power while it turns fast, then a soft end;
  // and the engines need a moment to swing over
  const soft = 0.35 * power;
  const v = Math.abs(rate);
  const rest = angle + Math.sign(rate) * (v > soft ? (v * v) / (2 * power) + (0.35 * soft) / 2 : 0.35 * v) + rate * 0.06;
  const off = want - rest;
  if (was) return off * was > 0 ? was : 0;
  return Math.abs(off) > slack ? Math.sign(off) : 0;
}
/** Tap so that the stick, which follows the key with some delay, is on average
 *  where it is wanted. */
function tap(want, stick, owed, was, dt) {
  const due = clamp(owed + (want - stick) * dt, -0.4, 0.4);
  const e = want - stick + due * 2;
  if (was) return [e * was > 0 ? was : 0, due];
  return [Math.abs(e) > 0.35 ? Math.sign(e) : 0, due];
}

export function press(s, g, hold, dt) {
  const was = s.press || NONE;
  const out = { ...NONE, owed: [0, 0], stick: [0, 0], since: was.since.map((v) => v + dt), went: was.went + dt };
  if (s.held || s.end) return out;
  const settle = (i, before, now) => {
    if (now !== before && out.since[i] < SHORTEST) return before;
    if (now !== before) out.since[i] = 0;
    return now;
  };
  const power = turnPower(s);
  const rates = rateSoon(s);
  const slack = s.body === 'stack' ? 0.5 : BODY[s.body].turn / 14;
  ['pitch', 'side'].forEach((k, i) => {
    let now;
    if (hold) [now, out.owed[i]] = tap(hold[i], was.stick[i], was.owed[i], was[k], dt);
    else now = turnTo(g.aim[i], s[k], rates[i], was[k], power, slack);
    out[k] = settle(i, was[k], now);
    out.stick[i] = follow(was.stick[i], out[k], dt); // as it is if the keys are pressed
  });
  // the lever takes a while to get there, so aim for what will be wanted by then
  out.want = g.lit === false ? null : g.lever;
  if (out.want !== null && was.want !== null) out.trend = was.trend + (clamp((g.lever - was.want) / dt, -1.5, 1.5) - was.trend) * Math.min(dt / 0.15, 1);
  const lift = g.lit === false ? 0 : clamp(g.lever + out.trend * LEAD, 0, 1) - s.lever;
  out.throttle = settle(2, was.throttle, was.throttle ? (lift * was.throttle > 0 ? was.throttle : 0) : Math.abs(lift) > 0.08 ? Math.sign(lift) : 0);
  // one press lets the ship go or turns the engines on or off
  const due = s.body === 'stack' ? g.act && s.y > 25000 : g.lit !== undefined && g.lit !== s.lit;
  if (due && out.went > 0.5) { out.go = true; out.went = 0; }
  return out;
}
