/* The designs that were shown on a stage and never built. Shapes follow the
 * published pictures; no plans were ever released. */
import * as THREE from 'three';
import { gridFin, chine, flap, merge } from './parts.js';
import { TAU, D2R, mark, bluntOgive, mount, engineBay, engineSet, bareShip, panel } from './hull.js';
import { turned, patch } from './shell.js';
import { boosterV3, shipLong } from './v3.js';

const hoop = (y, r, thick) => new THREE.TorusGeometry(r, thick, 8, 128).rotateX(Math.PI / 2).translate(0, y, 0);

/* A smooth booster: closed ring on top, grid fins, stubby fins at the tail. */
function smoothBooster(MAT, { H, R, rings, mat, fins, finScale = 1, tail = 0, tailShape, band }) {
  const g = new THREE.Group();
  g.add(turned(mat, 0, H, () => R, { steps: 24, ease: 1, seg: 160 }));
  g.add(turned(band || MAT.skirt, H - 5.2, H + 0.02, () => R + 0.03, { steps: 4, ease: 1, seg: 160 }));
  const cap = mark(new THREE.Mesh(new THREE.SphereGeometry(R - 0.1, 72, 16, 0, TAU, 0, Math.PI / 2), MAT.fitting));
  cap.scale.y = 0.25;
  cap.position.y = H - 0.25 * R;
  g.add(cap);
  const fin = gridFin(MAT.finSteel);
  fin.scale.setScalar(finScale);
  for (const az of fins) mount(g, az, R - 0.05, H - 3.4, fin.clone());
  for (let i = 0; i < tail; i++) mount(g, ((i + 0.5) / tail) * 360, R - 0.05, 0, panel(tailShape, 0.5, mat, 'TailFin'));
  const trim = [hoop(0.08, R, 0.08), hoop(H - 5.2, R + 0.02, 0.05), hoop(H * 0.42, R, 0.04)];
  for (const a of [20, 200]) trim.push(new THREE.BoxGeometry(0.5, H - 12, 0.18).translate(0, H / 2 - 2, R + 0.06).rotateY(a * D2R));
  g.add(merge(trim, MAT.skirt, 'Trim'));
  engineBay(g, MAT, 4.6, rings, R);
  return { group: g, ...engineSet(g, rings), frost: [], soot: [] };
}

/* A smooth ship: pale back, black belly, a window high in the nose. */
function smoothShip(MAT, { H, R, rings, noseL, tip, mat, half, bulge = null, window: win }) {
  const g = new THREE.Group();
  const base = H - noseL;
  const nose = bluntOgive(base, noseL, R, tip);
  const rAt = (y) => (y < base ? R : nose.rAt(y)) + (bulge ? bulge(y) : 0);
  g.add(turned(mat, 0, H, rAt, { steps: 140, ease: 1.25, seg: 160 }));
  g.add(patch('Belly', MAT.tileFar, 0.2, H - 0.05, rAt, half || (() => 88 * D2R), 0.03, 200));
  if (win) {
    // panes between ribs, facing away from the belly
    const [y0, y1, spread, panes] = win;
    const glass = patch('Window', MAT.glass, y0, y1, rAt, () => spread, 0.05, 40, 60);
    glass.rotation.y = Math.PI;
    g.add(glass);
    const rib = [];
    for (let i = 0; i <= panes; i++) {
      const a = Math.PI - spread + (2 * spread * i) / panes;
      const p = [];
      for (let k = 0; k <= 12; k++) {
        const y = y0 + ((y1 - y0) * k) / 12;
        p.push(new THREE.Vector3((rAt(y) + 0.06) * Math.sin(a), y, (rAt(y) + 0.06) * Math.cos(a)));
      }
      rib.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 12, 0.07, 6));
    }
    g.add(merge(rib, mat, 'WindowRibs'));
  }
  g.add(merge([hoop(0.06, rAt(0), 0.07)], MAT.fitting, 'Lip'));
  engineBay(g, MAT, 4.8, rings, R);
  return { g, rAt, nose, base, ...engineSet(g, rings) };
}

const done = (s, extra = {}) => bareShip(s.g, { gimbals: s.gimbals, bodies: s.bodies, ...extra });

/* ------------------------------------------------------------- ITS, 2016 */
export function its(MAT, body) {
  const booster = smoothBooster(MAT, {
    H: body.booster.height, R: 6, rings: body.booster.engines, mat: MAT.carbon, fins: [60, 180, 300], finScale: 1.5,
    tail: 3, tailShape: [[-0.2, 0], [1.6, 0], [1.6, 5], [0.1, 13], [-0.2, 13]], band: MAT.pale,
  });
  const s = smoothShip(MAT, {
    H: body.ship.height, R: 6, rings: body.ship.engines, noseL: 25, tip: 1.5, mat: MAT.pale, window: [27.5, 38.5, 0.95, 9],
  });
  // three long bulges hold the legs and make it 17 m wide
  for (const az of [0, 120, 240]) {
    const pod = mark(new THREE.Mesh(new THREE.SphereGeometry(1, 48, 48), az ? MAT.pale : MAT.tileFar));
    pod.scale.set(3.0, 15.5, 2.9);
    mount(s.g, az, 5.5, 14.5, pod);
  }
  return { booster, ship: done(s) };
}

