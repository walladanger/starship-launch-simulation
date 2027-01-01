/* Tilt steering: the phone's own sensors as a second stick. Tilting the phone
 * (or turning it like a steering wheel) leans the rocket the way the left stick
 * does, so pilot/controls.js adds it to the stick and the controller, and the
 * rest of the viewer never knows the difference.
 *
 * The browser engine gives every page the phone's fused attitude
 * (deviceorientation) and its gyro (devicemotion), in Chrome and in the Android
 * WebView alike, with no permission to ask for. iPhones ask first:
 * motion.ask() has to run from a tap there.
 *
 *   const m = sharedMotion()   // one per page
 *   m.read(lv)   -> { x, y: -1..1, turn: deg/s about the vertical, swing }
 *                   x: right, y: away from you, as the stick has them;
 *                   lv: an entry of LEVELS (dead zone, full tilt, swing)
 *   m.swing      // degrees the phone has been turned flat since the last
 *                   recenter, + clockwise seen from above, at most SWING_MAX
 *   m.recenter() // the way the phone is held now counts as level
 *   m.on         // false until the phone has sent a reading
 *
 * How much the sensors do is one of LEVELS, kept on the phone:
 *   off     the stick and buttons only
 *   assist  a gentle lean from tilting, added to the stick
 *   tilt    tilting steers; the on-screen stick goes away
 *   full    tilt, and turning the phone flat swings the camera round the
 *           ship; the phone buzzes at ignition, liftoff, staging, touchdown
 *           and a crash
 *
 * "Level" is however the phone was held at the last recenter, because nobody
 * flies with a phone flat on a table. Angles are taken against the screen as
 * it is drawn (screen.orientation.angle), so turning the phone to landscape or
 * back to upright keeps right on the phone right on the screen.
 */

const D2R = Math.PI / 180;
const R2D = 180 / Math.PI;
const clamp = (v, a = -1, b = 1) => Math.min(Math.max(v, a), b);
const wrap = (a) => a - 360 * Math.round(a / 360);

/** Degrees of tilt that count as none, and that give a full push. */
export const TILT = { dead: 3, full: 22 };

/** The levels, in the order a tap goes through them. share: how much of the
 *  tilt reaches the stick; dead, full: degrees (see push). */
export const LEVELS = {
  off: { id: 'off', name: 'Off', share: 0 },
  assist: { id: 'assist', name: 'Assist', share: 0.5, dead: 5, full: 30 },
  tilt: { id: 'tilt', name: 'Tilt', share: 1, hideStick: true },
  full: { id: 'full', name: 'Full', share: 1, hideStick: true, swing: true, buzz: true },
};
export const ORDER = ['off', 'assist', 'tilt', 'full'];
export const nextLevel = (id) => ORDER[(ORDER.indexOf(id) + 1) % ORDER.length];
const LEVEL_KEY = 'starship.motion';
export function loadLevel(store = typeof localStorage !== 'undefined' ? localStorage : null) {
  try { const v = store?.getItem(LEVEL_KEY); return LEVELS[v] ? v : 'off'; } catch { return 'off'; }
}
export function saveLevel(id, store = typeof localStorage !== 'undefined' ? localStorage : null) {
  try { store?.setItem(LEVEL_KEY, id); } catch { /* storage may be blocked */ }
}

/** Degrees the camera may swing either way. */
export const SWING_MAX = 75;

/** A stick pushed on a screen whose camera has swung by `deg` round the
 *  ship, as the keys (which assume the camera has not swung) need it, so that
 *  right on the screen stays right for the ship. */
export function unswing({ x, y }, deg) {
  const a = deg * D2R;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return { x: x * c - y * s, y: x * s + y * c };
}

/** Which way is up, in the phone's own frame (x to its right edge, y to its
 *  top, z out of the screen), from the fused angles of deviceorientation. */
export function upOf(beta, gamma) {
  const [b, g] = [beta * D2R, gamma * D2R];
  return [-Math.cos(b) * Math.sin(g), Math.sin(b), Math.cos(b) * Math.cos(g)];
}

/** The same vector against the screen as drawn: angle is screen.orientation
 *  .angle (0 upright, 90 turned left into landscape, 270 turned right). */
export function toScreen([x, y, z], angle = 0) {
  const a = angle * D2R;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return [x * c - y * s, x * s + y * c, z];
}

/** How the phone is held, as two angles against the screen: roll leans the
 *  right edge up (+), pitch tips the top towards you (+). */
export function attitude([x, y, z]) {
  return { roll: Math.asin(clamp(x)) * R2D, pitch: Math.atan2(y, z) * R2D };
}

/** Degrees past level to a push of -1..1: nothing inside the dead zone, then a
 *  gentle start, so small corrections are possible. */
