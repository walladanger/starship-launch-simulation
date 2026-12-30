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
import { mulberry32 } from './materials.js';

export const R = 4.5; // vehicle radius (9 m diameter)
export const OLM_TOP = 18.0; // booster base, on the clamps inside the mount (deck: 21.2)
export const BOOSTER_H = 71.0; // Super Heavy, base to top of hot-stage ring
export const SHIP_H = 50.3; // Ship, engine skirt to nose tip
export const SHIP_BASE = OLM_TOP + BOOSTER_H; // 89.0
export const STACK_TOP = SHIP_BASE + SHIP_H; // 139.3

const TAU = Math.PI * 2;
const D2R = Math.PI / 180;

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
