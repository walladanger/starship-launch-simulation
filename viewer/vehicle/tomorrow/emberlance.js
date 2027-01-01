/* Emberlance: a blunt cone on a glowing plug. Twenty-four chambers fire down the
 * plug's side; the nose is six petals round the cargo. */
import * as THREE from 'three';
import { bareShip, cyl } from '../hull.js';
import { turned } from '../shell.js';
import { metal, glow, shine, ring, bar, pt, legs, windows, sheet, merge, mark, mount, TAU } from './kit.js';
import { paint, alloy, thrusters, frame, raceway, lettering } from './real.js';
import { blackbody } from '../../ships/heliotrope.js';

const LIP = 6.5; // the hull starts here; below it is the plug
const HINGE = 27;
export const PLUG = { top: 6.6, low: 0.5, wide: 4.9, tip: 1.3 };
export const plugR = (y) => PLUG.tip + (PLUG.wide - PLUG.tip) * Math.min(Math.max((y - PLUG.low) / (PLUG.top - PLUG.low), 0), 1) ** 1.6;

function plugHeat() {
  const c = document.createElement('canvas');
  c.width = 768; c.height = 128;
  const g = c.getContext('2d');
  const up = g.createLinearGradient(0, 128, 0, 0); // v runs up the plug
  up.addColorStop(0, '#5c5c5c'); up.addColorStop(0.55, '#a8a8a8'); up.addColorStop(0.92, '#ffffff'); up.addColorStop(1, '#808080');
  g.fillStyle = up; g.fillRect(0, 0, 768, 128);
  for (let i = 0; i < 24; i++) { const s = g.createLinearGradient(i * 32, 0, i * 32 + 32, 0); s.addColorStop(0, 'rgba(0,0,0,.62)'); s.addColorStop(0.5, 'rgba(0,0,0,0)'); s.addColorStop(1, 'rgba(0,0,0,.62)'); g.fillStyle = s; g.fillRect(i * 32, 0, 32, 128); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

export function emberlance(MAT, H) {
  const g = new THREE.Group();
  const rAt = (y) => (y < LIP + 1.2 ? 7 : 7 * Math.max(1 - (y - LIP - 1.2) / (H - LIP - 1.2), 0) ** 0.62);
  const shell = alloy(MAT, 'EmberHull', 0xb0765a);
  const pale = paint(MAT, 'EmberNose', 0xe9e8e3, { bump: 0 });
  const dark = metal('EmberDark', 0x2a2624, 0.42);
  const copper = metal('EmberCopper', 0xd98a5b, 0.2);
  g.add(turned(shell, LIP, HINGE, rAt, { steps: 90, seg: 144, ease: 1 }));

  // ---- the plug, and the chambers that wash it with fire
  const pts = [new THREE.Vector2(0.01, PLUG.low), new THREE.Vector2(PLUG.tip, PLUG.low)];
  for (let i = 1; i <= 40; i++) { const y = PLUG.low + ((PLUG.top - PLUG.low) * i) / 40; pts.push(new THREE.Vector2(plugR(y), y)); }
  const hot = new THREE.MeshStandardMaterial({ name: 'EmberPlug', color: 0xa06a48, roughness: 0.42, metalness: 1, emissive: 0xffffff, emissiveMap: plugHeat(), emissiveIntensity: 0 });
  g.add(mark(new THREE.Mesh(new THREE.LatheGeometry(pts, 144), hot)));
  // cooling channels down the plug
  g.add(merge(Array.from({ length: 48 }, (_, i) => { const a = (i / 48) * TAU; return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, k) => { const y = PLUG.low + ((PLUG.top - PLUG.low) * k) / 11; return pt(plugR(y) + 0.01, a, y); })), 16, 0.045, 5); }), copper, 'PlugChannels'));
  const cells = [];
  const throats = [];
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * TAU;
    cells.push(new THREE.LatheGeometry([[0.24, 0.75], [0.34, 0.6], [0.34, 0.25], [0.2, 0.05], [0.36, -0.25], [0.56, -0.62], [0.52, -0.62], [0.3, -0.2]].map(([r, y]) => new THREE.Vector2(r, y)), 24).rotateX(0.30).translate(0, 6.35, 5.95).rotateY(a));
    cells.push(bar(pt(6.15, a + 0.06, 6.3), pt(6.45, a + 0.09, 7.1), 0.06), bar(pt(5.6, a - 0.05, 6.6), pt(5.2, a - 0.05, 7.1), 0.09));
    throats.push(new THREE.CylinderGeometry(0.44, 0.44, 0.03, 20).rotateX(0.30).translate(0, 5.78, 5.76).rotateY(a));
  }
  cells.push(ring(6.9, 6.35, 0.62, 144), ring(LIP + 0.1, 6.95, 0.2));
  g.add(merge(cells, dark, 'Chambers'));
  const throat = glow('EmberThroats');
  g.add(merge(throats, throat, 'Throats'));
  const deck = mark(cyl(6.9, 6.9, 0.2, 96, dark), false);
  deck.position.y = LIP + 0.75;
  g.add(deck);

  // ---- bands, pipes and strakes
  const steel = metal('EmberSteel', 0x84898e, 0.38);
  g.add(merge([ring(LIP + 1.25, 7.02, 0.07), ring(14.6, rAt(14.6) + 0.01, 0.05), ring(HINGE - 0.12, rAt(HINGE) + 0.03, 0.12), ...frame(rAt, 25, 11, 1.6, 1.6), ...frame(rAt, 200, 20.6, 2.2, 3.0), ...frame(rAt, 155, 10, 1.3, 1.6)], steel, 'Joints'));
  thrusters(g, steel, rAt, [[24.6, 30], [24.6, 120], [24.6, 210], [24.6, 300]]);
  for (const az of [-8, 172]) lettering(g, 'EMBERLANCE', { rAt, az, y: 16.4, size: 1.5, color: '#f3efe8' });
  for (const az of [75, 255]) { // pipes from the tank's top to the ring of chambers
    const list = [-0.05, 0.05].map((d) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 20 }, (_, i) => { const y = LIP + 1.4 + (i * 16) / 19; return pt(rAt(y) + 0.12, (az * Math.PI) / 180 + d, y); })), 40, 0.13, 10));
    g.add(merge(list, steel, 'FeedPipes'));
  }
  for (let k = 0; k < 4; k++) {
    const h = mount(g, 45 + k * 90, 0, 0);
    const fin = new THREE.Shape([[rAt(7.8) - 0.3, 7.8], [8.5, 7.3], [8.6, 9.0], [rAt(16) - 0.1, 16]].map(([x, y]) => new THREE.Vector2(x, y)));
    h.add(merge([new THREE.ExtrudeGeometry(fin, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2 }).translate(0, 0, -0.15)], steel, 'Strake'));
  }
  const lamp = glow('EmberWindows', 0xffd9a0);
  g.add(merge(windows(rAt, 23.4, { n: 7, from: 2.75, to: 4.25, w: 0.34, h: 0.46 }).filter((_, i) => i !== 3), lamp, 'Windows'));

  // ---- cargo bay and petals
  const floor = mark(cyl(rAt(HINGE) - 0.2, rAt(HINGE) - 0.2, 0.3, 96, dark));
  floor.position.y = HINGE - 0.1;
  g.add(floor);
  const foil = metal('EmberFoil', 0xe0a040, 0.32, { side: THREE.BackSide });
  const rh = rAt(HINGE);
  const petals = [];
  for (let k = 0; k < 6; k++) {
    const h = mount(g, k * 60, rh, HINGE);
    const pivot = new THREE.Group();
    pivot.name = `Petal${k + 1}`;
    h.add(pivot);
    const leaf = (out) => (u, v) => {
      const y = HINGE + (H - HINGE) * (1 - (1 - v) ** 1.7);
      const r = Math.max(rAt(y) - out, 0.01);
      const a = (0.5 - u) * (TAU / 6 - 0.012);
      return new THREE.Vector3(r * Math.cos(a) - rh, y - HINGE, r * Math.sin(a));
    };
    pivot.add(mark(new THREE.Mesh(sheet(leaf(0), 16, 40), pale)));
    pivot.add(mark(new THREE.Mesh(sheet(leaf(0.24), 16, 40), foil)));
    const edge = [];
    for (const u of [0, 1]) edge.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 30 }, (_, i) => leaf(0.12)(u, i / 29))), 40, 0.12, 8));
    pivot.add(merge(edge, steel, 'PetalEdge'));
    h.add(merge([new THREE.CylinderGeometry(0.2, 0.2, 1.8, 16).rotateX(Math.PI / 2)], dark, 'PetalHinge'));
    petals.push(pivot);
  }
  // five gold mirror segments for a telescope
  const gold = metal('MirrorGold', 0xffcf6a, 0.06);
  const cargo = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const m = mark(new THREE.Mesh(new THREE.CylinderGeometry(3.5, 3.5, 0.16, 6), gold));
    m.position.y = HINGE + 2.2 + i * 1.5;
    m.add(merge([new THREE.CylinderGeometry(0.5, 0.9, 0.9, 12).translate(0, -0.5, 0), ...[0, 1, 2].map((k) => bar6(k))], dark, 'Backing'));
    cargo.add(m);
  }
  g.add(cargo);

  const foot = 1.6;
  const stand = legs(g, steel, dark, { n: 4, az: 0, r: 6.5, y: 7.4, foot, splay: 0.9, thick: 0.34, pad: 1.0 });

  function pose({ fx = {}, legsDown = 1, t = 0 }) {
    const { open = 0, out = 0, plug = 0, spark = 0 } = fx;
    for (const p of petals) p.rotation.z = -open * 1.95;
    cargo.visible = out < 400;
    cargo.children.forEach((m, i) => { m.position.y = HINGE + 2.2 + i * 1.5 + out * (1 + 0.16 * i); m.rotation.y = 0.06 * Math.min(out, 60) * (i % 2 ? 1 : -1); });
    const [r, gr, b] = blackbody(1150 + 900 * plug);
    hot.emissive.setRGB(r, gr, b);
    hot.emissiveIntensity = plug > 0.01 ? 0.9 : 0;
    shine(throat, [1, 0.42, 0.34], 0.03 + 7 * spark * (0.9 + 0.1 * Math.sin(t * 41)));
    stand(legsDown);
  }
  pose({});
  return bareShip(g, { foot, pose, wide: 20, show: { fx: { open: 0, plug: 0, spark: 0 }, legsDown: 1 } });
}
const bar6 = (k) => new THREE.BoxGeometry(6.4, 0.16, 0.2).translate(0, -0.2, 0).rotateY((k * Math.PI) / 3);
