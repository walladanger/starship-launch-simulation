/* Touch controls for phones, tablets and touch screens. They press the same
 * keys a keyboard would, so every part of the viewer that already listens for
 * keys (flying the rocket, walking, the fly camera) works by touch without
 * knowing about it, and a controller still works beside it.
 *
 *   createTouch({ canvas, mode, force })
 *     mode()  -> 'pilot', 'walk', 'fly', 'film' or null: which controls to show
 *     force   true shows them on a mouse computer too (?touch=1)
 *
 * On screen, only while a mode is active:
 *   left   a stick: W A S D, eight ways
 *   right  pilot: Go (Space), more and less power (E, Q) and a row of the
 *                 things done once (engines, autopilot, help, back 10 s,
 *                 again, leave)
 *          walk:  run (Shift), fly (F), exit (Escape); flying adds up and
 *                 down (E, Q)
 * A small round Note button on the right edge, in every mode including the
 * film, starts a note as N does, wherever notes can be saved (the Windows app,
 * the Android app); elsewhere it stays hidden.
 * Two fingers on the picture zoom (the mouse wheel's job).
 * Held upright, the stick and buttons shrink and the buttons stack in two
 * columns, so a narrow phone screen fits both.
 */

/** Which of W A S D a stick held at (x, y) presses. x right, y down, both
 *  -1..1 as a share of the stick's reach. Past DEAD on an axis presses its key,
 *  so a diagonal presses two. */
export const DEAD = 0.38;
export function stickKeys(x, y) {
  const keys = [];
  if (Math.hypot(x, y) < DEAD) return keys;
  if (y < -DEAD) keys.push('w');
  if (y > DEAD) keys.push('s');
  if (x < -DEAD) keys.push('a');
  if (x > DEAD) keys.push('d');
  return keys;
}

/** Each button: the key it presses, its label, and whether it is held (down
 *  while the finger is) or pressed once. */
export const LAYOUTS = {
  film: [], // only the Note button
  pilot: [
    { key: ' ', label: 'Go', big: true },
    { key: 'e', label: 'Power +', hold: true },
    { key: 'q', label: 'Power −', hold: true },
    { key: 'c', label: 'Engines', small: true },
    { key: 'o', label: 'Auto', small: true },
    { key: 'f', label: 'Help', small: true },
    { key: 'Backspace', label: '−10 s', small: true },
    { key: 'Enter', label: 'Again', small: true },
    { key: 'y', label: 'Leave', small: true },
  ],
  walk: [
    { key: 'Shift', label: 'Run', hold: true },
    { key: 'f', label: 'Fly' },
    { key: 'Escape', label: 'Exit', small: true },
  ],
  fly: [
    { key: 'e', label: 'Up', hold: true },
    { key: 'q', label: 'Down', hold: true },
    { key: 'Shift', label: 'Fast', hold: true },
    { key: 'f', label: 'Land' },
    { key: 'Escape', label: 'Exit', small: true },
  ],
};

const CODES = { ' ': 'Space', Backspace: 'Backspace', Enter: 'Enter', Shift: 'ShiftLeft', Escape: 'Escape' };
const codeOf = (key) => CODES[key] || `Key${key.toUpperCase()}`;

/** Press or let go of a key, as the keyboard would. */
export function sendKey(type, key, target = window) {
  target.dispatchEvent(new KeyboardEvent(type, { key, code: codeOf(key), bubbles: true, cancelable: true }));
}

const CSS = `
#touch{position:fixed;inset:0;z-index:55;pointer-events:none;font:600 14px/1 system-ui,"Segoe UI",sans-serif;color:#eef2f6;
  -webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
#touch[hidden],#touch [hidden]{display:none}
#touch .stick{position:absolute;left:calc(28px + env(safe-area-inset-left));bottom:calc(28px + env(safe-area-inset-bottom));
  width:150px;height:150px;border-radius:50%;background:rgba(10,14,20,.38);border:2px solid rgba(255,255,255,.28);pointer-events:auto;touch-action:none}
#touch .knob{position:absolute;left:50%;top:50%;width:62px;height:62px;margin:-31px 0 0 -31px;border-radius:50%;
  background:rgba(255,255,255,.32);border:2px solid rgba(255,255,255,.5)}
#touch .pad{position:absolute;right:calc(24px + env(safe-area-inset-right));bottom:calc(24px + env(safe-area-inset-bottom));
  display:grid;grid-template-columns:repeat(3,auto);gap:10px;justify-items:end;align-items:end;pointer-events:none}
#touch .row{grid-column:1/-1;display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px;max-width:330px}
#touch button{pointer-events:auto;touch-action:none;min-width:64px;min-height:56px;padding:0 14px;border-radius:14px;
  background:rgba(10,14,20,.42);border:2px solid rgba(255,255,255,.3);color:inherit;font:inherit}
#touch button.small{min-width:54px;min-height:42px;font-size:12px;border-radius:10px;padding:0 10px}
#touch button.big{width:96px;height:96px;border-radius:50%;font-size:18px;border-color:rgba(255,120,80,.75);background:rgba(120,30,10,.42)}
#touch button.on{background:rgba(255,255,255,.35)}
#touch button.note{position:absolute;right:calc(18px + env(safe-area-inset-right));top:30%;
  width:48px;height:48px;min-width:0;min-height:0;padding:0;border-radius:50%;font-size:11px}
#c{touch-action:none}
@media (orientation:portrait){
  #touch .stick{width:120px;height:120px;left:calc(16px + env(safe-area-inset-left));bottom:calc(24px + env(safe-area-inset-bottom))}
  #touch .knob{width:50px;height:50px;margin:-25px 0 0 -25px}
  #touch .pad{right:calc(14px + env(safe-area-inset-right));bottom:calc(20px + env(safe-area-inset-bottom));grid-template-columns:repeat(2,auto);gap:8px}
  #touch .row{max-width:190px;gap:6px}
  #touch button{min-width:58px;min-height:50px}
  #touch button.big{width:80px;height:80px;font-size:16px}
}`;

