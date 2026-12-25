/* Quick checks on the sky's numbers (no browser): node tools/skytest.mjs */
import assert from 'node:assert/strict';
import { sunThroughAir } from '../viewer/sky/atmosphere.js';
import { SKIES, DEFAULT_SKY } from '../viewer/sky/index.js';

const haze = [0.045, 0.75];
let last = [0, 0, 0];
for (let el = 1; el <= 90; el += 1) {
  const c = sunThroughAir(el, 0, haze);
  assert(c.every((x, i) => x > last[i] && x < 1), 'a higher sun is brighter in every colour');
  assert(c[0] > c[1] && c[1] > c[2], 'air always warms sunlight');
  last = c;
}
const warmth = (el) => { const c = sunThroughAir(el, 0, haze); return c[0] / c[2]; };
assert(warmth(3) > 4 && warmth(60) < 1.6, 'orange when low, near white when high');
assert(sunThroughAir(23, 60, haze).every((x) => x > 0.99), 'no air left at 60 km');
assert(SKIES[DEFAULT_SKY]);
for (const [k, s] of Object.entries(SKIES)) {
  assert(s.label && s.el > 0 && s.el <= 90 && s.haze[0] > 0 && s.haze[1] > 0, k);
  assert(s.cloud >= 0 && s.cloud <= 1 && s.cirrus >= 0 && s.cirrus <= 1, k);
}
console.log('sky checks passed');
