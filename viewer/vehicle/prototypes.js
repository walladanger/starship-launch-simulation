/* The steel prototypes that flew by themselves: Starhopper, the two tanks that
 * hopped, and the tall ones that fell on their bellies. y = 0 is the bottom of
 * the hull; `foot` is how far the legs reach below it. */
import * as THREE from 'three';
import { hullBarrel, film } from './skin.js';
import { flap, chine, merge } from './parts.js';
import { TAU, D2R, mark, bluntOgive, mount, engineBay, engineSet, bareShip } from './hull.js';
import { turned, patch } from './shell.js';

const R = 4.5;

const ring = (y, r, thick) => new THREE.TorusGeometry(r, thick, 8, 96).rotateX(Math.PI / 2).translate(0, y, 0);
function dome(g, mat, y, r, flat) {
  const d = mark(new THREE.Mesh(new THREE.SphereGeometry(r, 72, 18, 0, TAU, 0, Math.PI / 2), mat));
  d.scale.y = flat;
  d.position.y = y;
  g.add(d);
}

/* Six short legs folded out under the skirt. */
function smallLegs(g, MAT, foot) {
  const geos = [];
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * TAU;
    geos.push(new THREE.BoxGeometry(0.42, foot + 0.9, 0.16).rotateX(-0.12).translate(0, (0.9 - foot) / 2, R - 0.16).rotateY(a));
    geos.push(new THREE.BoxGeometry(0.8, 0.14, 0.62).translate(0, 0.07 - foot, R - 0.02).rotateY(a));
    geos.push(new THREE.CylinderGeometry(0.06, 0.06, foot + 0.7, 8).rotateX(0.35).translate(0, (0.7 - foot) / 2, R - 0.55).rotateY(a));
  }
  g.add(merge(geos, MAT.fitting, 'Legs'));
}

export function hopper(MAT, H, rings) {
  const g = new THREE.Group();
  const base = 4.2; // the hull starts here, on its three legs
  const top = H - 2.2;
  g.add(hullBarrel(base, top, R, MAT.hull));
  dome(g, MAT.hull, top, R - 0.02, 0.4);
  const under = mark(new THREE.Mesh(new THREE.SphereGeometry(R - 0.03, 72, 18, 0, TAU, 0, Math.PI / 2), MAT.bayWall));
  under.scale.y = -0.3;
  under.position.y = base + 0.05;
  g.add(under);

  // three fat legs, standing half inside the hull line, with cone tops
  for (const az of [60, 180, 300]) {
    const leg = new THREE.Group();
    leg.add(turned(MAT.hull, 1.0, 13.6, (y) => (y < 11 ? 1.15 : 1.15 * (1 - (y - 11) / 2.75)), { steps: 40, seg: 48, ease: 1, repeat: 0.25 }));
    const steel = [
      new THREE.CylinderGeometry(0.5, 0.95, 0.9, 32).translate(0, 0.62, 0),
      new THREE.CylinderGeometry(1.25, 1.35, 0.2, 40).translate(0, 0.1, 0),
    ];
    for (const s of [-1, 1]) for (const y of [4.8, 7.4, 10]) steel.push(new THREE.BoxGeometry(1.5, 0.34, 0.3).translate(-0.7, y, s * 0.95));
    leg.add(merge(steel, MAT.fitting, 'LegSteel'));
    mount(g, az, R + 0.35, 0, leg);
  }

  // on top: gas bottles, thruster packs, lines and an aerial
  const kit = [];
  for (let i = 0; i < 8; i++) kit.push(new THREE.CapsuleGeometry(0.28, 1.5, 8, 20).rotateZ(Math.PI / 2).translate(0, top + 1.35, 2.4).rotateY((i / 8) * TAU));
  for (const a of [0, 120, 240]) {
    kit.push(new THREE.BoxGeometry(1.3, 0.8, 0.5).translate(0, top - 0.8, R + 0.22).rotateY(a * D2R));
    for (const s of [-1, 1]) kit.push(new THREE.CylinderGeometry(0.1, 0.2, 0.36, 16).rotateZ(s * Math.PI / 2).translate(s * 0.8, top - 0.8, R + 0.25).rotateY(a * D2R));
  }
  kit.push(new THREE.CylinderGeometry(0.03, 0.05, 1.0, 8).translate(0.4, H - 0.5, 0));
  kit.push(ring(top, R + 0.02, 0.06), ring(base, R + 0.02, 0.07));
  g.add(merge(kit, MAT.fitting, 'TopKit'));
  mount(g, 118, R, base + 0.4, chine(MAT.fitting, 'Raceway', top - base - 1.4, 0.45, 0.2, 0.6));

  const { gimbals, bodies } = engineSet(g, rings, 1.3);
  const frost = [film('ShipFrost', base + 0.6, top - 4.6, R + 0.012, MAT.shipFrost)];
  const soot = [film('ShipSoot', base, 12, R + 0.009, MAT.shipSoot)];
  g.add(...frost, ...soot);
  return bareShip(g, { gimbals, bodies, frost, soot, foot: 0, engineY: 1.3 });
}

