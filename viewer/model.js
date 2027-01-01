/* Procedural Starship + Super Heavy, built to flight-vehicle proportions.
 *
 * Coordinate frame: Y up, ground at y=0, +Z is the ship's windward (belly)
 * centreline, so azimuth 0 looks at the heat shield.  Units are metres.
 */
import * as THREE from 'three';
import { buildStarbase } from './site.js';
import { buildOLM, setOLMRelease } from './olm.js';
import { setTowerArms, setTowerQD } from './tower.js';
import { buildPlume, buildPadSmoke, buildBoiloff } from './launchfx.js';
import { buildEarth } from './earth.js';
import { hullBarrel, film, makeSkin, SKIN_H } from './vehicle/skin.js';
import { makeRaptor } from './vehicle/engines.js';
import { TileField } from './vehicle/shield.js';
import { gridFin, chine, flap, hingeCover, merge } from './vehicle/parts.js';
import { createDetail } from './vehicle/detail.js';
import { FLAPS } from './pilot/physics.js';
import { mulberry32 } from './materials.js';

export const R = 4.5; // vehicle radius (9 m diameter)
export const OLM_TOP = 18.0; // booster base, on the clamps inside the mount (deck: 21.2)
export const BOOSTER_H = 71.0; // Super Heavy, base to top of hot-stage ring
export const SHIP_H = 50.3; // Ship, engine skirt to nose tip
export const SHIP_BASE = OLM_TOP + BOOSTER_H; // 89.0
export const STACK_TOP = SHIP_BASE + SHIP_H; // 139.3

const TAU = Math.PI * 2;
const D2R = Math.PI / 180;

/* --------------------------------------------------------------- helpers */

function mark(m, cast = true, recv = true) {
  m.castShadow = cast;
  m.receiveShadow = recv;
  return m;
}

function cyl(rt, rb, h, seg, mat, open = false) {
  return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), mat);
}

/* Nose profile: tangent ogive with a rounded tip, L metres tall in all.
 * r(y) and dr/dy for a nose starting at yBase. */
const TIP_R = 0.75;
function bluntOgive(yBase, H, rBase) {
  const L = H + 0.59; // where the ogive would come to a point
  const yc = yBase + H - TIP_R; // centre of the tip sphere
  const rho = (rBase * rBase + L * L) / (2 * rBase);
  const body = (y) => {
    const x = Math.min(Math.max(y - yBase, 0), L);
    return Math.max(Math.sqrt(Math.max(rho * rho - x * x, 0)) + rBase - rho, 0);
  };
  const tip = (y) => (y < yc ? Infinity : Math.sqrt(Math.max(TIP_R * TIP_R - (y - yc) ** 2, 0)));
  const rAt = (y) => Math.min(body(y), tip(y));
  const slopeAt = (y) => {
    if (tip(y) < body(y)) return -(y - yc) / Math.max(tip(y), 1e-3);
    const x = Math.min(Math.max(y - yBase, 0), L);
    return -x / Math.sqrt(Math.max(rho * rho - x * x, 1e-6));
  };
  return { rAt, slopeAt };
}

/* ------------------------------------------------------------------ booster */

const at = (r, azDeg, y) => new THREE.Vector3(r * Math.sin(azDeg * D2R), y, r * Math.cos(azDeg * D2R));

/* Holder on the hull at an azimuth: local +X points outward. */
function mount(parent, azDeg, r, y, child) {
  const h = new THREE.Group();
  h.position.copy(at(r, azDeg, y));
  h.rotation.y = azDeg * D2R - Math.PI / 2;
  if (child) h.add(child);
  parent.add(h);
  return h;
}

/* Engine bay: wall, thrust structure and a closeout above the engines, so
 * looking up the skirt never shows an empty tube. */
