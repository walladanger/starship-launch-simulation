/* Keyboard and game controller for flying the rocket. Reads both and returns
 * one set of wishes; what they mean for the vehicle is up to pilot.js. The
 * controller itself, PlayStation or Xbox, by cable or Bluetooth, is read by
 * viewer/input/gamepad.js.
 *
 * read() -> { pitch, side: -1..1, right and away from the viewer; throttle:
 *             -1..1; slide: the same as [right, away] for a ship that can slide,
 *             or null; setLever: 0..1 or undefined; plus things to do once }
 * device      'keyboard', or the make of the controller used last
 * label(what) the key or button for a thing to do once, as printed on it
 */
import { createPads, glyph, soft, FEEL } from '../input/gamepad.js';

/** The phone's own motor, for the moments a controller rumbles: short, since a
 *  phone buzzes at one strength only. Android needs the VIBRATE permission. */
export function buzzPattern(what) {
  const f = FEEL[what];
  if (!f || what === 'tap') return 0;
  return Math.round(Math.min(f.ms, Math.max(f.strong, f.weak) > 0.8 ? 450 : 160));
}
function phoneBuzz(what) {
  const ms = buzzPattern(what);
  try { if (ms && typeof navigator !== 'undefined') navigator.vibrate?.(ms); } catch { /* not allowed here */ }
}

const STEER = { arrowright: [1, 0], d: [1, 0], arrowleft: [-1, 0], a: [-1, 0], arrowup: [0, 1], w: [0, 1], arrowdown: [0, -1], s: [0, -1] };
const ONCE = { ' ': 'action', o: 'auto', backspace: 'rewind', enter: 'again', c: 'engines', f: 'help', y: 'leave', g: 'guide', x: 'crew' };
const HELD = new Set([...Object.keys(STEER), 'e', 'q', 'shift']);
const KEY_NAMES = { ' ': 'Space', backspace: 'Backspace', enter: 'Enter' };

/** The controller layout, by where the button sits. The left stick and the
 *  D-pad steer, R2/RT gives more power and L2/LT less. On a card the D-pad
 *  moves between its buttons instead (prev, next). */
export const PAD_LAYOUT = {
  south: 'action', // ✕ / A: let go, engines, or the button picked on a card
  east: 'rewind', // ○ / B: back 10 seconds
  west: 'engines', // □ / X
  north: 'auto', // △ / Y: autopilot
  l1: 'help', // L1 / LB: landing help
  r1: 'again', // R1 / RB: fly it again
  start: 'pause', // Options / Menu
  select: 'leave', // Share or Create / View: back to the film
};
const NAV = { left: 'prev', up: 'prev', right: 'next', down: 'next' };

/** onPad({ kind, name, connected }) when a controller comes or goes.
 *  motion: the phone's tilt (input/motion.js), added to the stick at the
 *  level it is set to, or null. */
export function createControls({ active, onOnce, onPad = () => {}, pads = createPads({ onChange: onPad }), motion = null, buzz = phoneBuzz }) {
  const keys = new Set();
  let device = 'keyboard';
  let padId = '';
  const typing = (n) => n && (n.tagName === 'INPUT' || n.tagName === 'TEXTAREA' || n.tagName === 'SELECT' || n.isContentEditable);
  if (typeof window !== 'undefined') {
    // before the viewer's own keys, which use some of the same letters
    window.addEventListener('keydown', (e) => {
      if (!active() || typing(e.target) || e.ctrlKey || e.altKey || e.metaKey) return;
      const k = e.key.toLowerCase();
      if (!HELD.has(k) && !Object.hasOwn(ONCE, k)) {
        if (k === 'v') e.stopImmediatePropagation(); // the fly camera wants the same keys
        return;
      }
      // Space and Enter still press a button someone has moved to
      if ((k === ' ' || k === 'enter') && e.target.tagName === 'BUTTON') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      device = 'keyboard';
      if (HELD.has(k)) keys.add(k);
      else if (!e.repeat) onOnce(ONCE[k]);
    }, true);
    window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()), true);
    window.addEventListener('blur', () => keys.clear());
  }

  function read() {
    let [pitch, side] = [0, 0];
    for (const k of keys) if (STEER[k]) { pitch += STEER[k][0]; side += STEER[k][1]; }
    let slide = [0, 0];
    if (keys.has('shift')) { slide = [pitch, side]; pitch = side = 0; }
    let throttle = (keys.has('e') ? 1 : 0) - (keys.has('q') ? 1 : 0);
    const pad = pads.poll();
    if (pad) {
      const d = pad.down;
      const [px, py, pt] = [soft(pad.lx) + (d.right ? 1 : 0) - (d.left ? 1 : 0), -soft(pad.ly) + (d.up ? 1 : 0) - (d.down ? 1 : 0), pad.r2 - pad.l2];
      pitch += px;
      side += py;
      throttle += pt;
      const [sx, sy] = [soft(pad.rx), -soft(pad.ry)];
      slide[0] += sx;
      slide[1] += sy;
      const pressed = (n) => pad.fresh[n];
      if (Object.keys(d).some(pressed) || px || py || sx || sy || Math.abs(pt) > 0.05) { device = pad.kind; padId = pad.id; }
      for (const n in PAD_LAYOUT) if (pressed(n)) onOnce(PAD_LAYOUT[n]);
      for (const n in NAV) if (pressed(n)) onOnce(NAV[n]);
    }
    const lv = motion?.mode;
    if (lv?.share) {
      const m = motion.read(lv);
      pitch += m.x * lv.share;
      side += m.y * lv.share;
    }
    const lim = (v) => Math.min(Math.max(v, -1), 1);
    return { pitch: lim(pitch), side: lim(side), throttle: lim(throttle), slide: slide[0] || slide[1] ? slide.map(lim) : null };
  }

  /** The key or button for a thing to do once, for whoever draws prompts:
   *  label('action') -> 'Space', '✕' or 'A', by what was used last. */
  function label(what, on = device) {
    if (on === 'keyboard') {
      const k = Object.keys(ONCE).find((key) => ONCE[key] === what);
      return k === undefined ? '' : KEY_NAMES[k] || k.toUpperCase();
    }
    const b = Object.keys(PAD_LAYOUT).find((n) => PAD_LAYOUT[n] === what);
    return b ? glyph(on, b, padId) : '';
  }

  return {
    read,
    label,
    rumble: (what) => {
      if (motion?.mode.buzz && pads.rumbleOn) buzz(what);
      return pads.rumble(what);
    },
    pads,
    clear: () => keys.clear(),
    get device() { return device; },
    get touched() { return keys.size > 0; },
  };
}