export function tankShip(MAT, H, rings) {
  const g = new THREE.Group();
  const top = H - 5;
  const foot = 1.7;
  g.add(hullBarrel(0, top, R, MAT.hull));
  dome(g, MAT.hull, top, R - 0.02, 0.42);
  // the mass simulator: a drum of rolled steel standing on the dome
  const m = [ring(top + 2.1, 2.75, 0.12), ring(H - 0.1, 2.65, 0.1)];
  for (let i = 0; i < 12; i++) m.push(new THREE.BoxGeometry(0.12, 1.9, 0.12).translate(0, top + 1.3, 2.7).rotateY((i / 12) * TAU));
  g.add(merge(m, MAT.fitting, 'MassFrame'));
  g.add(turned(MAT.hull, top + 2.1, H, () => 2.6, { steps: 6, ease: 1, repeat: 0.5 }));
  dome(g, MAT.hull, H - 0.01, 2.58, 0.02);
  const kit = [];
  for (const a of [45, 165, 285]) kit.push(new THREE.BoxGeometry(1.1, 0.6, 0.42).translate(0, top - 1, R + 0.2).rotateY(a * D2R));
  for (let i = 0; i < 6; i++) kit.push(new THREE.CapsuleGeometry(0.22, 1.2, 8, 16).translate(0, 3.2, R + 0.24).rotateY((200 + i * 7) * D2R));
  g.add(merge(kit, MAT.fitting, 'TankKit'));
  mount(g, 150, R, 1.2, chine(MAT.fitting, 'Raceway', top - 3, 0.5, 0.2, 0.8));
  smallLegs(g, MAT, foot);
  engineBay(g, MAT, 5.0, rings);
  const { gimbals, bodies } = engineSet(g, rings);
  const frost = [film('ShipFrost', 3.4, 14.6, R + 0.012, MAT.shipFrost), film('ShipFrost', 15.6, top - 1.2, R + 0.012, MAT.shipFrost)];
  const soot = [film('ShipSoot', 0.05, 9, R + 0.009, MAT.shipSoot)];
  g.add(...frost, ...soot);
  return bareShip(g, { gimbals, bodies, frost, soot, foot });
}

/** tiled: SN15 carried a wide patch of trial tiles on its belly. */
export function tallProto(MAT, H, rings, tiled) {
  const g = new THREE.Group();
  const noseBase = H - 14.6;
  const foot = 1.7;
  const nose = bluntOgive(noseBase, H - noseBase, R);
  const rAt = (y) => (y < noseBase ? R : nose.rAt(y));
  g.add(hullBarrel(0, noseBase, R, MAT.hull), turned(MAT.hull, noseBase, H, nose.rAt));
  const aft = { chord: 8.4, len: 3.9, tipLow: 0.1, tipHigh: 3.6, root: 0.7, tip: 0.26 };
  const fwd = { chord: 5.4, len: 3.1, tipLow: 0.2, tipHigh: 2.6, root: 0.56, tip: 0.2 };
  for (const [name, side, y, dim] of [['FlapAftA', 1, 5.4, aft], ['FlapAftB', -1, 5.4, aft], ['FlapFwdA', 1, H - 10.7, fwd], ['FlapFwdB', -1, H - 10.7, fwd]]) {
    const h = mount(g, side * 90, rAt(y) - 0.02, y);
    if (y > noseBase) h.rotateZ(-Math.atan(nose.slopeAt(y)));
    h.add(chine(MAT.fitting, 'HingeCover', dim.chord + 0.8, 1.0, 0.46, 0.5));
    h.children[0].position.y = -(dim.chord + 0.8) / 2;
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.x = 0.3;
    h.add(pivot);
    pivot.add(flap(dim, side, MAT.fitting, MAT.fitting).panel);
  }
  // trial tiles: small patches on the early ones
  if (tiled) g.add(patch('TrialTiles', MAT.tileFar, 6, 31, () => R, () => 0.62, 0.04));
  else for (const y of [8, 21]) g.add(patch('TrialTiles', MAT.tileFar, y, y + 2.4, () => R, () => 0.2, 0.04, 12, 12));
  const kit = [];
  const put = (geo, deg) => kit.push(geo.rotateY(deg * D2R));
  for (const a of [140, 220]) put(new THREE.BoxGeometry(1.0, 0.7, 0.42).translate(0, noseBase - 1.4, R + 0.2), a);
  for (const [a, y] of [[120, 1.5], [150, 1.5], [210, 1.5], [240, 1.5], [128, 30], [232, 30]]) put(new THREE.CylinderGeometry(0.15, 0.2, 0.16, 20).rotateX(Math.PI / 2).translate(0, y, R + 0.05), a);
  if (tiled) put(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 32).rotateX(Math.PI / 2).translate(0, noseBase - 4, R + 0.06), 196); // Starlink dish
  g.add(merge(kit, MAT.fitting, 'ShipFittings'));
  mount(g, 172, R, 2.5, chine(MAT.fitting, 'Raceway', noseBase - 6, 0.6, 0.22, 0.9));
  smallLegs(g, MAT, foot);
  engineBay(g, MAT, 5.4, rings);
  const { gimbals, bodies } = engineSet(g, rings);
  const frost = [film('ShipFrost', 3.2, 17.6, R + 0.012, MAT.shipFrost), film('ShipFrost', 18.4, 26.4, R + 0.012, MAT.shipFrost)];
  const soot = [film('ShipSoot', 0.05, 11, R + 0.009, MAT.shipSoot)];
  g.add(...frost, ...soot);
  return bareShip(g, { gimbals, bodies, frost, soot, foot });
}
