import test from 'node:test';
import assert from 'node:assert/strict';
import { DEAD, LAYOUTS, stickKeys } from './input/touch.js';

test('the stick presses nothing near its middle and two keys on a diagonal', () => {
  assert.deepEqual(stickKeys(0, 0), []);
  assert.deepEqual(stickKeys(DEAD * 0.9, 0), []);
  assert.deepEqual(stickKeys(0, -1), ['w']);
  assert.deepEqual(stickKeys(0, 1), ['s']);
  assert.deepEqual(stickKeys(-1, 0), ['a']);
  assert.deepEqual(stickKeys(1, 0), ['d']);
  const d = Math.SQRT1_2;
  assert.deepEqual(stickKeys(d, -d).sort(), ['d', 'w']);
  assert.deepEqual(stickKeys(-d, d).sort(), ['a', 's']);
});

test('touch buttons press the keys the pilot and walk controls listen for', async () => {
  const controls = await import('node:fs').then((fs) => fs.readFileSync(new URL('./pilot/controls.js', import.meta.url), 'utf8'));
  const pilotKeys = LAYOUTS.pilot.map((b) => b.key.toLowerCase());
  for (const k of pilotKeys) {
    // each key is in the ONCE map or held (E, Q) in pilot/controls.js
    const once = new RegExp(`(^|[{ ,])${k === ' ' ? "' '" : k.length === 1 ? k : k}:`);
    assert.ok(once.test(controls) || ['e', 'q'].includes(k), `pilot key ${JSON.stringify(k)}`);
  }
  for (const m of ['walk', 'fly']) assert.ok(LAYOUTS[m].some((b) => b.key === 'Escape'), `${m} has a way out`);
});

test('the film shows the touch layer for the Note button only', () => {
  assert.ok(LAYOUTS.film && LAYOUTS.film.length === 0);
});
