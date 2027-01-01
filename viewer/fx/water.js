/* Sound-suppression water: out of both ends of the flame trench as two big fans
 * and a rush of white water up the ramps, then off the top deck as a crown round
 * the rocket and curtains over the edges. It falls back under gravity, and is torn
 * outward and boiled off when the engines light. Single drops are drawn here; the fine
 * spray between them is marched with the fog (sprayDensity in mist.js), and
 * both follow the same arcs, scaled from footage of a Pad 2 test (April 2026).
 * It runs again for the booster's catch.
 * Every droplet is a closed-form function of t, like the rest of the effects. */
import * as THREE from 'three';
import { T_DELUGE, T_IGNITION, T_CATCH_BURN } from './launchState.js';
import { JET } from './mist.js';
import { TRENCH, fromTrench, trenchFloor } from '../trench.js';

const G = 9.81;
const PERIOD = 5.6; // s between two launches of the same droplet
const T_BLAST = T_IGNITION + 0.7; // exhaust reaches the plate
const T_CLEAR = 7; // vehicle gone, jets stand up again
const T_OFF = 22; // 422,000 gallons (FAA) at the reported 650,000 a minute last 39 s; this pad starts later
const DECK_LATE = 2.1; // s until the pipes up to the deck have filled
const L = TRENCH.half;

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
  const h5 = hash(s + 5);
  const a = t - born;
  const rope = h4 < 0.28; // thick ribbons of water between the loose drops
  const size = (rope ? 0.4 + 0.8 * h3 : 0.05 + 0.13 * h3) * how.size;
  // out of the trench: the tall fan (two in three towards the flats), or the
  // white water on the ramps. On the deck: the crown round the rocket, or over the edge
  const kind = h1 < 0.56 ? 'fan' : h1 < 0.72 ? 'ramp' : h1 < 0.90 ? 'crown' : 'edge';
  const flats = hash(s + 6) < 0.6;
  const e = flats ? 1 : -1;
  const fire = born > T_BLAST && born < T_CLEAR;
  const wet = kind === 'fan' || kind === 'ramp' ? born : born - DECK_LATE;
  if (wet < how.start) return o;
  // pressure builds over three seconds, so the jets climb
  const press = fire ? 1 : Math.max(ss(-0.4, 3, wet - how.start), 0.02);
  const push = Math.sqrt(press) * (0.70 + 0.30 * Math.sqrt(h3));

  // start and speed: s along the trench, q across it, y up
  let p, v;
  const side = (h2 + h5 - 1) * 0.94; // -1..1 across the trench
  if (kind === 'fan') {
    const i0 = flats ? 0 : 1;
    p = [e * (JET.s + 2 * h4), JET.y, side * 6.6];
    v = [e * JET.vs[i0] * push * how.reach, JET.vy[i0] * push * Math.sqrt(how.height), side * 4.6 * push];
  } else if (kind === 'ramp') {
    // leaves the lip after running up the ramp, which the spray shows
    p = [e * (L - 2 + 2 * h4), trenchFloor(e * L) + 0.4 + 1.6 * h5, side * TRENCH.width];
    v = [e * (4 + 7 * h3) * push * how.reach, (5 + 5 * h2) * push, side * 5];
  } else if (kind === 'crown') {
    const th = hash(s + 7) * Math.PI * 2;
    p = [5.7 * Math.cos(th), JET.deck, 5.7 * Math.sin(th)];
    const out = (3.2 + 4.0 * h2) * push;
    v = [out * Math.cos(th), (13 + 8.5 * h3) * push * Math.sqrt(how.height), out * Math.sin(th)];
  } else {
    const k = hash(s + 7) * 47; // round the edge of the table: 21 by 26 m
    const long = k < 21;
    const flip = h5 < 0.5 ? 1 : -1;
    p = long ? [k - 10.5, JET.deck, flip * 13.2] : [flip * 10.7, JET.deck, k - 34];
    const out = 1.2 + 1.8 * h3;
    v = long ? [0, 0.4, flip * out] : [flip * out, 0.4, 0];
  }

  let life = PERIOD;
  let grow = 1;
  let blow = 0; // extra outward metres from the exhaust, and their speed
  let blowV = 0;
  if (fire) {
    // carried off by the exhaust, gone to steam within seconds
    life = 0.7 + 1.3 * h2;
    if (kind === 'crown' && h5 < 0.5) return o;
    const w = (45 + 65 * h3) * how.reach;
    blow = (w * (1 - Math.exp(-0.9 * a))) / 0.9;
    blowV = w * Math.exp(-0.9 * a);
    grow = 1 - a / life;
  } else if (born <= T_BLAST && t > T_BLAST) {
    // already airborne when the engines light: thrown outward and boiled off
    const hit = t - T_BLAST;
    if (hit > 1.4) return o;
    const w = (48 + 60 * h2) * how.reach;
    blow = (w * (1 - Math.exp(-1.1 * hit))) / 1.1;
    blowV = w * Math.exp(-1.1 * hit);
    grow = 1 - hit / 1.4;
  }
  if (a > life) return o;
  let S = p[0] + v[0] * a;
  let Q = p[2] + v[2] * a;
  // the fans stay between the walls until they are over the top
  if (kind === 'fan') Q = p[2] * 0.95 + v[2] * Math.max(a - 0.6, 0);
  const y = p[1] + v[1] * a - 0.5 * G * a * a;
  const far = Math.max(Math.hypot(S, Q), 0.1);
  const [cs, cq] = kind === 'fan' || kind === 'ramp' ? [e, 0.12 * side] : [S / far, Q / far];
  S += cs * blow;
  Q += cq * blow;
  const inside = Math.abs(S) < L && Math.abs(Q) < TRENCH.width;
  if (y < (inside ? trenchFloor(S) : S > 26 ? -1.1 : 0.3)) return o;
  const [x, z] = fromTrench(S, Q);
  const [vx, vz] = fromTrench(v[0] + cs * blowV, v[2] + cq * blowV);
  o[0] = x; o[1] = y; o[2] = z;
  o[3] = vx; o[4] = v[1] - G * a; o[5] = vz;
  o[6] = size * grow; o[7] = rope ? 1 : 0;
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
