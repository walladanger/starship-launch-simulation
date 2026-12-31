/* Water around the hull: a wave tank 240 m across that moves with nothing and
 * is solved step by step. The open sea runs into the barge's sides, bounces
 * off, bends round the ends and leaves a calmer patch behind. It also carries
 * the foam that washes off the plating, swirls away and dissolves.
 *
 * State per cell: extra height from the hull, its speed, foam, open-sea height.
 * The hull is a wall: water may not flow through it, so at the plating the
 * extra wave must cancel the slope of the sea arriving there.
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { BARGE, SEA } from './seastate.js';
import { SEA_GLSL } from './waves.js';

const CELLS = 384;
export const TANK = 240;
const TICK = 1 / 30;
const WARM = 1 / 20;

/** Barge outline at the waterline: metres outside (+) or inside (-) the hull. */
export const HULL_GLSL = /* glsl */ `
uniform vec4 uBarge;  // centre x, z, cos and sin of heading
uniform vec4 uHull;   // half length and half width at the waterline, deck height, sea level
vec2 toBarge(vec2 w) { vec2 d = w - uBarge.xy; return vec2(d.x * uBarge.z - d.y * uBarge.w, d.x * uBarge.w + d.y * uBarge.z); }
float hullDist(vec2 w) {
  vec2 q = abs(toBarge(w)) - uHull.xy + 1.6;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 1.6;
}
`;

export const NOISE = /* glsl */ `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y);
}
`;

const STEP = /* glsl */ `
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D tS; uniform float uDt, uT, uStart; uniform vec4 uTank; uniform vec4 uJet;
${SEA_GLSL}${HULL_GLSL}${NOISE}
const float DX = ${(TANK / CELLS).toFixed(5)};
void main() {
  vec2 x = uTank.xy + (vUv - 0.5) * uTank.z;
  vec2 loc = x - uBarge.xy; // small numbers for the noise
  float d = hullDist(x);
  float sea = seaHeight(x);
  vec4 s = texture(tS, vUv);
  if (uStart > 0.5) {
    float f = smoothstep(0.35, 0.75, vn(loc * 0.35)) * exp(-max(d, 0.0) / 3.5) * 0.55;
    o = vec4(0.0, 0.0, d < 0.0 ? 0.0 : f, sea);
    return;
  }
  if (d < -DX) { o = vec4(0.0, 0.0, 0.0, sea); return; }
  float sum = 0.0;
  vec2 grad = vec2(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 e = i == 0 ? vec2(1, 0) : i == 1 ? vec2(-1, 0) : i == 2 ? vec2(0, 1) : vec2(0, -1);
    vec4 n = texture(tS, vUv + e / ${CELLS}.0);
    bool wall = d < 2.0 * DX && hullDist(x + e * DX) < 0.0;
    // part of a long swell passes underneath, so the wall is not perfect
    float h = wall ? s.x + 0.62 * (s.w - n.w) : n.x;
    sum += h - s.x;
    grad += e * (h + (wall ? s.w : n.w)) * 0.5 / DX;
  }
  const float C = 7.2; // speed of the waves that matter here, m/s
  vec2 edge = abs(vUv - 0.5) * 2.0;
  float rim = smoothstep(0.72, 1.0, max(edge.x, edge.y));
  float v = s.y + uDt * C * C * sum / (DX * DX);
  v *= exp(-uDt * (0.22 + 7.0 * rim));
  v -= uDt * s.x * 0.12;

  // engine exhaust pouring over the deck edge and hitting the sea
  float jet = uJet.x * exp(-pow((d - uJet.y * 0.5) / max(uJet.y, 1.0), 2.0) * 1.5);
  v += uDt * jet * 9.0 * (vn(loc * 0.9 + uT * vec2(7.0, 5.0)) - 0.5) * 2.0;
  float h = clamp(s.x + uDt * v, -2.2, 2.2);

  // ---- foam: carried by the wash, the wind and slow eddies
  float up = v + (sea - s.w) / uDt; // how fast the water is climbing
  vec2 out2 = normalize(vec2(hullDist(x + vec2(0.7, 0.0)) - d, hullDist(x + vec2(0.0, 0.7)) - d) + 1e-5);
  float e1 = 0.6;
  vec2 q = loc * 0.13 + vec2(uT * 0.05, 0.0), q2 = loc * 0.42 - vec2(0.0, uT * 0.09);
  vec2 curl = vec2(vn(q + vec2(0, e1)) - vn(q - vec2(0, e1)), vn(q - vec2(e1, 0)) - vn(q + vec2(e1, 0))) * 2.2
            + vec2(vn(q2 + vec2(0, e1)) - vn(q2 - vec2(0, e1)), vn(q2 - vec2(e1, 0)) - vn(q2 + vec2(e1, 0))) * 1.1;
  vec2 vel = curl + vec2(${(SEA.wind.dir[0] * 0.35).toFixed(3)}, ${(SEA.wind.dir[1] * 0.35).toFixed(3)})
           + out2 * (0.9 * exp(-max(d, 0.0) / 5.0) + jet * 9.0) - grad * 1.2;
  vec4 back = texture(tS, vUv - vel * uDt / uTank.z);
  float foam = back.z * exp(-uDt / 6.5) - uDt * 0.014;
  float near = exp(-max(d, 0.0) / 0.9);
  float patchy = smoothstep(0.30, 0.62, vn(loc * 0.55 + uT * 0.4));
  foam += uDt * near * (0.12 + 3.4 * smoothstep(0.5, 2.0, up) + 0.9 * smoothstep(0.5, 2.0, -up)) * (0.15 + patchy);
  foam += uDt * 4.0 * smoothstep(0.34, 0.62, length(grad)) * patchy;
  foam += uDt * jet * 2.4 * smoothstep(0.35, 0.7, vn(loc * 0.5 - uT * 1.5 * out2));
  o = vec4(d < 0.0 ? 0.0 : h, d < 0.0 ? 0.0 : v, clamp(foam, 0.0, 1.3) * (1.0 - rim), sea);
}`;

