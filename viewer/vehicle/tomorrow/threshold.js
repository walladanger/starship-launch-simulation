/* Threshold: a caged hole. Three gold rings turn round a ball that shows another
 * sky; the black hull only holds them in place. */
import * as THREE from 'three';
import { bareShip, bluntOgive } from '../hull.js';
import { turned, steps } from '../shell.js';
import { skin, metal, glow, shine, ring, rib, tube, bar, pt, legs, windows, merge, mark, TAU } from './kit.js';

export const MOUTH = { y: 23, r: 3.6 };

export function threshold(MAT, H) {
  const g = new THREE.Group();
  const black = skin('ThresholdBlack', 0x0a0a0d, { seed: 111, cols: 9, rows: 5, rough: 0.5, metal: 0.3, coat: 0.5, tall: 12, around: 2, tone: 0.3, dots: false });
  const gold = metal('ThresholdGold', 0xf3bd58, 0.13);
  const old = metal('ThresholdOldGold', 0xa87a34, 0.3);
  const dark = metal('ThresholdDark', 0x131318, 0.4);

  // ---- a cup below, a spire above
  const cup = steps([[0, 2.2], [1.2, 4.2], [3, 5.7], [5.4, 6], [7.2, 5.5], [8.6, 4.2]]);
  g.add(turned(black, 0, 8.6, cup, { steps: 60, ease: 1 }));
  g.add(merge([ring(5.4, 6.0, 0.16), ring(8.6, 4.2, 0.22), ring(0.1, 2.2, 0.2), ...Array.from({ length: 12 }, (_, i) => rib(cup, (i / 12) * TAU, 0.6, 8.4, 0.05, 0.02))], gold, 'CupRings'));
  const spireNose = bluntOgive(40, H - 40, 3.2, 0.12);
  const spire = (y) => (y < 37.4 ? 2.1 : y < 40 ? 2.1 + 1.1 * Math.sin(((y - 37.4) / 2.6) * (Math.PI / 2)) : spireNose.rAt(y));
  g.add(turned(black, 37.2, H, spire, { steps: 80, seg: 96 }));
  g.add(merge([ring(37.3, 2.1, 0.2), ring(40, 3.22, 0.12), ring(43.5, spire(43.5) + 0.02, 0.06), ...Array.from({ length: 6 }, (_, i) => rib(spire, (i / 6) * TAU, 40, H - 0.4, 0.045, 0.02))], gold, 'SpireRings'));
  const lamp = glow('ThresholdWindows', 0xffdca0);
  g.add(merge([...windows(spire, 41.6, { n: 20, w: 0.24, h: 0.9 }), ...windows(cup, 4.2, { n: 30, w: 0.22, h: 0.7 })], lamp, 'Windows'));
  // bowls that face the mouth from above and below
  const bowl = (s, y) => new THREE.LatheGeometry(Array.from({ length: 20 }, (_, i) => { const u = i / 19; return new THREE.Vector2(0.02 + 3.9 * u, y + s * 2.0 * u * u); }), 96);
  const inside = glow('ThresholdBowls');
  const dish = metal('ThresholdDish', 0xffe2a0, 0.08, { side: THREE.DoubleSide });
  g.add(mark(new THREE.Mesh(bowl(1, 8.5), dish)), mark(new THREE.Mesh(bowl(-1, 37.4), dish)));
  g.add(merge([ring(10.6, 3.9, 0.13), ring(35.3, 3.9, 0.13)], inside, 'BowlRims'));

  // ---- four ribs carry the spire round the outside of the cage
  const ribs = [];
  for (let k = 0; k < 4; k++) {
    const a = ((k + 0.5) / 4) * TAU;
    const line = [[5.4, 6.6], [10.2, 9.2], [13.3, 15], [14, MOUTH.y], [13.2, 31], [9.4, 37.2], [3.4, 40]].map(([r, y]) => pt(r, a, y));
    ribs.push(tube(line, 0.5, 90, 14));
  }
  g.add(merge(ribs, black.clone(), 'Ribs'));
  const inlay = glow('ThresholdInlay');
  const thread = merge([0, 1, 2, 3].map((k) => tube([[10.5, 9.2], [13.72, 15], [14.5, MOUTH.y], [13.62, 31], [9.7, 37.4]].map(([r, y]) => pt(r, ((k + 0.5) / 4) * TAU, y)), 0.07, 80, 6)), inlay, 'RibLights');
  thread.castShadow = false;
  g.add(thread);

  // ---- the cage: rings in rings, like the mount of an old ship's compass
  const centre = new THREE.Group();
  centre.name = 'Cage';
  centre.position.y = MOUTH.y;
  g.add(centre);
  const marks = glow('ThresholdMarks');
  const rings = [12.2, 10.3, 8.5].map((r, j) => {
    const q = new THREE.Group();
    q.name = `CageRing${j + 1}`;
    const w = 0.95 - 0.1 * j;
    const band = [[r - 0.42, -w], [r + 0.3, -w * 0.8], [r + 0.42, 0], [r + 0.3, w * 0.8], [r - 0.42, w], [r - 0.42, -w]].map(([x, y]) => new THREE.Vector2(x, y));
    q.add(mark(new THREE.Mesh(new THREE.LatheGeometry(band, 180), gold)));
    const teeth = [];
    const lit = [];
    for (let i = 0; i < 48; i++) {
      const a = (i / 48) * TAU;
      teeth.push(new THREE.BoxGeometry(0.14, w * (i % 4 ? 1.2 : 2.3), 0.3).translate(0, 0, r - 0.45).rotateY(a));
      if (i % 4 === 2) lit.push(new THREE.BoxGeometry(0.8, 0.16, 0.08).translate(0, 0, r + 0.42).rotateY(a), new THREE.BoxGeometry(0.5, 0.5, 0.08).translate(0, 0, r - 0.62).rotateY(a));
    }
    for (const s of [-1, 1]) teeth.push(new THREE.CylinderGeometry(0.34, 0.34, 1.9, 20).rotateZ(Math.PI / 2).translate(s * (r + 0.5), 0, 0));
    q.add(merge(teeth, old, 'Teeth'), merge(lit, marks, 'Marks'));
    return q;
  });
  centre.add(rings[0]);
  rings[0].add(rings[1]);
  rings[1].add(rings[2]);
  // what is inside is drawn by fx/exotics.js; this stands in for it elsewhere
  const ball = new THREE.Mesh(new THREE.SphereGeometry(MOUTH.r, 64, 40), new THREE.MeshPhysicalMaterial({ name: 'ThresholdMouth', color: 0x0c0f2a, roughness: 0.02, metalness: 0.2, clearcoat: 1, iridescence: 1, iridescenceIOR: 2, envMapIntensity: 1.5, emissive: 0x2a1b66, emissiveIntensity: 0.5 }));
  ball.name = 'Mouth';
  centre.add(ball);

  const foot = 5.4;
  const stand = legs(g, gold, dark, { n: 4, az: 0, r: 4.4, y: 3.6, foot, splay: 4.6, thick: 0.34, pad: 1.2 });

  function pose({ fx = {}, legsDown = 1, t = 0 }) {
    const { spin = 0, power = 0, cage = 0 } = fx;
    rings[0].rotation.set(0.25 + spin * 0.21, spin * 0.35, 0);
    rings[1].rotation.set(0, spin * 0.2, Math.PI / 2 + spin * 0.34);
    rings[2].rotation.set(spin * 0.47 + 0.6, 0, 0);
    shine(marks, [1, 0.72, 0.32], 0.3 + 2.4 * power + 9 * cage);
    shine(inlay, [0.55, 0.42, 1], 0.15 + 1.2 * power + 5 * cage);
    shine(inside, [0.55, 0.42, 1], 0.3 + 3 * power + 8 * cage);
    ball.scale.setScalar(1 + 0.02 * Math.sin(t * 3.1) + 0.12 * cage);
    stand(legsDown);
  }
  pose({});
  return bareShip(g, { foot, pose, ball, wide: 31, show: { fx: { power: 0.7, cage: 0.1, spin: 2.2 }, legsDown: 1 }, turns: 3 });
}
