/* The moving sea surface on the graphics card.
 *
 * Three tiles of waves (seastate.js) are advanced to time t and turned into
 * height, sideways push and slope maps with an inverse Fourier transform
 * (Stockham, so no reordering pass). Folding of the surface (the Jacobian of
 * the sideways push) marks breaking crests, which leave foam that fades.
 * Everything but the foam is an exact function of t; the foam is rebuilt from
 * the few seconds before t after any jump, so scrubbing and recording agree.
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { TILES, GRID as N, SEEDS, makeSpectrum } from './seastate.js';

const VERT = 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export const CHOP = 1.25; // sideways push: sharper crests, flatter troughs
const pass = (fragmentShader, uniforms) =>
  new FullScreenQuad(new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: `precision highp float;\n${fragmentShader}`, uniforms,
    depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
  }));

const ADVANCE = /* glsl */ `
layout(location = 0) out vec4 a; layout(location = 1) out vec4 b;
uniform sampler2D tH0; uniform float uT, uDk;
vec2 mul(vec2 p, vec2 q) { return vec2(p.x * q.x - p.y * q.y, p.x * q.y + p.y * q.x); }
vec2 I(vec2 p) { return vec2(-p.y, p.x); }
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec2 n = vec2(c) - ${N}.0 * step(${N / 2}.0, vec2(c));
  vec2 k = n * uDk;
  float kl = max(length(k), 1e-5);
  float ph = sqrt(9.81 * kl) * uT;
  vec2 e = vec2(cos(ph), -sin(ph));
  vec4 h0 = texelFetch(tH0, c, 0);
  vec2 h = mul(h0.xy, e) + mul(h0.zw, vec2(e.x, -e.y));
  vec2 dx = I(h) * k.x / kl, dz = I(h) * k.y / kl;
  vec2 dxz = -h * k.x * k.y / kl, dxx = -h * k.x * k.x / kl, dzz = -h * k.y * k.y / kl;
  // two real maps ride in each complex number
  a = vec4(h + I(dx), dz + I(dxz));
  b = vec4(I(h) * k.x + I(I(h) * k.y), dxx + I(dzz));
}`;

const FFT = /* glsl */ `
layout(location = 0) out vec4 a; layout(location = 1) out vec4 b;
uniform sampler2D tA, tB; uniform float uSpan; uniform bool uAcross;
vec4 tw(vec2 w, vec4 v) { return vec4(w.x * v.x - w.y * v.y, w.x * v.y + w.y * v.x, w.x * v.z - w.y * v.w, w.x * v.w + w.y * v.z); }
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  float i = float(uAcross ? c.x : c.y);
  float e = floor(i / uSpan) * uSpan * 0.5 + mod(i, uSpan * 0.5);
  ivec2 p = uAcross ? ivec2(int(e), c.y) : ivec2(c.x, int(e));
  ivec2 q = uAcross ? ivec2(p.x + ${N / 2}, c.y) : ivec2(c.x, p.y + ${N / 2});
  float th = 6.283185307 * i / uSpan;
  vec2 w = vec2(cos(th), sin(th));
  a = texelFetch(tA, p, 0) + tw(w, texelFetch(tA, q, 0));
  b = texelFetch(tB, p, 0) + tw(w, texelFetch(tB, q, 0));
}`;

// x push, height, z push, foam  |  slope x, slope z, squeeze, fold
const FINISH = /* glsl */ `
layout(location = 0) out vec4 a; layout(location = 1) out vec4 b;
in vec2 vUv;
uniform sampler2D tA, tB, tOld; uniform float uDt, uFold, uFade;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy);
  vec4 A = texelFetch(tA, c, 0), B = texelFetch(tB, c, 0); // h dx dz dxz | hx hz dxx dzz
  float L = ${CHOP.toFixed(3)};
  float jx = 1.0 + L * B.z, jz = 1.0 + L * B.w, J = jx * jz - L * L * A.w * A.w;
  float fresh = clamp((uFold - J) * 2.6, 0.0, 1.0);
  float old = 0.0;
  if (uDt > 0.0) {
    // spreads a little as it fades
    vec2 px = vec2(1.0 / ${N}.0, 0.0);
    old = texture(tOld, vUv).a * 0.6 + 0.1 * (texture(tOld, vUv + px).a + texture(tOld, vUv - px).a + texture(tOld, vUv + px.yx).a + texture(tOld, vUv - px.yx).a);
    old *= exp(-uDt / uFade);
  }
  a = vec4(L * A.y, A.x, L * A.z, max(old, fresh));
  b = vec4(B.x / max(jx, 0.25), B.y / max(jz, 0.25), B.z + B.w, J);
}`;

