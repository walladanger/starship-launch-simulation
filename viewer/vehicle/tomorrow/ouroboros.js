/* Ouroboros: seven rings of liquid metal standing in line with nothing between
 * them, round a bright thread. No legs: it stops just above the ground. */
import * as THREE from 'three';
import { bareShip } from '../hull.js';
import { metal, glow, shine, plasma, ring, windows, merge, mark, TAU } from './kit.js';

/* Height of the middle, radius of the hole's middle line, thickness, height. */
export const SEGMENTS = [[2.4, 2.3, 0.9, 1.9], [9.4, 4.0, 1.25, 2.3], [17.6, 4.7, 1.3, 2.6], [26.6, 4.5, 1.35, 2.9], [35.6, 3.8, 1.25, 2.8], [44.0, 2.8, 1.05, 2.5], [52.4, 1.5, 0.8, 4.3]];

function liquid(u) {
  const m = new THREE.MeshPhysicalMaterial({ name: 'Gallium', color: 0xe8edf4, roughness: 0.03, metalness: 1, envMapIntensity: 1.35, iridescence: 0.35, iridescenceIOR: 1.7, iridescenceThicknessRange: [150, 420] });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    // waves that run round each ring; the normal leans with their slope
    const wave = `
      float wv(vec3 p) { float a = atan(p.x, p.z), h = p.y;
        return uWave * (0.055 * sin(a * 3.0 + uT * 1.3 + h * 0.7) + 0.022 * sin(a * 7.0 - uT * 2.1 + h * 1.3) + 0.016 * sin(h * 2.6 + uT * 2.7 + a * 2.0)); }
      uniform float uT, uWave;`;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nuniform float uT, uWave;\n${wave.replace('uniform float uT, uWave;', '')}`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        { vec3 q = position; float e = 0.12, w0 = wv(q);
          vec3 tu = normalize(cross(objectNormal, abs(objectNormal.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0))), tv = cross(objectNormal, tu);
          objectNormal = normalize(objectNormal - tu * (wv(q + tu * e) - w0) / e - tv * (wv(q + tv * e) - w0) / e); }`)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed += normalize(normal) * wv(position);');
  };
  return m;
}

