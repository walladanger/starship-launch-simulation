/* Meridian: a lifting body that takes off standing up. The hull itself is the
 * wing; the engine is one long wedge across its whole tail. */
import * as THREE from 'three';
import { bareShip } from '../hull.js';
import { bar, sheet, merge, mark, metal, glow, skin, TAU } from './kit.js';
import { paint, tiles } from './real.js';

export const TAIL = { half: 8.6, cells: 9, y: 1.9 };
const BASE = 3.0;
export function meridian(MAT, H) {
  const g = new THREE.Group();
  const wide = (y) => 10.6 * (1 - Math.min(y / H, 1) ** 1.35) ** 0.78 + 0.02;
  const deep = (y) => 3.3 * Math.min(1, 0.72 + (0.9 * y) / H) * Math.max(1 - (y / H) ** 3.2, 0) ** 0.62 + 0.02;
  /** Point on the skin: a runs all the way round, 0 = middle of the belly,
   *  which is nearly flat; the back is domed. */
  const on = (a, y, out = 0) => {
    const [w, d, c, s] = [wide(y), deep(y), Math.cos(a), Math.sin(a)];
    const x = Math.sign(s) * Math.abs(s) ** (c > 0 ? 0.62 : 0.85) * w;
    const z = c > 0 ? c ** 0.55 * d * 0.62 : c * d * 1.12 * (0.75 + 0.25 * c * c);
    const n = Math.hypot(x / (w * w), z / (d * d)) || 1;
    return new THREE.Vector3(x + (out * x) / (w * w) / n, y, z + (out * z) / (d * d) / n);
  };
  const part = (from, to) => sheet((u, v) => on(from + (to - from) * u, BASE + (H - BASE - 0.05) * (1 - (1 - v) ** 1.25)), 120, 120);
  const cloth = (name, color, o) => skin(name, color, { metal: 0.03, coat: 0, tall: 1, around: 1, unit: 1, dots: false, side: THREE.DoubleSide, ...o });
  const tile = tiles('MeridianTiles');
  tile.side = THREE.DoubleSide;
  const quilt = cloth('MeridianQuilt', 0xe6e6e1, { seed: 32, cols: 22, rows: 26, rough: 0.72, tone: 0.07, seam: 0.22 });
  const grey = metal('MeridianGrey', 0x868c93, 0.38);
  const dark = metal('MeridianDark', 0x2a2d32, 0.5, { side: THREE.DoubleSide });
  const EDGE = Math.PI * 0.56; // the tiles wrap a little way round the edge
  const under = part(-EDGE, EDGE);
  const P = under.attributes.position;
  for (let i = 0; i < P.count; i++) under.attributes.uv.setXY(i, P.getX(i), P.getY(i)); // metres, as the tiles want them
  g.add(mark(new THREE.Mesh(under, tile)), mark(new THREE.Mesh(part(EDGE, TAU - EDGE), quilt)));
  g.add(mark(new THREE.Mesh(sheet((u, v) => on(u * TAU, H - 2.6 + 2.56 * v, 0.03), 72, 20), dark))); // nose cap of reinforced carbon
  const line = (pts, r = 0.05) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, r, 6);
  const back = (a, y) => on(Math.PI + a, y, 0.03);
  const seams = [-1, 1].map((s) => line(Array.from({ length: 40 }, (_, i) => on(s * EDGE, BASE + ((H - 4 - BASE) * i) / 39, 0.02))));
  for (const a of [-0.62, 0, 0.62]) seams.push(line(Array.from({ length: 20 }, (_, i) => back(a, 10 + (i * 17) / 19)))); // cargo doors
  for (const y of [10, 18.5, 27]) seams.push(line(Array.from({ length: 20 }, (_, i) => back(-0.62 + (1.24 * i) / 19, y))));
  g.add(merge(seams, grey, 'Seams'));

  // ---- base: closeout, the wedge engine, and two rows of chambers above it
  g.add(mark(new THREE.Mesh(sheet((u, v) => on(u * TAU, BASE).lerp(new THREE.Vector3(0, BASE, 0), v), 120, 4), dark)));
  const W = TAIL.half;
  const wedge = new THREE.Shape([[1.25, BASE], [1.15, 1.9], [0.72, 0.9], [0.34, 0.15], [-0.34, 0.15], [-0.72, 0.9], [-1.15, 1.9], [-1.25, BASE]].map(([z, y]) => new THREE.Vector2(z, y)));
  const ramp = new THREE.MeshPhysicalMaterial({ name: 'MeridianRamp', color: 0xb07a52, roughness: 0.34, metalness: 1, envMapIntensity: 1.2, emissive: 0xff5a20, emissiveIntensity: 0 });
  g.add(merge([new THREE.ExtrudeGeometry(wedge, { depth: 2 * W, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-W, 0, 0)], ramp, 'Aerospike'));
  const cells = [];
  const mouths = [];
  const pitch = (2 * W) / TAIL.cells;
  for (const s of [-1, 1]) {
    for (let i = 0; i < TAIL.cells; i++) {
      const x = -W + (i + 0.5) * pitch;
      cells.push(new THREE.BoxGeometry(pitch - 0.16, 1.0, 0.62).rotateX(s * 0.3).translate(x, 2.55, s * 1.62));
      mouths.push(new THREE.BoxGeometry(pitch - 0.34, 0.05, 0.42).rotateX(s * 0.3).translate(x, 2.05, s * 1.47));
    }
    for (let i = 0; i <= 18; i++) cells.push(bar(new THREE.Vector3(-W + (i * W) / 9, BASE, s * 1.22), new THREE.Vector3(-W + (i * W) / 9, 0.25, s * 0.37), 0.03, 0.03, 5));
    cells.push(new THREE.BoxGeometry(0.3, 2.9, 2.6).translate(s * (W + 0.15), 1.6, 0));
  }
  g.add(merge(cells, grey, 'ThrustCells'));
  const fire = glow('MeridianMouths');
  g.add(merge(mouths, fire, 'CellMouths'));

  // ---- fins: a canted pair at the sides, two upright ones on the back
  const white = paint(MAT, 'MeridianWhite', 0xe6e6e1, { bump: 0 });
  const slab = (pts, thick) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: thick, bevelEnabled: true, bevelThickness: 0.14, bevelSize: 0.14, bevelSegments: 3 }).translate(0, 0, -thick / 2);
  for (const s of [-1, 1]) {
    const side = new THREE.Group();
    side.add(merge([slab([[0, 3.6], [7.2, 2.7], [7.9, 5.2], [0.2, 14.5]], 0.5)], white, 'SideFin'), merge([slab([[0.5, 1.9], [7.0, 1.1], [7.2, 2.4], [0.5, 3.3]], 0.3)], dark, 'Elevon'));
    side.position.set(s * 9.0, 0, -0.2);
    side.rotation.y = s > 0 ? 0.62 : Math.PI - 0.62; // leaning up, away from the belly
    const tail = new THREE.Group();
    tail.add(merge([slab([[0, 4.1], [4.2, 3.0], [4.8, 5.2], [0.1, 10.5]], 0.34)], white, 'Tail'), merge([slab([[0.4, 2.7], [4.0, 1.7], [4.1, 2.7], [0.4, 3.8]], 0.2)], dark, 'Rudder'));
    tail.position.set(s * 4.1, 0, -2.5);
    tail.rotation.y = Math.PI / 2 - s * 0.16;
    g.add(side, tail);
  }
  g.add(merge([-1, 1].map((s) => new THREE.BoxGeometry(4.6, 3.0, 0.34).rotateX(-0.06).translate(s * 3.9, 2.6, deep(3) * 0.62 + 0.15)), dark, 'BodyFlaps'));
  // cockpit windows and the thrusters in front of them
  const glass = MAT.glass.clone();
  glass.side = THREE.DoubleSide;
  for (const a of [-0.34, -0.115, 0.115, 0.34]) g.add(new THREE.Mesh(sheet((u, v) => on(Math.PI + a + (u - 0.5) * 0.19, 31.6 + 1.5 * v, 0.05), 6, 6), glass));
  g.add(merge([0, 1, 2].flatMap((i) => [-1, 1].map((s) => { const p = on(Math.PI + s * 0.9, 33.4 + i * 0.7); return new THREE.CylinderGeometry(0.16, 0.2, 0.2, 16).rotateZ(Math.PI / 2).translate(p.x, p.y, p.z); })), dark, 'Thrusters'));

  // ---- four legs out of doors in the base
  const foot = 2.4;
  const v = (y) => new THREE.Vector3(0, y, 0);
  const legs = [[6.9, 2.1], [-6.9, 2.1], [6.9, -2.5], [-6.9, -2.5]].map(([x, z]) => {
    const q = merge([bar(v(BASE + foot), v(0.3), 0.24, 0.18, 20), bar(v(BASE + foot), v(2.2), 0.34, 0.34, 20), new THREE.CylinderGeometry(0.62, 0.85, 0.3, 32).translate(0, 0.15, 0)], grey, 'Leg');
    q.position.set(x, -foot, z);
    g.add(q);
    return q;
  });
  function pose({ legsDown = 1, thr = 0 }) {
    for (const q of legs) { q.visible = legsDown > 0.02; q.position.y = -foot + (1 - legsDown) * (foot + 3); }
    ramp.emissiveIntensity = 0.5 * thr;
    fire.color.setRGB(0.05 + 7 * thr, 0.045 + 5 * thr, 0.045 + 8 * thr);
  }
  pose({});
  return bareShip(g, { foot, pose, wide: 33, show: { legsDown: 1 } });
}
