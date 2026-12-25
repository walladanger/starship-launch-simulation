import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { LEVELS, STORAGE_KEY, levelOf, nextLevel, settingsFor } from './quality.js';

test('levels rise in cost and unknown names fall back to High', () => {
  for (const k of ['smoke', 'clouds', 'cloudSteps', 'edges', 'shadows', 'pixels']) {
    for (let i = 1; i < LEVELS.length; i++) assert.ok(LEVELS[i][k] >= LEVELS[i - 1][k], k);
  }
  assert.equal(levelOf('nonsense').id, 'high');
  assert.equal(nextLevel('ultra'), 'performance');
});

test('settings in the address win, and never change the level itself', () => {
  assert.equal(settingsFor('ultra', new URLSearchParams('fxq=0.4&aa=0')).smoke, 0.4);
  assert.equal(settingsFor('ultra', new URLSearchParams('fxq=0.4&aa=0')).edges, 0);
  assert.equal(levelOf('ultra').smoke, 1);
});

test('the start menu offers the same levels under the same key', () => {
  const menu = fs.readFileSync(new URL('../desktop/menu.html', import.meta.url), 'utf8');
  assert.ok(menu.includes(`'${STORAGE_KEY}'`));
  assert.deepEqual([...menu.matchAll(/name="quality" value="(\w+)"/g)].map((m) => m[1]), LEVELS.map((l) => l.id));
});
