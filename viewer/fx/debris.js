/* Thrown grit and concrete, water spray, and ice shed from the cold tanks.
 * Every piece follows a closed-form path from t, so scrubbing works. */
import * as THREE from 'three';
import { mulberry32 } from '../materials.js';

const G = 9.81;
const MOST = 4; // the effects menu goes up to this many times the normal amount

export function buildDebris(rng, { chunks = 420, ice = 520 } = {}) {
  const g = new THREE.Group();
  g.name = 'LaunchDebris';
  const mk = (geo, color, n, rough) => {
    const m = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color, roughness: rough }), n);
    m.frustumCulled = false; // instances fly far from the base geometry (HANDOFF trap 3)
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    g.add(m);
    return m;
  };
  const rock = mk(new THREE.DodecahedronGeometry(1, 0), 0x6a6259, chunks * MOST, 0.95);
  const flake = mk(new THREE.TetrahedronGeometry(1, 0), 0xf4f9ff, ice * MOST, 0.35);

  const stone = (rng) => {
    const a = rng() * Math.PI * 2;
    const v = 34 + 74 * rng() * rng();
    const el = 0.12 + 0.75 * rng() * rng();
    return {
      t0: -2.2 + 5.5 * rng() * rng(), a, vr: v * Math.cos(el), vy: v * Math.sin(el),
      r0: 9 + 8 * rng(), s: 0.10 + 0.55 * Math.pow(rng(), 4), w: 3 + rng() * 14, ax: rng() * 6, k: 0.10 + 0.16 * rng(),
    };
  };
  const chip = (rng) => {
    const a = rng() * Math.PI * 2;
    return {
      t0: -3 + 15 * rng(), a, y: 8 + rng() * 98, vr: 0.4 + rng() * 2.6,
      s: 0.07 + 0.24 * rng() * rng(), w: 2 + rng() * 9, ax: rng() * 6,
    };
  };
  const spare = mulberry32(977); // the extra pieces draw from their own numbers, so the normal ones never change
  const list = (n, make) => [...Array.from({ length: n }, () => make(rng)), ...Array.from({ length: n * (MOST - 1) }, () => make(spare))];
  const R = list(chunks, stone);
  const I = list(ice, chip);
  const M = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const ax = new THREE.Vector3();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const put = (mesh, i, x, y, z, size, spin, axis) => {
    q.setFromAxisAngle(ax.set(Math.sin(axis), Math.cos(axis * 1.7), Math.cos(axis)).normalize(), spin);
    mesh.setMatrixAt(i, M.compose(p.set(x, y, z), q, s.setScalar(size)));
  };

  /** altAt(t): engine-plane height, so ice leaves the tanks where they were. */
  function update(t, altAt, how = { on: true, grit: 1, gritSize: 1, throw: 1, ice: 1, iceSize: 1 }) {
    g.visible = how.on && t > -3.2 && t < 24;
    if (!g.visible) return;
    rock.count = Math.round(chunks * how.grit);
    flake.count = Math.round(ice * how.ice);
    for (let i = 0; i < rock.count; i++) {
      const c = R[i];
      const a = t - c.t0;
      const d = (how.throw * (1 - Math.exp(-c.k * Math.max(a, 0)))) / c.k; // air drag
      const y = 0.4 + c.vy * d - 0.5 * G * a * a * 0.8;
      const live = a > 0 && y > 0.05;
      put(rock, i, (c.r0 + c.vr * d) * Math.cos(c.a), y, (c.r0 + c.vr * d) * Math.sin(c.a), live ? c.s * how.gritSize : 0, a * c.w, c.ax);
    }
    for (let i = 0; i < flake.count; i++) {
      const c = I[i];
      const a = t - c.t0;
      const vt = 26; // flakes reach a terminal speed
      const fall = vt * (a - (vt / G) * (1 - Math.exp((-a * G) / vt)));
      const y = altAt(c.t0) + c.y - fall;
      const live = a > 0 && y > 1;
      const r = 4.7 + c.vr * a;
      put(flake, i, r * Math.cos(c.a), y, r * Math.sin(c.a), live ? c.s * how.iceSize : 0, a * c.w, c.ax);
    }
    rock.instanceMatrix.needsUpdate = true;
    flake.instanceMatrix.needsUpdate = true;
  }
  g.visible = false;
  return { group: g, update };
}
