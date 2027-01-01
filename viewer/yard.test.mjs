/* Working yards: nothing stands in the way of the trucks, the parked cars or
 * the tower's catch, and the triangle count stays in hand.  The page's own code
 * is bundled and run here with a stand-in for the browser's canvas. */
import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { shuttle, stroll, track, beacon } from './yard/motion.js';
import { ZONES } from './yard/layout.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const Y = JSON.parse(readFileSync(path.join(here, 'assets/site/yard.json'), 'utf8'));
let yard, THREE, box = [];

before(async () => {
  const ctx = new Proxy({}, { get: (_, k) => (k === 'createRadialGradient' || k === 'createLinearGradient' ? () => ({ addColorStop() {} }) : k === 'getImageData' || k === 'createImageData' ? (a, b, w = a, h = b) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }) : () => {}), set: () => true });
  const el = () => ({ width: 1, height: 1, style: {}, getContext: () => ctx, addEventListener() {}, removeEventListener() {} });
  globalThis.document ??= { createElement: el, createElementNS: el };
  globalThis.window ??= globalThis;
  const out = await esbuild.build({
    stdin: { contents: "export * as THREE from 'three'; export { buildYardSite, MODELS, smooth } from './yard/site.js'; export { buildYardLife } from './yard/life.js'; export { vehicleModel, KINDS } from './yard/vehicles.js';", resolveDir: here },
    bundle: true, format: 'esm', write: false, platform: 'neutral', target: 'node24', mainFields: ['module', 'main'],
    loader: { '.jpg': 'empty', '.png': 'empty', '.bin': 'binary' }, logLevel: 'error',
  });
  yard = await import(`data:text/javascript;base64,${Buffer.from(out.outputFiles[0].text).toString('base64')}`);
  THREE = yard.THREE;
});

const site = () => {
  if (!site.made) {
    site.made = yard.buildYardSite();
    site.made.traverse((o) => { if (o.userData.solids) box.push(...o.userData.solids); });
  }
  return site.made;
};
const hits = (x, z, pad) => box.filter((b) => x > b.min.x - pad && x < b.max.x + pad && z > b.min.z - pad && z < b.max.z + pad && b.max.y - b.min.y > 0.7);
const show = (b) => `[${b.min.x.toFixed(0)}..${b.max.x.toFixed(0)}, ${b.min.z.toFixed(0)}..${b.max.z.toFixed(0)}]`;

test('every object in the layout has a model', () => {
  for (const [zone, rows] of Object.entries(ZONES)) for (const [kind] of rows) assert.ok(yard.MODELS.includes(kind), `${zone}: ${kind}`);
});

test('haul roads are clear of machines and stores', () => {
  site();
  const bad = new Set();
  for (const [name, pts] of Object.entries(Y.routes)) {
    if (name === 'note') continue;
    for (const [x, z] of yard.smooth(pts, 1)) for (const b of hits(x, z, 1.4)) bad.add(`${name} ${show(b)}`);
  }
  assert.deepEqual([...bad], []);
});

test('parked cars stand clear of machines, haul roads and each other', () => {
  site();
  const cars = Object.values(Y.vehicles).flat();
  const bad = new Set();
  const tracks = Object.entries(Y.routes).filter(([n]) => n !== 'note').flatMap(([, p]) => yard.smooth(p, 1));
  cars.forEach(([x, z, deg], i) => {
    const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
    for (const u of [-2, 0, 2]) {
      const [a, b] = [x + c * u, z + s * u];
      for (const h of hits(a, b, 0.5)) bad.add(`car ${x},${z} in ${show(h)}`);
      if (tracks.some(([p, q]) => Math.hypot(p - a, q - b) < 2.4)) bad.add(`car ${x},${z} on a haul road`);
    }
    cars.slice(i + 1).forEach(([p, q]) => { if (Math.hypot(p - x, q - z) < 1.7) bad.add(`cars ${x},${z} and ${p},${q}`); });
  });
  assert.deepEqual([...bad], []);
});

