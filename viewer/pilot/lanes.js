/* The key guide: seven keys in a row, with bars falling towards them, one for
 * each press to come. A bar touching its key means press now, and its length is
 * how long to hold. Keys light up as they are pressed, by a person or by the
 * autopilot. DOM and a small canvas; the presses come from pilot.coming(). */
import { cuesOf, COLOURS_SOON, COLOURS_WRONG } from './cues.js';

const SPAN = 3; // seconds from the top of the lanes to the keys
const H = 94;
const LANE = 38;
const GREEN = '#7fe0a0';
const KEYS = [
  ['←', 'left'], ['→', 'right'], ['↑', 'away'], ['↓', 'closer'], ['Q', 'less'], ['E', 'more'], ['Space', 'engines'],
];
const NAMES = ['Left arrow', 'Right arrow', 'Up arrow', 'Down arrow', 'Q', 'E', 'Space'];

export const LANES_CSS = `
.pilot .lanes{position:absolute;left:18px;top:62px;padding:9px 12px 8px;border-radius:6px;background:rgba(8,10,14,.66)}
.pilot .lanes[hidden]{display:none}
.pilot .lanes .top{display:flex;justify-content:space-between;gap:12px;margin-bottom:6px;font-size:13px;font-weight:600}
.pilot .lanes .top span{color:${GREEN};font-variant-numeric:tabular-nums}
.pilot .lanes canvas{display:block;border-radius:4px 4px 0 0}
.pilot .caps{display:flex}
.pilot .caps div{width:${LANE}px;text-align:center;font-size:11px;line-height:1.3}
.pilot .caps div:last-child{width:${LANE + 20}px}
.pilot .caps b{display:block;box-sizing:border-box;height:28px;margin:0 3px 2px;border:2px solid rgba(255,255,255,.45);border-radius:5px;font-size:14px;line-height:24px;font-weight:600}
.pilot .caps .due b{border-color:${GREEN};color:${GREEN}}
.pilot .caps .down b{background:#fff;border-color:#fff;color:#0a0c10}
.pilot .caps .down.due b{background:${GREEN};border-color:${GREEN}}
.pilot .caps .soon b{border-color:${COLOURS_SOON};color:${COLOURS_SOON}}
.pilot .caps .wrong b,.pilot .caps .wrong.down b{background:${COLOURS_WRONG};border-color:${COLOURS_WRONG};color:#fff}
.pilot .lanes p{margin:7px 0 0;font-size:12px;line-height:1.4;max-width:${LANE * 7 + 20}px}
.pilot .lanes p b{font-weight:600}`;

/** What a set of presses means on the keyboard: seven times down or not.
 *  m: -1 when the camera looks from the other side. */
export function downKeys(p, m = 1) {
  const across = p.pitch * m;
  const away = -p.side * m;
  return [across < 0, across > 0, away > 0, away < 0, p.throttle < 0, p.throttle > 0, !!p.go];
}

/** Presses as bars: [[lane, from, to], ...] in seconds from now. */
export function barsOf(list, now, m = 1) {
  const bars = [];
  const open = new Array(7).fill(null);
  for (const s of list) {
    const at = s.t - now;
    const down = s.press ? downKeys(s.press, m) : [];
    for (let i = 0; i < 7; i++) {
      if (down[i] && !open[i]) bars.push((open[i] = [i, at, at]));
      if (down[i]) open[i][2] = at;
      else open[i] = null;
    }
  }
  return bars;
}

export function createLanes(root) {
  const box = document.createElement('div');
  box.className = 'lanes';
  box.innerHTML = '<div class="top"><b></b><span></span></div><canvas aria-hidden="true"></canvas><div class="caps"></div><p></p>';
  root.appendChild(box);
  const [title, next, canvas, caps, more] = ['.top b', '.top span', 'canvas', '.caps', 'p'].map((q) => box.querySelector(q));
  const W = LANE * 7 + 20;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  Object.assign(canvas, { width: W * dpr, height: H * dpr });
  canvas.style.cssText = `width:${W}px;height:${H}px`;
  const g = canvas.getContext('2d');
  g.scale(dpr, dpr);
  const cells = KEYS.map(([key, what]) => {
    const d = document.createElement('div');
    const b = document.createElement('b');
    const t = document.createElement('span');
    b.textContent = key;
    t.textContent = what;
    d.append(b, t);
    caps.append(d);
    return { d, t };
  });
  for (const [k, what] of [['G', '3D keys'], ['F', 'landing help'], ['O', 'autopilot'], ['P', 'pause'], ['Backspace', 'back 10 s'], ['Enter', 'start again'], ['Y', 'stop flying']]) {
    const b = document.createElement('b');
    b.textContent = k;
    if (more.childNodes.length) more.append(' · ');
    more.append(b, ` ${what}`);
  }
  const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  const memo = {};

  /** list: states to come; down: keys that are down, as from downKeys(). */
  function update({ list, now, m, down, auto, act }) {
    set(title, auto ? 'The autopilot presses' : 'Keys to press');
    set(cells[6].t, act.short);
    const bars = barsOf(list, now, m);
    const go = bars.find(([i]) => i === 6);
    set(next, go ? `Space${go[1] > 0.5 ? ` in ${Math.ceil(go[1])} s` : ' now'}: ${act.long}` : '');
    g.clearRect(0, 0, W, H);
    for (let i = 0; i < 7; i++) {
      const w = i === 6 ? LANE + 20 : LANE;
      g.fillStyle = i % 2 ? 'rgba(255,255,255,.05)' : 'rgba(255,255,255,.11)';
      g.fillRect(i * LANE, 0, w, H);
    }
    g.fillStyle = 'rgba(255,255,255,.18)';
    for (let k = 1; k < SPAN; k++) g.fillRect(0, H - (k * H) / SPAN, W, 1); // a line a second
    g.fillStyle = GREEN;
    const due = new Array(7).fill(false);
    for (const [i, a, b] of bars) {
      if (a > SPAN) continue;
      if (a < 0.12) due[i] = true;
      const y1 = H - (Math.max(a, 0) * H) / SPAN;
      const y0 = Math.min(H - (Math.min(b, SPAN) * H) / SPAN, y1 - 8);
      g.beginPath();
      g.roundRect(i * LANE + 7, y0, (i === 6 ? LANE + 20 : LANE) - 14, y1 - y0, 4);
      g.fill();
    }
    const cues = cuesOf(bars, down, auto, memo, now);
    cells.forEach(({ d }, i) => {
      d.classList.toggle('down', !!down[i]);
      d.classList.toggle('due', due[i] || (auto && !!down[i]));
      d.classList.toggle('soon', cues[i].state === 'soon');
      d.classList.toggle('wrong', cues[i].state === 'wrong');
    });
  }
  return { box, update };
}