function engineBay(g, MAT, top, rings) {
  const wall = mark(cyl(R - 0.04, R - 0.04, top, 96, MAT.bayWall, true), false);
  wall.position.y = top / 2;
  g.add(wall);
  const deck = mark(cyl(R - 0.04, R - 0.04, 0.1, 96, MAT.bayWall), false);
  deck.position.y = top;
  g.add(deck);
  const geos = [];
  for (let i = 0; i < 24; i++) {
    const b = new THREE.BoxGeometry(0.06, top - 0.2, 0.16);
    b.translate(0, top / 2, R - 0.12);
    b.rotateY((i / 24) * TAU);
    geos.push(b);
  }
  for (const [n, r] of rings) {
    if (n < 6) continue;
    const t = new THREE.TorusGeometry(r, 0.11, 8, 96);
    t.rotateX(Math.PI / 2);
    t.translate(0, top - 0.2, 0);
    geos.push(t);
  }
  g.add(merge(geos, MAT.darkSteel, 'ThrustStructure'));
  // tank dome and the propellant lines down to each ring
  const feed = [new THREE.SphereGeometry(R - 0.3, 48, 10, 0, TAU, 0, Math.PI / 2).scale(1, -0.18, 1).translate(0, top, 0)];
  for (let i = 0; i < 12; i++) {
    const p = new THREE.CylinderGeometry(0.07, 0.07, 2.6, 12);
    p.rotateX(Math.PI / 2 + 0.16);
    p.translate(0, top - 0.75, 2.3);
    feed.push(p.rotateY((i / 12) * TAU));
  }
  feed.push(new THREE.TorusGeometry(1.0, 0.13, 12, 48).rotateX(Math.PI / 2).translate(0, top - 0.95, 0));
  g.add(merge(feed, MAT.bayWall, 'FeedLines'));
  const lip = mark(new THREE.Mesh(new THREE.TorusGeometry(R, 0.05, 10, 128), MAT.fitting));
  lip.rotation.x = Math.PI / 2;
  lip.position.y = 0.04;
  g.add(lip);
}

/* rings: [count, radius, start angle, type, steers] — same as fx/index.js */
function engineSet(g, rings) {
  const gimbals = [];
  const bodies = [];
  for (const [n, r, start, type, steers] of rings) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + start;
      const e = makeRaptor(type, a + Math.PI);
      e.group.position.set(r * Math.sin(a), 0.02, r * Math.cos(a));
      g.add(e.group);
      bodies.push(e.body);
      if (steers) gimbals.push({ obj: e.group, base: e.group.rotation.clone() });
    }
  }
  return { gimbals, bodies };
}