export function createTouch({ canvas, mode, force = false }) {
  const style = document.createElement('style');
  style.id = 'touchCss';
  style.textContent = CSS;
  document.head.appendChild(style);
  const root = document.createElement('div');
  root.id = 'touch';
  root.dataset.code = 'viewer/input/touch.js'; // a note about these controls names this file
  root.hidden = true;
  document.body.appendChild(root);

  const held = new Set(); // keys this file holds down
  const press = (key) => { if (!held.has(key)) { held.add(key); sendKey('keydown', key); } };
  const lift = (key) => { if (held.delete(key)) sendKey('keyup', key); };
  const liftAll = () => { for (const k of [...held]) lift(k); };

  // ---- stick
  const stick = document.createElement('div');
  stick.className = 'stick';
  const knob = document.createElement('div');
  knob.className = 'knob';
  stick.append(knob);
  let stickId = null;
  let stickHeld = [];
  const moveStick = (e) => {
    const r = stick.getBoundingClientRect();
    const reach = r.width / 2;
    let x = (e.clientX - r.left - reach) / reach;
    let y = (e.clientY - r.top - reach) / reach;
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    knob.style.transform = `translate(${x * reach * 0.6}px,${y * reach * 0.6}px)`;
    const now = stickKeys(x, y);
    for (const k of stickHeld) if (!now.includes(k)) lift(k);
    for (const k of now) press(k);
    stickHeld = now;
  };
  const releaseStick = () => {
    stickId = null;
    knob.style.transform = '';
    for (const k of stickHeld) lift(k);
    stickHeld = [];
  };
  stick.addEventListener('pointerdown', (e) => {
    if (stickId !== null) return;
    stickId = e.pointerId;
    stick.setPointerCapture(e.pointerId);
    moveStick(e);
    e.preventDefault();
  });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === stickId) moveStick(e); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    stick.addEventListener(t, (e) => { if (e.pointerId === stickId) releaseStick(); });
  }

  // ---- buttons
  const pad = document.createElement('div');
  pad.className = 'pad';
  root.append(stick, pad);
  function button({ key, label, hold, big, small }) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.tabIndex = -1; // never takes the keyboard's focus, so Space stays with the viewer
    if (big) b.classList.add('big');
    if (small) b.classList.add('small');
    let id = null;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (id !== null) return;
      id = e.pointerId;
      b.setPointerCapture(e.pointerId);
      b.classList.add('on');
      if (hold) press(key);
      else { sendKey('keydown', key); sendKey('keyup', key); }
    });
    const up = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      b.classList.remove('on');
      if (hold) lift(key);
    };
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, up);
    b.addEventListener('click', (e) => e.preventDefault()); // the press already happened
    return b;
  }
  // ---- the Note button: N, for the notes tool (viewer/annotate)
  const note = document.createElement('button');
  note.type = 'button';
  note.className = 'note';
  note.textContent = 'Note';
  note.title = 'Add a note (N)';
  note.tabIndex = -1;
  note.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    note.classList.add('on');
    sendKey('keydown', 'n');
    sendKey('keyup', 'n');
  });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) note.addEventListener(t, () => note.classList.remove('on'));
  note.addEventListener('click', (e) => e.preventDefault());
  root.append(note);

  let shown = null;
  function show(m) {
    if (m === shown) return;
    shown = m;
    releaseStick();
    liftAll();
    root.hidden = !m;
    if (!m) return;
    note.hidden = !window.BRAIN?.notes; // notes need somewhere to be saved
    stick.hidden = m === 'film';
    const items = LAYOUTS[m];
    const row = document.createElement('div');
    row.className = 'row';
    const main = items.filter((i) => !i.small).map(button);
    row.append(...items.filter((i) => i.small).map(button));
    pad.replaceChildren(row, ...main.reverse());
  }

  // ---- two fingers on the picture zoom, as the wheel does
  const fingers = new Map();
  let spread = 0;
  const gap = () => {
    const [a, b] = [...fingers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  window.addEventListener('pointerdown', (e) => {
    if (e.target !== canvas || e.pointerType !== 'touch') return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size === 2) spread = gap();
  }, true);
  window.addEventListener('pointermove', (e) => {
    if (!fingers.has(e.pointerId)) return;
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (fingers.size < 2) return;
    e.stopPropagation(); // two fingers zoom, they do not also turn the view
    const now = gap();
    if (Math.abs(now - spread) < spread * 0.06) return;
    canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: now > spread ? -100 : 100, bubbles: true, cancelable: true }));
    spread = now;
  }, true);
  const off = (e) => fingers.delete(e.pointerId);
  window.addEventListener('pointerup', off, true);
  window.addEventListener('pointercancel', off, true);
  window.addEventListener('blur', () => { releaseStick(); liftAll(); });

  // ---- on for touch screens; a computer gets them once it is touched
  let on = force || matchMedia('(pointer: coarse)').matches;
  window.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') on = true; }, true);
  const tick = () => {
    let m = on ? mode() : null;
    if (m === 'film' && !window.BRAIN?.notes) m = null;
    show(m && LAYOUTS[m] ? m : null);
  };
  setInterval(tick, 200);
  tick();

  return { root, show, get mode() { return shown; }, held };
}
