/* Things round the pad that the exhaust moves: floodlight masts, fences and
 * loose gear.  padworks.js and yard/ say where they stand; here they are drawn,
 * bent, leaned and tumbled as fx/blastPhysics.js works it out.  Before a launch,
 * and in exports, they stand as built.
 *
 *   stand(part, { masts, fences, loose })  called while the site is built
 *   buildStanding()                        one group with all of it
 *   standing.land(world)                   ground, boxes and climb, as for the rocks
 *   standing.update(t, how, live)          once per picture
 */
import * as THREE from 'three';
import { Kit } from './kit.js';
import { barrel, cone, toilet, spool, drum, bin, pallet, stopSign } from './yard/machines.js';
import { ROW, pieceAt } from './fx/debrisPhysics.js';
import { LOOSE, MAST, blastSite, momentAt, T0, T1 } from './fx/blastPhysics.js';

const parts = new Map();
/** masts: { kit(k), at: [[x, y, z, yaw]] }; fences: FenceKit; loose: [{ kind, x, y, z, yaw, fixed }].
 *  fixed: stays when the site is cleared. */
export const stand = (part, what) => parts.set(part, what);

/* --------------------------------------------------------------- fences */
/** Collects fence panels and remembers which post each corner hangs from. */
export class FenceKit {
  constructor(name) {
    this.kit = new Kit(name);
    this.runs = [];
    this.posts = 0;
  }

  /** P: ground points of the posts; fn(j, kit) draws bay j in world coordinates. */
  run(kind, h, P, fn) {
    const k = this.kit, base = this.posts;
    const side = (i) => {
      const a = P[Math.max(i - 1, 0)], b = P[Math.min(i + 1, P.length - 1)];
      const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
      return [-(b[2] - a[2]) / l, (b[0] - a[0]) / l];
    };
    this.runs.push({ kind, h, posts: P.map((p, i) => [...p, ...side(i)]) });
    this.posts += P.length;
    for (let j = 0; j + 1 < P.length; j++) {
      const before = new Map([...k.parts].map(([m, l]) => [m, l.length]));
      fn(j, k);
      const [a, b] = [P[j], P[j + 1]];
      const dx = b[0] - a[0], dz = b[2] - a[2], L2 = dx * dx + dz * dz, L = Math.sqrt(L2);
      for (const [mat, list] of k.parts) for (let n = before.get(mat) || 0; n < list.length; n++) {
        const g = list[n], p = g.attributes.position;
        const hang = new Float32Array(p.count * 3), face = new Float32Array(p.count * 2);
        for (let i = 0; i < p.count; i++) {
          const f = Math.min(Math.max(((p.getX(i) - a[0]) * dx + (p.getZ(i) - a[2]) * dz) / L2, 0), 1);
          const up = Math.max(p.getY(i) - (a[1] + (b[1] - a[1]) * f), 0);
          hang[i * 3] = base + j + f;
          hang[i * 3 + 1] = up;
          hang[i * 3 + 2] = g.userData.cloth ? Math.sin(Math.PI * f) * Math.sin(Math.PI * Math.min(up / h, 1)) : 0;
          face[i * 2] = -dz / L; face[i * 2 + 1] = dx / L;
        }
        g.setAttribute('aHang', new THREE.BufferAttribute(hang, 3));
        g.setAttribute('aFace', new THREE.BufferAttribute(face, 2));
      }
    }
  }
}

const LEAN = /* glsl */ `
uniform sampler2D tLean;
attribute vec3 aHang; // post it hangs from, metres up, share of the belly
attribute vec2 aFace; // across the fence
vec3 leanOf() {
  int i = int(aHang.x);
  vec4 a = texelFetch(tLean, ivec2(i, 0), 0), b = texelFetch(tLean, ivec2(min(i + 1, textureSize(tLean, 0).x - 1), 0), 0);
  return vec3(mix(a.xy, b.xy, aHang.x - float(i)), a.z);
}`;
const LEAN_NORMAL = /* glsl */ `
  { vec3 l = leanOf(); float a = length(l.xy);
    if (a > 1e-4) { vec2 d = l.xy / a; float n = dot(objectNormal.xz, d), c = cos(a), s = sin(a);
      objectNormal.xz += d * (n * (c - 1.0) + objectNormal.y * s); objectNormal.y = objectNormal.y * c - n * s; } }`;
const LEAN_PLACE = /* glsl */ `
  { vec3 l = leanOf(); float a = length(l.xy);
    if (a > 1e-4) { transformed.xz += l.xy / a * sin(a) * aHang.y; transformed.y -= (1.0 - cos(a)) * aHang.y; }
    transformed.xz += aFace * l.z * aHang.z * cos(a); }`;