/* ------------------------------------------------------------- BFR, 2017 */
export function bfr2017(MAT, body) {
  const booster = smoothBooster(MAT, { H: body.booster.height, R: 4.5, rings: body.booster.engines, mat: MAT.pale, fins: [45, 135, 225, 315] });
  const s = smoothShip(MAT, { H: body.ship.height, R: 4.5, rings: body.ship.engines, noseL: 21, tip: 0.9, mat: MAT.pale, window: [29.5, 36.5, 0.85, 7] });
  // small delta wing at the tail, each half with a split flap
  for (const side of [1, -1]) {
    const h = mount(s.g, side * 78, 4.2, 0.4);
    h.add(panel([[-0.6, 0], [4.6, 0], [4.6, 1.2], [0, 15], [-0.6, 15]], 0.55, MAT.tileFar, 'Wing'));
    const f = panel([[0.4, 0.2], [4.3, 0.2], [4.3, 1.6], [0.4, 2.6]], 0.7, MAT.fitting, 'SplitFlap');
    h.add(f);
  }
  return { booster, ship: done(s) };
}

/* ------------------------------------------------------------- BFR, 2018 */
export function bfr2018(MAT, body) {
  const booster = smoothBooster(MAT, {
    H: body.booster.height, R: 4.5, rings: body.booster.engines, mat: MAT.pale, fins: [45, 135, 225, 315],
    tail: 3, tailShape: [[-0.2, 0], [1.5, 0], [1.5, 2], [0, 9], [-0.2, 9]],
  });
  const s = smoothShip(MAT, { H: body.ship.height, R: 4.5, rings: body.ship.engines, noseL: 23, tip: 0.7, mat: MAT.pale, window: [35, 43.5, 1.0, 8] });
  const foot = 1.6;
  // three tall fins, each ending in a round pod that is also a leg
  for (const [i, az] of [100, 260, 180].entries()) {
    const h = mount(s.g, az, 4.1, 0);
    const pivot = new THREE.Group();
    pivot.name = i < 2 ? `FlapAft${'AB'[i]}` : 'FinLeg';
    pivot.position.x = 0.35;
    h.add(pivot);
    pivot.add(panel([[-0.5, 1.2], [5.6, 0], [5.6, 5.4], [3.2, 10.5], [0, 18.5], [-0.5, 18.5]], 0.6, MAT.pale, 'TailFin'));
    const pod = turned(MAT.pale, -foot + 0.35, 8.2, (y) => 0.62 * Math.sqrt(Math.max(1 - Math.max((y - 2.5) / 5.7, 0) ** 2, 0)), { steps: 30, seg: 32, ease: 1 });
    pod.position.x = 5.6;
    pivot.add(pod);
    const pad = mark(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.75, 0.35, 28), MAT.fitting));
    pad.position.set(5.6, 0.175 - foot, 0);
    pivot.add(pad);
  }
  for (const [i, side] of [1, -1].entries()) {
    const y = 43;
    const h = mount(s.g, side * 98, s.rAt(y) - 0.1, y);
    h.rotateZ(-Math.atan(s.nose.slopeAt(y)));
    const pivot = new THREE.Group();
    pivot.name = `FlapFwd${'AB'[i]}`;
    h.add(pivot);
    pivot.add(panel([[-0.3, -2.4], [3.4, -2.2], [3.4, -0.7], [0.4, 2.6], [-0.3, 2.6]], 0.34, MAT.pale, 'Canard'));
  }
  return { booster, ship: done(s, { foot }) };
}

/* -------------------------------------------------------- Starship, 2019 */
export function starship2019(MAT, body) {
  const booster = smoothBooster(MAT, {
    H: body.booster.height, R: 4.5, rings: body.booster.engines, mat: MAT.hull, fins: [45, 135, 225, 315],
    tail: 6, tailShape: [[-0.2, 0], [2.2, 0], [2.2, 3.4], [0.2, 9.5], [-0.2, 9.5]], band: MAT.hull,
  });
  const s = smoothShip(MAT, { H: body.ship.height, R: 4.5, rings: body.ship.engines, noseL: 15.5, tip: 0.6, mat: MAT.hull, window: [38.5, 43.5, 0.8, 7] });
  const aft = { chord: 13, len: 4.6, tipLow: 0.1, tipHigh: 7.5, root: 0.8, tip: 0.3 };
  const fwd = { chord: 7, len: 3.4, tipLow: 0.1, tipHigh: 4.6, root: 0.6, tip: 0.2 };
  for (const [name, side, y, dim] of [['FlapAftA', 1, 7.2, aft], ['FlapAftB', -1, 7.2, aft], ['FlapFwdA', 1, 41.2, fwd], ['FlapFwdB', -1, 41.2, fwd]]) {
    const h = mount(s.g, side * 90, s.rAt(y) - 0.02, y);
    if (y > s.base) h.rotateZ(-Math.atan(s.nose.slopeAt(y)));
    const pivot = new THREE.Group();
    pivot.name = name;
    pivot.position.x = 0.2;
    h.add(pivot);
    pivot.add(flap(dim, side, MAT.tileFar, MAT.fitting).panel);
  }
  for (const a of [40, 140, 220, 320]) mount(s.g, a, 4.4, 0.2, chine(a < 90 || a > 270 ? MAT.tileFar : MAT.fitting, 'LegPod', 9, 1.8, 0.6, 3));
  return { booster, ship: done(s) };
}

/* ------------------------------------------------- 18 m: V3, twice as wide */
export function starship18(MAT, rng, body) {
  const grow = (v, rings) => {
    const g = new THREE.Group();
    v.group.scale.setScalar(2);
    g.add(v.group);
    return { ...v, group: g, ...engineSet(g, rings) };
  };
  const booster = grow(boosterV3(MAT, body.booster.height / 2, []), body.booster.engines);
  const ship = grow(shipLong(MAT, rng, body.ship.height / 2, [], true), body.ship.engines);
  return { booster, ship };
}
