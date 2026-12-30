/* Splashes, spray and the engine blast at the barge.
 *
 * Where the sea slaps the plating is worked out from the same waves that are
 * drawn: water closing on the hull fast enough throws up a splash there. Every
 * drop gets its birth, place and speed once, then flies by a closed formula on
 * the graphics card (gravity, air drag, wind), so any moment can be redrawn
 * exactly. Three kinds: drops and strings of water, drifting mist, and the
 * steam and hot gas driven outward across the deck by the engines.
 */
import * as THREE from 'three';
import { TUNE } from '../fx/tuning.js';
import { SEA, SEA_Y, BARGE, bargePose, seaAt } from './seastate.js';
import { SEA_GLSL } from './waves.js';

const L = BARGE.waterL;
const B = BARGE.halfB;
const wl = Math.hypot(...SEA.wind.dir);
export const WIND = [(SEA.wind.dir[0] / wl) * SEA.windSpeed * 0.6, (SEA.wind.dir[1] / wl) * SEA.windSpeed * 0.6];

const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
const mix = (a, b, u) => a + (b - a) * u;

/* ------------------------------------------------ where the sea hits hard */

// points round the hull: [along, across, outward normal]
const RIM = [];
for (let i = 0; i < 34; i++) for (const s of [-1, 1]) RIM.push([((i + 0.5) / 34 * 2 - 1) * L, s * B, 0, s]);
for (let i = 0; i < 16; i++) for (const s of [-1, 1]) RIM.push([s * L, ((i + 0.5) / 16 * 2 - 1) * B, s, 0]);

const BIN = 0.1; // s
const slaps = new Map();

/** Splash strength at every rim point for one tenth of a second. */
function slapAt(bin) {
  let e = slaps.get(bin);
  if (e) return e;
  const t = bin * BIN;
  const p = bargePose(t);
  const q = bargePose(t + 0.1);
  const c = Math.cos(p.yaw);
  const s = Math.sin(p.yaw);
  const power = new Float32Array(RIM.length);
  const cdf = new Float32Array(RIM.length);
  const at = [];
  let sum = 0;
  RIM.forEach(([a, b, na, nb], i) => {
    const x = p.x + a * c + b * s;
    const z = p.z - a * s + b * c;
    const nx = na * c + nb * s;
    const nz = -na * s + nb * c;
    const w = seaAt(x + nx * 0.5, z + nz * 0.5, t);
    // the hull's own speed at this point
    const hv = ((q.heave - p.heave) + a * (q.pitch - p.pitch) - b * (q.roll - p.roll)) / 0.1;
    const closing = -(w.vx * nx + w.vz * nz);
    const rise = w.vy - hv;
    // short chop the big waves don't include arrives in gusts along the side
    const g = Math.sin(a * 0.41 + b * 0.37 + t * 1.9 + 3 * Math.sin(t * 0.53 + a * 0.09)) * Math.sin(a * 0.173 - t * 1.13 + b);
    const j = Math.max(0, closing * 0.75 + Math.max(rise, 0) * 0.55 + 0.35 * g - 0.42);
    power[i] = j;
    sum += j * j;
    cdf[i] = sum;
    at.push([x, z, nx, nz, w.h, hv]);
  });
  e = { power, cdf, sum, at };
  slaps.set(bin, e);
  if (slaps.size > 240) slaps.delete(slaps.keys().next().value);
  return e;
}

/* ------------------------------------------------------------- particles */

const VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aPos;   // birth place, birth time
attribute vec4 aVel;   // speed, drag
attribute vec4 aLook;  // size, life, seed, kind
uniform float uNow; uniform vec4 uBarge, uHull; uniform vec2 uWind; uniform vec4 uFlame;
uniform vec4 uTune; // share drawn, size of drops, size of puffs, thickness of puffs
${SEA_GLSL}
varying vec2 vQ; varying vec4 vK; varying vec3 vL;
void main() {
  float a = uNow - aPos.w, life = aLook.y, u = a / life;
  vQ = position.xy;
  if (a < 0.0 || u >= 1.0 || aLook.x <= 0.0 || fract(aLook.z * 31.7 + 0.13) >= uTune.x) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float k = aVel.w, e = exp(-k * a), kind = aLook.w;
  float g = kind < 0.5 ? 9.81 : kind < 1.5 ? 0.7 : -1.1; // drops fall, mist hangs, steam lifts
  vec3 wind = vec3(uWind.x, 0.0, uWind.y);
  vec3 term = wind - vec3(0.0, g / k, 0.0);
  vec3 p = aPos.xyz + term * a + (aVel.xyz - term) * (1.0 - e) / k;
  vec3 v = term + (aVel.xyz - term) * e;
  float fade = kind < 0.5 ? 1.0 : uTune.w, size = aLook.x * (kind < 0.5 ? uTune.y : uTune.z), len = size;
  vec2 d2 = p.xz - uBarge.xy;
  vec2 b = abs(vec2(d2.x * uBarge.z - d2.y * uBarge.w, d2.x * uBarge.w + d2.y * uBarge.z));
  bool over = b.x < 50.0 && b.y < 26.0;
  if (kind < 0.5) {
    float floorY = over ? uHull.z : uHull.w + textureLod(tDisp[0], p.xz / TILE.x, 0.0).y;
    fade *= smoothstep(-0.25, 0.05, p.y - floorY);
    size *= 1.0 - 0.5 * u;
  } else {
    if (over && p.y < uHull.z) p.y = mix(p.y, uHull.z + size * 0.5, 0.8);
    size *= mix(1.0, kind < 1.5 ? 4.6 : 7.5, sqrt(u));
    len = size;
    fade *= smoothstep(0.0, 0.10, u) * pow(1.0 - u, kind < 1.5 ? 1.6 : 1.3);
  }
  vec4 mv = viewMatrix * vec4(p, 1.0);
  float px = -mv.z * 0.0006;
  if (kind < 0.5) {
    // no thinner than a pixel; thinner drops turn see-through instead
    fade *= clamp(size / px, 0.0, 1.0);
    size = max(size, px);
    vec3 vv = mat3(viewMatrix) * v;
    float sp = length(vv.xy) + 1e-3;
    vec2 al = vv.xy / sp, si = vec2(-al.y, al.x);
    len = size + sp * mix(0.012, 0.055, fract(aLook.z * 7.7));
    mv.xy += si * position.x * size + al * position.y * len;
  } else {
    float r = aLook.z * 6.283 + (fract(aLook.z * 13.0) - 0.5) * a * 0.8, c = cos(r), s = sin(r);
    mv.xy += mat2(c, s, -s, c) * position.xy * size;
    fade *= smoothstep(0.6, 3.0 + size, -mv.z); // no wall of fog when the camera flies through
  }
  vK = vec4(kind, aLook.z, u, fade);
  float fd = distance(p, uFlame.xyz);
  vL = vec3(1.0, 0.42, 0.13) * uFlame.w * 90.0 / (60.0 + fd * fd) + vec3(1.0, 0.36, 0.09) * uFlame.w * step(1.5, kind) * exp(-a * 5.0) * 1.6;
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`;

const FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uFoamTex; uniform vec3 uSunView; uniform vec3 uSunCol, uSkyCol;
varying vec2 vQ; varying vec4 vK; varying vec3 vL;
void main() {
  #include <logdepthbuf_fragment>
  float r2 = dot(vQ, vQ);
  if (r2 > 1.0) discard;
  float a; vec3 c;
  // drops and mist glow when the sun is behind them
  float back = pow(max(-uSunView.z, 0.0), 3.0);
  if (vK.x < 0.5) {
    a = smoothstep(1.0, 0.35, r2) * 0.85;
    float glint = smoothstep(0.55, 0.0, length(vQ - uSunView.xy * 0.45));
    c = uSkyCol * 1.15 + uSunCol * (0.16 + 0.55 * back + 0.75 * glint);
  } else {
    vec2 q = vQ * 0.21 + vK.y * vec2(7.3, 3.1);
    float n = 1.0 - smoothstep(0.22, 0.74, texture2D(uFoamTex, q * 0.8 + vK.z * 0.05).a * 0.7 + texture2D(uFoamTex, q * 2.1 - vK.z * 0.07).a * 0.3);
    float puff = 1.0 - r2;
    // ragged edge that eats inward as the puff thins
    a = smoothstep(0.05 + 0.35 * vK.z, 0.95, puff * (0.55 + 0.9 * (1.0 - n)));
    a *= vK.x < 1.5 ? 0.30 : 0.34;
    vec3 nrm = normalize(vec3(vQ + (n - 0.5) * 0.7, sqrt(max(puff, 0.02))));
    float lit = max(dot(nrm, uSunView) * 0.55 + 0.45, 0.0);
    c = uSkyCol * (0.75 + 0.25 * nrm.y) + uSunCol * (0.34 * lit + 0.35 * back);
  }
  a *= vK.w;
  if (a < 0.004) discard;
  gl_FragColor = vec4(c + vL, a);
}`;

const DROPS = 26000;
const DROP_RATE = 9000; // tries a second; most calm moments throw few
const MIST = 1500;
const MIST_RATE = 420;
const STEAM = 1100;
const STEAM_RATE = 230;

function field(cap, uniforms, order) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const at = {};
  for (const k of ['aPos', 'aVel', 'aLook']) {
    at[k] = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute(k, at[k]);
  }
  geo.instanceCount = cap;
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  const put = (i, P, V, K) => {
    const s = i % cap;
    at.aPos.array.set(P, s * 4);
    at.aVel.array.set(V, s * 4);
    at.aLook.array.set(K, s * 4);
  };
  const off = (i) => { at.aLook.array[(i % cap) * 4] = 0; };
  const flush = (from, to) => { // send only the new ones
    for (const k of Object.keys(at)) {
      const a = at[k];
      a.clearUpdateRanges();
      if (to - from < cap) {
        const s = from % cap;
        const n = to - from;
        a.addUpdateRange(s * 4, Math.min(n, cap - s) * 4);
        if (s + n > cap) a.addUpdateRange(0, (s + n - cap) * 4);
      }
      a.needsUpdate = true;
    }
  };
  return { mesh, put, off, flush, cap };
}

