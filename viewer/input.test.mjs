// Game controllers: which make a pad is, what its buttons are called, and how
// controls.js turns sticks and buttons into the same wishes as the keyboard.
// Pads are faked; no browser needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { kindOf, glyph, createPads, BUTTONS } from './input/gamepad.js';
import { createControls, PAD_LAYOUT } from './pilot/controls.js';

const IDS = {
  ds4: 'Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)',
  dualsense: 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)',
  xbox: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)',
  xinput: 'Xbox 360 Controller (XInput STANDARD GAMEPAD)',
  other: '8BitDo Pro 2 (STANDARD GAMEPAD Vendor: 2dc8 Product: 6006)',
};

/** A pad as navigator.getGamepads() gives it, standard layout. */
function fakePad(id, index = 0) {
  const pad = {
    id, index, connected: true, mapping: 'standard',
    buttons: BUTTONS.map(() => ({ pressed: false, value: 0 })),
    axes: [0, 0, 0, 0],
    shakes: [],
    vibrationActuator: { playEffect: (type, p) => { pad.shakes.push([type, p]); return Promise.resolve('complete'); } },
    press(name, on = true) { const b = pad.buttons[BUTTONS.indexOf(name)]; b.pressed = on; b.value = on ? 1 : 0; },
    trigger(name, v) { const b = pad.buttons[BUTTONS.indexOf(name)]; b.value = v; b.pressed = v > 0.1; },
  };
  return pad;
}
function rig(...pads) {
  const nav = { getGamepads: () => pads };
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  const done = [];
  const controls = createControls({ active: () => true, onOnce: (w) => done.push(w), pads: createPads({ nav, store: storage }) });
  return { controls, done, pads, storage };
}

test('PlayStation and Xbox pads are told apart by name and vendor number', () => {
  assert.equal(kindOf(IDS.ds4), 'playstation');
  assert.equal(kindOf(IDS.dualsense), 'playstation');
  assert.equal(kindOf('Sony Interactive Entertainment Wireless Controller'), 'playstation');
  assert.equal(kindOf(IDS.xbox), 'xbox');
  assert.equal(kindOf(IDS.xinput), 'xbox');
  assert.equal(kindOf(IDS.other), 'generic');
  assert.equal(kindOf(''), 'generic');
});

test('buttons are named as printed on each make', () => {
  assert.equal(glyph('playstation', 'south'), '✕');
  assert.equal(glyph('playstation', 'north'), '△');
  assert.equal(glyph('xbox', 'south'), 'A');
  assert.equal(glyph('xbox', 'r2'), 'RT');
  assert.equal(glyph('playstation', 'select', IDS.ds4), 'Share');
  assert.equal(glyph('playstation', 'select', IDS.dualsense), 'Create');
  assert.equal(glyph('generic', 'up'), 'D-pad up');
});

test('the left stick and D-pad steer like the arrow keys, the triggers set power', () => {
  const pad = fakePad(IDS.xbox);
  const { controls } = rig(pad);
  assert.deepEqual(controls.read(), { pitch: 0, side: 0, throttle: 0, slide: null });
  pad.axes = [1, -1, 0, 0]; // right and pushed forward
  let c = controls.read();
  assert.equal(c.pitch, 1);
  assert.equal(c.side, 1, 'stick forward is away, as the up arrow');
  pad.axes = [0.1, -0.1, 0, 0]; // resting hands
  assert.deepEqual(controls.read(), { pitch: 0, side: 0, throttle: 0, slide: null });
  pad.axes = [0, 0, 0, 0];
  pad.press('left');
  pad.press('down');
  c = controls.read();
  assert.deepEqual([c.pitch, c.side], [-1, -1]);
  pad.press('left', false);
  pad.press('down', false);
  pad.trigger('r2', 0.75);
  assert.equal(controls.read().throttle, 0.75);
  pad.trigger('l2', 1);
  assert.equal(controls.read().throttle, -0.25);
  pad.axes = [0, 0, 1, -1];
  c = controls.read();
  assert.deepEqual([c.pitch, c.side, c.slide], [0, 0, [1, 1]], 'the right stick slides a ship with ion engines');
});