const target = (type, extra) => new THREE.WebGLRenderTarget(N, N, {
  count: 2, type, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, ...extra,
});

export function createWaves(renderer) {
  const work = [target(THREE.FloatType), target(THREE.FloatType)];
  const out = {
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter,
    wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, anisotropy: 8,
  };
  const tiles = TILES.map((t, i) => {
    const h0 = new THREE.DataTexture(makeSpectrum(i, N, SEEDS[i]), N, N, THREE.RGBAFormat, THREE.FloatType);
    h0.needsUpdate = true;
    return {
      h0, dk: (2 * Math.PI) / t.size, on: 0, last: null,
      maps: [target(THREE.HalfFloatType, out), target(THREE.HalfFloatType, out)],
      // how far the surface must fold before it breaks, and how long foam lasts
      fold: [0.80, 0.42, -0.5][i], fade: [7, 2.6, 0.5][i],
    };
  });
  const adv = pass(ADVANCE, { tH0: { value: null }, uT: { value: 0 }, uDk: { value: 1 } });
  const fft = pass(FFT, { tA: { value: null }, tB: { value: null }, uSpan: { value: 2 }, uAcross: { value: true } });
  const fin = pass(FINISH, { tA: { value: null }, tB: { value: null }, tOld: { value: null }, uDt: { value: 0 }, uFold: { value: 0 }, uFade: { value: 1 } });

  /** Live textures; the shaders read these through shared uniforms. */
  const uniforms = {
    tDisp: { value: tiles.map((t) => t.maps[0].textures[0]) },
    tSlope: { value: tiles.map((t) => t.maps[0].textures[1]) },
  };

  /** Bring the listed tiles to time t. fresh drops old foam (after a jump). */
  function run(t, which, fresh = false) {
    const prev = renderer.getRenderTarget();
    for (const i of which) {
      const T = tiles[i];
      const gap = fresh || T.last === null ? 0 : t - T.last;
      const dt = gap >= 0 && gap < 1 ? gap : 0;
      T.last = t;
      let w = 0;
      adv.material.uniforms.tH0.value = T.h0;
      adv.material.uniforms.uT.value = t;
      adv.material.uniforms.uDk.value = T.dk;
      renderer.setRenderTarget(work[0]);
      adv.render(renderer);
      const u = fft.material.uniforms;
      for (const across of [true, false]) {
        u.uAcross.value = across;
        for (let span = 2; span <= N; span *= 2) {
          u.uSpan.value = span;
          u.tA.value = work[w].textures[0];
          u.tB.value = work[w].textures[1];
          w = 1 - w;
          renderer.setRenderTarget(work[w]);
          fft.render(renderer);
        }
      }
      const f = fin.material.uniforms;
      f.tA.value = work[w].textures[0];
      f.tB.value = work[w].textures[1];
      f.tOld.value = T.maps[T.on].textures[0];
      f.uDt.value = fresh ? 0 : Math.max(dt, 1e-6);
      f.uFold.value = T.fold;
      f.uFade.value = T.fade;
      T.on = 1 - T.on;
      renderer.setRenderTarget(T.maps[T.on]);
      fin.render(renderer);
      uniforms.tDisp.value[i] = T.maps[T.on].textures[0];
      uniforms.tSlope.value[i] = T.maps[T.on].textures[1];
    }
    renderer.setRenderTarget(prev);
  }
  return { uniforms, run };
}

/** GLSL: the sea at a world point. p is where the water "belongs"; the surface
 *  there is drawn at p + push. */
export const SEA_GLSL = /* glsl */ `
uniform sampler2D tDisp[3];
uniform sampler2D tSlope[3];
const vec3 TILE = vec3(${TILES.map((t) => t.size.toFixed(2)).join(', ')});
vec3 seaPush(vec2 p, float texel) {
  vec3 l = log2(max(texel * ${N}.0 / TILE, 1e-3));
  vec3 d = textureLod(tDisp[0], p / TILE.x, max(l.x, 0.0)).xyz;
  if (l.y < 7.0) d += textureLod(tDisp[1], p / TILE.y, max(l.y, 0.0)).xyz;
  if (l.z < 6.0) d += textureLod(tDisp[2], p / TILE.z, max(l.z, 0.0)).xyz;
  return d;
}
// height of the surface over a fixed point: undo the sideways push first
float seaHeight(vec2 x) {
  vec2 p = x;
  for (int i = 0; i < 2; i++) p = x - (textureLod(tDisp[0], p / TILE.x, 0.0).xz + textureLod(tDisp[1], p / TILE.y, 1.0).xz);
  return textureLod(tDisp[0], p / TILE.x, 0.0).y + textureLod(tDisp[1], p / TILE.y, 0.0).y;
}
`;
