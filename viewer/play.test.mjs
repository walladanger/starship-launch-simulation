// Every button of the start screen must open something that ship really has.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { playFor } from '../desktop/home/play.js';
import { setShip } from './ships/active.js';
import { SHIPS } from './ships/catalogue.js';
import * as F from './flight.js';

const SCENES = createRequire(import.meta.url)('../desktop/scenes.cjs');
test.after(() => { setShip('v3'); F.setLanding('barge'); });

for (const ship of SHIPS) {
  test(`${ship.id}: its buttons work, and nothing it can do is left out`, () => {
    setShip(ship.id);
    const items = playFor(ship).flatMap((g) => g.items);
    const seen = { endings: new Set(), missions: new Set() };
    for (const { scene, name, text } of items) {
      assert.ok(Object.hasOwn(SCENES, scene), scene);
      assert.ok(name && text, `${scene} has words`);
      const q = SCENES[scene];
      if (q.pilot) {
        const m = F.missions().find((x) => x.id === q.pilot);
        assert.ok(m, `${scene}: no mission ${q.pilot}`);
        if (m.landing) assert.equal(q.landing, m.landing);
        seen.missions.add(m.id);
      } else if (q.autoplay) {
        // the first film of a lone ship may name the barge: it then keeps its real ending
        const known = F.landings().some((e) => e.id === q.landing);
        assert.ok(known || (F.SOLO && scene === 'launch'), `${scene}: no ending ${q.landing}`);
        seen.endings.add(known ? q.landing : F.landings()[0].id);
      }
    }
    assert.deepEqual([...seen.endings].sort(), F.landings().map((e) => e.id).sort());
    assert.deepEqual([...seen.missions].sort(), F.missions().map((m) => m.id).sort());
    assert.equal(new Set(items.map((m) => m.scene)).size, items.length);
  });
}