const BEND = /* glsl */ `
attribute vec4 aBend; // lean x, z and second shape x, z at the head, in the mast's own frame
float bend1(float s) { return s < 1.0 ? (3.0 - s) * s * s * 0.5 : 1.0 + 1.5 * (s - 1.0); }
float bend2(float s) { return s < 1.0 ? s * s * (3.9 * s * s - s - 1.75) * -0.87 : -1.0 - 4.35 * (s - 1.0); }`;
const BEND_PLACE = /* glsl */ `
  { float s = max(transformed.y / ${MAST.h.toFixed(1)}, 0.0), e = 0.01;
    vec2 tilt = (aBend.xy * (bend1(s + e) - bend1(s)) + aBend.zw * (bend2(s + e) - bend2(s))) / (e * ${MAST.h.toFixed(1)});
    transformed.y -= dot(tilt, transformed.xz);
    transformed.xz += aBend.xy * bend1(s) + aBend.zw * bend2(s); }`;

/** For files that leave the app: plain materials, no extra numbers on the corners. */
const plain = new WeakMap();
export function asBuilt(root) {
  root.traverse((o) => {
    if (!plain.has(o.material)) return;
    o.material = plain.get(o.material);
    for (const a of ['aHang', 'aFace', 'aBend']) o.geometry.deleteAttribute(a);
  });
}

/** A copy of a material whose corners move, and the same for its shadow. */
function moving(mat, head, place, uniforms = {}, normal = '') {
  const patch = (m) => {
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, uniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${head}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n${place}`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${normal}`);
    };
    m.customProgramCacheKey = () => head.slice(0, 40) + (normal ? 'n' : '');
    return m;
  };
  const copy = patch(mat.clone());
  plain.set(copy, mat);
  return [copy, patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }))];
}

/* ---------------------------------------------------------------- loose */
const MODELS = {
  cone: (k) => cone(k, 0, 0), barrel: (k) => barrel(k), drum: (k) => drum(k), toilet: (k) => toilet(k), bin: (k) => bin(k),
  pallet: (k) => pallet(k), sign: (k) => stopSign(k), spool: (k) => spool(k, LOOSE.spool.spool[0], LOOSE.spool.spool[1]),
};

/* ------------------------------------------------------------------ all */
let S = null; // what was built
export function buildStanding() {
  const root = new THREE.Group();
  root.name = 'LaunchSite_Standing';
  const solids = [];
  root.userData.solids = solids;
  const take = (g) => { solids.push(...g.userData.solids); return [...g.children]; };
  S = { root, masts: [], bends: [], runs: [], lean: null, posts: 0, loose: [], sets: [] };

  for (const { masts, fences, loose = [] } of parts.values()) {
    S.loose.push(...loose);
    if (masts) {
      const k = new Kit('Mast');
      masts.kit(k);
      const shapes = take(k.done()).map((m) => {
        const i = new THREE.InstancedMesh(m.geometry, null, masts.at.length);
        i.name = `LaunchSite_${m.name}`;
        const a = new THREE.InstancedBufferAttribute(new Float32Array(masts.at.length * 4), 4);
        a.setUsage(THREE.DynamicDrawUsage);
        m.geometry.setAttribute('aBend', a);
        S.bends.push(a);
        [i.material, i.customDepthMaterial] = moving(m.material, BEND, BEND_PLACE);
        i.castShadow = i.receiveShadow = true;
        root.add(i);
        return i;
      });
      const M4 = new THREE.Matrix4();
      const box = new THREE.Box3(new THREE.Vector3(-0.7, 0, -0.7), new THREE.Vector3(0.7, MAST.h, 0.7));
      masts.at.forEach(([x, y, z, yaw], n) => {
        M4.makeRotationY(yaw).setPosition(x, y, z);
        shapes.forEach((i) => i.setMatrixAt(n, M4));
        solids.push(box.clone().applyMatrix4(M4));
        S.masts.push([x, z, y, yaw]);
      });
      shapes.forEach((i) => { i.computeBoundingSphere(); i.boundingSphere.radius += 3; });
    }
    if (fences) {
      // the posts of several kits share one row of numbers
      const first = S.posts;
      for (const m of take(fences.kit.done())) {
        const h = m.geometry.attributes.aHang;
        if (first) for (let i = 0; i < h.count; i++) h.setX(i, h.getX(i) + first);
        m.castShadow = !m.material.transparent;
        m.userData.leans = true;
        m.geometry.computeBoundingSphere();
        m.geometry.boundingSphere.radius += 3;
        root.add(m);
      }
      S.runs.push(...fences.runs);
      S.posts += fences.posts;
    }
  }
  if (S.posts) {
    S.lean = new THREE.DataTexture(new Float32Array(S.posts * 4), S.posts, 1, THREE.RGBAFormat, THREE.FloatType);
    S.lean.needsUpdate = true;
    for (const m of root.children) if (m.userData.leans) {
      delete m.userData.leans;
      [m.material, m.customDepthMaterial] = moving(m.material, LEAN, LEAN_PLACE, { tLean: { value: S.lean } }, LEAN_NORMAL);
    }
    S.side = S.runs.flatMap((r) => r.posts.map((p) => [p[3], p[4]]));
  }

  const Q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), ONE = new THREE.Vector3(1, 1, 1);
  for (const kind of Object.keys(MODELS)) {
    const mine = S.loose.filter((o) => o.kind === kind);
    if (!mine.length) continue;
    const k = new Kit(`Loose_${kind}`);
    MODELS[kind](k);
    const meshes = k.done().children.map((m) => {
      const i = new THREE.InstancedMesh(m.geometry.translate(0, -LOOSE[kind].mid, 0), m.material, mine.length);
      i.name = m.name;
      i.castShadow = i.receiveShadow = true;
      i.frustumCulled = false; // they travel
      i.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      return i;
    });
    root.add(...meshes);
    mine.forEach((o) => { o.rest = new THREE.Matrix4().compose(new THREE.Vector3(o.x, o.y + LOOSE[kind].mid, o.z), Q.setFromAxisAngle(UP, o.yaw), ONE); });
    S.sets.push({ kind, mine, meshes, hint: new Uint32Array(mine.length) });
  }
  const order = S.sets.flatMap((s) => s.mine);
  order.forEach((o, i) => { o.index = i; });
  S.order = order;
  standing.drawn = '';
  place(null, 0, false);
  return root;
}