function buildBooster(MAT) {
  const g = new THREE.Group();
  const top = BOOSTER_H; // 71
  const hotBottom = 69.2; // vented ring is 1.8 m tall

  g.add(hullBarrel(0, hotBottom, R, MAT.hull));

  // ---- aft section: stiffeners and the eighteen engine bay vents
  const ribs = [];
  for (let i = 0; i < 72; i++) {
    const b = new THREE.BoxGeometry(0.05, 2.5, 0.05);
    b.translate(0, 1.55, R + 0.02);
    b.rotateY(((i + 0.5) / 72) * TAU);
    ribs.push(b);
  }
  for (let i = 0; i < 18; i++) {
    const v = new THREE.CylinderGeometry(0.17, 0.2, 0.14, 20);
    v.rotateX(Math.PI / 2);
    v.translate(0, 3.35, R + 0.05);
    v.rotateY((i / 18) * TAU);
    ribs.push(v);
  }
  g.add(merge(ribs, MAT.fitting, 'AftRibs'));

  // ---- vented hot-staging ring over a shield dome
  const hs = [];
  for (const [y, h] of [[hotBottom + 0.16, 0.32], [top - 0.14, 0.28]]) {
    const b = new THREE.CylinderGeometry(R + 0.03, R + 0.03, h, 128, 1, true);
    b.translate(0, y, 0);
    hs.push(b);
    for (const e of [-h / 2, h / 2]) {
      const t = new THREE.TorusGeometry(R + 0.02, 0.028, 6, 128);
      t.rotateX(Math.PI / 2);
      t.translate(0, y + e, 0);
      hs.push(t);
    }
  }
  for (let i = 0; i < 72; i++) {
    const b = new THREE.BoxGeometry(0.13, top - hotBottom - 0.55, 0.22);
    b.translate(0, (top + hotBottom) / 2, R - 0.09);
    b.rotateY((i / 72) * TAU);
    hs.push(b);
  }
  g.add(merge(hs, MAT.fitting, 'HotStageRing'));
  const dome = mark(new THREE.Mesh(new THREE.SphereGeometry(R - 0.25, 64, 16, 0, TAU, 0, Math.PI / 2), MAT.bayWall));
  dome.scale.y = 0.3;
  dome.position.y = hotBottom + 0.1;
  g.add(dome);

  // ---- four grid fins, lattice open to the airflow, with catch pins between
  const fin = gridFin(MAT.finSteel);
  for (let i = 0; i < 4; i++) {
    const az = 45 + i * 90;
    const h = mount(g, az, R, 65.2, fin.clone());
    h.name = `GridFin${i + 1}`;
    mount(g, az, R - 0.02, 65.9, chine(MAT.fitting, 'FinActuator', 2.0, 1.05, 0.34, 0.9));
  }
  const pins = [];
  for (const az of [90, 270]) {
    const plate = new THREE.BoxGeometry(1.0, 1.0, 0.1);
    plate.translate(0, 67.4, R + 0.03);
    const pin = new THREE.CylinderGeometry(0.17, 0.24, 0.5, 24);
    pin.rotateX(Math.PI / 2);
    pin.translate(0, 67.4, R + 0.28);
    const cap = new THREE.CylinderGeometry(0.26, 0.26, 0.07, 24);
    cap.rotateX(Math.PI / 2);
    cap.translate(0, 67.4, R + 0.53);
    for (const q of [plate, pin, cap]) pins.push(q.rotateY(az * D2R));
  }
  g.add(merge(pins, MAT.fitting, 'CatchPins'));

  // ---- four chines over the liquid oxygen tank, raceway up the leeward side
  for (const az of [35, 145, 215, 325]) mount(g, az, R, 4.2, chine(MAT.fitting, 'Chine', 23, 1.35, 0.52, 3.2));
  mount(g, 180, R, 3.9, chine(MAT.fitting, 'Raceway', 61.5, 0.72, 0.24, 0.8));
  const fit = [];
  for (let y = 5; y < 64; y += 1.83) {
    const c = new THREE.BoxGeometry(0.82, 0.07, 0.31);
    c.translate(0, y, -(R + 0.11));
    fit.push(c);
  }
  for (const az of [166, 194]) {
    const p = new THREE.CylinderGeometry(0.05, 0.05, 59, 12);
    p.translate(0, 34, R + 0.09);
    fit.push(p.rotateY(az * D2R));
    for (let y = 6; y < 63; y += 3.66) {
      const c = new THREE.BoxGeometry(0.2, 0.12, 0.14);
      c.translate(0, y, R + 0.06);
      fit.push(c.rotateY(az * D2R));
    }
  }
  // tank and interstage vents
  for (const [az, y] of [[0, 68], [90, 65.2], [180, 68], [270, 65.2], [60, 37.6], [240, 37.6]]) {
    const v = new THREE.CylinderGeometry(0.2, 0.27, 0.24, 24, 1, true);
    v.rotateX(Math.PI / 2);
    v.translate(0, y, R + 0.1);
    fit.push(v.rotateY(az * D2R));
  }
  g.add(merge(fit, MAT.fitting, 'BoosterFittings'));

  // ---- 33 Raptors: 3 and 10 steer, the outer 20 are fixed
  const rings = [[3, 0.98, Math.PI / 2, 'sea', true], [10, 2.36, 0.12, 'sea', true], [20, 3.44, 0.12, 'sea', false]];
  engineBay(g, MAT, 4.1, rings);
  const { gimbals, bodies } = engineSet(g, rings);

  const frost = [film('BoosterFrost', 3.9, 38.6, R + 0.012, MAT.boosterFrost), film('BoosterFrost', 40.2, 63.4, R + 0.012, MAT.boosterFrost)];
  const soot = [film('BoosterSoot', 0.05, 38, R + 0.009, MAT.boosterSoot)];
  g.add(...frost, ...soot);
  Object.assign(g.userData, { gimbals });
  return { group: g, bodies, frost, soot };
}

/* --------------------------------------------------------------------- ship */

const TILE_HALF = 87 * D2R; // the shield wraps this far to each side of +Z

