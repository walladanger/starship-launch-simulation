/* Rocks, slabs and gravel thrown out of the pad with their dust, and ice shed
 * from the cold tanks.  Where the rocks go is worked out in debrisPhysics.js; the
 * ice and the dust follow closed formulas.  All of it depends on t alone, so
 * scrubbing works. */
import * as THREE from 'three';
import { mulberry32 } from '../materials.js';
import { KINDS, PUFF, T_LAST, pieceAt, throwDebris } from './debrisPhysics.js';

const G = 9.81;
const MOST = 4; // the effects menu goes up to this many times the normal amount
const PUFFS = 40000;
const ICE = { on: true, ice: 1, iceSize: 1 };
const RUBBLE = { on: true, range: 1, size: 1, amount: 1, small: 1, dust: 1 };

/** Breaks the smooth surface of a shape into facets; points that were one stay
 *  one. flat: how rough top and bottom are against the sides. */
function broken(geo, rough, flatness = 1) {
  const p = geo.attributes.position;
  const at = (x, y, z, k) => { const v = Math.sin(x * 12.99 + y * 78.23 + z * 37.72 + k * 9.1) * 43758.5; return v - Math.floor(v) - 0.5; };
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => Math.round(v * 1e3) / 1e3);
    p.setXYZ(i, x + rough * at(x, y, z, 1), y + rough * flatness * at(x, y, z, 2), z + rough * at(x, y, z, 3));
  }
  const flat = geo.index ? geo.toNonIndexed() : geo;
  flat.deleteAttribute('uv');
  flat.computeVertexNormals();
  return flat;
}

/* Close up: pebbles in the cement, pits and stains, worked out from the place on
 * the piece, so nothing stretches on long slabs. */
const ROCK_GLSL = /* glsl */ `
varying vec3 vRock;
float rockHash(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float rockNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(rockHash(i), rockHash(i + vec3(1, 0, 0)), f.x), mix(rockHash(i + vec3(0, 1, 0)), rockHash(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(rockHash(i + vec3(0, 0, 1)), rockHash(i + vec3(1, 0, 1)), f.x), mix(rockHash(i + vec3(0, 1, 1)), rockHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float rockAt(vec3 p) { return 0.55 * rockNoise(p * 2.6) + 0.28 * rockNoise(p * 8.0) + 0.17 * rockNoise(p * 24.0); }
`;
function concreteMaterial() {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRock;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vRock = position;
        #ifdef USE_INSTANCING
          vRock = position * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)) + float(gl_InstanceID % 97) * 3.7;
        #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${ROCK_GLSL}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float rockFar = 1.0 - smoothstep(30.0, 90.0, vViewPosition.z);
        float rockH = rockFar > 0.0 ? rockAt(vRock) : 0.5;
        diffuseColor.rgb *= mix(1.0, 0.45 + 1.1 * rockH, rockFar);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (rockFar > 0.0) {
          vec3 rdx = dFdx(-vViewPosition), rdy = dFdy(-vViewPosition);
          vec3 r1 = cross(rdy, normal), r2 = cross(normal, rdx);
          float det = dot(rdx, r1);
          vec3 grad = sign(det) * (dFdx(rockH) * r1 + dFdy(rockH) * r2);
          normal = normalize(abs(det) * normal - 0.10 * rockFar * grad);
        }`);
  };
  return mat;
}

const DUST_VERT = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aPos; // place and time it starts
attribute vec4 aVel; // speed, size
attribute float aKind; // 0 dust, 1 mud and water
uniform float uTime, uAmount;
varying vec2 vQ;
varying vec3 vK; // strength, seed, kind
void main() {
  float a = uTime - aPos.w, seed = fract(aPos.w * 37.7 + aPos.x * 0.37);
  float life = mix(2.6 + 3.4 * seed, 1.1 + 0.9 * seed, aKind);
  vK = vec3(0.0, seed, aKind);
  vQ = position.xy;
  if (a <= 0.0 || a >= life || seed > uAmount) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float slow = mix(2.4, 0.5, aKind);
  vec3 p = aPos.xyz + aVel.xyz * (1.0 - exp(-slow * a)) / slow;
  p.y -= aKind * 4.9 * a * a;
  p.xz += vec2(1.9, -1.1) * a * (1.0 - aKind); // the breeze
  float size = aVel.w * (1.0 + 2.6 * sqrt(a));
  float u = a / life;
  vK.x = min(a * 12.0, 1.0) * (1.0 - u) * (1.0 - u) * mix(0.42, 0.75, aKind);
  float turn = (seed - 0.5) * (6.0 + 1.5 * a);
  vec2 q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy * size;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  mv.xy += q;
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`;

