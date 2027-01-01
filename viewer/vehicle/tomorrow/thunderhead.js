/* Thunderhead: a plate, two sets of shock absorbers, and a ship on top. */
import * as THREE from 'three';
import { bareShip, cyl, bluntOgive } from '../hull.js';
import { turned, steps } from '../shell.js';
import { skin, metal, glow, shine, ring, bar, pt, windows, merge, mark, mount, TAU } from './kit.js';
import { paint, noseOf, thrusters, frame, raceway, lettering } from './real.js';
import { kick } from '../../flights/tomorrow.js';

export const PLATE = { r: 13, rest: 1.6 };
const BASE = 21; // where the hull begins, above the pistons

export function thunderhead(MAT, H) {
  const g = new THREE.Group();
  const white = paint(MAT, 'ThunderHull', 0xdcddd8, { rough: 0.55 });
  const orange = paint(MAT, 'ThunderOrange', 0xc2491c, { rough: 0.55 });
  const grey = metal('ThunderGrey', 0x7d8288, 0.42);
  const iron = skin('ThunderIron', 0x54575c, { seed: 53, cols: 18, rows: 3, rough: 0.5, metal: 0.9, coat: 0, tall: 8, around: 2, unit: 1 });
  const chrome = metal('ThunderChrome', 0xe9edf2, 0.07);
  const dark = metal('ThunderDark', 0x26282c, 0.5);

  // ---- the plate: thick in the middle, thin at the rim
  const plate = new THREE.Group();
  plate.name = 'PusherPlate';
  g.add(plate);
  const face = [[0.01, 0.0], [5, 0.05], [10, 0.35], [12.8, 0.8], [13, 1.0], [12.8, 1.25], [9, 1.9], [5.5, 2.4], [0.01, 2.5]].map(([r, y]) => new THREE.Vector2(r, y));
  const heat = new THREE.MeshStandardMaterial({ name: 'ThunderPlate', color: 0x6a6c70, roughness: 0.42, metalness: 1, emissive: 0xffffff, emissiveIntensity: 0 });
  plate.add(mark(new THREE.Mesh(new THREE.LatheGeometry(face, 160), heat)));
  const web = [];
  for (let i = 0; i < 24; i++) web.push(new THREE.BoxGeometry(0.22, 1.0, 7.2).rotateX(0.13).translate(0, 1.95, 8.4).rotateY((i / 24) * TAU));
  for (const r of [6.2, 9.2, 11.8]) web.push(ring(1.9 - (r - 6) * 0.11, r, 0.16, 120, 8));
  plate.add(merge(web, iron, 'PlateWeb'));

  // ---- gas bags on the plate, and the ring that the pistons push on
  const bags = new THREE.Group();
  g.add(bags);
  const cloth = new THREE.MeshStandardMaterial({ name: 'ThunderBag', color: 0xb98a3e, roughness: 0.72, metalness: 0.1 });
  const coils = [];
  for (let i = 0; i < 4; i++) coils.push(mark(new THREE.Mesh(new THREE.TorusGeometry(6.4 - i * 0.25, 0.52, 18, 120).rotateX(Math.PI / 2), cloth)));
  bags.add(...coils);
  const middle = new THREE.Group();
  middle.add(merge([ring(0, 5.7, 0.5), ring(0.5, 4.0, 0.3), ...Array.from({ length: 6 }, (_, i) => bar(pt(1, (i / 6) * TAU, 0.3), pt(5.7, (i / 6) * TAU, 0), 0.34))], iron, 'PushRing'));
  g.add(middle);

  // ---- six pistons: chrome rods that slide into fixed sleeves
  const rods = [];
  const sleeves = [];
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * TAU;
    rods.push(new THREE.CylinderGeometry(0.44, 0.44, 13, 28).translate(5.2 * Math.sin(a), 6.5, 5.2 * Math.cos(a)));
    sleeves.push(new THREE.CylinderGeometry(0.86, 0.78, 9.6, 28).translate(5.2 * Math.sin(a), 17.4, 5.2 * Math.cos(a)));
    sleeves.push(new THREE.TorusGeometry(0.9, 0.14, 10, 28).rotateX(Math.PI / 2).translate(5.2 * Math.sin(a), 12.7, 5.2 * Math.cos(a)));
    const b = (i / 6) * TAU;
    sleeves.push(bar(pt(4.4, b, 13.4), pt(6.8, b, BASE + 0.4), 0.2), bar(pt(5.2, a, 20), pt(5.2, a + TAU / 6, 14), 0.13), bar(pt(5.2, a, 14), pt(5.2, a + TAU / 6, 20), 0.13));
  }
  const rod = merge(rods, chrome, 'Pistons');
  middle.add(rod);
  g.add(merge(sleeves, iron, 'PistonSleeves'));
  // the tube the fuel beads are shot through, down the middle
  g.add(merge([new THREE.CylinderGeometry(0.9, 1.15, 12, 32, 1, true).translate(0, 15.5, 0), ring(9.5, 1.15, 0.16, 48)], dark, 'PulseGun'));

  // ---- hull: shoulder, six magazines of beads, crew decks, and the cargo on top
  const rHull = steps([[BASE, 6.9], [BASE + 1.2, 7.5], [56, 7.5], [60, 6.3], [64, 6.3]]);
  g.add(turned(white, BASE, 64, rHull, { steps: 120, ease: 1 }));
  const floor = mark(cyl(7.0, 7.0, 0.5, 96, dark));
  floor.position.y = BASE + 0.1;
  g.add(floor);
  for (const [y0, y1] of [[BASE + 1.4, BASE + 2.4], [44, 44.7]]) g.add(turned(orange, y0, y1, () => 7.54, { steps: 4, ease: 1 }));
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * TAU;
    const drum = new THREE.Group();
    drum.position.copy(pt(7.9, a, 0));
    drum.add(turned(white, 27, 42, (y) => 1.75 * Math.sqrt(Math.max(1 - Math.max(Math.abs(y - 34.5) - 6.2, 0) ** 2 / 1.7, 0.0001)), { steps: 60, seg: 48, ease: 1 }));
    drum.add(merge([ring(30, 1.8, 0.1, 48), ring(39, 1.8, 0.1, 48), new THREE.BoxGeometry(0.5, 12, 0.5).translate(0, 34.5, 1.7).rotateY(a)], dark, 'DrumBands'));
    g.add(drum);
  }
  // joints, doors and a white radiator between every two magazines higher up
  const body = () => 7.5;
  g.add(merge([...[45.6, 50.8, 55.7].map((y) => ring(y, 7.51, 0.06)), ...frame(body, 180, 48.2, 2.0, 2.8, 0.07), ...frame(body, 40, 48.2, 3.2, 3.2, 0.06), ...frame(body, 300, 48.2, 3.2, 3.2, 0.06), ...frame(body, 0, 24.6, 2.4, 1.6, 0.06)], grey, 'Joints'));
  const fins = [];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; for (let k = -3; k <= 3; k++) fins.push(new THREE.BoxGeometry(0.06, 13, 0.34).translate(0, 34.5, 7.6).rotateY(a + k * 0.035)); }
  g.add(merge(fins, grey, 'Radiators'));
  thrusters(g, grey, body, [[54.4, 0], [54.4, 90], [54.4, 180], [54.4, 270]]);
  for (const az of [75, 255]) raceway(g, grey, az, 7.5, 45.8, 55.4, 0.7);
  const lamp = glow('ThunderWindows', 0xffe2b0);
  g.add(merge([49, 53].flatMap((y) => windows(() => 7.5, y, { n: 12, from: y > 50 ? 1.9 : 3.6, to: y > 50 ? 4.4 : 4.9, w: 0.4, h: 0.6 })), lamp, 'Windows'));

  // crew dome that closes the ship once the cargo has gone
  const dome = bluntOgive(63.6, 7.5, 6.1, 2.6);
  g.add(turned(iron, 63.6, 71.1, dome.rAt, { steps: 40 }));
  const eye = mark(new THREE.Mesh(new THREE.SphereGeometry(1.5, 32, 16, 0, TAU, 0, Math.PI / 2), MAT.glass));
  eye.position.y = 70.2;
  g.add(eye);

  // ---- cargo: a small town with its own nose
  const cargo = new THREE.Group();
  const nose = noseOf(74, H, 6.3, 2, 0.55);
  cargo.add(turned(white, 64.1, H, nose, { steps: 90 }));
  cargo.add(turned(orange, 73.2, 74.2, () => 6.34, { steps: 3, ease: 1 }));
  cargo.add(merge(windows(() => 6.3, 70.6, { n: 12, w: 0.5, h: 0.8 }), lamp, 'TownWindows'));
  cargo.add(merge([ring(64.2, 6.33, 0.1), ring(69, 6.31, 0.05), ...frame(() => 6.3, 200, 66.6, 2.6, 3.0, 0.07), ...frame(() => 6.3, 60, 66.6, 2.6, 3.0, 0.07)], grey, 'TownLines'));
  for (const az of [-8, 150]) lettering(cargo, 'THUNDERHEAD', { rAt: nose, az, y: 72, size: 1.7 });
  g.add(cargo);

  // ---- dish, mast and beacon
  const mast = mount(g, 200, 7.5, 58);
  mast.add(merge([bar(new THREE.Vector3(-0.6, 0, 0), new THREE.Vector3(2.6, 1.6, 0), 0.14), new THREE.SphereGeometry(1.5, 32, 10, 0, TAU, 0, 1.0).rotateZ(-0.9).translate(1.9, 1.0, 0)], chrome, 'Dish'));
  const beacon = glow('ThunderBeacon');
  g.add(merge([0, 1, 2].map((i) => new THREE.SphereGeometry(0.22, 12, 8).translate(...pt(7.7, (i / 3) * TAU, 57).toArray())), beacon, 'Beacons'));

  const foot = 0.8;
  const studs = [];
  for (let i = 0; i < 8; i++) studs.push(new THREE.CylinderGeometry(0.5, 0.7, foot, 20).translate(...pt(10.5, (i / 8) * TAU, -foot / 2 + 0.25).toArray()));
  plate.add(merge(studs, dark, 'PlateFeet'));

  function pose({ fx = {}, t = 0 }) {
    const { pulse = 0, out = 0 } = fx;
    const { up, flash } = kick(t, pulse);
    plate.position.y = up;
    // the bags take the first metre or so, the pistons the rest
    const squash = Math.min(up, 1.5);
    const floor1 = 6.6 + up - squash;
    middle.position.y = floor1;
    coils.forEach((c, i) => { c.position.y = up + 2.9 + ((floor1 - up - 3.4) * (i + 0.5)) / 4; c.scale.y = Math.max((floor1 - up - 3.4) / 3.2, 0.3); });
    rod.position.y = 0;
    heat.emissive.setRGB(1, 0.42, 0.18);
    heat.emissiveIntensity = pulse * 0.5 + flash * 5;
    cargo.visible = out < 400;
    cargo.position.y = out;
    shine(beacon, [1, 0.15, 0.1], (t % 1.6 + 1.6) % 1.6 < 0.12 ? 9 : 0.15);
  }
  pose({});
  return bareShip(g, { foot, pose, wide: 30, show: { fx: { pulse: 0 }, legsDown: 1 } });
}
