// Pads that are neither Xbox nor PlayStation: Nintendo pads, pads from other
// makers named by their own name, and face buttons named by where they sit
// when their letters cannot be known. No browser needed.
import test from 'node:test';
import assert from 'node:assert/strict';
import { kindOf, vendorOf, modelOf, padName, glyph, lettered, lastId, createPads, BUTTONS } from './input/gamepad.js';

const ID = {
  pro: 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)',
  joycon: 'Joy-Con L+R (STANDARD GAMEPAD Vendor: 057e Product: 200e)',
  eightbit: '8BitDo Pro 2 (STANDARD GAMEPAD Vendor: 2dc8 Product: 6006)',
  eightbitFirefox: '2dc8-6006-8BitDo Pro 2',
  logitech: 'Logitech Dual Action (STANDARD GAMEPAD Vendor: 046d Product: c216)',
  powera: 'Controller (STANDARD GAMEPAD Vendor: 20d6 Product: 2009)',
  stadia: 'Stadia Controller rev. A (STANDARD GAMEPAD Vendor: 18d1 Product: 9400)',
  cheap: 'USB Gamepad (Vendor: 0079 Product: 0006)',
  nothing: 'Gamepad',
  ds4: 'Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)',
  xbox: 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)',
};

test('the vendor number is found in Chromium and Firefox names', () => {
  assert.equal(vendorOf(ID.eightbit), '2dc8');
  assert.equal(vendorOf(ID.eightbitFirefox), '2dc8');
  assert.equal(vendorOf('79-6-USB Gamepad'), '0079');
  assert.equal(vendorOf('Gamepad'), '');
});

test('Nintendo pads are their own make, and Sony and Microsoft still win', () => {
  assert.equal(kindOf(ID.pro), 'nintendo');
  assert.equal(kindOf(ID.joycon), 'nintendo');
  assert.equal(kindOf(ID.ds4), 'playstation');
  assert.equal(kindOf('Wireless Controller'), 'playstation');
  assert.equal(kindOf(ID.xbox), 'xbox');
  for (const id of [ID.eightbit, ID.logitech, ID.powera, ID.stadia, ID.cheap, ID.nothing]) assert.equal(kindOf(id), 'generic', id);
});

test('a pad from another maker goes by its own name', () => {
  assert.equal(modelOf(ID.eightbit), '8BitDo Pro 2');
  assert.equal(modelOf(ID.eightbitFirefox), '8BitDo Pro 2');
  assert.equal(modelOf(ID.logitech), 'Logitech Dual Action');
  assert.equal(modelOf(ID.powera), 'PowerA controller', 'a vague name gives way to the maker');
  assert.equal(modelOf(ID.cheap), 'DragonRise controller');
  assert.equal(modelOf(ID.nothing), '');
  assert.equal(padName('generic', ID.stadia), 'Stadia Controller rev. A');
  assert.equal(padName('generic', ID.nothing), 'Controller');
  assert.equal(padName('nintendo', ID.pro), 'Nintendo Pro Controller');
  assert.equal(padName('xbox', ID.xbox), 'Xbox controller');
});

test('Nintendo labels: B at the bottom, A on the right, ZL and ZR', () => {
  assert.equal(glyph('nintendo', 'south', ID.pro), 'B');
  assert.equal(glyph('nintendo', 'east', ID.pro), 'A');
  assert.equal(glyph('nintendo', 'north', ID.pro), 'X');
  assert.equal(glyph('nintendo', 'r2', ID.pro), 'ZR');
  assert.equal(glyph('nintendo', 'start', ID.pro), '+');
});

test('face buttons are named by where they sit unless the maker is known to print A B X Y there', () => {
  assert.equal(glyph('generic', 'south', ID.eightbit), 'Bottom', '8BitDo letters change with the mode');
  assert.equal(glyph('generic', 'north', ID.cheap), 'Top');
  assert.equal(lettered('generic', ID.eightbit), false);
  assert.equal(glyph('generic', 'south', ID.logitech), 'A');
  assert.equal(glyph('generic', 'east', ID.stadia), 'B');
  assert.equal(lettered('generic', ID.powera), true);
  assert.equal(lettered('playstation', ID.ds4), true);
  assert.equal(glyph('generic', 'l2', ID.eightbit), 'L2');
  assert.equal(glyph('generic', 'left', ID.eightbit), 'D-pad left');
});

test('labels follow the pad last used of each make without being told its name', () => {
  const pad = { id: ID.logitech, index: 0, connected: true, mapping: 'standard', buttons: BUTTONS.map(() => ({ pressed: false, value: 0 })), axes: [0, 0, 0, 0] };
  const pads = createPads({ nav: { getGamepads: () => [pad] }, store: null });
  const p = pads.poll();
  assert.equal(p.name, 'Logitech Dual Action');
  assert.equal(lastId('generic'), ID.logitech);
  assert.equal(glyph('generic', 'south'), 'A');
  assert.equal(padName('generic'), 'Logitech Dual Action');
});
