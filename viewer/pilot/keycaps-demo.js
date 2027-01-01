/* A page to look at the key guide without flying: a scripted loop of the
 * things it has to show, fed through the same path as a real flight (states
 * with presses -> barsOf -> cues), on the keyboard, both controller layouts
 * four controllers and the falling bars at once. Built by tools/build-keycaps-demo.mjs. */
import { createKeycaps } from './keycaps.js';
import { createPad3d } from './pad3d.js';
import { RIG_CSS } from './rig.js';
import { createLanes, LANES_CSS, downKeys } from './lanes.js';
import { glyph } from '../input/gamepad.js';

const DT = 0.05;
const LOOP = 18;
const NONE = { pitch: 0, side: 0, throttle: 0, go: false };
const inside = (t, spans) => spans.some(([a, b]) => t >= a && t < b);
const TAPS = [7, 7.5, 8, 8.5, 9].map((a) => [a, a + 0.25]);

// what the guide wants at time t (seconds into the loop)
function guideAt(t) {
  return {
    ...NONE,
    throttle: inside(t, [[2, 3.6]]) ? 1 : inside(t, [[13, 14.5]]) ? -1 : 0,
    go: inside(t, [[5, 5.05]]),
    pitch: inside(t, TAPS) ? -1 : inside(t, [[10.4, 11.4]]) ? 1 : 0,
    side: inside(t, [[12.5, 14]]) ? 1 : 0,
  };
}
// what the person really presses: E late, Space a moment late, the taps on
// time, left when right was wanted, and at the end some buttons at random
function personAt(t) {
  if (t >= 12 && t < 15) return guideAt(t); // the autopilot flies this part
  return {
    ...NONE,
    throttle: inside(t, [[3, 3.6]]) ? 1 : inside(t, [[15.8, 16.3]]) ? -1 : 0,
    go: inside(t, [[5.1, 5.3], [17.2, 17.5]]),
    pitch: inside(t, TAPS) ? -1 : inside(t, [[10.4, 11]]) ? -1 : inside(t, [[11, 11.4]]) ? 1 : 0,
    side: inside(t, [[16.6, 17]]) ? -1 : 0,
  };
}
const SCENES = [
  [0, 'More power is coming: it turns orange a second or two ahead'],
  [2, 'Press it now: green, and it presses itself. Waiting makes it shake harder'],
  [3, 'Pressed: green and down for as long as the hold lasts'],
  [4.4, 'One press to let the ship go'],
  [5.6, 'Quick taps coming on left: it hammers by itself'],
  [10, 'Right is wanted, left is pressed: left turns red for as long as it is held'],
  [12, 'Autopilot: it presses for you and the buttons go down with it'],
  [15.5, 'Buttons pressed at random: each one red while it is held'],
];

const style = document.createElement('style');
style.textContent = `.pilot{position:relative;font:14px/1.45 "Segoe UI",system-ui,sans-serif;color:#fff}${LANES_CSS}${RIG_CSS}
.pilot .lanes,.pilot .rig{position:static}`;
document.head.appendChild(style);

// what the browser calls two pads that are neither Xbox nor PlayStation
const NINTENDO = 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)';
const GENERIC = '8BitDo Pro 2 (STANDARD GAMEPAD Vendor: 2dc8 Product: 6006)';
const caption = document.querySelector('#caption');
const guides = [
  [createKeycaps(document.querySelector('#keys')), 'Space'],
  [createPad3d(document.querySelector('#xbox'), 'xbox'), glyph('xbox', 'south')],
  [createPad3d(document.querySelector('#playstation'), 'playstation'), glyph('playstation', 'south')],
  [createPad3d(document.querySelector('#nintendo'), 'nintendo', { id: NINTENDO }), glyph('nintendo', 'south', NINTENDO)],
  [createPad3d(document.querySelector('#generic'), 'generic', { id: GENERIC }), glyph('generic', 'south', GENERIC)],
];
for (const [g] of guides) g.shown(true);
const lanes = createLanes(document.querySelector('#bars'));
const t0 = performance.now();

function frame() {
  const now = ((performance.now() - t0) / 1000) % LOOP;
  const list = [];
  for (let k = 1; k <= 5 / DT; k++) {
    const t = now + k * DT;
    list.push({ t, press: guideAt(t % LOOP) });
  }
  const auto = now >= 12 && now < 15;
  const down = downKeys(personAt(now), 1);
  for (const [g, key] of guides) g.update({ list, now, m: 1, down, auto, act: { short: 'let go', long: 'let the ship go', key } });
  lanes.update({ list, now, m: 1, down, auto, act: { short: 'let go', long: 'let the ship go' } });
  const scene = SCENES.filter(([a]) => now >= a).pop();
  if (caption.textContent !== scene[1]) caption.textContent = scene[1];
  setTimeout(frame, 50); // as often as a flight updates the guide
}
frame();