test('a button press is one press however long it is held', () => {
  const pad = fakePad(IDS.ds4);
  const { controls, done } = rig(pad);
  controls.read();
  pad.press('south');
  controls.read();
  controls.read();
  controls.read();
  assert.deepEqual(done, ['action']);
  pad.press('south', false);
  controls.read();
  pad.press('south');
  controls.read();
  assert.deepEqual(done, ['action', 'action']);
});

test('every button in the layout does its job, and the D-pad also moves on a card', () => {
  const pad = fakePad(IDS.dualsense);
  const { controls, done } = rig(pad);
  controls.read();
  for (const name of Object.keys(PAD_LAYOUT)) {
    pad.press(name);
    controls.read();
    pad.press(name, false);
    controls.read();
  }
  assert.deepEqual(done, Object.values(PAD_LAYOUT));
  done.length = 0;
  pad.press('right');
  controls.read();
  assert.deepEqual(done, ['next']);
});

test('with two pads connected, the one picked up is the one that flies', () => {
  const a = fakePad(IDS.ds4, 0);
  const b = fakePad(IDS.xbox, 1);
  const { controls, done } = rig(a, b);
  controls.read();
  b.press('north');
  controls.read();
  assert.deepEqual(done, ['auto'], 'the first press on the other pad counts');
  assert.equal(controls.device, 'xbox');
  b.press('north', false);
  a.axes = [0.05, 0, 0, 0]; // drift on the pad lying on the table
  b.axes = [-1, 0, 0, 0];
  assert.equal(controls.read().pitch, -1);
  assert.equal(controls.device, 'xbox');
});

test('a pad with a button stuck down does not take over, and the held button is no press', () => {
  const a = fakePad(IDS.ds4, 0);
  const b = fakePad(IDS.xbox, 1);
  const { controls, done } = rig(a, b);
  b.press('south'); // lying on the sofa, on its face
  controls.read();
  controls.read();
  a.axes = [1, 0, 0, 0];
  assert.equal(controls.read().pitch, 1);
  assert.equal(controls.device, 'playstation');
  b.axes = [-1, 0, 0, 0]; // picked up
  assert.equal(controls.read().pitch, -1);
  assert.equal(controls.device, 'xbox');
  assert.deepEqual(done, []);
});

test('a button held when a pad is first seen is no press', () => {
  const pad = fakePad(IDS.ds4);
  pad.press('select');
  const { controls, done } = rig(pad);
  controls.read();
  controls.read();
  assert.deepEqual(done, []);
});

test('prompts follow what was used last: key, ✕ or A', () => {
  const pad = fakePad(IDS.ds4);
  const { controls } = rig(pad);
  assert.equal(controls.device, 'keyboard');
  assert.equal(controls.label('action'), 'Space');
  assert.equal(controls.label('auto'), 'O');
  controls.read();
  pad.press('west');
  controls.read();
  assert.equal(controls.device, 'playstation');
  assert.equal(controls.label('action'), '✕');
  assert.equal(controls.label('engines'), '□');
  assert.equal(controls.label('leave'), 'Share');
  assert.equal(controls.label('action', 'xbox'), 'A');
});

test('the pad in use shakes, unless rumble is switched off', () => {
  const pad = fakePad(IDS.xbox);
  const { controls, storage } = rig(pad);
  controls.read();
  assert.ok(controls.rumble('liftoff'));
  assert.equal(pad.shakes.length, 1);
  assert.equal(pad.shakes[0][0], 'dual-rumble');
  assert.ok(pad.shakes[0][1].duration > 1000);
  controls.pads.rumbleOn = false;
  assert.equal(controls.rumble('crash'), false);
  assert.equal(pad.shakes.length, 1);
  assert.equal(storage.getItem('starship.rumble'), 'off', 'kept for next time');
});

test('no pad, no trouble', () => {
  const { controls } = rig();
  assert.deepEqual(controls.read(), { pitch: 0, side: 0, throttle: 0, slide: null });
  assert.equal(controls.rumble('crash'), false);
  const bare = fakePad(IDS.other);
  delete bare.vibrationActuator;
  const r = rig(bare);
  r.controls.read();
  assert.equal(r.controls.rumble('stage'), false);
});
