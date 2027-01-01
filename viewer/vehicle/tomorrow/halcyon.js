/* Halcyon: a pearl needle with a kingfisher's colours, inside two wide rings that
 * turn against each other and touch nothing. */
import * as THREE from 'three';
import { bareShip, back } from '../hull.js';
import { turned, patch } from '../shell.js';
import { skin, metal, glow, shine, ring, rib, tube, pt, legs, greebles, windows, merge, mark, mount, TAU } from './kit.js';

export const RINGS = { r: 16, y: [34, 47] };

export function halcyon(MAT, H) {
  const g = new THREE.Group();
  // slim at the tail, full in the middle, and a long beak
  const rAt = (y) => {
    const u = y / H;
    const tail = 1.5 + 2.5 * Math.sin(Math.min(u / 0.42, 1) * Math.PI / 2) ** 1.4;
    return u < 0.42 ? tail : 4 * Math.max(1 - ((u - 0.42) / 0.58) ** 1.75, 0) ** 1.15;
  };
  const pearl = skin('HalcyonPearl', 0xf1f3f6, { seed: 101, cols: 10, rows: 5, rough: 0.16, metal: 0.05, coat: 1, irid: 0.9, tall: 17, around: 2, tone: 0.05, seam: 0.18, dots: false, env: 1.3 });
  const teal = metal('HalcyonTeal', 0x1496b8, 0.2, { clearcoat: 1, metalness: 0.75 });
  const amber = metal('HalcyonAmber', 0xe2762c, 0.2, { clearcoat: 1 });
  const osmium = metal('HalcyonOsmium', 0x9fb0c6, 0.1);
  const dark = metal('HalcyonDark', 0x171a20, 0.35);

  g.add(turned(pearl, 0.3, H, rAt, { steps: 200, ease: 1.1, seg: 144 }));
  // teal back, amber breast: long tapering blades of colour
  const blade = (a, b, w) => (y) => w * Math.sin(Math.PI * Math.min(Math.max((y - a) / (b - a), 0), 1)) ** 0.7;
  g.add(back(patch('TealBack', teal, 6, 84, rAt, blade(6, 84, 1.05), 0.03, 180, 40)));
  g.add(patch('AmberBreast', amber, 10, 58, rAt, blade(10, 58, 0.62), 0.03, 140, 30));
  g.add(merge([ring(0.35, rAt(0.35), 0.14), ...[27, 54].map((y) => ring(y, rAt(y) + 0.02, 0.10)), ...greebles(rAt, 77, 12, 60, 22)], osmium, 'HullRings'));
  const vein = glow('HalcyonVeins');
  const veins = merge([1, 2, 4, 5].map((k) => rib(rAt, (k / 6) * TAU, 4, 82, 0.045, 0.02)), vein, 'Veins');
  veins.castShadow = false;
  g.add(veins);
  const lamp = glow('HalcyonWindows', 0xfff2d8);
  g.add(merge([...windows(rAt, 62, { n: 18, from: 0.9, to: TAU - 0.9, w: 0.3, h: 0.62 }), ...windows(rAt, 58.6, { n: 20, from: 0.9, to: TAU - 0.9, w: 0.3, h: 0.62 })], lamp, 'Windows'));
  g.add(patch('Cockpit', MAT.glass, 68, 73.5, rAt, (y) => 0.9 * Math.sqrt(Math.max(1 - ((y - 70.7) / 2.9) ** 2, 0)), 0.05, 30, 24));

  // ---- pylons that hold the field, not the rings
  const arms = [];
  for (const y of RINGS.y) for (let k = 0; k < 3; k++) {
    const a = ((k + (y === RINGS.y[0] ? 0 : 0.5)) / 3) * TAU;
    arms.push(tube([pt(rAt(y - 5) - 0.1, a, y - 5), pt(7.5, a, y - 2.2), pt(11.5, a, y - 0.4), pt(13.9, a, y)], 0.26, 40, 12), new THREE.SphereGeometry(0.62, 24, 14).translate(...pt(13.9, a, y).toArray()));
  }
  g.add(merge(arms, pearl.clone(), 'Pylons'));
  const bead = glow('HalcyonBeads');
  g.add(merge(RINGS.y.flatMap((y, j) => [0, 1, 2].map((k) => new THREE.SphereGeometry(0.34, 16, 10).translate(...pt(14.5, ((k + j * 0.5) / 3) * TAU, y).toArray()))), bead, 'Beads'));

  // ---- the two rings: a D-shaped body, a toothed inner rim and lit cells
  const cells = glow('HalcyonCells');
  const line = glow('HalcyonRim');
  const rings = RINGS.y.map((y, j) => {
    const q = new THREE.Group();
    q.name = `FieldRing${j + 1}`;
    q.position.y = y;
    g.add(q);
    const d = [[15.3, -1.15], [16.4, -1.25], [16.95, -0.7], [17, 0], [16.95, 0.7], [16.4, 1.25], [15.3, 1.15], [15.05, 0], [15.3, -1.15]].map(([r, h]) => new THREE.Vector2(r, h));
    q.add(mark(new THREE.Mesh(new THREE.LatheGeometry(d, 220), j ? teal : pearl)));
    const teeth = [];
    const lights = [];
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * TAU;
      teeth.push(new THREE.BoxGeometry(i % 3 ? 0.9 : 1.7, 2.7, 0.42).translate(0, 0, 15.15).rotateY(a));
      if (i % 3 === 0) teeth.push(new THREE.BoxGeometry(0.8, 2.9, 2.2).translate(0, 0, 16.1).rotateY(a));
      else lights.push(new THREE.BoxGeometry(1.25, 0.4, 0.1).translate(0, 0, 17.0).rotateY(a), new THREE.BoxGeometry(1.2, 0.1, 0.5).translate(0, 1.27, 16.1).rotateY(a), new THREE.BoxGeometry(1.2, 0.1, 0.5).translate(0, -1.27, 16.1).rotateY(a));
    }
    q.add(merge(teeth, osmium, 'Teeth'));
    const c = merge(lights, cells, 'Cells');
    c.castShadow = false;
    q.add(c);
    const rim = merge([ring(0.5, 15.1, 0.06, 220, 6), ring(-0.5, 15.1, 0.06, 220, 6)], line, 'InnerRim');
    rim.castShadow = false;
    q.add(rim);
    return q;
  });

  // ---- three swept fins at the tail
  for (let k = 0; k < 3; k++) {
    const h = mount(g, 60 + k * 120, 0, 0);
    const f = new THREE.Shape();
    f.moveTo(1.9, 3);
    f.quadraticCurveTo(5, 0.2, 7.4, -0.6);
    f.quadraticCurveTo(6.2, 5, 3.1, 17);
    f.closePath();
    h.add(merge([new THREE.ExtrudeGeometry(f, { depth: 0.3, curveSegments: 24, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.12, bevelSegments: 3 }).translate(0, 0, -0.15)], k ? pearl.clone() : teal, 'Fin'));
  }
  const tail = glow('HalcyonTail');
  g.add(Object.assign(new THREE.Mesh(new THREE.SphereGeometry(1.2, 32, 16).translate(0, 0.9, 0), tail), { name: 'TailLight' }));

  const foot = 2.6;
  const stand = legs(g, osmium, dark, { n: 3, az: 0, r: 2.2, y: 8, foot, splay: 5.2, thick: 0.3, pad: 1.1 });

  function pose({ fx = {}, legsDown = 1 }) {
    const { spin = 0, power = 0, warp = 0 } = fx;
    rings[0].rotation.y = spin * 0.55;
    rings[1].rotation.y = -spin * 0.55;
    rings[0].position.y = RINGS.y[0] + 0.5 * Math.sin(spin * 0.21) * power;
    rings[1].position.y = RINGS.y[1] - 0.5 * Math.sin(spin * 0.21 + 1) * power;
    const c = [0.25 + 0.5 * warp, 0.85, 1];
    shine(cells, c, 0.25 + 3.2 * power + 9 * warp);
    shine(line, c, 0.4 + 5 * power + 12 * warp);
    shine(vein, [0.3, 0.8, 1], 0.12 + 1.1 * power + 4 * warp);
    shine(bead, [1, 0.62, 0.28], 0.4 + 6 * power);
    shine(tail, [0.4, 0.85, 1], 0.1 + 1.6 * power + 5 * warp);
    stand(legsDown);
  }
  pose({});
  return bareShip(g, { foot, pose, wide: 37, show: { fx: { power: 0.8, warp: 0 }, legsDown: 1 }, turns: 3 });
}
