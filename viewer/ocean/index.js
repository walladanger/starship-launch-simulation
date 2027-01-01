/* Ocean, landing barge, spray and engine blast at the ship's landing point.
 *
 *   const sea = createOcean({ renderer, scene, sunDir, rng, shipAt, touchdown, away });
 *   away() is true while the ship lands somewhere else
 *   sea.land(shipGroup, shipState, t)   // after the ship is placed: puts it on the deck
 *   sea.update(t, camera)               // once per frame, before drawing
 *
 * All of it follows show time t, so scrubbing, slow motion and recording give
 * the same sea. sea.bargePose(t) says where the barge is.
 */
import * as THREE from 'three';
import { BARGE, SEA_Y, LEG, bargePose } from './seastate.js';
import { createWaves } from './waves.js';
import { createHullWash } from './hullwash.js';
import { createSurface } from './surface.js';
import { buildBargeModel, buildLegs } from './barge.js';
import { createSpray } from './spray.js';
import { TUNE } from '../fx/tuning.js';
import { createBlast } from './blast.js';

export { bargePose, SEA_Y, BARGE };

const clamp01 = (x) => Math.min(Math.max(x, 0), 1);
const ss = (a, b, x) => { const u = clamp01((x - a) / (b - a)); return u * u * (3 - 2 * u); };
const HIGH = [8000, 13000]; // camera heights where the sea hands over to the planet
const NOWHERE = { alt: 1e6, thr: 0, east: 0 };