const DUST_FRAG = /* glsl */ `
precision highp sampler3D;
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler3D uNoise;
uniform vec3 uSunCol, uSkyCol;
varying vec2 vQ;
varying vec3 vK;
void main() {
  #include <logdepthbuf_fragment>
  float d = dot(vQ, vQ);
  if (d > 1.0 || vK.x <= 0.0) discard;
  float n = texture(uNoise, vec3(vQ * 0.17 + vK.y * 5.0, vK.y)).g;
  float a = vK.x * smoothstep(0.30, 0.75, n + 0.45 * (1.0 - d) - 0.12) * (1.0 - d);
  if (a < 0.01) discard;
  vec3 c = mix(vec3(0.44, 0.37, 0.29), vec3(0.62, 0.62, 0.58), vK.z);
  gl_FragColor = vec4(c * (uSkyCol * 0.62 + uSunCol * (0.30 + 0.22 * vQ.y)), a);
}`;

function buildDust(field) {
  const geo = new THREE.InstancedBufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const pos = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4);
  const vel = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS * 4), 4);
  const kind = new THREE.InstancedBufferAttribute(new Float32Array(PUFFS), 1);
  geo.setAttribute('aPos', pos);
  geo.setAttribute('aVel', vel);
  geo.setAttribute('aKind', kind);
  geo.instanceCount = 0;
  const mat = new THREE.ShaderMaterial({
    vertexShader: DUST_VERT, fragmentShader: DUST_FRAG, transparent: true, depthWrite: false,
    uniforms: { uNoise: field.uNoise, uSunCol: field.uSunCol, uSkyCol: field.uSkyCol, uTime: field.uTime, uAmount: { value: 1 } },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'DebrisDust';
  mesh.frustumCulled = false;
  /** puffs: rows from debrisPhysics.js. */
  const fill = (puffs) => {
    const n = Math.min(puffs.length / PUFF, PUFFS);
    for (let i = 0; i < n; i++) {
      const o = i * PUFF;
      pos.setXYZW(i, puffs[o + 1], puffs[o + 2], puffs[o + 3], puffs[o]);
      vel.setXYZW(i, puffs[o + 4], puffs[o + 5], puffs[o + 6], puffs[o + 7]);
      kind.setX(i, puffs[o + 8]);
    }
    geo.instanceCount = n;
    pos.needsUpdate = vel.needsUpdate = kind.needsUpdate = true;
  };
  return { mesh, mat, fill };
}

/** field: the smoke's light and noise; live: work the rocks out a little each
 *  frame instead of all at once; rocks: false leaves them and their dust out. */
export function buildDebris(rng, { field, live = false, rocks = true, ice = 520 } = {}) {
  const g = new THREE.Group();
  g.name = 'LaunchDebris';
  const mk = (name, geo, mat, n) => {
    const m = new THREE.InstancedMesh(geo, mat, n);
    m.name = name;
    m.frustumCulled = false; // instances fly far from the base geometry (HANDOFF trap 3)
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    g.add(m);
    return m;
  };
  const flake = mk('DebrisIce', new THREE.TetrahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0xf4f9ff, roughness: 0.35 }), ice * MOST);

  const chip = (rng) => {
    const a = rng() * Math.PI * 2;
    return {
      t0: -3 + 15 * rng(), a, y: 8 + rng() * 98, vr: 0.4 + rng() * 2.6,
      s: 0.07 + 0.24 * rng() * rng(), w: 2 + rng() * 9, ax: rng() * 6,
    };
  };
  const spare = mulberry32(977); // the extra pieces draw from their own numbers, so the normal ones never change
  const I = [...Array.from({ length: ice }, () => chip(rng)), ...Array.from({ length: ice * (MOST - 1) }, () => chip(spare))];
  const M = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const ax = new THREE.Vector3();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();

  // ---------------------------------------------------------------- rocks
  const parts = {};
  let dust = null;
  if (rocks) {
    const concrete = concreteMaterial();
    const shapes = {
      gravel: new THREE.IcosahedronGeometry(1, 0),
      rock: broken(new THREE.IcosahedronGeometry(1, 1), 0.36),
      slab: broken(new THREE.BoxGeometry(1.8, 1.8, 1.8, 6, 2, 4), 0.26, 0.5),
    };
    const tint = mulberry32(5153);
    const c = new THREE.Color();
    for (const kind of Object.keys(KINDS)) {
      const mesh = mk(`Debris_${kind}`, shapes[kind], concrete, KINDS[kind].n * MOST);
      for (let i = 0; i < KINDS[kind].n * MOST; i++) {
        // concrete, grey to sandy, some of it scorched
        const v = (tint() < 0.45 ? 0.04 : 0.13) + 0.15 * tint();
        mesh.setColorAt(i, c.setRGB(v, v * (0.93 + 0.04 * tint()), v * (0.80 + 0.12 * tint())));
      }
      mesh.castShadow = mesh.receiveShadow = kind !== 'gravel';
      parts[kind] = { mesh, set: null, hint: new Uint32Array(KINDS[kind].n * MOST) };
    }
    dust = buildDust(field);
    g.add(dust.mesh);
  }

  let world = null;
  let job = null; // being worked out
  let made = null; // what the pieces on screen were worked out for
  let drawn = '';
  /** What the rocks fly over and into: { ground(x, z), boxes, climb(t) }; atOnce: don't spread the work. */
  const land = (w) => { world = w; };
  function work(how, late) {
    const amount = Math.max(Math.ceil(how.amount), 1);
    const small = Math.max(Math.ceil(how.small), 1);
    const want = `${how.range} ${amount} ${small}`;
    if (!(made && made.want === want) && !(job && job.want === want)) job = { want, amount, small, ...throwDebris({ ...world, force: how.range, amount, small }) };
    if (!job || !job.step(live && !world.atOnce ? (late ? 12 : 4) : undefined)) return;
    made = job;
    job = null;
    for (const kind of Object.keys(parts)) {
      parts[kind].set = made.sets[kind];
      parts[kind].hint.fill(0);
    }
    dust.fill(made.puffs);
    drawn = '';
  }

  const o = new Float64Array(7);
  function rocksAt(t, how) {
    if (world) work(how, !made);
    if (!made) return;
    dust.mesh.visible = how.dust > 0 && how.amount > 0 && t < T_LAST + 6;
    dust.mat.uniforms.uAmount.value = Math.min(how.dust, 1) * Math.min(how.amount, 1);
    const now = `${Math.min(t, T_LAST)} ${how.amount} ${how.small} ${how.size}`;
    if (now === drawn) return; // everything lies still
    drawn = now;
    for (const [kind, { mesh, set, hint }] of Object.entries(parts)) {
      mesh.count = Math.round(kind === 'gravel' ? (set.count * how.small) / made.small : (set.count * how.amount) / made.amount);
      for (let i = 0; i < mesh.count; i++) {
        const h = set.half[i];
        if (!pieceAt(set, i, t, o, hint)) s.setScalar(0);
        else s.set(h[0], h[1], h[2]).multiplyScalar(how.size);
        mesh.setMatrixAt(i, M.compose(p.set(o[0], o[1], o[2]), q.set(o[3], o[4], o[5], o[6]), s));
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** altAt(t): engine-plane height, so ice leaves the tanks where they were. */
  function update(t, altAt, how = ICE, rubble = RUBBLE) {
    const thrown = rocks && rubble.on;
    if (thrown && t <= -3.2 && world) work(rubble); // ahead of time
    g.visible = t > -3.2 && (how.on || thrown);
    if (!g.visible) return;
    if (thrown) rocksAt(t, rubble); // they stay where they fell
    for (const { mesh } of Object.values(parts)) mesh.visible = thrown;
    if (dust && !thrown) dust.mesh.visible = false;
    flake.count = how.on && t < 24 ? Math.round(ice * how.ice) : 0;
    if (!flake.count) return;
    for (let i = 0; i < flake.count; i++) {
      const c = I[i];
      const a = t - c.t0;
      const vt = 26; // flakes reach a terminal speed
      const fall = vt * (a - (vt / G) * (1 - Math.exp((-a * G) / vt)));
      const y = altAt(c.t0) + c.y - fall;
      const live = a > 0 && y > 1;
      const r = 4.7 + c.vr * a;
      q.setFromAxisAngle(ax.set(Math.sin(c.ax), Math.cos(c.ax * 1.7), Math.cos(c.ax)).normalize(), a * c.w);
      flake.setMatrixAt(i, M.compose(p.set(r * Math.cos(c.a), y, r * Math.sin(c.a)), q, s.setScalar(live ? c.s * how.iceSize : 0)));
    }
    flake.instanceMatrix.needsUpdate = true;
  }
  g.visible = false;
  return { group: g, update, land };
}
