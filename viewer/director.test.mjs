import test from 'node:test';
import assert from 'node:assert/strict';
import { chaseCam, pairedAt, pictureRects } from './director.js';
import { ICON_NAMES, icon } from './icons.js';

test('one picture while stacked, two once the vehicles part', () => {
  const booster = { east: 0, alt: 60000 };
  assert.equal(pairedAt(booster, { east: 0, alt: 60071 }), 0);
  assert.equal(pairedAt(booster, { east: 0, alt: 61000 }), 1);
  const alone = pictureRects('split', null, 1920, 1080, 1);
  assert.deepEqual(alone, { main: { x: 0, y: 0, w: 1920, h: 1080 }, second: null });
});

test('pictures stay on screen, booster left and ship right, clear of the panels', () => {
  for (const [W, H] of [[1920, 1080], [760, 800], [2560, 1080], [1280, 720]]) {
    const unit = Math.min(H / 1080, W / 1660);
    for (const layout of ['pip', 'split']) {
      for (const bare of [false, true]) {
        const b = pictureRects(layout, 'booster', W, H, unit, bare);
        const s = pictureRects(layout, 'ship', W, H, unit, bare);
        assert.ok(b.second.x < s.second.x);
        for (const r of [b.main, b.second, s.main, s.second]) {
          assert.ok(r.x >= 0 && r.y >= 0 && r.w > 0 && r.h > 0 && r.x + r.w <= W && r.y + r.h <= H, JSON.stringify(r));
        }
        if (!bare) assert.ok(b.second.y + b.second.h <= H - 300 * unit + 1);
        if (layout === 'split') assert.equal(b.main.w + b.second.w, W);
      }
    }
  }
});

test('the chase camera holds the vehicle centred and moves smoothly', () => {
  for (const kind of ['booster', 'ship']) {
    let prev = null;
    for (let alt = 150000; alt >= 0; alt -= 10) {
      const c = chaseCam(kind, { east: 500, alt, pitch: 20 }, 3);
      assert.ok(Object.values(c).every(Number.isFinite) && c.look > alt - 1);
      if (prev) assert.ok(Math.abs(c.az - prev.az) < 1 && Math.abs(c.dist - prev.dist) < 1);
      prev = c;
    }
  }
});

test('every icon follows the shared style', () => {
  assert.ok(ICON_NAMES.includes('annotate'));
  for (const n of ICON_NAMES) assert.match(icon(n), /viewBox="0 0 24 24".*fill="none" stroke="currentColor" stroke-width="1.8"/);
  assert.throws(() => icon('nope'));
});
