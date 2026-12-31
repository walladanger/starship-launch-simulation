/* A page to look at the key guide without flying: a scripted 16 second loop of
 * the things it has to show, fed through the same path as a real flight
 * (states with presses -> barsOf -> cues). Built by tools/build-keycaps-demo.mjs. */
import { createKeycaps, KEYCAPS_CSS } from './keycaps.js';
import { createLanes, LANES_CSS, downKeys } from './lanes.js';

const DT = 0.05;
const LOOP = 16;
const NONE = { pitch: 0, side: 0, throttle: 0, go: false };
const inside = (t, spans) => spans.some(([a, b]) => t >= a && t < b);
const TAPS = [7, 7.5, 8, 8.5, 9].map((a) => [a, a + 0.25]);

// what the guide wants at time t (seconds into the loop)
function guideAt(t) {
  return {
    ...NONE,
    throttle: inside(t, [[2, 3.6]]) ? 1 : inside(t, [[12, 13.5]]) ? -1 : 0,
    go: inside(t, [[5, 5.05]]),
    pitch: inside(t, TAPS) ? -1 : 0,
    side: inside(t, [[11.5, 13]]) ? -1 : 0,
  };
}
// what the person really presses: E a second late, Space a moment late, the taps on time
function personAt(t) {
  if (t >= 10.5) return guideAt(t); // the autopilot flies this part
  return { ...NONE, throttle: inside(t, [[3, 3.6]]) ? 1 : 0, go: inside(t, [[5.1, 5.3]]), pitch: inside(t, TAPS) ? -1 : 0 };
}
const SCENES = [
  [0, 'E is coming: it glows as the press gets close'],
  [2, 'E is due and not pressed: it flashes and shakes, harder the longer it waits'],
  [3, 'E pressed: the cap goes down and stays down for the hold'],
  [4.4, 'Space: one press to let the ship go'],
  [5.6, 'Quick taps coming on ←: the key hammers by itself'],
  [10.5, 'Autopilot: it presses ↑ and Q, and the caps go down with it'],
  [14, 'Nothing to press'],
];

const style = document.createElement('style');
style.textContent = `.pilot{position:relative;font:14px/1.45 "Segoe UI",system-ui,sans-serif;color:#fff}${LANES_CSS}${KEYCAPS_CSS}
.pilot .lanes,.pilot .keycaps{position:static}`;
document.head.appendChild(style);

const keysRoot = document.querySelector('#keys');
const barsRoot = document.querySelector('#bars');
const caption = document.querySelector('#caption');
const keycaps = createKeycaps(keysRoot);
const lanes = createLanes(barsRoot);
const t0 = performance.now();

function frame() {
  const now = (((performance.now() - t0) / 1000) % LOOP);
  const list = [];
  for (let k = 1; k <= 5 / DT; k++) {
    const t = now + k * DT;
    list.push({ t, press: guideAt(t % LOOP) });
  }
  const auto = now >= 10.5 && now < 14;
  const down = downKeys(personAt(now), 1);
  const act = { short: 'let go', long: 'let the ship go' };
  keycaps.update({ list, now, m: 1, down, auto, act });
  lanes.update({ list, now, m: 1, down, auto, act });
  const scene = SCENES.filter(([a]) => now >= a).pop();
  if (caption.textContent !== scene[1]) caption.textContent = scene[1];
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