export function createOcean({ renderer, scene, sunDir, rng, sky = null, shipAt = () => NOWHERE, touchdown = Infinity, away = () => false, radius = 4.5, foot = 0 }) {
  // a ship without legs of its own gets a set in its own size
  const wide = radius / 4.5;
  const leg = foot || LEG * wide;
  const group = new THREE.Group();
  group.name = 'Ocean';
  scene.add(group);
  const v4 = (...a) => ({ value: new THREE.Vector4(...a) });
  const shared = {
    uBarge: v4(BARGE.x, BARGE.z, 1, 0),
    uHull: v4(BARGE.waterL, BARGE.halfB, SEA_Y + BARGE.freeboard, SEA_Y),
    uSeaT: { value: 0 },
    uShip: v4(), uShipAxis: v4(0, 1, 0, 0), uFlame: v4(),
    uHot: v4(), // deck under the engines: dried, glowing
    uSunDir: { value: sky ? sky.light.sunDir : sunDir.clone().normalize() },
  };
  const waves = createWaves(renderer);
  const wash = createHullWash(renderer, waves, shared);
  const surface = createSurface({ waves, wash, shared, rng, sky });
  const barge = buildBargeModel(rng, { ...waves.uniforms, ...wash.uniforms, ...shared, uFoamTex: surface.uniforms.uFoamTex });
  // light on the spray: sun and open sky, in the same units as the scene
  const light = sky
    ? { sun: sky.light.sunColor, sky: sky.light.ambient }
    : { sun: new THREE.Color(1.45, 1.27, 1.02), sky: new THREE.Color(0.36, 0.43, 0.52) };
  const spray = createSpray({ shared, waves, foamTex: surface.uniforms.uFoamTex, sunDir: shared.uSunDir.value, light });
  const blast = createBlast({ foamTex: surface.uniforms.uFoamTex, seaT: shared.uSeaT });
  barge.group.add(blast.group);
  group.add(surface.mesh, barge.group, spray.group);
  const legs = buildLegs();

  const setPose = (t) => {
    const p = bargePose(t);
    shared.uBarge.value.set(p.x, p.z, Math.cos(p.yaw), Math.sin(p.yaw));
    shared.uHull.value.z = p.deckY;
    return p;
  };

  /** 0..1: how hard the engines are blowing on the deck. */
  const blowing = (t) => {
    const s = shipAt(t);
    return s.thr > 0.02 ? s.thr * ss(85, 8, s.alt) : 0;
  };

  /** Engine light with its afterglow: at shutdown it dies over about half a second, not in one frame. */
  const glowing = (t) => {
    let g = 0;
    for (let age = 0; age < 0.8; age += 0.05) g = Math.max(g, shipAt(t - age).thr * Math.exp(-age / 0.17));
    return g > 0.02 ? g : 0;
  };

  const deckQ = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'YZX');
  const onDeck = new THREE.Vector3();
  function deckPoint(p, y) {
    deckQ.setFromEuler(euler.set(p.roll, p.yaw - BARGE.yaw, p.pitch));
    return onDeck.set(0, y, 0).applyQuaternion(deckQ).add({ x: p.x, y: p.deckY, z: p.z });
  }

  /** Bring the ship onto the deck over its last 60 m, then keep it riding there.
   *  s is the flight's own state: alt runs down to 0 at touchdown. */
  function land(ship, s, t) {
    if (!legs.group.parent) ship.add(legs.group);
    legs.group.scale.setScalar(wide);
    if (away()) { legs.group.visible = false; return; }
    // someone flying it lands when and where they land: no help onto the middle
    legs.set(s.flown ? ss(520, 260, s.alt) : ss(touchdown - 11, touchdown - 7.5, t));
    if ((!s.flown && t < touchdown - 60) || s.alt > 60) return;
    if (foot) legs.group.visible = false;
    const p = deckPoint(bargePose(clock(t)), leg);
    const u = 1 - ss(0, 60, s.alt);
    if (!s.flown) {
      ship.position.x += (p.x - ship.position.x) * u;
      ship.position.z += (p.z - ship.position.z) * u;
    }
    ship.position.y = s.alt + p.y * u;
    // the feet settle, then the ship leans with the deck
    const lean = s.flown ? (s.landed ? ss(0, 0.7, s.since) : 0) : t >= touchdown ? ss(touchdown, touchdown + 0.7, t) : 0;
    if (lean > 0) ship.quaternion.premultiply(new THREE.Quaternion().slerp(deckQ, lean));
  }

  // after the film ends the sea keeps moving on its own clock
  let after = 0;
  let afterOf = null;
  const clock = (t) => (t === afterOf ? t + after : t);
  /** Let the sea run on by dt seconds while show time stands still at t. */
  function runOn(t, dt) {
    if (afterOf !== t) after = 0;
    afterOf = t;
    after += Math.min(dt, 0.1);
  }

  let done = null;
  const state = { active: false, nearBarge: false };
  function update(showT, cam) {
    const c = cam.position;
    const near = 1 - ss(...HIGH, c.y);
    state.active = near > 0 && c.x > 5500;
    state.nearBarge = state.active && Math.hypot(c.x - BARGE.x, c.z - BARGE.z, c.y) < 4500;
    group.visible = state.active;
    if (!state.active) { done = null; return state; }
    surface.setFade(near);
    const t = clock(showT);
    if (t === done) return state;
    done = t;

    const s = shipAt(showT);
    const pose = bargePose(t);
    const height = Math.max(s.alt, 0) + LEG;
    const glow = t === showT ? glowing(t) : 0;
    const hit = glow * ss(85, 8, s.alt);
    shared.uSeaT.value = t;
    // the ship as the water sees it: base, then the way it points
    const up = (s.pitch || 0) * Math.PI / 180;
    deckPoint(pose, LEG);
    const touch = s.flown ? 0 : 1 - ss(0, 60, s.alt); // a flown ship is where its pilot put it
    shared.uShip.value.set(s.east + (onDeck.x - s.east) * touch, s.alt + onDeck.y * (1 - ss(0, 60, s.alt)), s.flown ? s.z : onDeck.z * touch, s.alt < 3000 ? 1 : 0);
    shared.uShipAxis.value.set(Math.sin(up), Math.cos(up), 0, 0);
    const lit = glow * ss(900, 60, s.alt);
    shared.uFlame.value.set(s.east, pose.deckY + Math.max(height - 12, height * 0.35), s.z || 0, lit);
    let hot = 0;
    let dry = 0;
    for (let k = 0; k <= 16; k++) {
      const b = blowing(showT - k) * (k > 0 || t === showT ? 1 : 0);
      const age = k + t - showT;
      hot = Math.max(hot, b * Math.exp(-age / 3.5));
      dry = Math.max(dry, b * Math.exp(-age / 30));
    }
    shared.uHot.value.set(Math.min(dry * 1.4, 1), hot * hot * 1.5, 0, 0);

    barge.group.position.set(pose.x, pose.deckY, pose.z);
    barge.group.rotation.set(pose.roll, pose.yaw, pose.pitch);
    blast.update(hit * ss(34, 4, s.alt) * TUNE.sea.fire, lit * TUNE.sea.light, height, t);

    if (state.nearBarge || t < 0) {
      spray.group.visible = TUNE.sea.on;
      spray.update(t, (x) => (x <= showT ? blowing(x) : 0));
      wash.advance(t, setPose, (x) => [x <= showT ? blowing(x) : 0, 16]);
    } else {
      spray.group.visible = false;
      setPose(t);
    }
    waves.run(t, [0, 1, 2]);
    return state;
  }
  /** For tests: metres between feet and deck, and the angle between ship and deck. */
  function check() {
    const ship = legs.group.parent;
    const foot = barge.group.worldToLocal(ship.localToWorld(new THREE.Vector3(0, -LEG, 0)));
    const a = new THREE.Vector3(0, 1, 0).transformDirection(ship.matrixWorld);
    const d = new THREE.Vector3(0, 1, 0).transformDirection(barge.group.matrixWorld);
    return { gap: foot.y, lean: a.angleTo(d) };
  }
  return { group, check, refresh: () => { done = null; }, barge: barge.group, legs, update, land, runOn, bargePose, state, shared };
}
