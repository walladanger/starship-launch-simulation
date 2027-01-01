// Moving round a start menu with the D-pad: which button is next each way.
// The layout is the old desktop menu: two wide buttons, a grid of four, one
// wide button, two wide buttons and the quality choices in a row.
import test from 'node:test';
import assert from 'node:assert/strict';
import './input/padnav.js';

const { nearest } = globalThis.StarshipPadNav;
const box = (left, top, width, height, name) => ({ left, top, width, height, name });
const MENU = [
  box(0, 0, 205, 60, 'watch barge'), box(215, 0, 205, 60, 'watch catch'),
  box(0, 70, 205, 60, 'fly launch'), box(215, 70, 205, 60, 'fly booster'),
  box(0, 140, 205, 60, 'land barge'), box(215, 140, 205, 60, 'land arms'),
  box(0, 210, 420, 60, 'look around'),
  box(0, 280, 205, 60, 'walk'), box(215, 280, 205, 60, 'look over'),
  box(0, 360, 105, 36, 'phone'), box(105, 360, 105, 36, 'performance'), box(210, 360, 105, 36, 'high'), box(315, 360, 105, 36, 'ultra'),
  box(0, 430, 420, 50, 'quit'),
];
const go = (from, dir) => {
  const i = nearest(MENU.find((b) => b.name === from), MENU, dir);
  return i < 0 ? null : MENU[i].name;
};

test('up and down stay in the column', () => {
  assert.equal(go('watch barge', 'down'), 'fly launch');
  assert.equal(go('watch catch', 'down'), 'fly booster');
  assert.equal(go('land arms', 'down'), 'look around');
  assert.equal(go('look around', 'down'), 'walk');
  assert.equal(go('look over', 'up'), 'look around');
  assert.equal(go('fly booster', 'up'), 'watch catch');
});

test('left and right move along the row', () => {
  assert.equal(go('fly launch', 'right'), 'fly booster');
  assert.equal(go('fly booster', 'left'), 'fly launch');
  assert.equal(go('phone', 'right'), 'performance');
  assert.equal(go('high', 'right'), 'ultra');
});

test('down into a row of small buttons lands on the one below', () => {
  assert.equal(go('look over', 'down'), 'ultra');
  assert.equal(go('walk', 'down'), 'phone');
  assert.equal(go('ultra', 'down'), 'quit');
});

test('nothing further that way stays put', () => {
  assert.equal(go('watch barge', 'up'), null);
  assert.equal(go('watch catch', 'right'), null);
  assert.equal(go('quit', 'down'), null);
});

/** Just enough of a page for start(): buttons with places, focus and clicks. */
function fakePage(names) {
  const doc = { hidden: false, activeElement: null, head: { append() {} }, getElementById: () => null, createElement: () => ({}) };
  const clicked = [];
  const els = names.map(([name, left, top]) => {
    const classes = new Set();
    const el = {
      name, disabled: false,
      hasAttribute: (a) => a === 'autofocus' && name === names[0][0],
      matches: () => false, closest: () => null,
      getBoundingClientRect: () => ({ left, top, width: 100, height: 40 }),
      focus() { doc.activeElement = el; },
      click() { clicked.push(name); },
      classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) },
      classes,
    };
    return el;
  });
  const frames = [];
  const win = {
    document: doc,
    addEventListener() {}, removeEventListener() {},
    requestAnimationFrame: (f) => frames.push(f),
    cancelAnimationFrame() {},
    KeyboardEvent: class { constructor(type, o) { Object.assign(this, { type }, o); } },
  };
  const pad = { index: 0, connected: true, buttons: Array.from({ length: 17 }, () => ({ pressed: false })), axes: [0, 0] };
  let time = 0;
  const step = (ms = 16) => { time += ms; frames.shift()?.(time); };
  const root = { querySelectorAll: () => els };
  return { doc, win, els, clicked, pad, step, root, nav: { getGamepads: () => [pad] } };
}

test('the D-pad moves focus, ✕ / A presses, ○ / B goes back, and a held direction repeats', () => {
  const p = fakePage([['top left', 0, 0], ['top right', 120, 0], ['bottom left', 0, 60], ['bottom right', 120, 60]]);
  let backs = 0;
  const nav = globalThis.StarshipPadNav.start({ root: p.root, win: p.win, nav: p.nav, onBack: () => backs++ });
  p.step();
  p.pad.buttons[13].pressed = true; // D-pad down
  p.step();
  assert.equal(p.doc.activeElement?.name, 'bottom left', 'from the button with autofocus');
  assert.ok(p.els[2].classes.has('padnav-focus'), 'a ring shows where it is');
  p.step(100);
  assert.equal(p.doc.activeElement.name, 'bottom left', 'no repeat yet');
  p.pad.buttons[13].pressed = false;
  p.step();
  p.pad.axes = [1, 0]; // stick right
  p.step();
  assert.equal(p.doc.activeElement.name, 'bottom right');
  p.pad.axes = [0, 0];
  p.step();
  p.pad.buttons[0].pressed = true;
  p.step();
  p.step();
  assert.deepEqual(p.clicked, ['bottom right'], 'one press, however long it is held');
  p.pad.buttons[0].pressed = false;
  p.pad.buttons[1].pressed = true;
  p.step();
  assert.equal(backs, 1);
  p.pad.buttons[1].pressed = false;
  p.pad.buttons[12].pressed = true; // hold up
  p.step();
  assert.equal(p.doc.activeElement.name, 'top right');
  p.step(500);
  assert.equal(p.doc.activeElement.name, 'top right', 'nothing further up');
  nav.stop();
});
