import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  SECTIONS, TABS, TUNE, PATHS, specOf, tuneOf, setTune, resetTune, changedTune, loadTune, fitting, onTune,
  saveNow, loadSaved, presets, savePreset, removePreset,
} from './fx/tuning.js';
import { dropletAt } from './fx/water.js';
import { mistAt } from './fx/mist.js';
import { T_DELUGE } from './fx/launchState.js';
import { JET } from './fx/mist.js';

const store = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
};

test('every setting explains itself and starts inside its own range', () => {
  assert.equal(new Set(PATHS).size, PATHS.length);
  for (const s of SECTIONS) {
    assert(s.name && s.about, s.id);
    for (const i of s.items) {
      assert(i.name && i.about.length > 8, `${s.id}.${i.id} needs an explanation`);
      if (i.kind === 'range' && i.def !== null) assert(i.def >= i.min && i.def <= i.max && i.step > 0, `${s.id}.${i.id}`);
      if (i.kind === 'select') assert(i.options.length > 1);
    }
  }
});

test('every section stands on one page of the menu, rocks and rubble first', () => {
  assert.deepEqual(TABS.flatMap((x) => x.sections).sort(), SECTIONS.map((s) => s.id).sort());
  assert.equal(TABS[0].name, 'VFX');
  assert.equal(TABS[0].sections[0], 'rubble');
});

test('the picture never shakes unless it is asked to', () => assert.equal(specOf('sky.shake').def, 0));

test('the skies on offer are the ones the sky code has', () => {
  const src = readFileSync(new URL('./sky/index.js', import.meta.url), 'utf8');
  const body = src.slice(src.indexOf('export const SKIES'), src.indexOf('export const DEFAULT_SKY'));
  const real = [...body.matchAll(/^ {2}(\w+): \{ label: '([^']+)'/gm)].map((m) => [m[1], m[2]]);
  assert.deepEqual(specOf('sky.preset').options, real);
});

test('every setting is used somewhere', () => {
  const files = ['fx/index.js', 'src/main.js', 'ocean/index.js', 'ocean/spray.js', 'fx/gas.js', 'fx/water.js', 'fx/debris.js', 'standing.js', 'yard/index.js', 'yard/life.js', 'sound/index.js', 'sound/mix.js', 'sound/synth.js'];
  const src = files.map((f) => readFileSync(new URL(f, import.meta.url), 'utf8')).join('\n');
  for (const p of PATHS) {
    const id = p.split('.')[1];
    assert(new RegExp(`\\.${id}\\b|'${id}'|\\b${id}(,|\\)| \\})`).test(src), `${p} does nothing`);
  }
});

test('values are kept in range, and nonsense is refused', () => {
  assert.equal(fitting('flame.length', 99), specOf('flame.length').max);
  assert.equal(fitting('flame.length', NaN), undefined);
  assert.equal(fitting('flame.length', null), undefined);
  assert.equal(fitting('flame.core', null), null);
  assert.equal(fitting('flame.core', 'red'), undefined);
  assert.equal(fitting('flame.on', 1), undefined);
  assert.equal(fitting('flame.fuel', 'coal'), undefined);
  assert.equal(setTune('no.such', 1), false);
  assert.throws(() => loadTune('hello'));
  assert.throws(() => loadTune([1]));
});

test('settings load, report what they did not understand, and reset', () => {
  const heard = [];
  onTune((p) => heard.push(p));
  setTune('smoke.height', 1.5);
  assert.deepEqual(loadTune({ 'flame.length': 2, 'flame.nope': 1, '__proto__.x': 1, toString: 3 }).sort(), ['__proto__.x', 'flame.nope', 'toString']);
  assert.deepEqual(changedTune(), { 'flame.length': 2 }, 'whatever is not named goes back to normal');
  assert(heard.includes('smoke.height') && heard.includes('flame.length'));
  assert.equal(resetTune('fog'), 0);
  assert.equal(resetTune('flame'), 1);
  assert.deepEqual(changedTune(), {});
});

test('settings and named sets survive a restart; the sky choice is left to the start menu', () => {
  const s = store();
  loadTune({ 'fog.reach': 1.5, 'sky.preset': 'sunset' });
  saveNow(s);
  assert.equal(savePreset(s, '  Foggy  '), 'Foggy');
  assert.equal(savePreset(s, '   '), null);
  resetTune();
  loadSaved(s);
  assert.deepEqual(changedTune(), { 'fog.reach': 1.5 });
  loadTune(presets(s).Foggy);
  assert.equal(tuneOf('sky.preset'), 'sunset');
  removePreset(s, 'Foggy');
  assert.deepEqual(presets(s), {});
  resetTune();
  s.setItem('starship.effects', '{broken');
  s.setItem('starship.effects.presets', '[1]');
  loadSaved(s);
  assert.deepEqual(changedTune(), {}, 'a damaged file is ignored');
  assert.deepEqual(presets(s), {});
  const full = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } };
  assert.equal(saveNow(full), false);
  assert.equal(savePreset(full, 'x'), null);
  loadSaved(full);
});

test('normal settings leave water and fog exactly as they were', () => {
  const { on, amount, ...how } = TUNE.water;
  assert(on && amount === 1);
  for (const t of [-7.5, -5, -1, 3, 14]) for (let i = 0; i < 400; i++) assert.deepEqual(dropletAt(i, t, [], how), dropletAt(i, t, []));
  for (const t of [-25, -18, -9, 1, 5]) assert.deepEqual(mistAt(t, TUNE.fog.start), mistAt(t));
});

test('water can start earlier and climb higher', () => {
  const top = (how, t) => Math.max(0, ...Array.from({ length: 1500 }, (_, i) => dropletAt(i, t, [], how)).filter((o) => o[6] > 0).map((o) => o[1]));
  const n = { ...TUNE.water };
  assert.equal(top(n, T_DELUGE - 2), 0);
  assert(top({ ...n, start: -15 }, T_DELUGE - 2) > 0);
  const deck = JET.y; // the tall jets start at the foot of the deflector
  assert(top({ ...n, height: 2 }, -4) - deck > 1.5 * (top(n, -4) - deck));
});
