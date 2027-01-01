/* Parasol: it comes home behind a heat shield that it blows up in orbit, more
 * than twice as wide as the ship itself. */
import * as THREE from 'three';
import { bareShip, engineBay, engineSet } from '../hull.js';
import { turned } from '../shell.js';
import { ring, windows, merge, mark, metal, glow, TAU } from './kit.js';
import { paint, noseOf, foldingLegs, gridFins, thrusters, frame, raceway, lettering } from './real.js';

const R = 4.0;
export const SHADE = { low: 1.6, from: 4.35, to: 10.4, rise: 3.6, tubes: 7 };
export function parasol(MAT, H, rings) {
  const g = new THREE.Group();
  const top = H - 11;
  const rAt = noseOf(top, H, R, 2, 0.6);
  const white = paint(MAT, 'ParasolWhite', 0xe8e9e6);
  const grey = metal('ParasolGrey', 0x7b8187, 0.4);
  const cloth = new THREE.MeshStandardMaterial({ name: 'ParasolCloth', color: 0xc56a2a, roughness: 0.86, metalness: 0, envMapIntensity: 0.7 });
  const shield = new THREE.MeshStandardMaterial({ name: 'ParasolShield', color: 0x62676c, roughness: 0.9, metalness: 0, emissive: 0xff3a10, emissiveIntensity: 0, side: THREE.DoubleSide });
  g.add(turned(MAT.hull, 0, 24, rAt, { steps: 12, ease: 1 }), turned(white, 24, H, rAt, { steps: 120 }));
  g.add(merge([ring(24, R + 0.01, 0.06), ring(top, R + 0.01, 0.05), ...frame(rAt, 180, 38, 3.6, 5.4, 0.07), ...frame(rAt, 210, 14, 1.4, 1.4)], grey, 'Joints'));

  // ---- the shade: seven air tubes, each wider than the last, under a grey skin
  const soft = (mat) => { const m = mark(new THREE.Mesh(new THREE.BufferGeometry(), mat)); g.add(m); return m; };
  const tubes = Array.from({ length: SHADE.tubes }, () => soft(cloth));
  const [cover, straps] = [soft(shield), soft(grey)];
  const packed = [
    merge([new THREE.TorusGeometry(R + 0.28, 0.42, 16, 96).rotateX(Math.PI / 2).scale(1, 2.0, 1).translate(0, 3.0, 0)], cloth, 'PackedShade'),
    merge([ring(2.1, R + 0.3, 0.12), ring(3.9, R + 0.3, 0.12), ...Array.from({ length: 16 }, (_, i) => new THREE.BoxGeometry(0.16, 1.9, 0.1).translate(0, 3.0, R + 0.72).rotateY((i / 16) * TAU))], grey, 'ShadeStraps'),
  ];
  g.add(...packed);
  let last = -1;
  function unfold(k) {
    const q = Math.round(k * 200) / 200;
    const out = q > 0.02;
    for (const m of [...tubes, cover, straps]) m.visible = out;
    for (const m of packed) m.visible = !out;
    if (q === last || !out) return;
    last = q;
    const n = SHADE.tubes;
    const span = SHADE.to - SHADE.from;
    const fat = (Math.hypot(span / n, SHADE.rise / n) / 2) * (0.35 + 0.65 * q) * 1.06;
    // half full it still hangs up along the hull
    const spot = (i) => { const u = (i + 0.5) / n; return [SHADE.from + u * span * q, SHADE.low + 0.9 + u * SHADE.rise * q + u * 5.5 * (1 - q)]; };
    const put = (m, geo) => { m.geometry.dispose(); m.geometry = geo; };
    tubes.forEach((m, i) => { const [r, y] = spot(i); put(m, new THREE.TorusGeometry(r, fat, 16, 120).rotateX(Math.PI / 2).translate(0, y, 0)); });
    const [[r0, y0], [er, ey]] = [spot(0), spot(n - 1)];
    const way = Math.atan2(ey - y0, er - r0);
    const skin = fat + 0.05;
    const line = [new THREE.Vector2(R + 0.02, SHADE.low)];
    for (let i = 0; i < n; i++) { const [r, y] = spot(i); line.push(new THREE.Vector2(r + skin * Math.sin(way), y - skin * Math.cos(way))); }
    for (let a = 1; a <= 8; a++) { const b = way - Math.PI / 2 + (a / 8) * Math.PI * 0.9; line.push(new THREE.Vector2(er + skin * Math.cos(b), ey + skin * Math.sin(b))); }
    put(cover, new THREE.LatheGeometry(line, 144));
    const long = Math.hypot(er - r0, ey - y0) + fat;
    put(straps, merge(Array.from({ length: 24 }, (_, i) => new THREE.CylinderGeometry(0.045, 0.045, long, 6).rotateX(Math.PI / 2 - way)
      .translate(0, (y0 + ey) / 2 + (fat + 0.03) * Math.cos(way), (r0 + er) / 2 - (fat + 0.03) * Math.sin(way)).rotateY((i / 24) * TAU)), grey, 'x').geometry);
  }

  gridFins(g, grey, R - 0.05, top - 2.2, { size: 0.55 });
  g.add(merge(windows(rAt, 43.6, { n: 16, w: 0.45, h: 0.6 }), glow('ParasolWindows', 0xfff0cf), 'Windows'));
  thrusters(g, grey, rAt, [[25.6, 0], [25.6, 90], [25.6, 180], [25.6, 270]]);
  raceway(g, MAT.fitting, 180, R, 5.5, 23.2, 0.6);
  for (const az of [-12, 120]) lettering(g, 'PARASOL', { rAt, az, y: 31.6, size: 2.0 });
  engineBay(g, MAT, 4.6, rings, R);
  const { gimbals, bodies } = engineSet(g, rings);
  const foot = 2.9;
  const stand = foldingLegs(g, white, grey, { n: 4, az: 45, r: R + 0.03, hinge: 0.9, foot, splay: 4.6, wide: 1.5 });
  function pose({ fx = {}, legsDown = 1 }) {
    unfold(fx.shade || 0);
    shield.emissiveIntensity = 0.9 * (fx.bow || 0);
    stand(legsDown);
  }
  pose({});
  return bareShip(g, { foot, pose, gimbals, bodies, wide: 25, show: { fx: { shade: 1 }, legsDown: 1 } });
}