export function createSpray({ shared, waves, foamTex, sunDir, light }) {
  const u = {
    ...waves.uniforms, uBarge: shared.uBarge, uHull: shared.uHull, uFlame: shared.uFlame, uFoamTex: foamTex,
    uNow: { value: 0 }, uWind: { value: new THREE.Vector2(...WIND) }, uSunView: { value: new THREE.Vector3() },
    uTune: { value: new THREE.Vector4(1, 1, 1, 1) }, uSunCol: { value: light.sun }, uSkyCol: { value: light.sky },
  };
  const drops = field(DROPS, u, 3);
  const mist = field(MIST, u, 2);
  const steam = field(STEAM, u, 4);
  const group = new THREE.Group();
  group.name = 'Spray';
  group.add(mist.mesh, drops.mesh, steam.mesh);
  for (const m of group.children) {
    m.onBeforeRender = (r, s, cam) => { u.uSunView.value.copy(sunDir).transformDirection(cam.matrixWorldInverse); };
  }

  /** Pick a rim point for try n at time t, or null if the sea is quiet there. */
  function strike(n, t, full) {
    const e = slapAt(Math.floor(t / BIN));
    if (hash(n * 3.7 + 1.3) > Math.min(e.sum / full, 1)) return null;
    const x = hash(n * 5.1 + 2.9) * e.sum;
    let lo = 0;
    let hi = RIM.length - 1;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (e.cdf[m] < x) lo = m + 1;
      else hi = m;
    }
    return { at: e.at[lo], j: Math.min(e.power[lo] * 1.55, 2) };
  }

  function drop(n) {
    const t = n / DROP_RATE;
    // drops come in fingers: a dozen share one direction and stream out of it
    const f = Math.floor(n / 14);
    const s = strike(f, (f * 14) / DROP_RATE, 3.4);
    if (!s) return drops.off(n);
    const [x, z, nx, nz, h, hv] = s.at;
    const r = (k) => hash(f * 1.31 + k * 17.7);
    const q = (k) => hash(n * 0.73 + k * 9.1);
    const along = (r(1) - 0.5) * 3.1 + (q(1) - 0.5) * 0.12;
    const cut = q(2); // place in the finger: tip is fast and thin
    const lift = (2.2 + 5.6 * s.j * (0.35 + 0.65 * r(2) ** 0.7)) * mix(0.35, 1, cut);
    const outw = (0.25 + 1.5 * r(3) ** 2 + 0.7 * s.j * r(4)) * mix(0.6, 1, cut);
    const side = (r(5) - 0.5) * 2.6 + (q(3) - 0.5) * 0.35;
    const size = mix(0.11, 0.022, cut) * (0.6 + 0.9 * q(4)) * (1 + 0.5 * s.j);
    drops.put(n, [x - nz * along + nx * 0.16, SEA_Y + h - 0.1 + 0.25 * s.j, z + nx * along + nz * 0.16, t],
      [nx * outw - nz * side, lift + hv * 0.5, nz * outw + nx * side, 0.32 + 0.5 * q(5)],
      [size, 0.9 + 1.5 * q(6), q(7), 0]);
  }

  function puff(n) {
    const t = n / MIST_RATE;
    const s = strike(n + 5e6, t, 4);
    if (!s || s.j < 0.25) return mist.off(n);
    const [x, z, nx, nz, h] = s.at;
    const q = (k) => hash(n * 0.91 + k * 7.3);
    const along = (q(1) - 0.5) * 3.4;
    mist.put(n, [x - nz * along + nx * 0.4, SEA_Y + h + 0.4, z + nx * along + nz * 0.4, t],
      [nx * (0.4 + 1.6 * q(2)) - nz * (q(3) - 0.5) * 2, 1.2 + 4.6 * s.j * q(4), nz * (0.4 + 1.6 * q(2)) + nx * (q(3) - 0.5) * 2, 1.3 + q(5)],
      [0.35 + 0.65 * q(6), 1.1 + 1.9 * q(7), q(8), 1]);
  }

  function gas(n, blastAt) {
    const t = n / STEAM_RATE;
    const p = blastAt(t);
    if (p <= 0.02 || hash(n * 2.3) > p) return steam.off(n);
    const q = (k) => hash(n * 0.77 + k * 5.9);
    const b = bargePose(t);
    const a = q(1) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const atSea = q(2) < 0.42;
    if (atSea) {
      // gas spilling over the edge whips the sea into spray all round the hull
      const m = Math.min(B / Math.max(Math.abs(s), 1e-3), 50 / Math.max(Math.abs(c), 1e-3));
      const r = m + 1 + 9 * q(3);
      steam.put(n, [b.x + c * r, SEA_Y + 0.6, b.z + s * r, t],
        [c * (9 + 16 * q(4)) * p, 1.6 + 5 * q(5) * p, s * (9 + 16 * q(4)) * p, 1.1 + 0.5 * q(6)], [1.0 + 1.1 * q(7), 1.8 + 2.4 * q(8), q(9), 1.9]);
    } else {
      const r = 1.5 + 3.5 * q(3);
      const v = (24 + 26 * q(4)) * (0.5 + 0.5 * p);
      steam.put(n, [b.x + c * r, b.deckY + 0.7, b.z + s * r, t],
        [c * v, 0.4 + 3.2 * q(5) ** 2, s * v, 1.25 + 0.6 * q(6)], [0.9 + 0.9 * q(7), 1.9 + 2.8 * q(8), q(9), 2]);
    }
  }

  let last = null;
  function update(t, blastAt) {
    const jump = last === null || t < last || t - last > 0.5;
    for (const [f, rate, make] of [[drops, DROP_RATE, drop], [mist, MIST_RATE, puff], [steam, STEAM_RATE, (n) => gas(n, blastAt)]]) {
      const to = Math.floor(t * rate);
      // offset keeps the numbers positive during the countdown
      const from = jump ? to - f.cap + 1 : Math.floor(last * rate) + 1;
      for (let n = from; n <= to; n++) if (n >= 0) make(n);
      if (to >= from) f.flush(Math.max(from, 0), to + 1);
    }
    last = t;
    u.uTune.value.set(TUNE.sea.amount, TUNE.sea.drops, TUNE.sea.clouds, TUNE.sea.solid);
    u.uNow.value = t;
  }
  return { group, update, uniforms: u };
}
