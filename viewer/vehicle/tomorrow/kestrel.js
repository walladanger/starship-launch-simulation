/* Kestrel: short and wide, of black carbon fibre, with legs moulded into the hull
 * and a nose that opens like a beak, lets the second stage out and closes again. */
import * as THREE from 'three';
import { bareShip, bluntOgive, engineBay, engineSet, cyl } from '../hull.js';
import { turned } from '../shell.js';
import { ring, sheet, merge, mark, mount, metal } from './kit.js';
import { paint, thrusters, frame, raceway, lettering } from './real.js';

const HINGE = 31;
const R = 3.5;
export function kestrel(MAT, H, rings) {
  const g = new THREE.Group();
  const nose = bluntOgive(HINGE, H - HINGE, 2.75, 0.55);
  const rAt = (y) => (y < 14 ? R : y < HINGE ? R - 0.75 * (0.5 - 0.5 * Math.cos((Math.PI * (y - 14)) / (HINGE - 14))) : nose.rAt(y));
  const carbon = new THREE.MeshPhysicalMaterial({ name: 'KestrelCarbon', color: 0x1b1d20, roughness: 0.46, metalness: 0.25, clearcoat: 0.55, clearcoatRoughness: 0.28, envMapIntensity: 1.15, side: THREE.DoubleSide });
  const white = paint(MAT, 'KestrelWhite', 0xe8e9e6);
  const grey = metal('KestrelGrey', 0x70757b, 0.4);
  g.add(turned(carbon, 0, HINGE - 0.9, rAt, { steps: 90, ease: 1, seg: 144 }));
  g.add(turned(white, HINGE - 0.9, HINGE, (y) => rAt(y) + 0.015, { steps: 3, ease: 1, seg: 144 }));
  // joints where the wound barrels are bonded together, and two service doors
  g.add(merge([...[6.2, 14, 22.4].map((y) => ring(y, rAt(y) + 0.005, 0.03)), ...frame(rAt, 200, 26, 1.3, 1.8), ...frame(rAt, 20, 3.4, 1.6, 1.3)], grey, 'Joints'));
  raceway(g, carbon, 180, R, 2.5, 14.5, 0.55);

  // four legs that are part of the hull; only the feet move
  const foot = 1.5;
  const feet = [];
  for (let k = 0; k < 4; k++) {
    const h = mount(g, 45 + k * 90, 0, 0);
    h.add(mark(new THREE.Mesh(sheet((u, v) => { // swells out of the hull towards the base
      const q = (u - 0.5) * Math.PI;
      const w = 0.95 * (1 - v) ** 0.5 + 0.02;
      return new THREE.Vector3(3.3 + (2.15 * (1 - v) ** 1.5 + 0.2) * Math.cos(q) ** 0.8, 12.5 * v - 0.05, -w * Math.sin(q) * (1.1 + 0.5 * (1 - v)));
    }, 28, 40), carbon)));
    const sole = mark(new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 2.0), grey));
    sole.position.set(4.35, 0, 0);
    const f = merge([new THREE.CylinderGeometry(0.24, 0.24, foot + 1.2, 24).translate(0, 0.9, 0), new THREE.CylinderGeometry(0.34, 0.34, 0.9, 24).translate(0, foot + 0.3, 0), new THREE.CylinderGeometry(0.62, 0.8, 0.26, 32).translate(0, 0.13, 0)], grey, 'Foot');
    f.position.set(4.7, -foot, 0);
    h.add(sole, f);
    feet.push(f);
  }
  // two canards below the nose steer it on the way down
  for (const az of [90, -90]) {
    const s = new THREE.Shape([[0, 0], [2.5, 0.9], [2.5, 2.3], [0, 3.5]].map(([x, y]) => new THREE.Vector2(x, y)));
    mount(g, az, rAt(27) - 0.1, 25.4).add(merge([new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 3 }).translate(0, 0, -0.08)], carbon, 'Canard'));
  }

  // ---- the beak: two halves on hinges, with the second stage hanging inside
  const inside = paint(MAT, 'KestrelInside', 0x9a9c98, { rough: 0.8, bump: 0 });
  inside.side = THREE.DoubleSide;
  const r0 = rAt(HINGE);
  const jaws = [0, 180].map((az) => {
    const h = mount(g, az, r0, HINGE);
    const p = new THREE.Group();
    p.name = `Jaw${az}`;
    const half = (gap) => (u, v) => {
      const y = HINGE + (H - HINGE) * (1 - (1 - v) ** 1.6);
      const r = Math.max(rAt(y) - gap, 0.005);
      const a = (0.5 - u) * (Math.PI - 0.008);
      return new THREE.Vector3(r * Math.cos(a) - r0, y - HINGE, r * Math.sin(a));
    };
    p.add(mark(new THREE.Mesh(sheet(half(0), 48, 56), carbon)), mark(new THREE.Mesh(sheet(half(0.09), 48, 56), inside)));
    h.add(p, merge([-0.9, 0.9].map((z) => new THREE.BoxGeometry(0.22, 0.5, 0.36).translate(0.05, 0, z)), grey, 'JawHinge'));
    return p;
  });
  const stage = new THREE.Group();
  stage.add(turned(MAT.hull, HINGE - 4, HINGE + 5.5, (y) => 2.05 * Math.sqrt(Math.max(1 - Math.max(y - HINGE - 4, 0) ** 2 / 3.2, 0.02)), { steps: 30, ease: 1, seg: 72 }));
  stage.add(merge([ring(HINGE + 4, 2.1, 0.08), new THREE.BoxGeometry(1.9, 2.4, 1.9).translate(0, HINGE + 7.0, 0)], metal('KestrelSat', 0xc9a45a, 0.35), 'Payload'));
  const deck = mark(cyl(2.7, 2.7, 0.2, 96, grey));
  deck.position.y = HINGE - 0.15;
  g.add(stage, deck);

  thrusters(g, grey, rAt, [[29.2, 45], [29.2, 135], [29.2, 225], [29.2, 315]]);
  for (const az of [-10, 170]) lettering(g, 'KESTREL', { rAt, az, y: 17, size: 1.9, color: '#e9ebee' });
  engineBay(g, MAT, 3.4, rings, R);
  const { gimbals, bodies } = engineSet(g, rings);
  function pose({ fx = {}, legsDown = 1 }) {
    for (const j of jaws) j.rotation.z = -(fx.open || 0) * 1.25;
    stage.visible = (fx.out || 0) < 400;
    stage.position.y = fx.out || 0;
    for (const f of feet) f.position.y = -foot + (1 - legsDown) * (foot - 0.1);
  }
  pose({});
  return bareShip(g, { foot, pose, gimbals, bodies, wide: 15, show: { legsDown: 1 } });
}