export function ouroboros(MAT, H) {
  const g = new THREE.Group();
  const u = { uT: { value: 0 }, uWave: { value: 1 } };
  const skinM = liquid(u);
  const dark = metal('OuroDark', 0x14161c, 0.3);
  const seamM = glow('OuroSeam');
  const scale = (H - 1.5) / 56.5; // the tip of the last ring ends at the full height
  const rings = SEGMENTS.map(([y, r, w, h], i) => {
    const q = new THREE.Group();
    q.name = `Ring${i + 1}`;
    g.add(q);
    // an egg-shaped cross-section, thinner at the top: a drop that closed on itself
    const pts = Array.from({ length: 49 }, (_, k) => {
      const a = (k / 48) * TAU;
      const taper = i === 6 ? 1 - 0.62 * Math.max(Math.sin(a), 0) : 1 - 0.16 * Math.sin(a);
      return new THREE.Vector2(Math.max(r - (i === 6 ? 0.9 * Math.max(Math.sin(a), 0) : 0) + w * Math.cos(a) * taper, 0.02), h * (i === 6 && a < Math.PI ? 1.15 : 1) * Math.sin(a));
    });
    q.add(mark(new THREE.Mesh(new THREE.LatheGeometry(pts, 128), skinM)));
    const line = merge([ring(0, r - w - 0.02, 0.07, 120, 6), ring(-h * 0.86, r, 0.06, 120, 6)], seamM, 'Seam');
    line.castShadow = false;
    q.add(line);
    return q;
  });
  // the seats: a dark glass seed that floats in the fifth ring
  const seed = mark(new THREE.Mesh(new THREE.SphereGeometry(1.6, 48, 32).scale(1, 2.1, 1), MAT.glass));
  g.add(seed);
  const lamp = glow('OuroWindows', 0xffe6c0);
  const row = merge(windows(() => 1.56, 0, { n: 12, w: 0.2, h: 0.5 }), lamp, 'Windows');
  seed.add(row);

  // ---- the thread, and what cannot be explained at its middle
  const wire = glow('OuroThread');
  const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.10, H - 4, 16).translate(0, H / 2, 0), wire);
  thread.name = 'Thread';
  const halo = plasma('OuroHalo', { power: 2.4, streak: 0.45, flow: 6, scale: 0.7 });
  const sheath = new THREE.Mesh(new THREE.LatheGeometry(Array.from({ length: 41 }, (_, k) => { const v = k / 40; return new THREE.Vector2(0.02 + 1.15 * Math.sin(Math.PI * v) ** 0.6, 1 + (H - 2) * v); }), 40), halo);
  sheath.renderOrder = 2;
  const stone = glow('Chronite');
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), stone);
  const shell = mark(new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 0), new THREE.MeshBasicMaterial({ name: 'CoreCage', color: 0x8fa2c8, wireframe: true })));
  shell.castShadow = false;
  g.add(thread, sheath, core, shell);
  g.add(mark(new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 16).translate(0, 0.9, 0), dark)));

  const foot = 1.2;
  function pose({ fx = {}, t = 0 }) {
    const { spin = 0, lift = 0, loop = 0, apart = 0.35 } = fx;
    u.uT.value = t;
    u.uWave.value = 1 + 1.2 * lift + 2.5 * loop;
    const mid = SEGMENTS[3][0];
    rings.forEach((q, i) => {
      const y = SEGMENTS[i][0];
      const sway = Math.sin(t * 0.9 + i * 1.3);
      // further apart they keep clear of each other; standing they close up a little
      const gap = i < 3 ? 1 : 1 + 0.10 * (apart - 0.35);
      q.position.set(0.10 * Math.sin(t * 0.7 + i * 2.1) * (1 + 3 * loop), (mid + (y - mid) * gap) * scale + 0.12 * sway * (1 + 2 * loop), 0.10 * Math.cos(t * 0.8 + i * 1.7) * (1 + 3 * loop));
      const way = i % 2 ? -1 : 1;
      const tilt = (0.015 + 0.05 * lift + 0.5 * loop) * (0.5 + 0.5 * Math.abs(i - 3) / 3);
      q.rotation.set(tilt * Math.sin(spin * 0.5 + i), way * spin * (0.3 + 0.05 * i), tilt * Math.cos(spin * 0.5 + i));
    });
    seed.position.y = SEGMENTS[4][0] * scale + 0.15 * Math.sin(t * 0.6);
    core.position.y = shell.position.y = SEGMENTS[2][0] * scale;
    core.rotation.set(0.3, spin * 1.6, 0.2);
    shell.rotation.set(spin * 0.7, -spin * 0.9, 0.4);
    const c = [0.62 + 0.3 * loop, 0.5, 1];
    shine(wire, c, 2 + 5 * lift + 16 * loop);
    halo.uniforms.uColor.value.setRGB(0.32, 0.2, 1).multiplyScalar(0.12 + 0.5 * lift + 2 * loop);
    halo.uniforms.uCore.value.setRGB(0.75, 0.6, 1).multiplyScalar(0.3 + 1.2 * lift + 5 * loop);
    halo.uniforms.uT.value = t;
    shine(stone, [0.9, 0.42, 1], 2.2 + 3 * lift + 8 * loop + 0.5 * Math.sin(t * 5));
    shine(seamM, c, 0.25 + 1.6 * lift + 6 * loop);
  }
  pose({});
  return bareShip(g, { foot, pose, wide: 20, show: { fx: { lift: 0.4, loop: 0, apart: 0.5, spin: 1 }, legsDown: 1 }, turns: 3 });
}