export function push(deg, { dead = TILT.dead, full = TILT.full } = {}) {
  const a = Math.abs(deg);
  if (a <= dead) return 0;
  return Math.sign(deg) * Math.min((a - dead) / (full - dead), 1) ** 1.4;
}

/** The stick the phone makes: now and level are attitude() results. */
export function stickOf(now, level, opts) {
  return {
    x: push(-(now.roll - level.roll), opts), // right edge down steers right
    y: push(-wrap(now.pitch - level.pitch), opts), // top tipped away pushes forward
  };
}

/** Turn rate about the vertical, deg/s, + anticlockwise seen from above.
 *  rate: devicemotion rotationRate { alpha: about z, beta: about x, gamma:
 *  about y }, up: upOf() in the phone's frame. */
export function turnOf(rate, up) {
  if (!rate) return 0;
  return (rate.beta || 0) * up[0] + (rate.gamma || 0) * up[1] + (rate.alpha || 0) * up[2];
}

export function createMotion({ win = typeof window !== 'undefined' ? window : null, smooth = 0.25, persist = false } = {}) {
  let mode = persist ? loadLevel() : 'off';
  const watchers = new Set();
  let up = null; // smoothed, in the phone's frame
  let level = null;
  let turn = 0;
  let swing = 0;
  let lastMotion = null;
  let wantLevel = true;
  const angle = () => {
    const o = win?.screen?.orientation;
    if (o && typeof o.angle === 'number') return o.angle;
    return typeof win?.orientation === 'number' ? (win.orientation + 360) % 360 : 0;
  };
  const screenAttitude = () => attitude(toScreen(up, angle()));

  function onOrient(e) {
    if (e.beta == null || e.gamma == null) return;
    const u = upOf(e.beta, e.gamma);
    up = up ? up.map((v, i) => v + (u[i] - v) * smooth) : u;
    if (wantLevel) { level = screenAttitude(); wantLevel = false; }
  }
  function onMotion(e) {
    if (!up) return;
    const t = turnOf(e.rotationRate, up);
    turn += (t - turn) * smooth;
    // seconds since the last reading; Chrome gives the interval in ms
    const now = e.timeStamp ?? null;
    let dt = now != null && lastMotion != null ? (now - lastMotion) / 1000 : (e.interval || 16) / 1000;
    lastMotion = now;
    if (!(dt > 0) || dt > 0.25) dt = 0.016;
    // clockwise seen from above is +: the camera goes the other way round the
    // ship, so it looks as if the ship turned with the phone
    if (Math.abs(t) > 2) swing = clamp(swing - t * dt, -SWING_MAX, SWING_MAX);
  }
  // a new screen angle changes what "level" means
  const onTurnScreen = () => { wantLevel = true; };

  let listening = false;
  function listen() {
    if (listening || !win) return;
    listening = true;
    win.addEventListener('deviceorientation', onOrient);
    win.addEventListener('devicemotion', onMotion);
    win.screen?.orientation?.addEventListener?.('change', onTurnScreen);
    win.addEventListener('orientationchange', onTurnScreen);
  }
  listen();

  return {
    read(lv = LEVELS.tilt) {
      if (!up || !level) return { x: 0, y: 0, turn: 0, swing: 0 };
      const opts = { dead: lv.dead ?? TILT.dead, full: lv.full ?? TILT.full };
      const stick = stickOf(screenAttitude(), level, opts);
      const sw = lv.swing ? swing : 0;
      return { ...(sw ? unswing(stick, sw) : stick), turn, swing: sw };
    },
    recenter() { swing = 0; wantLevel = true; if (up) { level = screenAttitude(); wantLevel = false; } },
    get swing() { return swing; },
    get attitude() { return up ? screenAttitude() : null; },
    get angle() { return angle(); },
    /** iPhones and iPads only send readings after this runs from a tap. */
    async ask() {
      const need = win?.DeviceOrientationEvent?.requestPermission;
      if (typeof need !== 'function') return true;
      try { return (await need.call(win.DeviceOrientationEvent)) === 'granted'; } catch { return false; }
    },
    get on() { return !!up; },
    /** How much the sensors do now: an entry of LEVELS. */
    get mode() { return LEVELS[mode]; },
    setMode(id) {
      if (!LEVELS[id] || id === mode) return;
      mode = id;
      if (persist) saveLevel(id);
      this.recenter();
      for (const f of watchers) f(LEVELS[id]);
    },
    onMode(f) { watchers.add(f); return () => watchers.delete(f); },
  };
}

let shared = null;
/** The one motion reader of the page, made the first time it is asked for. */
export function sharedMotion() {
  if (!shared) shared = createMotion({ persist: true });
  return shared;
}
