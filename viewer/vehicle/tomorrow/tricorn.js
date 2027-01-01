/* Tricorn: three cores side by side that stay together all the way up and all
 * the way down. */
import * as THREE from 'three';
import { bareShip, bluntOgive, engineBay, engineSet } from '../hull.js';
import { turned } from '../shell.js';
import { ring, bar, merge, metal, pt } from './kit.js';
import { paint, noseOf, foldingLegs, gridFins, raceway, lettering, frame, thrusters } from './real.js';

export const SIDE = 6.15; // middle of a side core
const R = 2.7;
const TALL = 44;
/** rings: those of all cores; a sixth number is how far to the side a ring sits. */
export function tricorn(MAT, H, rings) {
  const g = new THREE.Group();
  const own = rings.filter((r) => !r[5]);
  const white = paint(MAT, 'TricornWhite', 0xe7e8e5, { rough: 0.42 });
  const black = new THREE.MeshPhysicalMaterial({ name: 'TricornBlack', color: 0x1b1d20, roughness: 0.5, metalness: 0.2, clearcoat: 0.3 });
  const grey = metal('TricornGrey', 0x777d84, 0.4);
  const gimbals = [];
  const bodies = [];
  const sets = [];
  const foot = 2.6;
  const core = () => R;
  for (const x of [0, -SIDE, SIDE]) {
    const c = new THREE.Group();
    c.name = x ? (x < 0 ? 'SideCoreL' : 'SideCoreR') : 'MiddleCore';
    c.position.x = x;
    g.add(c);
    c.add(turned(white, 3.2, TALL, core, { steps: 30, ease: 1, seg: 96 }), turned(black, 0, 3.2, core, { steps: 4, ease: 1, seg: 96 }));
    c.add(merge([...[3.2, 19, 33, TALL].map((y) => ring(y, R + 0.01, 0.04)), ...frame(core, 180, 5.4, 1.1, 1.3), ...frame(core, 180, 31, 0.9, 1.1)], grey, 'Joints'));
    if (x) {
      const n = bluntOgive(TALL + 1.6, 8.4, R, 0.5);
      c.add(turned(black, TALL, TALL + 1.6, core, { steps: 3, ease: 1, seg: 96 }), turned(white, TALL + 1.6, TALL + 10, n.rAt, { steps: 60, seg: 96 }));
      // the side cores carry the legs, two each, on their outer side
      const out = Math.sign(x) * 90;
      for (const az of [out - 42, out + 42]) sets.push(foldingLegs(c, white, grey, { n: 1, az, r: R + 0.02, hinge: 2.2, foot, splay: 6.6, wide: 1.9 }));
    } else {
      // black interstage, second stage, and a wide fairing that opens and is kept
      const fair = noseOf(H - 9.2, H, 3.5, 1.9, 0.62);
      const rf = (y) => (y < 54 ? R : y < 55.6 ? R + (0.8 * (y - 54)) / 1.6 : y < H - 9.2 ? 3.5 : fair(y));
      c.add(turned(black, TALL, 50, core, { steps: 4, ease: 1, seg: 96 }), turned(white, 50, H, rf, { steps: 110, seg: 112 }));
      const split = [90, -90].map((a) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 50 }, (_, i) => { const y = 54 + ((H - 54.2) * i) / 49; return pt(rf(y) + 0.01, (a * Math.PI) / 180, y); })), 90, 0.045, 6));
      c.add(merge([ring(50, R + 0.01, 0.05), ring(54, R + 0.01, 0.05), ...split, ...frame(rf, 200, 59, 0.9, 1.3)], grey, 'FairingSeams'));
      for (const az of [-10, 165]) lettering(c, 'TRICORN', { rAt: core, az, y: 24, size: 2.1 });
    }
    raceway(c, white, 180, R, 4, 42, 0.5);
    gridFins(c, grey, R - 0.05, x ? TALL + 0.8 : 47.6, { az: 45, size: 0.40 });
    thrusters(c, grey, core, [[42.6, 0], [42.6, 180]]);
    engineBay(c, MAT, 3.0, own, R);
    const e = engineSet(c, own);
    gimbals.push(...e.gimbals);
    bodies.push(...e.bodies);
  }
  // struts between the cores, low and high
  const ties = [];
  for (const s of [-1, 1]) for (const y of [2.6, 41.5]) {
    for (const z of [-1.1, 1.1]) ties.push(bar(new THREE.Vector3(s * 2.3, y, z), new THREE.Vector3(s * (SIDE - 2.3), y + (y > 9 ? 0.8 : 0), z * 0.7), 0.17, 0.17, 14));
    ties.push(new THREE.BoxGeometry(1.0, 0.5, 1.2).translate(s * (SIDE / 2), y + 0.2, 0));
  }
  g.add(merge(ties, grey, 'Struts'));
  const pose = ({ legsDown = 1 }) => sets.forEach((f) => f(legsDown));
  pose({});
  return bareShip(g, { foot, pose, gimbals, bodies, wide: 32, show: { legsDown: 1 } });
}
