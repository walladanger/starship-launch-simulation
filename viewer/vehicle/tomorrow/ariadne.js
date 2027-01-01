/* Ariadne: a porcelain spire on a mirror. Nothing burns on board; the ring round
 * the rim is where the beam comes to a focus. In space it opens a sail. */
import * as THREE from 'three';
import { bareShip } from '../hull.js';
import { turned, steps } from '../shell.js';
import { skin, metal, glow, shine, ring, rib, bar, pt, legs, windows, merge, mark, TAU } from './kit.js';

export const SAIL = { r: 90, y: 64 };
export const RIM = { y: 6.2, r: 10 };

/** The sail: a thin round mirror whose colour is a pattern that drifts over it. */
function sailMaterial() {
  const m = new THREE.MeshPhysicalMaterial({
    name: 'AriadneSail', color: 0xf4f6ff, roughness: 0.16, metalness: 0.95, iridescence: 1, iridescenceIOR: 1.9, iridescenceThicknessRange: [220, 720], side: THREE.DoubleSide, envMapIntensity: 1.3,
    emissive: 0xffffff, emissiveIntensity: 1,
  });
  const u = { uT: { value: 0 }, uLit: { value: 0 }, uFold: { value: 0 } };
  m.userData.u = u;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vS; uniform float uT, uFold;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vS = position.xz / ${SAIL.r.toFixed(1)};
        float sr = length(vS), sa = atan(vS.x, vS.y);
        transformed.y += -9.0 * sr * sr + 1.3 * sin(sr * 9.0 - uT * 1.1) * sr + uFold * 26.0 * sr * (abs(fract(sa * 16.0 / 6.28318) * 2.0 - 1.0) - 0.5);`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vS; uniform float uT, uLit;')
      .replace('#include <emissivemap_fragment>', `
        float sr = length(vS), sa = atan(vS.x, vS.y);
        vec3 hue = 0.5 + 0.5 * cos(6.28318 * (vec3(0.0, 0.33, 0.67) + sr * 1.4 - uT * 0.045 + 0.10 * sin(sa * 4.0 + uT * 0.35 + sr * 5.0)));
        float spoke = smoothstep(0.035, 0.0, abs(fract(sa * 16.0 / 6.28318 + 0.5) - 0.5) * sr), hoop = smoothstep(0.012, 0.0, abs(fract(sr * 7.0) - 0.5) / 7.0);
        float spot = exp(-sr * sr * 7.0);
        totalEmissiveRadiance = uLit * (hue * hue * 0.34 + vec3(0.25, 1.0, 0.55) * spot * 0.9 + vec3(0.6, 0.9, 1.0) * (spoke + hoop) * 0.35);`);
  };
  return m;
}

export function ariadne(MAT, H) {
  const g = new THREE.Group();
  const rAt = (y) => {
    const u = Math.min(Math.max((y - 7.4) / (H - 7.4), 0), 1);
    return 9.4 * (1 - u) ** 2.1 + 1.55 * Math.sqrt(Math.max(1 - u ** 6, 0)) * Math.min(u * 4, 1);
  };
  const china = skin('AriadneChina', 0xf3f1ea, { seed: 81, cols: 16, rows: 7, rough: 0.2, metal: 0, coat: 1, irid: 0.25, tall: 12, around: 2, tone: 0.06, seam: 0.22, dots: false });
  const gold = metal('AriadneGold', 0xe6b45c, 0.16);
  const mirror = metal('AriadneMirror', 0xf2f7ff, 0.02, { iridescence: 0.5, iridescenceIOR: 2.4, envMapIntensity: 1.6, side: THREE.DoubleSide });
  const dark = metal('AriadneDark', 0x23262c, 0.4);

  g.add(turned(china, 7.4, H, rAt, { steps: 120, ease: 1, seg: 160 }));
  // the mirror below: a point in the middle, sweeping out to the rim
  const face = Array.from({ length: 50 }, (_, i) => { const u = i / 49; return new THREE.Vector2(0.02 + 8.6 * u, 0.25 + 5.6 * u ** 1.9); });
  g.add(mark(new THREE.Mesh(new THREE.LatheGeometry(face, 160), mirror)));
  // the shroud: a hoop that stands a little way off, with the focus inside it
  const hoop = [[9.15, 5.0], [9.5, 4.4], [9.9, 4.7], [10, 6.2], [9.85, 7.5], [9.3, 8.0], [9.55, 6.3], [9.15, 5.0]].map(([r, y]) => new THREE.Vector2(r, y));
  g.add(mark(new THREE.Mesh(new THREE.LatheGeometry(hoop, 160), gold)));
  const spars = [ring(7.4, 9.35, 0.12), ring(9.6, rAt(9.6) + 0.02, 0.07), ring(13, rAt(13) + 0.02, 0.09), ring(H - 2.4, rAt(H - 2.4) + 0.02, 0.09)];
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * TAU;
    spars.push(bar(pt(8.5, a, 5.9), pt(9.5, a, 5.6), 0.10), rib(rAt, a, 7.6, 17.5, 0.05, 0.02));
  }
  g.add(merge(spars, gold, 'GoldLines'));
  const focus = glow('AriadneFocus');
  const f = merge([ring(5.5, 9.02, 0.11)], focus, 'Focus');
  f.castShadow = false;
  g.add(f);
  const lamp = glow('AriadneWindows', 0xffe9bd);
  g.add(merge([...windows(rAt, 14.2, { n: 18, w: 0.24, h: 0.5 }), ...windows(rAt, 16, { n: 14, w: 0.2, h: 0.5 })], lamp, 'Windows'));
  const tip = mark(new THREE.Mesh(new THREE.SphereGeometry(0.62, 32, 16), gold));
  tip.position.y = H - 0.62;
  g.add(tip);

  // ---- sail and its lines
  const sail = new THREE.Group();
  const skinM = sailMaterial();
  const disc = new THREE.Mesh(new THREE.RingGeometry(3, SAIL.r, 192, 40).rotateX(-Math.PI / 2), skinM);
  disc.name = 'Sail';
  disc.castShadow = false;
  disc.frustumCulled = false;
  sail.add(disc);
  const rimLight = glow('SailRim');
  const hem = new THREE.Mesh(ring(-9, SAIL.r, 0.22, 192, 6), rimLight);
  sail.add(hem);
  g.add(sail);
  const line = glow('SailLines', 0x9fb4c8);
  const stays = Array.from({ length: 16 }, () => { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1, 5).translate(0, 0.5, 0), line); m.frustumCulled = false; g.add(m); return m; });
  const up = new THREE.Vector3(0, 1, 0);
  const way = new THREE.Vector3();

  const foot = 2.2;
  const stand = legs(g, gold, dark, { n: 4, az: 45, r: 7.2, y: 7.2, foot, splay: 1.9, thick: 0.22, pad: 0.8 });

  function pose({ fx = {}, legsDown = 1, t = 0 }) {
    const { beam = 0, sail: open = 0 } = fx;
    const s = Math.max(open, 0.001);
    sail.visible = open > 0.004;
    sail.position.y = H + 2 + (SAIL.y - H - 2) * Math.min(s * 2.5, 1);
    sail.scale.set(s, Math.max(s, 0.2), s);
    const u = skinM.userData.u;
    u.uT.value = t;
    u.uFold.value = (1 - open) * 0.9;
    u.uLit.value = 0.25 + 0.75 * beam;
    shine(rimLight, [0.45, 1, 0.7], 0.5 + 1.6 * beam);
    stays.forEach((m, i) => {
      m.visible = sail.visible;
      if (!m.visible) return;
      const a = ((i + 0.5) / 16) * TAU;
      const p = pt(rAt(13), a, 13);
      way.copy(pt(SAIL.r * s, a, sail.position.y - 9 * s)).sub(p);
      m.position.copy(p);
      m.scale.set(1, way.length(), 1);
      m.quaternion.setFromUnitVectors(up, way.normalize());
    });
    shine(focus, [0.5, 1, 0.66], 0.06 + 12 * (fx.ring || 0));
    stand(legsDown);
  }
  pose({});
  return bareShip(g, { foot, pose, wide: 25, show: { fx: { beam: 0, sail: 0, ring: 0.25 }, legsDown: 1 } });
}