export function createHullWash(renderer, waves, shared) {
  // Many phone chips cannot smooth full-precision floats when sampling; they
  // draw them black. Half precision always smooths.
  const type = renderer.extensions.has('OES_texture_float_linear') ? THREE.FloatType : THREE.HalfFloatType;
  const make = () => new THREE.WebGLRenderTarget(CELLS, CELLS, {
    type, format: THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter,
  });
  const rt = [make(), make()];
  let on = 0;
  let clock = null; // time the tank has been solved up to
  const u = {
    ...waves.uniforms, ...shared, tS: { value: null }, uDt: { value: TICK }, uT: { value: 0 }, uStart: { value: 0 }, uJet: { value: new THREE.Vector4() },
    uTank: { value: new THREE.Vector4(BARGE.x, BARGE.z, TANK, 0) },
  };
  const quad = new FullScreenQuad(new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: 'out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: STEP, uniforms: u, depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
  }));
  const uniforms = {
    tTank: { value: rt[0].texture },
    uTank: { value: new THREE.Vector4(BARGE.x, BARGE.z, TANK, 0) }, // w: seconds since the last solved step
  };

  function step(t, dt, start = 0) {
    u.tS.value = rt[on].texture;
    u.uDt.value = dt;
    u.uT.value = t;
    u.uStart.value = start;
    on = 1 - on;
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(rt[on]);
    quad.render(renderer);
    renderer.setRenderTarget(prev);
    uniforms.tTank.value = rt[on].texture;
  }

  /** Bring the tank to time t. setPose(t) places the hull; jetAt(t) is [strength, reach]. */
  function advance(t, setPose, jetAt) {
    const to = Math.floor(t / TICK + 1e-6);
    if (clock === null || to < clock || to - clock > 12) {
      // jumped: replay the last few seconds from a plain start
      const from = to * TICK - 4.8;
      for (let i = 0; i <= 96; i++) {
        const at = from + i * WARM;
        if (i % 3 === 0) waves.run(at, [0, 1], i === 0);
        setPose(at);
        u.uJet.value.set(...jetAt(at), 0, 0);
        step(at, WARM, i ? 0 : 1);
      }
      clock = to;
    }
    const steps = to - clock;
    for (let i = 1; i <= steps; i++) {
      const at = (clock + i) * TICK;
      waves.run(at, [0, 1]);
      setPose(at);
      u.uJet.value.set(...jetAt(at), 0, 0);
      step(at, TICK);
    }
    clock = to;
    uniforms.uTank.value.w = t - to * TICK;
    setPose(t);
  }
  return { uniforms, advance };
}

export const TANK_GLSL = /* glsl */ `
uniform sampler2D tTank;
uniform vec4 uTank;
vec4 tankAt(vec2 x) {
  vec2 u = (x - uTank.xy) / uTank.z + 0.5;
  if (any(lessThan(u, vec2(0.0))) || any(greaterThan(u, vec2(1.0)))) return vec4(0.0);
  vec4 s = textureLod(tTank, u, 0.0);
  s.x += s.y * uTank.w;
  return s;
}
`;