test('nothing tall reaches into the space where the arms catch', () => {
  let worst = 1e9;
  site().traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh) return;
    const p = o.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 20) worst = Math.min(worst, Math.hypot(p.getX(i) + 362, p.getZ(i) - 14));
  });
  assert.ok(worst > 30, `${worst.toFixed(1)} m from the catch point`);
});

test('the yards stay within their triangle budget, with no broken points', () => {
  let n = 0;
  site().traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.name.endsWith('_ShadowOnly')) return;
    n += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3;
    const a = o.geometry.attributes.position.array;
    for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) assert.fail(`${o.name} has a bad point`);
  });
  assert.ok(n > 100e3 && n < 1.6e6, `${n} triangles`);
  for (const kind of Object.keys(yard.KINDS)) {
    const tri = (fine) => Object.values(yard.vehicleModel(kind, fine)).reduce((s, g) => s + g.attributes.position.count / 3, 0);
    assert.ok(tri(true) < 9000 && tri(false) < 900, `${kind}: ${tri(true)} near, ${tri(false)} far`);
  }
});

test('crews keep out of machines, and every frame repeats', () => {
  site();
  const life = yard.buildYardLife(box);
  assert.ok(life.crew.crew.length > 80);
  const roads = [...Object.entries(Y.routes).filter(([n]) => n !== 'note').flatMap(([, p]) => yard.smooth(p, 1)), ...yard.smooth(Y.road, 2)];
  for (const p of life.crew.crew) for (let t = 0; t < 240; t += 3) { const w = stroll(t, p); assert.equal(hits(w.x, w.z, 0).length, 0, `${w.x},${w.z}`); assert.ok(!roads.some(([x, z]) => Math.hypot(x - w.x, z - w.z) < 1.6), `on a road: ${w.x},${w.z}`); }
  const cam = new THREE.PerspectiveCamera(40, 1, 1, 1e4);
  cam.position.set(-300, 40, -100);
  const set = { parked: true, traffic: 1, people: 1, dust: 1, beacons: true, speed: 1, clear: false };
  const shot = (t) => { life.update(t, { camera: cam, height: 1080, set }); const a = []; life.group.traverse((o) => { if (o.isInstancedMesh) a.push(o.count, ...o.instanceMatrix.array.slice(0, o.count * 16)); if (o.isPoints) a.push(...o.geometry.attributes.position.array, ...o.geometry.attributes.color.array); }); return a; };
  const a = shot(33);
  shot(900);
  assert.deepEqual(shot(33), a);
  assert.ok(a.every(Number.isFinite));
});

test('vehicles on one haul road never meet', () => {
  site();
  const life = yard.buildYardLife(box);
  for (const route of ['pad2', 'yard', 'pad1']) for (let t = 0; t < 400; t += 1) {
    const [a, b] = [0, 1].map((place) => { const [r, h] = life.leg({ route, place }, t); return r.at(h.s); });
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 10, `${route} at ${t} s`);
  }
});

test('shuttles and walkers move without jumps', () => {
  const run = { length: 200, speed: 5, wait: 20, phase: 0.3 };
  let last = shuttle(0, run).s;
  for (let t = 0.1; t < 250; t += 0.1) { const { s } = shuttle(t, run); assert.ok(Math.abs(s - last) < 0.66, `t ${t}`); last = s; }
  const p = { spots: [[0, 0], [4, 0], [4, 3]], stay: 5, speed: 1.2, face: [1, 1] };
  let q = stroll(-50, p);
  for (let t = -49.9; t < 60; t += 0.1) { const r = stroll(t, p); assert.ok(Math.hypot(r.x - q.x, r.z - q.z) < 0.2); q = r; }
  const loop = track([[0, 0], [10, 0], [10, 10]], true);
  assert.deepEqual(loop.at(loop.length + 5).map(Math.round), loop.at(5).map(Math.round));
  assert.ok(beacon(0.05) === 1 && beacon(0.6) < 0.1);
});
