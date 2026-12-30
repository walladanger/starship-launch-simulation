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

test('the start screen explains every level, and stores the choice where scenes read it', () => {
  const home = fs.readFileSync(new URL('../desktop/home/main.js', import.meta.url), 'utf8');
  assert.match(home, /import \{ LEVELS, DEFAULT_LEVEL, STORAGE_KEY \} from '..\/..\/viewer\/quality.js'/);
  const texts = home.match(/const QUALITY = \{(.*)\};/)[1];
  for (const l of LEVELS) assert.ok(texts.includes(`${l.id}: `), l.id);
});
