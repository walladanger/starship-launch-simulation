/* Moving round a menu with a game controller: the D-pad or left stick moves
 * to the nearest button that way, the bottom face button (✕ / A) presses it,
 * and the right one (○ / B) goes back. Left and right move a slider, the
 * bottom button takes a list's next choice, and the right stick scrolls. For the start screens of the desktop
 * and Android apps, which are plain pages of buttons.
 *
 * Written as a plain script with no imports or exports, so a page can load it
 * with <script src> as well as import it: it puts StarshipPadNav on the window.
 * The Android app (walladanger/Starship-Launch-Android) keeps a copy in
 * shell/padnav.js; change both.
 *
 *   const nav = StarshipPadNav.start({ root, onBack })   // stop with nav.stop()
 *   StarshipPadNav.nearest(from, rects, 'down')           // the choice, for tests
 *
 * Reads the standard layout (w3c.github.io/gamepad): 0 bottom, 1 right,
 * 12-15 D-pad up, down, left, right; axes 0 and 1 the left stick.
 */
(() => {
  const SELECT = 'button, a[href], input:not([type=number]), select, textarea, [tabindex]:not([tabindex="-1"]), [role="button"]';
  const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
  const FIRST = 0.4; // seconds a held direction waits before it repeats
  const AGAIN = 0.16;

  const centre = (r) => [r.left + r.width / 2, r.top + r.height / 2];

  /** Of rects (with .left .top .width .height), the index of the nearest one in
   *  direction dir from rect from, or -1. Nearest counts distance along the
   *  way twice as cheap as distance across it, so a button straight below
   *  beats one far off to the side. */
  function nearest(from, rects, dir) {
    const [dx, dy] = DIRS[dir];
    const [fx, fy] = centre(from);
    let best = -1;
    let score = Infinity;
    rects.forEach((r, i) => {
      if (r === from) return;
      const [x, y] = centre(r);
      const along = (x - fx) * dx + (y - fy) * dy;
      if (along <= 2) return; // not that way
      // edges facing each other, so wide buttons next to narrow ones line up
      const gap = dx ? Math.max(0, Math.max(r.top, from.top) - Math.min(r.top + r.height, from.top + from.height))
        : Math.max(0, Math.max(r.left, from.left) - Math.min(r.left + r.width, from.left + from.width));
      const across = dx ? Math.abs(y - fy) : Math.abs(x - fx);
      if (gap > 0 && across > along * 1.5) return; // far more across than along: not that way
      const s = along + 2 * (gap > 0 ? across : across * 0.25);
      if (s < score) { score = s; best = i; }
    });
    return best;
  }

  /** What to measure and mark: a hidden radio button, a switch or a list goes by its label. */
  const boxOf = (el) => (el.matches('input[type=radio], input[type=checkbox], select') && el.closest('label')) || el;
  const shown = (el) => {
    if (el.disabled || el.closest('[hidden], [inert], dialog:not([open])')) return false;
    const r = boxOf(el).getBoundingClientRect();
    return r.width > 1 && r.height > 1 && (el.checkVisibility ? boxOf(el).checkVisibility({ visibilityProperty: true }) : true);
  };

  const STYLE = '.padnav-focus{outline:3px solid #ff8a5c!important;outline-offset:3px!important}';

  function start({ root = document, onBack, win = window, nav = navigator } = {}) {
    const doc = win.document;
    if (!doc.getElementById('padnav-style')) {
      const s = doc.createElement('style');
      s.id = 'padnav-style';
      s.textContent = STYLE;
      doc.head.append(s);
    }
    let marked = null;
    const mark = (el) => {
      marked?.classList.remove('padnav-focus');
      marked = el && boxOf(el);
      marked?.classList.add('padnav-focus');
    };
    const clear = () => mark(null);
    win.addEventListener('pointerdown', clear, true); // the mouse or a finger takes over
    win.addEventListener('keydown', clear, true);

    const items = () => [...root.querySelectorAll(SELECT)].filter(shown);
    const current = (list) => {
      const a = doc.activeElement;
      return list.includes(a) ? a : list.find((el) => el.hasAttribute('autofocus')) || null;
    };
    function move(dir) {
      const list = items();
      if (!list.length) return;
      const from = current(list);
      let to = from;
      if (!from) to = list[0];
      else if (from.type === 'range' && DIRS[dir][0]) return slide(from, DIRS[dir][0]);
      else {
        const rects = list.map((el) => boxOf(el).getBoundingClientRect());
        const i = nearest(rects[list.indexOf(from)], rects, dir);
        if (i >= 0) to = list[i];
      }
      to.focus({ preventScroll: true, focusVisible: true });
      boxOf(to).scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      mark(to);
      shake(0.05);
    }
    const changed = (el) => ['input', 'change'].forEach((type) => el.dispatchEvent(new win.Event(type, { bubbles: true })));
    /** a twentieth of the way along a slider, or one step if steps are bigger */
    function slide(el, way) {
      const [min, max, step] = [Number(el.min), Number(el.max), Number(el.step) || 1];
      const by = Math.max(step, Math.round((max - min) / 20 / step) * step);
      el.value = Math.min(Math.max(Number(el.value) + way * by, min), max);
      mark(el);
      changed(el);
    }
    function scroll(amount) {
      for (let el = doc.activeElement; el; el = el.parentElement) {
        if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(win.getComputedStyle(el).overflowY)) { el.scrollTop += amount; return; }
      }
    }
    function press() {
      const list = items();
      const el = current(list) || list[0];
      if (!el) return;
      mark(el);
      if (el.tagName === 'SELECT') { // a page cannot open the list itself
        el.selectedIndex = (el.selectedIndex + 1) % el.options.length;
        changed(el);
      } else el.click();
    }
    function back() {
      if (onBack) return onBack();
      // what the page does for Escape
      doc.activeElement?.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    }
    let pad = null;
    function shake(s) {
      try { pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: 40, strongMagnitude: 0, weakMagnitude: s * 5 })?.catch?.(() => {}); } catch { /* fine */ }
    }

    const was = new Map(); // pad index -> buttons down
    let held = null; // { dir, next }
    let frame = 0;
    let stopped = false;
    function poll(now) {
      if (stopped) return;
      frame = win.requestAnimationFrame(poll);
      if (doc.hidden) return;
      const pads = [...(nav.getGamepads?.() || [])].filter((p) => p && p.connected);
      let dir = null;
      for (const p of pads) {
        const down = Object.assign(p.buttons.map((b) => b.pressed), { at: now });
        const before = was.get(p.index);
        was.set(p.index, down);
        if (!before) continue; // held when it was first seen
        const fresh = (i) => down[i] && !before[i];
        if (fresh(0)) { pad = p; press(); }
        if (fresh(1)) { pad = p; back(); }
        const tilt = p.axes[3] || 0; // right stick
        if (Math.abs(tilt) > 0.15) scroll(tilt * Math.min(now - before.at, 50) * 1.2);
        const [x, y] = [p.axes[0] || 0, p.axes[1] || 0];
        const d = down[12] || y < -0.6 ? 'up' : down[13] || y > 0.6 ? 'down' : down[14] || x < -0.6 ? 'left' : down[15] || x > 0.6 ? 'right' : null;
        if (d) { dir = d; pad = p; }
      }
      const t = now / 1000;
      if (!dir) held = null;
      else if (!held || held.dir !== dir) { held = { dir, next: t + FIRST }; move(dir); }
      else if (t >= held.next) { held.next = t + AGAIN; move(dir); }
    }
    frame = win.requestAnimationFrame(poll);
    return {
      stop() {
        stopped = true;
        win.cancelAnimationFrame(frame);
        clear();
        win.removeEventListener('pointerdown', clear, true);
        win.removeEventListener('keydown', clear, true);
      },
      move, press, back,
    };
  }

  globalThis.StarshipPadNav = { start, nearest };
})();
