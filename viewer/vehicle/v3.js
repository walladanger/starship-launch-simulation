/* Starship V3, and the longer ship that V2 shares with it.
 * Proportions taken from SpaceX's own turntable videos of the vehicle. */
import * as THREE from 'three';
import { hullBarrel, film } from './skin.js';
import { TileField } from './shield.js';
import { gridFin, chine, flap, hingeCover, merge } from './parts.js';
import { TAU, D2R, mark, cyl, at, bluntOgive, mount, engineSet, engineBay, panel } from './hull.js';
import { turned, patch, steps } from './shell.js';

const R = 4.5;

/* Straight tube between two points. */
function strut(a, b, r) {
  const d = new THREE.Vector3().subVectors(b, a);
  const g = new THREE.CylinderGeometry(r, r, d.length(), 10);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
}

export function boosterV3(MAT, H, rings) {
  const g = new THREE.Group();
  const trussFoot = H - 3.5;
  const skirt = 4.0; // hull starts here; the engines hang bare below it
  g.add(hullBarrel(skirt, trussFoot, R, MAT.hull));

  // ---- open truss: zig-zag struts between two rings, over a dome that takes the flame
  const truss = [];
  for (const [y, r] of [[trussFoot + 0.12, 0.16], [H - 0.14, 0.15]]) {
    truss.push(new THREE.TorusGeometry(R - 0.12, r, 10, 128).rotateX(Math.PI / 2).translate(0, y, 0));
  }
  const N = 24;
  for (let i = 0; i < N; i++) {
    const low = at(R - 0.14, (i / N) * 360, trussFoot + 0.15);
    for (const s of [-1, 1]) truss.push(strut(low, at(R - 0.14, ((i + s * 0.5) / N) * 360, H - 0.16), 0.095));
    // the pads the ship rests on
    truss.push(new THREE.BoxGeometry(0.42, 0.24, 0.3).translate(0, H - 0.12, R - 0.16).rotateY(((i + 0.5) / N) * TAU));
  }
  g.add(merge(truss, MAT.fitting, 'TrussRing'));
  const dome = mark(new THREE.Mesh(new THREE.SphereGeometry(R - 0.1, 72, 18, 0, TAU, 0, Math.PI / 2), MAT.fitting));
  dome.scale.y = 0.42;
  dome.position.y = trussFoot - 0.1;
  g.add(dome);
  const slots = [];
  for (let i = 0; i < 36; i++) slots.push(new THREE.BoxGeometry(0.3, 0.5, 0.05).translate(0, trussFoot - 0.55, R + 0.01).rotateY((i / 36) * TAU));
  g.add(merge(slots, MAT.skirt, 'VentSlots'));

  // ---- three large flat grid fins; the opposite two carry the catch points
  const fin = gridFin(MAT.finSteel);
  fin.scale.set(1.14, 0.62, 1.14);
  for (const [i, az] of [90, 180, 270].entries()) {
    mount(g, az, R - 0.05, H - 5.0, fin.clone()).name = `GridFin${i + 1}`;
  }
  const pins = [];
  for (const az of [90, 270]) {
    pins.push(new THREE.BoxGeometry(1.5, 0.5, 0.7).translate(0, H - 4.9, R + 0.2).rotateY(az * D2R));
    pins.push(new THREE.CylinderGeometry(0.2, 0.26, 0.5, 20).translate(0, H - 5.3, R + 0.5).rotateY(az * D2R));
  }
  g.add(merge(pins, MAT.finSteel, 'CatchPoints'));

  // ---- chines: two tall ones beside the raceway, two short ones opposite
  const blade = (len) => {
    const s = [[-0.1, 0], [0.9, 0.5], [1.05, 1.1], [1.05, len - 1.7], [0.1, len], [-0.1, len]];
    return panel(s, 0.62, MAT.fitting, 'Chine');
  };
  for (const [az, len] of [[152, 31.5], [208, 31.5], [32, 22.5], [328, 22.5]]) mount(g, az, R, 5.6, blade(len));
  mount(g, 180, R, 5.5, chine(MAT.fitting, 'Raceway', H - 13.5, 0.62, 0.22, 0.8));
  const fit = [];
  for (const [az, y0, y1] of [[0, 6, 41], [173, 44, H - 7], [186, 24, 62]]) {
    fit.push(new THREE.CylinderGeometry(0.055, 0.055, y1 - y0, 10).translate(0, (y0 + y1) / 2, R + 0.09).rotateY(az * D2R));
    for (let y = y0 + 1; y < y1; y += 3.66) fit.push(new THREE.BoxGeometry(0.24, 0.16, 0.16).translate(0, y, R + 0.06).rotateY(az * D2R));
  }
  for (const [az, y] of [[60, 39], [240, 39], [120, H - 7.4], [240, H - 7.4], [20, H - 7.4]]) {
    fit.push(new THREE.CylinderGeometry(0.17, 0.24, 0.24, 20, 1, true).rotateX(Math.PI / 2).translate(0, y, R + 0.1).rotateY(az * D2R));
  }
  g.add(merge(fit, MAT.fitting, 'BoosterFittings'));

  // ---- dark skirt with its six tapered plates, then bare engines
  const dark = [new THREE.CylinderGeometry(R + 0.06, R + 0.06, 1.5, 128, 1, true).translate(0, skirt + 0.75, 0)];
  for (let i = 0; i < 6; i++) {
    // bend the flat plate round the hull
    const grid = new THREE.PlaneGeometry(1, 1, 16, 1);
    const { position } = grid.attributes;
    for (let k = 0; k < position.count; k++) {
      const [u, v] = [position.getX(k) * 2, position.getY(k) + 0.5];
      const a = (u * (1.95 - 0.6 * v)) / R;
      position.setXYZ(k, (R + 0.07) * Math.sin(a), skirt + 1.45 + v * 1.4, (R + 0.07) * Math.cos(a));
    }
    grid.computeVertexNormals();
    dark.push(grid.rotateY(((i + 0.5) / 6) * TAU));
  }
  g.add(merge(dark, MAT.skirt, 'DarkSkirt'));
  const bay = [];
  for (let i = 0; i < 20; i++) {
    const a = ((i + 0.5) / 20) * TAU;
    bay.push(new THREE.BoxGeometry(0.5, 1.5, 0.45).translate(0, skirt - 0.5, R - 0.35).rotateY(a));
    bay.push(new THREE.CylinderGeometry(0.1, 0.1, 1.5, 8).translate(0, skirt - 0.6, R - 0.02).rotateY(a + 0.1));
  }
  for (const y of [skirt - 0.1, skirt - 1.0]) bay.push(new THREE.TorusGeometry(R - 0.12, 0.11, 8, 96).rotateX(Math.PI / 2).translate(0, y, 0));
  g.add(merge(bay, MAT.skirt, 'EngineRow'));
  const deck = mark(cyl(R - 0.05, R - 0.05, 0.2, 96, MAT.bayWall), false);
  deck.position.y = skirt - 0.05;
  g.add(deck);
  const { gimbals, bodies } = engineSet(g, rings);

  const split = H * 0.55;
  const frost = [film('BoosterFrost', 6.8, split, R + 0.012, MAT.boosterFrost), film('BoosterFrost', split + 1.4, H - 8, R + 0.012, MAT.boosterFrost)];
  const soot = [film('BoosterSoot', skirt + 0.1, 38, R + 0.009, MAT.boosterSoot)];
  g.add(...frost, ...soot);
  g.userData.gimbals = gimbals;
  return { group: g, gimbals, bodies, frost, soot };
}

