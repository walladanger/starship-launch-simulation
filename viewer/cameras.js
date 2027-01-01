/* Named launch cameras: fixed ones on the ground, and ones that ride on the
 * vehicles. Each is a pure function of the flight at one moment, so any view
 * can be scrubbed or recorded. 'film' is the edited sequence in anim.js.
 *
 * place(flight, frame) returns { pos, target, up, fov }, or null when the view
 * has nothing to show. frame(vehicle, [x, y, z]) turns a point on a vehicle
 * (metres from its base, nose along +Y) into a point in the scene.
 * A view with `vehicle` is always about that one; with `rides`, it moves along.
 * `about` is the line the camera panel shows under its name.
 */
import { FLIGHT, landing, BODY, SCALE, SOLO } from './flight.js';
import { SITE } from './flights/hop.js';

const D2R = Math.PI / 180;
const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
const smooth = (u) => u * u * (3 - 2 * u);
const mix = (a, b, u) => a.map((v, i) => v + (b[i] - v) * u);
/* Middle of each vehicle, metres above its base. */
const MIDDLE = {
  get stack() { return BODY?.booster ? 0.49 * (BODY.booster.height + BODY.ship.height) : 60; },
  get booster() { return BODY?.booster ? 0.5 * BODY.booster.height : 36; },
  get ship() { return BODY ? 0.5 * BODY.ship.height : 25; },
};
const wide = () => (BODY ? BODY.dia / 9 : 1);
const TOWER = [-10, 80, -4];

/** Middle of whatever is flying near the pad, and how much we look at it: all
 *  of it while it is close, none once it is far out of sight. */
function overPad(f, frame, reach = 24000) {
  if (SOLO) {
    // it goes straight up from here, so stay on it all the way
    const p = frame('ship', [0, MIDDLE.ship, 0]);
    return { p, near: 1, aim: p };
  }
  const p = frame('booster', [0, f.separated ? MIDDLE.booster : MIDDLE.stack, 0]);
  const near = 1 - smooth(clamp((Math.hypot(...p) - reach * 0.7) / (reach * 0.3), 0, 1));
  return { p, near, aim: mix(TOWER, p, near) };
}

/** Lens that keeps `size` metres in frame. */
const zoom = (pos, target, size, min, max) =>
  clamp((2 * Math.atan(size / 2 / Math.hypot(...pos.map((v, i) => v - target[i])))) / D2R, min, max);

const fixed = (pos, size0, min, max0, reach) => (f, frame) => {
  let [size, max] = [size0, max0];
  const { aim, near } = overPad(f, frame, reach);
  size *= SOLO ? 0.55 : SCALE;
  max = Math.max(max, Math.min(max * SCALE, 40));
  const fov = max + (zoom(pos, aim, size, min, max) - max) * near;
  // aim a little low, which lifts the vehicle clear of the graphics
  const drop = Math.hypot(...pos.map((v, i) => v - aim[i])) * Math.tan((fov * D2R) / 2) * 0.3;
  return { pos, target: [aim[0], aim[1] - drop, aim[2]], up: [0, 1, 0], fov };
};

const onboard = (who, at, look, up, fov) => (f, frame) => {
  const pos = frame(who, at);
  const base = frame(who, [0, 0, 0]);
  return { pos, target: frame(who, look), up: frame(who, up).map((v, i) => v - base[i]), fov };
};

