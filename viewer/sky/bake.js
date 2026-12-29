/* The sky's clouds for Blender: the low ones as voxels, finest near the camera,
 * and the thin high ones as a map seen from above. Uses the same cloud()
 * as the live picture, so both show the same clouds in the same places. */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { quadMat } from './atmosphere.js';
import { CLOUD_GLSL } from './clouds.js';
import { packBricks, base64 } from '../fx/bricks.js';

const SLICE = /* glsl */ `
precision highp float;
in vec2 vUv; out vec4 o;
${CLOUD_GLSL}
uniform vec3 uLo, uHi;
uniform vec2 uAt;
uniform float uY, uLod, uHole;
void main() {
  vec3 p = mix(uLo, uHi, vec3(vUv.x, uY, vUv.y));
  vec2 a = abs(p.xz - uAt);
  if (max(a.x, a.y) < uHole) { o = vec4(0.0); return; } // a finer set covers this
  p.y += dot(p.xz - uAt, p.xz - uAt) / (2.0 * uR);      // the layer follows the round Earth
  o = vec4(max(cloud(p, uLod, true), 0.0));
}`;

// how thick the high cloud is, straight up; the same recipe as cirrus() in pass.js
const HIGH = /* glsl */ `
precision highp float;
in vec2 vUv; out vec4 o;
${CLOUD_GLSL}
uniform vec2 uAt;
uniform float uHalf, uLod;
void main() {
  vec2 q = mat2(0.82, 0.57, -0.57, 0.82) * (uAt + (vUv * 2.0 - 1.0) * uHalf + uWind.zw);
  vec3 w = textureLod(uNoise, vec3(q / 61.0, 0.4), uLod).rgb - 0.5, w2 = textureLod(uNoise, vec3(q.yx / 233.0, 0.9), uLod).rgb - 0.5;
  q += w.xz * vec2(4.0, 3.0) + w2.xz * 26.0;
  float field = textureLod(uNoise, vec3(q / 83.0, 0.87), uLod).b * 0.65 + textureLod(uNoise, vec3(q.yx / 311.0, 0.33), uLod).b * 0.35;
  vec2 q2 = mat2(0.97, 0.24, -0.24, 0.97) * q, q3 = mat2(0.96, -0.28, 0.28, 0.96) * q;
  float fib = textureLod(uNoise, vec3(q * vec2(0.013, 0.083), 0.23), uLod).b * 0.45 + textureLod(uNoise, vec3(q2 * vec2(0.06, 0.33), 0.61), uLod).b * 0.33
    + textureLod(uNoise, vec3(q3 * vec2(0.21, 0.9), 0.47), uLod + 1.0).b * 0.22;
  o = vec4(sat(field + uCirrus.x * 0.5 - 0.66) * smoothstep(0.38, 0.68, fib));
}`;

/** at: [x, z] metres, the middle. rings: [half width km, voxel m], finest first. */
export function bakeClouds(renderer, U, { at = [0, 0], rings = [[7, 8], [20, 25], [55, 80]], high = [80, 4096] } = {}) {
  const prev = renderer.getRenderTarget();
  const mid = at.map((v) => v * 1e-3);
  const u = { ...U, uLo: { value: new THREE.Vector3() }, uHi: { value: new THREE.Vector3() }, uAt: { value: new THREE.Vector2(...mid) },
    uY: { value: 0 }, uLod: { value: 0 }, uHole: { value: 0 }, uHalf: { value: high[0] } };
  const data = {};
  const grids = [];
  const { x: cover, y: base, z: thick, w: extinction } = U.uCloud.value;
  let mat = quadMat(SLICE, u);
  let quad = new FullScreenQuad(mat);
  if (cover > 0) rings.forEach(([wide, voxel], i) => {
    const v = voxel * 1e-3;
    const n = Math.ceil((2 * wide) / v);
    const low = Math.max(0, base - (wide * wide) / U.uR.value);
    const ny = Math.ceil((base + thick - low) / v);
    u.uLo.value.set(mid[0] - wide, low, mid[1] - wide);
    u.uHi.value.set(mid[0] - wide + n * v, low + ny * v, mid[1] - wide + n * v);
    u.uHole.value = i ? rings[i - 1][0] : 0;
    u.uLod.value = Math.log2(voxel / 41);
    const rt = new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, depthBuffer: false });
    const dim = [n, ny, n];
    const { data: d, bricks } = packBricks(renderer, rt, dim, 1, [1], (y) => {
      u.uY.value = (y + 0.5) / ny;
      renderer.setRenderTarget(rt);
      quad.render(renderer);
    });
    rt.dispose();
    const name = `sky${i}`;
    data[name] = d;
    grids.push({ name, lo: u.uLo.value.toArray().map((x) => x * 1e3), hi: u.uHi.value.toArray().map((x) => x * 1e3), dim, channels: 1, scale: [1], bricks });
  });
  mat.dispose(); quad.dispose();

  let cirrus = null;
  if (U.uCirrus.value.x > 0) {
    const [wide, n] = high;
    mat = quadMat(HIGH, u);
    quad = new FullScreenQuad(mat);
    u.uLod.value = Math.max(0, Math.log2((2 * wide) / n / 0.3));
    const rt = new THREE.WebGLRenderTarget(n, n, { depthBuffer: false });
    const px = new Uint8Array(n * n * 4);
    renderer.setRenderTarget(rt);
    quad.render(renderer);
    renderer.readRenderTargetPixels(rt, 0, 0, n, n, px);
    data.cirrus = new Uint8Array(n * n);
    for (let i = 0; i < n * n; i++) data.cirrus[i] = px[i * 4];
    rt.dispose(); mat.dispose(); quad.dispose();
    cirrus = { name: 'cirrus', at, half: wide * 1e3, height: U.uCirrus.value.y * 1e3, size: n };
  }
  renderer.setRenderTarget(prev);
  const bytes = Object.fromEntries(Object.entries(data).map(([k, d]) => [k, d.length]));
  return { meta: { grids, cirrus, extinction, wind: U.uWind.value.toArray(), bytes }, base64: (k, a, b) => base64(data[k], a, b) };
}
