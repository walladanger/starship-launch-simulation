/* Keyboard and gamepad for flying the rocket. Reads both and returns one set of
 * wishes; what they mean for the vehicle is up to pilot.js.
 *
 * read() -> { pitch, side: -1..1, right and away from the viewer; throttle:
 *             -1..1; slide: the same as [right, away] for a ship that can slide,
 *             or null; setLever: 0..1 or undefined; plus things to do once }
 */
const STEER = { arrowright: [1, 0], d: [1, 0], arrowleft: [-1, 0], a: [-1, 0], arrowup: [0, 1], w: [0, 1], arrowdown: [0, -1], s: [0, -1] };
const ONCE = { ' ': 'action', o: 'auto', backspace: 'rewind', enter: 'again', c: 'engines', f: 'help', y: 'leave', x: 'crew' };
const HELD = new Set([...Object.keys(STEER), 'e', 'q', 'shift']);
const BUTTONS = { 0: 'action', 2: 'engines', 3: 'auto', 1: 'rewind', 4: 'help', 9: 'pause', 8: 'leave' }; // A X Y B, left shoulder, start, back

export function createControls({ active, onOnce }) {
  const keys = new Set();
  let padWas = [];
  const typing = (n) => n && (n.tagName === 'INPUT' || n.tagName === 'TEXTAREA' || n.tagName === 'SELECT' || n.isContentEditable);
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
    if (HELD.has(k)) keys.add(k);
    else if (!e.repeat) onOnce(ONCE[k]);
  }, true);
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()), true);
  window.addEventListener('blur', () => keys.clear());

  const soft = (v) => (Math.abs(v) < 0.14 ? 0 : Math.sign(v) * ((Math.abs(v) - 0.14) / 0.86) ** 1.5);
  function read() {
    let [pitch, side] = [0, 0];
    for (const k of keys) if (STEER[k]) { pitch += STEER[k][0]; side += STEER[k][1]; }
    let slide = [0, 0];
    if (keys.has('shift')) { slide = [pitch, side]; pitch = side = 0; }
    let throttle = (keys.has('e') ? 1 : 0) - (keys.has('q') ? 1 : 0);
    const pad = [...(navigator.getGamepads?.() || [])].find((p) => p && p.connected);
    if (pad) {
      pitch += soft(pad.axes[0] || 0);
      side -= soft(pad.axes[1] || 0);
      slide[0] += soft(pad.axes[2] || 0);
      slide[1] -= soft(pad.axes[3] || 0);
      throttle += (pad.buttons[7]?.value || 0) - (pad.buttons[6]?.value || 0);
      const down = pad.buttons.map((b) => b.pressed);
      for (const i in BUTTONS) if (down[i] && !padWas[i]) onOnce(BUTTONS[i]);
      padWas = down;
    }
    const lim = (v) => Math.min(Math.max(v, -1), 1);
    return { pitch: lim(pitch), side: lim(side), throttle: lim(throttle), slide: slide[0] || slide[1] ? slide.map(lim) : null };
  }
  return { read, clear: () => keys.clear(), get touched() { return keys.size > 0; } };
}