export const VIEWS = [
  { id: 'film', name: 'Film', about: 'The edited broadcast, cutting between the best shots.' },
  { id: 'track', name: 'Tracking camera', about: 'Long lens 2.6 km away that follows the climb.', place: fixed([2440, 14, -890], 230, 1.6, 7, 60000) },
  { id: 'pad', name: 'Pad close-up', about: 'Tight on the launch mount, the flame and the deluge.', place: fixed([600, 40, -450], 230, 10, 18, 9000) },
  { id: 'tower', name: 'Top of the tower', about: 'Looks down from the tower as the rocket rises past.', place: (f, frame) => {
    const { aim, near } = overPad(f, frame, 9000);
    const pos = [-7, 156, -13];
    return { pos, target: mix([0, 60, 0], aim, near), up: [0, 1, 0], fov: 62 };
  } },
  { id: 'wide', name: 'Wide from the south', about: 'The whole site, from the beach to the tower.', place: fixed([1050, 26, 1250], 560, 14, 22, 14000) },
  { id: 'chase', name: 'Chase', about: 'Flies behind whichever vehicle has the action.', rides: true, place: (f, frame) => {
    const who = f.focus;
    const mid = who === 'ship' ? MIDDLE.ship : f.separated ? MIDDLE.booster : MIDDLE.stack;
    const target = frame(who, [0, mid, 0]);
    const d = (who === 'ship' && f.separated ? 125 : f.separated ? 165 : 270) * SCALE;
    // high up it looks down a little, so the Earth is behind the vehicle
    const rise = 0.16 + 0.34 * smooth(clamp((target[1] - 20000) / 40000, 0, 1));
    const pos = [target[0] - d * 0.72, target[1] + d * rise, target[2] + d * 0.68];
    pos[1] = Math.max(pos[1], 6);
    return { pos, target, up: [0, 1, 0], fov: 38 };
  } },
  { id: 'booster', name: 'On the booster', about: 'Rides on Super Heavy, looking down its side.', vehicle: 'booster', rides: true, place: (f, frame) => onboard('booster', [0, BODY ? BODY.booster.height - 10 : 61, -1.9 - 4.5 * wide()], [0, 0, -4 - 4.5 * wide()], [0, 0, -1], 72)(f, frame) },
  { id: 'ship', name: 'On the ship', about: 'Rides on Starship, looking down past the flaps.', vehicle: 'ship', rides: true, place: (f, frame) => { const w = wide(); return onboard('ship', [2.6 * w, BODY ? 0.65 * BODY.ship.height : 33, -5.6 * w], [6.2 * w, 6, -1.2 * w], [0, 0, -1], 72)(f, frame); } },
  { id: 'engines', name: 'Engines', about: 'Beside the engine bells, watching the flame.', rides: true, place: (f, frame) => {
    const who = f.focus;
    const k = (who === 'ship' ? 0.9 : 1) * wide();
    return onboard(who, [3.4 * k, -10 * k, 12.6 * k], [0, 1.5, 0], [0, 1, 0], 50)(f, frame);
  } },
  { id: 'landing', name: 'Ship landing', about: 'Waits where the ship comes down, on the barge or in the arms.', vehicle: 'ship', place: (f, frame) => {
    if (SOLO) {
      const p = frame('ship', [0, MIDDLE.ship, 0]);
      const pos = [SITE.pad + 175, 7, SITE.z + 190];
      return { pos, target: p, up: [0, 1, 0], fov: zoom(pos, p, 105, 3, 34) };
    }
    const x = FLIGHT.downrange;
    const p = frame('ship', [0, MIDDLE.ship, 0]);
    if (landing === 'tower') {
      // level with the arms, looking in between them
      const spot = [x, FLIGHT.hang + MIDDLE.ship, FLIGHT.across];
      const from = [x + 235, 70, FLIGHT.across + 120];
      const close = 1 - smooth(clamp((Math.hypot(...p.map((v, i) => v - spot[i])) - 6000) / 5000, 0, 1));
      const at = mix(spot, p, f.separated ? close : 0);
      return { pos: from, target: at, up: [0, 1, 0], fov: zoom(from, at, 125, 5, 30) };
    }
    // over the barge to the launch site on the horizon, as in the film
    const pos = [x + 1700, 40, -26];
    const near = 1 - smooth(clamp((Math.hypot(p[0] - x, p[1], p[2]) - 9000) / 5000, 0, 1));
    const target = mix([x, 22, 0], p, f.separated ? near : 0);
    return { pos, target, up: [0, 1, 0], fov: zoom(pos, target, 135, 4, 30) };
  } },
];