const Z = new THREE.Matrix4().makeScale(0, 0, 0), M = new THREE.Matrix4();
const P3 = new THREE.Vector3(), Q4 = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1);
const out = new Float64Array(7);

/** Puts everything where it is at time t (null: as built). */
function place(made, t, cleared) {
  const [i, f] = momentAt(t);
  // masts
  S.bends.forEach((a) => {
    S.masts.forEach((m, n) => {
      let b = [0, 0, 0, 0];
      if (made) { const r = (i * S.masts.length + n) * 4, q = r + S.masts.length * 4; b = b.map((_, c) => made.masts[r + c] * (1 - f) + made.masts[q + c] * f); }
      const c = Math.cos(m[3]), s = Math.sin(m[3]); // world to its own frame
      a.setXYZW(n, b[0] * c - b[1] * s, b[0] * s + b[1] * c, b[2] * c - b[3] * s, b[2] * s + b[3] * c);
    });
    a.needsUpdate = true;
  });
  // fences
  if (S.lean) {
    const d = S.lean.image.data;
    if (!made) d.fill(0);
    else for (let n = 0; n < S.posts; n++) {
      const r = (i * S.posts + n) * 2, q = r + S.posts * 2;
      const a = made.fences[r] * (1 - f) + made.fences[q] * f;
      d[n * 4] = a * S.side[n][0]; d[n * 4 + 1] = a * S.side[n][1];
      d[n * 4 + 2] = made.fences[r + 1] * (1 - f) + made.fences[q + 1] * f;
    }
    S.lean.needsUpdate = true;
  }
  // loose things
  for (const { mine, meshes } of S.sets) {
    mine.forEach((o, n) => {
      let m = o.rest;
      if (cleared && !o.fixed) m = Z;
      else if (made && pieceAt(made.set, o.index, t, out, made.hint)) m = M.compose(P3.set(out[0], out[1], out[2]), Q4.set(out[3], out[4], out[5], out[6]), ONE);
      meshes.forEach((x) => x.setMatrixAt(n, m));
    });
    meshes.forEach((x) => { x.instanceMatrix.needsUpdate = true; });
  }
}

const NORMAL = { on: true, force: 1 };
export const standing = {
  world: null, job: null, made: null, drawn: '',
  land(world) { this.world = world; },
  /** live: work it out a little each picture instead of all at once. */
  work(how, live, late) {
    const want = String(how.force);
    if (this.made?.want === want) return;
    if (this.job?.want !== want) this.job = { want, ...blastSite({ ...this.world, masts: S.masts, runs: S.runs, loose: S.order, force: how.force }) };
    if (!this.job.step(live && !this.world.atOnce ? (late ? 12 : 3) : undefined)) return;
    const { masts, fences, loose } = this.job;
    const start = [0];
    for (const r of loose) start.push(start[start.length - 1] + r.length / ROW);
    const rows = new Float32Array(start[start.length - 1] * ROW);
    loose.forEach((r, i) => rows.set(r, start[i] * ROW));
    this.made = { want, masts, fences, set: { start, rows, count: loose.length }, hint: new Uint32Array(loose.length) };
    this.job = null;
    this.drawn = '';
  },
  update(t, how = NORMAL, live = false, cleared = false) {
    if (!S) return;
    const on = how.on && this.world;
    if (on) this.work(how, live, t > T0);
    const made = on && t > T0 ? this.made : null;
    const now = made ? `${Math.min(t, T1)} ${made.want} ${cleared}` : `rest ${cleared}`;
    if (now === this.drawn) return;
    this.drawn = now;
    place(made, t, cleared);
  },
};
