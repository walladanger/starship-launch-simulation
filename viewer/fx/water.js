/* Sound-suppression water: thrown off the top deck as two big fans and a ring
 * of spray round the rocket, falling back under gravity, then torn sideways and
 * boiled off when the engines light. Single drops are drawn here; the fine
 * spray between them is marched with the fog (sprayDensity in mist.js), and
 * both follow the same arcs, scaled from footage of a Pad 2 test (April 2026).
 * It runs again for the booster's catch.
 * Every droplet is a closed-form function of t, like the rest of the effects. */
import * as THREE from 'three';
import { T_DELUGE, T_IGNITION, T_CATCH_BURN, WALL_DIR } from './launchState.js';

const G = 9.81;
const PERIOD = 5.6; // s between two launches of the same droplet
const T_BLAST = T_IGNITION + 0.7; // exhaust reaches the plate
const T_CLEAR = 7; // vehicle gone, jets stand up again
const T_OFF = 22; // 422,000 gallons (FAA) at the reported 650,000 a minute last 39 s; this pad starts later
const NOZZLES = 54;
const FLOOR = 0.3;
const DECK = 21.5; // top deck of the launch mount (olm.js)

const hash = (n) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const clamp01 = (x) => Math.min(Math.max(x, 0), 1);
const ss = (a, b, x) => { const u = clamp01((x - a) / (b - a)); return u * u * (3 - 2 * u); };
/** The catch replays the launch's water: this is the launch time that looks
 *  like show time t. The flame reaches the pad at the same point of both. */
const asLaunch = (t) => (t > 100 ? t - T_CATCH_BURN + T_BLAST : t);

/** The fine spray at t: pressure (it builds in 3 s) and thickness, 0..1. After
 *  the engines light it is part of the steam cloud. */
export function sprayAt(t, how = NORMAL) {
  const x = asLaunch(t);
  if (x <= how.start || x >= Math.min(how.stop, T_CLEAR)) return { press: 0, thick: 0 };
  return { press: ss(-0.4, 3, x - how.start), thick: ss(0, 0.8, x - how.start) * (1 - ss(T_BLAST - 0.2, T_BLAST + 1.1, x)) };
}

const NORMAL = { start: T_DELUGE, stop: T_OFF, height: 1, size: 1, reach: 1 };
/** Droplet i at time t into o = [x, y, z, vx, vy, vz, size, kind], or size 0.
 *  how: when the water runs, and scales for jet height, drops and outward throw. */
export function dropletAt(i, t, o, how = NORMAL) {
  o[6] = 0;
  t = asLaunch(t);
  const off = how.start + hash(i) * PERIOD;
  const n = Math.floor((t - off) / PERIOD);
  if (n < 0) return o;
  const born = off + n * PERIOD;
  if (born > how.stop) return o;
  const s = i * 7.13 + n * 91.7;
  const h1 = hash(s + 1);
  const h2 = hash(s + 2);
  const h3 = hash(s + 3);
  const h4 = hash(s + 4);
  const a = t - born;
  const noz = Math.floor(h1 * NOZZLES);
  const ring = noz % 3; // 0: round the rocket, 1: the long fan, 2: the short one
  const th = ring ? WALL_DIR + (ring === 2 ? Math.PI : 0) + (h2 + hash(s + 5) - 1) * 0.42 : (noz / NOZZLES) * Math.PI * 2 + (h2 - 0.5) * 0.06;
  const r0 = 8 + h2 * 2;
  const c = Math.cos(th);
  const q = Math.sin(th);
  const rope = h4 < 0.28; // thick ribbons of water between the loose drops
  const size = (rope ? 0.4 + 0.8 * h3 : 0.05 + 0.13 * h3) * how.size;

  if (born > T_BLAST && born < T_CLEAR) {
    // swept flat across the pad by the exhaust, gone to steam within seconds
    const life = 0.7 + 1.3 * h2;
    if (a > life) return o;
    const v = (55 + 70 * h3) * how.reach;
    const k = 0.9;
    const e = Math.exp(-k * a);
    const d = (v * (1 - e)) / k;
    const up = 5 + 17 * h2 * h4;
    const y = DECK + up * a - 0.5 * G * a * a;
    if (y < FLOOR) return o;
    const r = r0 + d;
    o[0] = r * c; o[1] = y; o[2] = r * q;
    o[3] = v * e * c; o[4] = up - G * a; o[5] = v * e * q;
    o[6] = size * (1 - a / life); o[7] = rope ? 1 : 0;
    return o;
  }

  // pressure builds over three seconds, so the jets climb
  const press = Math.max(ss(-0.4, 3, born - how.start), 0.02);
  const push = Math.sqrt(press) * (0.72 + 0.28 * h3);
  const vy = [21, 20.6, 13.7][ring] * push * Math.sqrt(how.height);
  const vr = [5.6, 21, 15.5][ring] * push * (ring ? how.reach : 1);
  let r = r0 + vr * a;
  let y = DECK + vy * a - 0.5 * G * a * a;
  let wr = vr;
  let sz = size;
  const hit = t - Math.max(T_BLAST, born);
  if (born <= T_BLAST && hit > 0) {
    // already airborne when the engines light: thrown outward and boiled off
    if (hit > 1.4) return o;
    const v = (48 + 60 * h2) * how.reach;
    r += (v * (1 - Math.exp(-1.1 * hit))) / 1.1;
    wr += v * Math.exp(-1.1 * hit);
    sz *= 1 - hit / 1.4;
  }
  if (y < FLOOR) return o;
  o[0] = r * c; o[1] = y; o[2] = r * q;
  o[3] = wr * c; o[4] = vy - G * a; o[5] = wr * q;
  o[6] = sz; o[7] = rope ? 1 : 0;
  return o;
}