/** The 52.1 m ship. v3: racing stripes of the newer one, docking ports. */
export function shipLong(MAT, rng, H, rings, v3) {
  const g = new THREE.Group();
  const noseBase = H - 12.6;
  const nose = bluntOgive(noseBase, H - noseBase, R, 0.62);
  const rAt = (y) => (y < noseBase ? R : nose.rAt(y));
  const slopeAt = (y) => (y < noseBase ? 0 : nose.slopeAt(y));
  g.add(hullBarrel(0, noseBase, R, MAT.hull), turned(MAT.hull, noseBase, H, nose.rAt));

  // the shield's edge: wide round the flaps, narrow between them, all of the tip
  const half = steps([[0, 90], [13.4, 92], [15.2, 100], [19.5, 76], [H - 15.6, 76], [H - 12.6, 104], [H - 9.3, 104], [H - 7.7, 88], [H - 5.2, 88], [H - 4.6, 180], [H, 180]].map(([y, d]) => [y, d * D2R]));
  const top = H - 0.3;
  g.add(patch('TileBacking', MAT.tileBacking, 0.5, top, rAt, half, 0.006));
  const shell = new THREE.Group();
  shell.name = 'tileShell';
  shell.add(patch('tileShell', MAT.tileFar, 0.45, H - 0.02, rAt, half, 0.042, 220));
  g.add(shell);
  const field = new TileField(rng);
  field.revolve(0.7, noseBase, rAt, slopeAt, Math.PI, half);
  field.revolve(noseBase + 0.05, top, rAt, slopeAt, Math.PI, half);

  // ---- flaps: large ones aft, small thin ones set back on the nose
  const aft = { chord: 11.4, len: 3.8, tipLow: 0.05, tipHigh: 5.0, root: 0.7, tip: 0.24 };
  const fwd = { chord: 6.4, len: 3.5, tipLow: -0.1, tipHigh: 4.2, root: 0.42, tip: 0.16 };
  for (const [name, side, y, dim, az] of [['FlapAftA', 1, 6.7, aft, 90], ['FlapAftB', -1, 6.7, aft, 90], ['FlapFwdA', 1, H - 6.8, fwd, 114], ['FlapFwdB', -1, H - 6.8, fwd, 114]]) {
    const h = mount(g, side * az, rAt(y) - 0.02, y);
    if (y > noseBase) h.rotateZ(-Math.atan(slopeAt(y)));
    const cover = hingeCover(dim.chord, side, MAT.tileFar, MAT.fitting);
    cover.scale.set(0.62, 1, 0.62);
    cover.position.x = 0.02;
    h.add(cover);
    const pivot = new THREE.Group(); // turn about Y to fold the flap
    pivot.name = name;
    pivot.position.x = 0.12;
    h.add(pivot);
    const f = flap(dim, side, MAT.tileFar, MAT.fitting);
    pivot.add(f.panel);
    g.updateMatrixWorld(true);
    const M = pivot.matrixWorld.clone();
    if (side < 0) M.multiply(new THREE.Matrix4().makeScale(1, 1, -1));
    field.plane(M, f.box, f.inside, f.zAt, pivot);
  }
  const tiles = field.build(MAT.tile);
  for (const m of tiles) m.visible = false;
  g.add(tiles[0]); // the others are on their flaps already

  // ---- leeward side: two long raceways, vents, hinge brackets, lifting points
  const fit = [];
  const put = (geo, deg) => fit.push(geo.rotateY(deg * D2R));
  for (const a of [167, 193]) mount(g, a, R, 4.2, chine(MAT.fitting, 'Raceway', 30, 0.5, 0.2, 0.9));
  for (const s of [-1, 1]) for (const y of [2, 5, 8, 11]) put(new THREE.BoxGeometry(0.7, 0.22, 0.24).translate(0, y, R + 0.08), 180 - s * 82);
  for (const [a, y] of [[130, 1.5], [150, 1.5], [174, 3.4], [186, 3.4], [210, 1.5], [230, 1.5], [140, 30.8], [220, 30.8], [140, 21], [220, 21]]) {
    put(new THREE.CylinderGeometry(0.13, 0.17, 0.14, 18, 1, true).rotateX(Math.PI / 2).translate(0, y, R + 0.05), a);
  }
  if (v3) for (const a of [157, 203]) put(new THREE.CylinderGeometry(0.34, 0.4, 0.18, 24).rotateX(Math.PI / 2).translate(0, H - 15.7, R + 0.05), a); // docking ports
  for (const s of [-1, 1]) {
    put(new THREE.BoxGeometry(0.8, 0.8, 0.14).translate(0, H - 13.9, R + 0.05), s * 100);
    put(new THREE.CylinderGeometry(0.16, 0.24, 0.4, 20).rotateX(Math.PI / 2).translate(0, H - 13.9, R + 0.2), s * 100);
  }
  g.add(merge(fit, MAT.fitting, 'ShipFittings'));

  engineBay(g, MAT, 5.4, rings);
  const { gimbals, bodies } = engineSet(g, rings);
  const lee = [Math.PI / 2 + 0.12, Math.PI - 0.24];
  const frost = [film('ShipFrost', 3.2, 19.4, R + 0.012, MAT.shipFrost, ...lee), film('ShipFrost', 20.2, 29.6, R + 0.012, MAT.shipFrost, ...lee)];
  const soot = [film('ShipSoot', 0.05, 15, R + 0.009, MAT.shipSoot, ...lee)];
  g.add(...frost, ...soot);
  return { group: g, tiles: tiles.reduce((n, m) => n + m.count, 0), tileMeshes: tiles, tileShell: shell, gimbals, bodies, frost, soot };
}