export function buildShip(MAT, rng) {
  const g = new THREE.Group();
  const noseBase = 35.7;
  const L = SHIP_H - noseBase; // 14.6
  const nose = bluntOgive(noseBase, L, R);

  // full steel hull; the tiles sit on it
  g.add(hullBarrel(0, noseBase, R, MAT.hull));
  const profile = [];
  const N = 90;
  for (let i = 0; i <= N; i++) {
    const y = noseBase + L * (1 - (1 - i / N) ** 1.6); // finer steps towards the tip
    profile.push(new THREE.Vector2(Math.max(nose.rAt(y), 0.012), y));
  }
  const noseG = new THREE.LatheGeometry(profile, 128);
  {
    const { uv } = noseG.attributes;
    let len = noseBase;
    const run = profile.map((p, i) => (i ? (len += p.distanceTo(profile[i - 1])) : len));
    for (let i = 0; i < uv.count; i++) uv.setY(i, run[i % (N + 1)] / SKIN_H);
  }
  g.add(mark(new THREE.Mesh(noseG, MAT.hull)));

  // ---- felt backing under the tiles, seen only in the gaps between them
  const tileTop = SHIP_H - 0.35;
  const backed = (out, mat, name) => {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(R + out, R + out, noseBase - 0.5, 128, 1, true, -TILE_HALF, 2 * TILE_HALF), mat);
    body.position.y = (noseBase + 0.5) / 2;
    const cone = new THREE.Mesh(new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(p.x + out, p.y)), 128, -TILE_HALF, 2 * TILE_HALF), mat);
    for (const m of [body, cone]) {
      m.name = name;
      m.receiveShadow = true;
    }
    return [body, cone];
  };
  g.add(...backed(0.006, MAT.tileBacking, 'TileBacking'));

  const field = new TileField(rng);
  field.revolve(0.7, noseBase, () => R, () => 0, TILE_HALF);
  field.revolve(noseBase + 0.05, tileTop, nose.rAt, nose.slopeAt, TILE_HALF);

  // ---- distance LOD: tile geometry turns to noise under a few pixels, so wide
  // shots use this plain shell (see vehicle/detail.js)
  const shell = new THREE.Group();
  shell.name = 'tileShell';
  shell.add(...backed(0.042, MAT.tileFar, 'tileShell'));
  g.add(shell);

  // ---- flaps on their hinge lines
  const aft = { chord: 7.6, len: 4.1, tipLow: 0.25, tipHigh: 2.7, root: 0.72, tip: 0.26 };
  const fwd = { chord: 5.6, len: 3.3, tipLow: 0.3, tipHigh: 2.1, root: 0.6, tip: 0.22 };
  const flaps = {};
  for (const [name, side, y, dim] of [['FlapAftA', 1, 6.4, aft], ['FlapAftB', -1, 6.4, aft], ['FlapFwdA', 1, 39.6, fwd], ['FlapFwdB', -1, 39.6, fwd]]) {
    const onNose = y > noseBase;
    const h = mount(g, side * 90, onNose ? nose.rAt(y) - 0.02 : R, y);
    if (onNose) h.rotateZ(-Math.atan(nose.slopeAt(y))); // lie along the nose curve
    const cover = hingeCover(dim.chord, side, MAT.tileFar, MAT.fitting);
    cover.position.x = 0.12;
    h.add(cover);
    const pivot = new THREE.Group(); // turn about Y to fold the flap
    pivot.name = name;
    pivot.position.x = 0.3;
    h.add(pivot);
    flaps[name] = (fold) => { pivot.rotation.y = side * fold * D2R; };
    const f = flap(dim, side, MAT.tileFar, MAT.fitting);
    pivot.add(f.panel);
    g.updateMatrixWorld(true);
    // panel plane as seen from the windward side: X stays outward
    const M = pivot.matrixWorld.clone();
    if (side < 0) M.multiply(new THREE.Matrix4().makeScale(1, 1, -1));
    field.plane(M, f.box, f.inside, f.zAt, pivot);
  }
  const tiles = field.build(MAT.tile);
  for (const m of tiles) m.visible = false;
  g.add(tiles[0]);

  // ---- leeward fittings: payload slot, raceway, vents, lifting points
  const fit = [];
  const az = (geo, deg) => fit.push(geo.rotateY(deg * D2R));
  for (const y of [31.2, 32.25]) {
    const rail = new THREE.CylinderGeometry(R + 0.03, R + 0.03, 0.07, 48, 1, true, Math.PI - 0.72, 1.44);
    fit.push(rail.translate(0, y, 0));
  }
  for (const s of [-1, 1]) az(new THREE.BoxGeometry(0.07, 1.1, 0.06).translate(0, 31.72, R + 0.01), 180 + (s * 0.72) / D2R);
  for (const a of [150, 210]) {
    az(new THREE.CylinderGeometry(0.05, 0.05, 27, 12).translate(0, 16, R + 0.08), a);
    for (let y = 3.5; y < 29; y += 3.66) az(new THREE.BoxGeometry(0.2, 0.12, 0.13).translate(0, y, R + 0.05), a);
  }
  for (const [a, y] of [[120, 1.5], [135, 1.5], [150, 1.5], [165, 1.5], [195, 1.5], [210, 1.5], [225, 1.5], [240, 1.5], [128, 29.6], [232, 29.6], [170, 24.4]]) {
    az(new THREE.CylinderGeometry(0.15, 0.19, 0.14, 20, 1, true).rotateX(Math.PI / 2).translate(0, y, R + 0.05), a);
  }
  for (const s of [-1, 1]) {
    az(new THREE.BoxGeometry(0.7, 0.7, 0.12).translate(0, 34.6, R + 0.03), s * 100);
    az(new THREE.CylinderGeometry(0.16, 0.2, 0.34, 20).rotateX(Math.PI / 2).translate(0, 34.6, R + 0.2), s * 100);
  }
  g.add(merge(fit, MAT.fitting, 'ShipFittings'));

  // ---- three sea-level engines inside three vacuum engines
  const rings = [[3, 1.45, Math.PI / 2, 'sea', true], [3, 2.55, -Math.PI / 2, 'vac', false]];
  engineBay(g, MAT, 5.4, rings);
  const { gimbals, bodies } = engineSet(g, rings);

  // steel side only: the shield hides the windward half
  const lee = [Math.PI / 2, Math.PI];
  const frost = [film('ShipFrost', 3.2, 17.6, R + 0.012, MAT.shipFrost, ...lee), film('ShipFrost', 18.4, 26.4, R + 0.012, MAT.shipFrost, ...lee)];
  const soot = [film('ShipSoot', 0.05, 15, R + 0.009, MAT.shipSoot, ...lee)];
  g.add(...frost, ...soot);

  return { group: g, tiles: tiles.reduce((n, m) => n + m.count, 0), tileMeshes: tiles, tileShell: shell, gimbals, bodies, frost, soot,
    /** Folds the flaps back, in degrees, in the order of FLAPS; flat without. */
    setFlaps(folds) { FLAPS.forEach((f, i) => flaps[f.name](folds ? folds[i] : 0)); },
  };
}