export const WATER_COUNT = 14000;
const MOST = WATER_COUNT * 2; // the effects menu goes up to twice as much

/** Live droplets at t, as rows of [x,y,z,vx,vy,vz,size,kind] (Blender bake). */
export function waterRows(t, count = WATER_COUNT) {
  const o = new Array(8).fill(0);
  const rows = [];
  for (let i = 0; i < count; i++) {
    dropletAt(i, t, o);
    if (o[6] > 0.01) rows.push(o.map((v) => Math.round(v * 1000) / 1000));
  }
  return rows;
}

const VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aPos; // xyz, size
attribute vec4 aVel; // xyz, kind
varying vec2 vQ;
varying vec3 vK; // kind, seed, height
void main() {
  vec3 v = aVel.xyz;
  vec4 mv = viewMatrix * vec4(aPos.xyz, 1.0);
  vec3 vv = mat3(viewMatrix) * v;
  float sp = length(vv.xy) + 1e-3;
  vec2 along = vv.xy / sp;
  vec2 side = vec2(-along.y, along.x);
  float rope = aVel.w;
  float w = max(aPos.w, step(1e-3, aPos.w) * -mv.z * 0.0005); // never thinner than about a pixel
  float l = w * 0.8 + length(v) * mix(0.028, 0.11, rope);
  mv.xy += side * position.x * w + along * position.y * l;
  vQ = position.xy;
  vK = vec3(rope, fract(aPos.w * 53.7), aPos.y);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`;

const FRAG = /* glsl */ `
precision highp sampler3D;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler3D uNoise;
uniform vec3 uSunCol, uSkyCol, uGlowCol;
uniform float uTime, uHot;
varying vec2 vQ;
varying vec3 vK;
void main() {
  #include <logdepthbuf_fragment>
  float d = length(vQ);
  if (d > 1.0) discard;
  float n = texture(uNoise, vec3(vQ * vec2(0.22, 0.10) + vK.y * 7.0, vK.y + uTime * 0.35)).g;
  float body = 1.0 - d * d;
  // ribbons break into strings and holes; single drops stay round and bright
  float torn = smoothstep(0.36, 0.62, n + body * 0.30);
  float a = mix(smoothstep(0.0, 0.5, body) * 0.80, body * torn * 0.46, vK.x);
  // a lens of water: dark teal through the middle, hard glint on one edge
  float rim = smoothstep(0.35, 0.95, abs(vQ.x));
  float glint = smoothstep(0.62, 0.80, n + 0.25 * vQ.x);
  vec3 deep = vec3(0.10, 0.20, 0.25), pale = vec3(0.70, 0.85, 0.92);
  vec3 c = mix(deep, pale, 0.18 + 0.62 * rim) * (uSkyCol * 0.9 + uSunCol * 0.30);
  c += uSunCol * glint * vec3(0.88, 0.96, 1.0) * 0.85;
  c += uGlowCol * uHot * (0.25 + rim);
  if (a < 0.02) discard;
  gl_FragColor = vec4(c, a);
}`;

export function buildWater(field) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const pos = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const vel = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aPos', pos);
  geo.setAttribute('aVel', vel);
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: {
      uNoise: field.uNoise, uSunCol: field.uSunCol, uSkyCol: field.uSkyCol, uGlowCol: field.uGlow,
      uTime: field.uTime, uHot: { value: 0 },
    },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'DelugeWater';
  mesh.frustumCulled = false;
  mesh.visible = false;
  const o = new Array(8).fill(0);

  /** how: as for dropletAt, plus on and amount (1 = normal). */
  function update(t, heat, how = { ...NORMAL, on: true, amount: 1 }) {
    const x = asLaunch(t);
    mesh.visible = how.on && (t < 100 || how.atCatch !== false) && x > how.start && x < how.stop + PERIOD * Math.max(Math.sqrt(how.height), 1);
    if (!mesh.visible) return;
    let n = 0;
    const count = Math.min(Math.round(WATER_COUNT * how.amount), MOST);
    for (let i = 0; i < count; i++) {
      dropletAt(i, t, o, how);
      if (o[6] <= 0.01) continue;
      pos.array.set([o[0], o[1], o[2], o[6]], n * 4);
      vel.array.set([o[3], o[4], o[5], o[7]], n * 4);
      n++;
    }
    geo.instanceCount = n;
    pos.needsUpdate = true;
    vel.needsUpdate = true;
    mat.uniforms.uHot.value = heat;
  }
  return { mesh, update };
}
