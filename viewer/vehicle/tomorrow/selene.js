/* Selene: a freighter between the Earth and the Moon. White, with solar cells
 * round its waist, landing engines high up, and a lift for the cargo. */
import * as THREE from 'three';
import { bareShip, engineBay, engineSet } from '../hull.js';
import { turned, patch } from '../shell.js';
import { ring, bar, windows, merge, mount, metal, glow, pt, TAU, D2R } from './kit.js';
import { paint, noseOf, tiles, flaps, thrusters, frame, raceway, lettering } from './real.js';

const R = 4.5;
function cells() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d');
  x.fillStyle = '#9aa0a8'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) {
    const g = x.createLinearGradient(i * 64, j * 64, i * 64 + 64, j * 64 + 64);
    g.addColorStop(0, '#0d1830'); g.addColorStop(1, '#16264a');
    x.fillStyle = g; x.fillRect(i * 64 + 2, j * 64 + 2, 60, 60);
    x.fillStyle = 'rgba(190,200,215,.5)';
    for (const k of [20, 42]) x.fillRect(i * 64 + k, j * 64 + 2, 1.5, 60);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.repeat.set(7, 3.6);
  return t;
}
export function selene(MAT, H, rings) {
  const g = new THREE.Group();
  const top = H - 14.6;
  const rAt = noseOf(top, H, R, 1.9, 0.62);
  const white = paint(MAT, 'SeleneWhite', 0xe9eae8);
  const grey = metal('SeleneGrey', 0x80868c, 0.4);
  const dark = metal('SeleneDark', 0x25282d, 0.5);
  g.add(turned(MAT.hull, 0, 19, rAt, { steps: 12, ease: 1 }), turned(white, 19, H, rAt, { steps: 120 }));
  const solar = new THREE.MeshPhysicalMaterial({ name: 'SeleneSolar', map: cells(), roughness: 0.25, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 });
  g.add(turned(solar, 28.4, 33.4, () => R + 0.06, { steps: 3, ease: 1 }));
  g.add(merge([ring(19, R + 0.01, 0.06), ring(28.4, R + 0.07, 0.06), ring(33.4, R + 0.07, 0.06), ring(top, R + 0.01, 0.04)], grey, 'Joints'));
  g.add(patch('Shield', tiles('SeleneTiles'), 0.8, H - 0.6, rAt, (y) => (y < top ? 1.3 : 1.3 + 0.5 * ((y - top) / 14.6)), 0.11, 200, 96));
  flaps(g, MAT, rAt, [[6.6, 7.6, 3.3, 'FlapAft'], [H - 11.4, 4.6, 2.5, 'FlapFwd']]);

  // ---- landing engines high on the sides, so they do not dig a hole in the Moon
  const pods = [];
  const holes = [];
  for (const az of [110, 150, 210, 250]) {
    for (const q of [-7.5, 0, 7.5]) {
      const put = (m) => m.rotateX(-0.5).translate(0, 25.4, R + 0.02).rotateY((az + q) * D2R);
      pods.push(put(new THREE.CylinderGeometry(0.16, 0.30, 0.6, 24, 1, true)), put(new THREE.TorusGeometry(0.3, 0.04, 8, 28).rotateX(Math.PI / 2).translate(0, -0.3, 0)));
      holes.push(put(new THREE.CylinderGeometry(0.15, 0.28, 0.5, 24)));
    }
    pods.push(...frame(rAt, az, 25.4, 2.5, 1.7, 0.06));
  }
  g.add(merge(pods, grey, 'LandingEngines'), merge(holes, dark, 'LandingBells'));

  // ---- the lift: a big door, two rails down the hull, and a platform
  const rails = [-1, 1].map((s) => bar(pt(R + 0.12, (180 + s * 15) * D2R, 1.5), pt(R + 0.12, (180 + s * 15) * D2R, 24.2), 0.07));
  g.add(merge([...rails, ...frame(rAt, 180, 38, 4.2, 5.4, 0.08), ...frame(rAt, 180, 21.9, 2.4, 3.2, 0.07)], grey, 'LiftRails'));
  const cab = merge([
    new THREE.BoxGeometry(2.3, 0.16, 1.9).translate(0, 0, R + 1.1),
    ...[-1.1, 1.1].flatMap((x) => [0.3, 1.1].map((z) => new THREE.CylinderGeometry(0.035, 0.035, 1.2, 8).translate(x, 0.6, R + z + 0.8))),
    ...[-1.1, 1.1].map((x) => new THREE.BoxGeometry(0.05, 0.05, 1.9).translate(x, 1.2, R + 1.1)),
    new THREE.BoxGeometry(2.3, 0.05, 0.05).translate(0, 1.2, R + 2.02),
  ], grey, 'LiftCab');
  cab.rotation.y = Math.PI;
  g.add(cab);
  g.add(merge([...windows(rAt, 43, { n: 4, from: 1.9, to: 2.65, w: 0.36, h: 0.7 }), ...windows(rAt, 43, { n: 4, from: TAU - 2.65, to: TAU - 1.9, w: 0.36, h: 0.7 })], glow('SeleneWindows', 0xfff2d6), 'Windows'));
  thrusters(g, grey, rAt, [[35.6, 128], [35.6, 232], [20.8, 128], [20.8, 232]]);
  raceway(g, MAT.fitting, 222, R, 2, 18, 0.6);
  for (const az of [128, -128]) lettering(g, 'SELENE', { rAt, az, y: 10.5, size: 2.2 });
  mount(g, 228, R, 37.2).add(merge([bar(new THREE.Vector3(-0.1, 0, 0), new THREE.Vector3(0.9, 0.3, 0), 0.07), new THREE.SphereGeometry(0.8, 32, 10, 0, TAU, 0, 1.0).rotateZ(1.9).translate(1.55, 0.35, 0)], white, 'Dish'));

  engineBay(g, MAT, 5.4, rings);
  const { gimbals, bodies } = engineSet(g, rings);
  // ---- wide legs for soft ground: struts that swing out of the skirt
  const foot = 3.0;
  const f = new THREE.Vector3(2.5, -4.6 - foot + 0.25, 0);
  const o = new THREE.Vector3();
  const legs = Array.from({ length: 6 }, (_, k) => {
    const q = merge([
      bar(o, f, 0.22, 0.16, 18), bar(o, f.clone().multiplyScalar(0.55), 0.3, 0.3, 18),
      ...[-0.9, 0.9].map((z) => bar(new THREE.Vector3(-0.1, -3.6, z), f.clone().multiplyScalar(0.8), 0.1)),
      new THREE.CylinderGeometry(0.55, 1.15, 0.28, 36).translate(f.x, f.y - 0.11, 0),
    ], grey, 'Leg');
    mount(g, 30 + k * 60, R - 0.1, 4.6, q);
    return q;
  });
  function pose({ fx = {}, legsDown = 1 }) {
    for (const q of legs) { q.rotation.z = (1 - legsDown) * -0.33; q.position.y = (1 - legsDown) * 3.1; q.visible = legsDown > 0.02; }
    cab.position.y = 20.4 - 18 * (fx.lift || 0);
  }
  pose({});
  return bareShip(g, { foot, pose, gimbals, bodies, wide: 20, show: { fx: { lift: 0.45 }, legsDown: 1 } });
}
