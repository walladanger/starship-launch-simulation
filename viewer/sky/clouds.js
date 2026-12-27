/* Cloud shapes and light. Low cumulus is a true 3D volume (after A. Schneider,
 * "Nubis", SIGGRAPH 2015-2023); high cirrus is a thin sheet. Kilometres. */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { SKY_GLSL, quadMat } from './atmosphere.js';

const SHADOW_KM = 48; // width of the ground shadow map

const NOISE_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv; out vec4 o;
uniform float uZ;
vec3 h3(vec3 p, float per) {
  uvec3 q = uvec3(ivec3(mod(p, per))) * uvec3(1597334673u, 3812015801u, 2798796415u);
  uint n = (q.x ^ q.y ^ q.z) * 1597334673u;
  return vec3((n * uvec3(1597334673u, 3812015801u, 2798796415u)) >> 8) / 16777215.0;
}
float worley(vec3 p, float per) {
  p *= per; vec3 i = floor(p), f = fract(p); float d = 1.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 c = vec3(x, y, z), v = c + h3(i + c, per) - f; d = min(d, dot(v, v));
  }
  return 1.0 - sqrt(d);
}
float perlin(vec3 p, float per) {
  p *= per; vec3 i = floor(p), f = fract(p), u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float r = 0.0;
  for (int k = 0; k < 8; k++) {
    vec3 c = vec3(k & 1, (k >> 1) & 1, k >> 2);
    vec3 w = mix(1.0 - u, u, c);
    r += w.x * w.y * w.z * dot(normalize(h3(i + c, per) * 2.0 - 1.0), f - c);
  }
  return r;
}
float fbm(vec3 p, float per) {
  float a = 0.0, k = 0.5;
  for (int i = 0; i < 5; i++) { a += perlin(p, per) * k; per *= 2.0; k *= 0.5; }
  return clamp(a * 1.25 + 0.5, 0.0, 1.0);
}
void main() {
  vec3 p = vec3(vUv, uZ);
  float w3 = worley(p, 3.0), w6 = worley(p + 0.31, 6.0), w12 = worley(p + 0.57, 12.0), w24 = worley(p + 0.13, 24.0);
  float wf = w3 * 0.6 + w6 * 0.28 + w12 * 0.12;
  float pf = fbm(p, 4.0);
  // Perlin joins the puffs together, Worley makes them round
  o = vec4(clamp(mix(wf, pf, 0.35) * 1.45 - 0.20, 0.0, 1.0), w6 * 0.5 + w12 * 0.33 + w24 * 0.17, pf, fbm(p + 0.37, 9.0));
}`;

export function makeCloudNoise(renderer, size = 128) {
  const rt = new THREE.WebGL3DRenderTarget(size, size, size, { depthBuffer: false });
  const tx = rt.texture;
  tx.wrapS = tx.wrapT = tx.wrapR = THREE.RepeatWrapping;
  tx.minFilter = THREE.LinearMipmapLinearFilter;
  tx.magFilter = THREE.LinearFilter;
  const m = quadMat(NOISE_FRAG, { uZ: { value: 0 } });
  const q = new FullScreenQuad(m);
  const fill = () => {
    const prev = renderer.getRenderTarget();
    for (let z = 0; z < size; z++) {
      tx.generateMipmaps = z === size - 1; // once, after the last slice
      m.uniforms.uZ.value = (z + 0.5) / size;
      renderer.setRenderTarget(rt, z);
      q.render(renderer);
    }
    renderer.setRenderTarget(prev);
  };
  fill();
  return { texture: tx, fill };
}

export const CLOUD_GLSL = /* glsl */ `
precision highp sampler3D;
${SKY_GLSL}
uniform sampler3D uNoise;
uniform vec4 uCloud;   // coverage 0-1, base km, thickness km, extinction per km
uniform vec4 uWind;    // drift of the low clouds xz, of the cirrus zw, km
uniform vec2 uCirrus;  // amount 0-1, altitude km
uniform vec3 uAmbTop, uAmbLow; // skylight on cloud tops, light from below

