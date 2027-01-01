/* Perseus: a Mars ship with three nuclear engines. Steel below, a hydrogen tank
 * in orange foam in the middle, crew and cargo in white on top. */
import * as THREE from 'three';
import { bareShip, engineBay, engineSet } from '../hull.js';
import { turned, patch } from '../shell.js';
import { ring, windows, merge, mount, metal, glow, TAU } from './kit.js';
import { paint, noseOf, tiles, flaps, thrusters, frame, raceway, lettering } from './real.js';

const R = 4.5;
export function perseus(MAT, H, rings) {
  const g = new THREE.Group();
  const top = H - 15;
  const rAt = noseOf(top, H, R);
  const foam = new THREE.MeshStandardMaterial({ name: 'PerseusFoam', color: 0xb4602a, roughness: 0.92, metalness: 0, envMapIntensity: 0.6, normalMap: MAT.hull.normalMap || null });
  if (foam.normalMap) foam.normalScale.copy(MAT.hull.normalScale).multiplyScalar(0.8);
  const white = paint(MAT, 'PerseusWhite', 0xe9eae7);
  const grey = metal('PerseusGrey', 0x7c8288, 0.4);
  g.add(turned(MAT.hull, 0, 15, rAt, { steps: 10, ease: 1 }));
  g.add(turned(foam, 15, 43, (y) => R + 0.05 * Math.min(1, (y - 15) * 3, (43 - y) * 3), { steps: 40, ease: 1 }));
  g.add(turned(white, 43, H, rAt, { steps: 110 }));
  g.add(merge([ring(15, R + 0.03, 0.09), ring(43, R + 0.03, 0.09), ring(50, R + 0.01, 0.04), ring(top, R + 0.01, 0.04)], grey, 'Joints'));
  g.add(patch('Shield', tiles('PerseusTiles'), 0.8, H - 0.6, rAt, (y) => (y < top ? 1.42 : 1.42 + 0.5 * ((y - top) / 15)), 0.11, 200, 96));
  flaps(g, MAT, rAt, [[7.0, 9.4, 4.1, 'FlapAft'], [H - 12.5, 5.8, 3.2, 'FlapFwd']]);

  // ---- radiators for the reactors: white panels folded flat round the back
  const pale = paint(MAT, 'PerseusRadiator', 0xf3f4f2, { rough: 0.65, bump: 0 });
  const wings = [118, 148, 180, 212, 242].map((az) => {
    const p = new THREE.Group();
    p.name = `Radiator${az}`;
    mount(g, az, R + 0.10, 44.2, p);
    const w = 1.05;
    p.add(merge([new THREE.BoxGeometry(0.07, 6.0, 2 * w).translate(0, 3.0, 0)], pale, 'Panel'));
    p.add(merge([...Array.from({ length: 7 }, (_, i) => new THREE.BoxGeometry(0.11, 5.9, 0.05).translate(0.02, 3.0, -w + 0.1 + (i * (2 * w - 0.2)) / 6)), new THREE.CylinderGeometry(0.1, 0.1, 2 * w, 12).rotateX(Math.PI / 2)], grey, 'Pipes'));
    return p;
  });

  // ---- crew deck, doors, pipes
  g.add(merge([52.4, 56.2].flatMap((y) => windows(rAt, y, { n: 12, from: 1.9, to: TAU - 1.9, w: 0.5, h: 0.62 })), glow('PerseusWindows', 0xfff0cf), 'Windows'));
  g.add(merge([...frame(rAt, 150, 60.6, 2.6, 4.2), ...frame(rAt, 205, 8, 1.5, 1.5), ...frame(rAt, 150, 8, 1.2, 1.8)], grey, 'Doors'));
  thrusters(g, grey, rAt, [[58.6, 112], [58.6, 248], [13.4, 112], [13.4, 248]]);
  raceway(g, grey, 196, R + 0.05, 2, 42.5, 0.7);
  raceway(g, grey, 164, R + 0.05, 2, 42.5, 0.45);
  for (const az of [118, -118]) lettering(g, 'PERSEUS', { rAt: () => R + 0.06, az, y: 29, size: 2.6, color: '#f2f0ea' });

  // ---- engine bay: a reactor above each of the three big bells
  engineBay(g, MAT, 6.6, rings);
  const { gimbals, bodies } = engineSet(g, rings);
  const core = [];
  const [n, r, start] = rings[0];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + start;
    const put = (q, y) => core.push(q.translate(r * Math.sin(a), y, r * Math.cos(a)));
    put(new THREE.CylinderGeometry(0.62, 0.62, 2.0, 32), 4.6);
    put(new THREE.SphereGeometry(0.62, 32, 10, 0, TAU, 0, Math.PI / 2).scale(1, 0.5, 1), 5.6);
  }
  g.add(merge(core, grey, 'Reactors'));
  const foot = 1.9;
  const feet = Array.from({ length: 6 }, (_, i) => {
    const q = merge([new THREE.BoxGeometry(0.2, foot + 1.3, 0.5).translate(0, (1.3 - foot) / 2, 0), new THREE.BoxGeometry(0.9, 0.16, 0.95).translate(0.1, 0.08 - foot, 0)], MAT.fitting, 'Leg');
    mount(g, 30 + i * 60, R - 0.25, 0, q);
    return q;
  });
  function pose({ fx = {}, legsDown = 1 }) {
    for (const w of wings) w.rotation.z = -(fx.radiators || 0) * (Math.PI / 2);
    for (const q of feet) q.position.y = (1 - legsDown) * (foot + 0.1);
  }
  pose({});
  return bareShip(g, { foot, pose, gimbals, bodies, wide: 20, show: { legsDown: 1 } });
}