/* ------------------------------------------------------------------- world */

export function buildWorld(MAT, rng, opts = {}) {
  const root = new THREE.Group();

  const site = buildStarbase(MAT, rng);
  root.add(site);
  const tower = site.getObjectByName('Tower1');
  if (opts.catch) setTowerArms(tower, 0);
  if (opts.catch || opts.launch) setTowerQD(tower, 1);
  setTowerQD(site.getObjectByName('Tower2'), 1); // nothing stacked there

  const olm = buildOLM(MAT);
  if (opts.catch || opts.launch) setOLMRelease(olm, 1);
  root.add(olm);

  // own random stream, so vehicle changes never reshuffle the site or the sky
  const vrng = mulberry32(7331);
  const VMAT = { ...MAT, ...makeSkin(vrng) };
  const boosterParts = buildBooster(VMAT);
  const booster = boosterParts.group;
  if (opts.catch) {
    // booster hangs in the chopstick cradle: arms at 96 m sit just under the
    // hot-stage ring (booster spans 27.5..98.5 m); the ship stays off-stage
    booster.position.y = 27.5;
  } else if (opts.launch) {
    // just cleared the mount: flame column down into the deluge steam
    booster.position.y = OLM_TOP + 70;
  } else {
    booster.position.y = OLM_TOP;
  }
  booster.name = 'Booster'; // Blender finds and moves the stages by name
  root.add(booster);

  const ship = buildShip(VMAT, vrng);
  ship.group.name = 'Ship';
  if (!opts.catch) {
    ship.group.position.y = SHIP_BASE + (opts.launch ? 70 : 0);
    root.add(ship.group);
  }

  // flight FX ride with the vehicle; only attached in launch/anim builds so
  // the default GLB stays clean (glTF has no per-node visibility, so hidden
  // cones would come back to life in Blender)
  let plumeB = null;
  let plumeS = null;
  let smoke = null;
  let boiloff = null;
  let earth = null;
  if (opts.launch || opts.anim) {
    plumeB = buildPlume(MAT, rng, 1);
    plumeS = buildPlume(MAT, rng, 0.55);
    boiloff = buildBoiloff(MAT, rng);
    // mesh cones and puffs exist only for the GLB; on screen the flame and
    // smoke are ray-marched (viewer/fx)
    if (opts.meshFx) {
      booster.add(plumeB.group);
      ship.group.add(plumeS.group);
    }
    booster.add(boiloff.group); // rides the stack; wispy pre-launch vent
    smoke = buildPadSmoke(MAT, rng);
    if (opts.meshFx) root.add(smoke.group);
    if (opts.launch) {
      plumeB.setPlume(2000, 1);
      plumeS.setPlume(2000, 1);
      smoke.setFade(1);
    } else {
      plumeB.setPlume(0, 0);
      plumeS.setPlume(0, 0);
      smoke.setFade(0);
    }
  }

  // 1/10-scale planet for the orbit phase — anim builds get it; the default
  // and catch GLBs stay clean
  if (opts.anim || opts.earth) {
    earth = buildEarth();
    root.add(earth.group);
    if (!opts.anim) earth.setFade(1);
  }

  return {
    root, tiles: ship.tiles, detail: createDetail(boosterParts, ship),
    booster, ship, plumeB, plumeS, smoke, boiloff, earth, tower, olm,
  };
}
