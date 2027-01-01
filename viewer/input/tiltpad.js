/* The on-screen switch for tilt steering (input/motion.js): one round button on
 * the left, above the stick, that steps through Off, Assist, Tilt and Full, and
 * a Level button under it that makes the way the phone is held now count as
 * level. Shown with the other touch controls while flying.
 *
 *   createTiltPad({ motion, shown, debug })
 *     shown()  true while the flying controls are on screen
 *     debug    true draws the raw readings (?motion=debug), to check a phone
 *
 * At Tilt and Full the on-screen stick goes away (body.tilt-steer), since
 * tilting does its job; a controller and the keys still work beside it.
 */
import { LEVELS, nextLevel } from './motion.js';

const CSS = `
#tiltpad{position:fixed;z-index:56;left:calc(70px + env(safe-area-inset-left));bottom:calc(196px + env(safe-area-inset-bottom));
  display:flex;flex-direction:column;align-items:center;gap:8px;pointer-events:none;font:600 13px/1 system-ui,"Segoe UI",sans-serif;color:#eef2f6;
  -webkit-user-select:none;user-select:none}
#tiltpad[hidden]{display:none}
#tiltpad button{pointer-events:auto;touch-action:none;border:2px solid rgba(255,255,255,.3);background:rgba(10,14,20,.42);color:inherit;font:inherit}
#tiltpad .mode{width:66px;height:66px;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px}
#tiltpad .mode small{font-size:10px;font-weight:500;opacity:.75;letter-spacing:.04em}
#tiltpad .mode.live{border-color:rgba(120,200,255,.8);background:rgba(20,60,100,.45)}
#tiltpad .zero{min-width:58px;height:34px;border-radius:10px;font-size:12px}
#tiltpad .zero[hidden]{display:none}
#tiltpad button.on{background:rgba(255,255,255,.35)}
#tiltpad .dbg{pointer-events:none;white-space:pre;font:500 11px/1.35 ui-monospace,Consolas,monospace;background:rgba(0,0,0,.55);padding:6px 8px;border-radius:6px}
body.tilt-steer #touch .stick{display:none}
@media (orientation:portrait){#tiltpad{left:calc(43px + env(safe-area-inset-left));bottom:calc(160px + env(safe-area-inset-bottom))}}`;

export function createTiltPad({ motion, shown, debug = false }) {
  const style = document.createElement('style');
  style.textContent = CSS;
  document.head.appendChild(style);
  const root = document.createElement('div');
  root.id = 'tiltpad';
  root.dataset.code = 'viewer/input/tiltpad.js'; // a note about this switch names this file
  root.hidden = true;

  const mode = document.createElement('button');
  mode.type = 'button';
  mode.className = 'mode';
  mode.tabIndex = -1;
  mode.title = 'Tilt steering: Off, Assist, Tilt, Full';
  const zero = document.createElement('button');
  zero.type = 'button';
  zero.className = 'zero';
  zero.tabIndex = -1;
  zero.textContent = 'Level';
  zero.title = 'Hold the phone the way you like, then tap: that counts as level';
  root.append(mode, zero);
  let dbg = null;
  if (debug) {
    dbg = document.createElement('div');
    dbg.className = 'dbg';
    root.append(dbg);
  }
  document.body.appendChild(root);

  const tap = (b, f) => {
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      b.classList.add('on');
      f();
    });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => b.classList.remove('on'));
    b.addEventListener('click', (e) => e.preventDefault());
  };
  tap(mode, async () => {
    const to = nextLevel(motion.mode.id);
    if (to !== 'off' && !(await motion.ask())) return; // an iPhone that said no
    motion.setMode(to);
  });
  tap(zero, () => motion.recenter());

  function draw(lv = motion.mode) {
    mode.innerHTML = '';
    const top = document.createElement('span');
    top.textContent = lv.id === 'off' ? 'Tilt' : lv.name;
    const sub = document.createElement('small');
    sub.textContent = lv.id === 'off' ? 'off' : motion.on ? 'on' : 'no sensor';
    mode.append(top, sub);
    mode.classList.toggle('live', lv.id !== 'off');
    zero.hidden = lv.id === 'off';
  }
  motion.onMode(draw);
  draw();

  let was = null;
  const tick = () => {
    const show = !!shown();
    root.hidden = !show;
    document.body.classList.toggle('tilt-steer', show && !!motion.mode.hideStick);
    if (show && motion.on !== was) { was = motion.on; draw(); }
    if (dbg && show) {
      const a = motion.attitude;
      const r = motion.read(motion.mode.share ? motion.mode : LEVELS.tilt);
      dbg.textContent = a
        ? `screen ${motion.angle}°\nroll ${a.roll.toFixed(1)} pitch ${a.pitch.toFixed(1)}\nx ${r.x.toFixed(2)} y ${r.y.toFixed(2)}\nturn ${r.turn.toFixed(0)}°/s swing ${motion.swing.toFixed(0)}°`
        : 'no readings yet';
    }
  };
  setInterval(tick, 100);
  tick();
  return { root, draw };
}
