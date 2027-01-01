/* The ground squares meet without a gap: just outside the edge of every finer
 * square the coarser ground is there, at the edge's height. */
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';

const here = path.dirname(fileURLToPath(import.meta.url));
const TIERS = JSON.parse(readFileSync(path.join(here, 'assets/site/tiers.json'), 'utf8'));
const mesh = {};
let mod;

before(async () => {
  const ctx = new Proxy({}, { get: (_, k) => (k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}), set: () => true });
  const el = () => ({ width: 1, height: 1, style: {}, getContext: () => ctx, addEventListener() {}, removeEventListener() {} });
  globalThis.document ??= { createElement: el, createElementNS: el };
  globalThis.window ??= globalThis;
  const out = await esbuild.build({
    stdin: { contents: "export { buildGround, groundY } from './terrain.js';", resolveDir: here },
    bundle: true, format: 'esm', write: false, platform: 'neutral', target: 'node24', mainFields: ['module', 'main'],
    loader: { '.jpg': 'empty', '.png': 'empty', '.bin': 'binary' }, logLevel: 'error',
  });
  mod = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
  const g = mod.buildGround(() => 0.5);
  for (const m of [...g.near.children, ...g.wide.children]) mesh[m.name === 'Terrain' ? 'near' : m.name.replace('Terrain_', '')] = m;
});

/** Highest point of a tier's surface at x, z, or -Infinity where it has none. */
function top(k, x, z) {
  const t = TIERS[k], n = t.cells + 1, step = t.size / t.cells;
  const p = mesh[k].geometry.attributes.position.array;
  const ci = Math.floor((x - t.x0) / step), cj = Math.floor((z - t.z0) / step);
  let best = -Infinity;
  for (let j = Math.max(cj - 1, 0); j <= Math.min(cj + 1, t.cells - 1); j++) {
    for (let i = Math.max(ci - 1, 0); i <= Math.min(ci + 1, t.cells - 1); i++) {
      const a = j * n + i;
      for (const [u, v, w] of [[a, a + n, a + 1], [a + 1, a + n, a + n + 1]]) {
        const [ax, ay, az, bx, by, bz, cx, cy, cz] = [u, v, w].flatMap((q) => [p[q * 3], p[q * 3 + 1], p[q * 3 + 2]]);
        const d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
        if (Math.abs(d) < 1e-9) continue;
        const l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d;
        const l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d;
        if (l1 < -1e-4 || l2 < -1e-4 || l1 + l2 > 1.0001) continue;
        best = Math.max(best, l1 * ay + l2 * by + (1 - l1 - l2) * cy);
      }
    }
  }
  return best;
}

/** Points along a square's outline, moved `out` metres away from it. */
function* outline(k, out) {
  const t = TIERS[k];
  for (let s = -out + 0.01; s < t.size + out; s += 1.7) {
    yield [t.x0 + s, t.z0 - out]; yield [t.x0 + s, t.z0 + t.size + out];
    yield [t.x0 - out, t.z0 + s]; yield [t.x0 + t.size + out, t.z0 + s];
  }
}
const has = (k, x, z, m = 0) => { const t = TIERS[k]; return x > t.x0 - m && x < t.x0 + t.size + m && z > t.z0 - m && z < t.z0 + t.size + m; };

const OVER = { south: ['near'], west: ['near', 'south'], mid: ['near', 'south', 'west', 'prod'], far: ['mid'] };
for (const [coarse, list] of Object.entries(OVER)) {
  test(`no ditch in the ${coarse} ground round the squares on it`, () => {
    let worst = 0, where = '', count = 0, deep = 0;
    for (const k of list) {
      for (const [x, z] of outline(k, 0.2)) {
        if (!has(coarse, x, z) || list.some((f) => has(f, x, z))) continue;
        const gap = mod.groundY(...inward(k, x, z)) - top(coarse, x, z);
        count++;
        if (gap > 1) deep++;
        if (gap > worst) { worst = gap; where = `${k} at ${x.toFixed(0)}, ${z.toFixed(0)}`; }
      }
    }
    assert.ok(count > 100);
    console.log(`  ${coarse}: ${(100 * deep / count).toFixed(1)}% over 1 m, deepest ${worst.toFixed(2)} m, ${where}`);
    assert.ok(deep / count < 0.02, `over 1 m deep along ${(100 * deep / count).toFixed(0)}% of the edge`);
    assert.ok(worst < 6, `${worst.toFixed(1)} m deep beside ${where}`); // the hem reaches 6 m down
  });

  test(`the ${coarse} ground does not stick up through the squares on it`, () => {
    let worst = -Infinity, where = '';
    for (const k of list) {
      for (const d of [-1, -3, -8, -20]) {
        for (const [x, z] of outline(k, d)) {
          if (!has(k, x, z)) continue;
          const up = top(coarse, x, z) - Math.max(...list.filter((f) => has(f, x, z)).map((f) => top(f, x, z)));
          if (up > worst) { worst = up; where = `${k} at ${x.toFixed(0)}, ${z.toFixed(0)}`; }
        }
      }
    }
    console.log(`  ${coarse}: highest ${worst.toFixed(2)} m, ${where}`);
    assert.ok(worst < 1.2, `${worst.toFixed(2)} m above ${where}`);
  });
}

function inward(k, x, z) {
  const t = TIERS[k];
  return [Math.min(Math.max(x, t.x0 + 0.05), t.x0 + t.size - 0.05), Math.min(Math.max(z, t.z0 + 0.05), t.z0 + t.size - 0.05)];
}

test('the edges are lit like the ground beside them', () => {
  const t = TIERS.mid, n = t.cells + 1, step = t.size / t.cells;
  const nor = mesh.mid.geometry.attributes.normal;
  let low = 1;
  for (let i = 0; i < n * n; i++) {
    const x = t.x0 + (i % n) * step, z = t.z0 + Math.floor(i / n) * step;
    if (OVER.mid.some((k) => has(k, x, z, step) && !has(k, x, z, -step))) low = Math.min(low, nor.getY(i));
  }
  assert.ok(low > 0.9, `a point on an edge leans ${(Math.acos(low) * 57.3).toFixed(0)} degrees`);
});