uniform vec4 uClear;   // sunny gaps over the pad and the landing site: xz, xz km
float cover(vec2 q) {
  float a = textureLod(uNoise, vec3(q / 47.0, 0.13), 0.0).b;       // fields of cloud and clear lanes
  float b = textureLod(uNoise, vec3(q.yx / 390.0, 0.71), 0.0).b;   // weather systems, seen from space
  vec2 g = q - uWind.xy;                                  // the gaps stay put while clouds drift
  float gap = exp(-dot(g - uClear.xy, g - uClear.xy) / 5.0) + exp(-dot(g - uClear.zw, g - uClear.zw) / 5.0);
  return sat(uCloud.x + (a - 0.5) * 1.15 + (b - 0.5) * 1.3 - gap * 0.55);
}
// p: xz km over the ground, y altitude km; lod: log2 of blur over 41 m, may be
// negative close up. Returns 0-1, or -1 just outside the worn edge of a cloud.
float cloud(vec3 p, float lod, bool fine) {
  float hn = (p.y - uCloud.y) / uCloud.z;
  if (hn <= 0.0 || hn >= 1.0) return 0.0;
  vec3 q = p + vec3(uWind.x, 0.0, uWind.y);
  float cov = cover(q.xz);
  if (cov < 0.02) return 0.0;
  float top = mix(0.25, 1.0, cov * cov);                 // small clouds stay flat, big ones tower
  float high = smoothstep(12.0, 60.0, uCamH);
  if (high > 0.0) { // bend the rows the puffs would stand in, seen from space
    vec4 w = textureLod(uNoise, vec3(q.zx / 67.0, 0.29), 0.0);
    q.xz += (vec2(w.b, w.a) - 0.5) * vec2(17.0, 9.0) * high;
  }
  vec4 big = textureLod(uNoise, vec3(q.x, q.y * 1.15, q.z) / 5.3, lod);
  if (high > 0.0) { // and trade puffs for larger, turned ones from place to place
    vec2 t = mat2(0.788, 0.616, -0.616, 0.788) * q.xz;
    float pick = smoothstep(0.40, 0.60, textureLod(uNoise, vec3(t / 31.0, 0.83), 0.0).b);
    vec4 far = textureLod(uNoise, vec3(t.x, q.y * 1.15 + 3.0, t.y) / 14.3, lod - 1.4);
    far.r = mix(far.r, sat((far.b - 0.5) * 2.4 + 0.62), 0.45); // ragged banks, not only round puffs
    big = mix(big, far, (0.45 + 0.55 * pick) * high);
  }
  float h = (hn - 0.10 * big.a) / top;                   // ragged, not ruled, undersides
  if (h <= 0.0 || h >= 1.0) return 0.0;
  float prof = sat(h * 7.0) * (1.0 - h * h);
  float d = big.r * 0.8 + textureLod(uNoise, q / 1.9 + 0.37, lod + 1.5).r * 0.2 - 1.0 + cov * prof;
  if (d <= 0.0) return 0.0;
  d = sat(d / max(cov, 0.3) * 1.15);
  if (fine) {
    vec3 r = q + vec3(0.0, 0.0, q.y * 0.3) + (big.gba - 0.5) * 0.12; // stirred a little, so puffs curl
    float e = textureLod(uNoise, r / 0.83, lod + 2.7).g * 0.60 + textureLod(uNoise, r / 0.23, lod + 4.5).g * 0.40;
    e = sat((e - 0.5) * 1.7 + 0.5);
    e = mix(e, 1.0 - e, sat(h * 6.0));                   // wispy underneath, cauliflower on top
    d = (d - e * 0.55) / (1.0 - e * 0.55);
    if (d <= 0.0) return -1.0;
  }
  return sat(d * 4.5) * mix(0.5, 1.0, h);
}
float hg(float c, float g) { return (1.0 - g * g) / (4.0 * PI * pow(1.0 + g * g - 2.0 * g * c, 1.5)); }
`;

/** sunlit(): how much sun gets past the clouds; needs uSunDir and uCloud. */
export const SUNLIT_GLSL = /* glsl */ `
uniform sampler2D tShadow;
uniform vec2 uShadowAt;
float sunlit(vec3 p) { // cloud shadow at a world point, km
  float sy = max(uSunDir.y, 0.04);
  vec2 g = (p.xz - uSunDir.xz / sy * p.y - uShadowAt) / ${SHADOW_KM}.0;
  vec2 e = smoothstep(0.5, 0.42, abs(g));
  float in1 = e.x * e.y * smoothstep(uCloud.y + uCloud.z * 0.5, uCloud.y, p.y);
  return in1 <= 0.0 ? 1.0 : mix(1.0, texture(tShadow, g + 0.5).r, in1);
}
`;

const SHADOW_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv; out vec4 o;
${CLOUD_GLSL}
uniform vec2 uShadowAt;
void main() {
  vec2 g = uShadowAt + (vUv - 0.5) * ${SHADOW_KM}.0;
  float sy = max(uSunDir.y, 0.04), tau = 0.0;
  for (int i = 0; i < 12; i++) {
    float y = uCloud.y + uCloud.z * (float(i) + 0.5) / 12.0;
    tau += cloud(vec3(g + uSunDir.xz / sy * y, y).xzy, 1.5, false);
  }
  tau *= uCloud.w * min(uCloud.z / 12.0 / sy, 0.4);
  o = vec4(exp(-tau * 0.35), 0.0, 0.0, 1.0);
}`;

export function createShadowMap(renderer, U) {
  const rt = new THREE.WebGLRenderTarget(512, 512, { depthBuffer: false, format: THREE.RedFormat });
  const quad = new FullScreenQuad(quadMat(SHADOW_FRAG, U));
  U.tShadow.value = rt.texture;
  let key = '';
  return {
    update(xKm, zKm, t, extra) {
      const s = SHADOW_KM / 32;
      const x = Math.round(xKm / s) * s;
      const z = Math.round(zKm / s) * s;
      const k = `${x},${z},${Math.floor(t * 2)},${extra}`;
      if (k === key) return;
      key = k;
      U.uShadowAt.value.set(x, z);
      const prev = renderer.getRenderTarget();
      renderer.setRenderTarget(rt);
      quad.render(renderer);
      renderer.setRenderTarget(prev);
    },
    reset() { key = ''; },
  };
}
