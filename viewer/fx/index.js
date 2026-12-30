/* Launch effects controller: turns "time t, vehicles here" into flame, cloud,
 * debris, engine steering and flame light. */
import * as THREE from 'three';
import { PROPELLANTS, jetAt, ambientPressure } from './plumePhysics.js';
import { boosterThrottle, gimbalAt, engineGimbals, cloudAt, cloudSpot, smokeLayers } from './launchState.js';
import { mistAt } from './mist.js';
import { VolumetricPass, makeNoise, makeFieldUniforms } from './volumetrics.js';
import { bakeFields } from './bake.js';
import { buildDebris } from './debris.js';
import { buildWater, waterRows } from './water.js';

const NOZZLE = { sea: 0.62, vac: 1.15, mag: 2.5 }; // exit radius, metres; mag: a flame held by magnet rings
const GLOW = { heat: [1, 0.42, 0.24], held: [0.25, 1, 0.62] };
/** Engine rings as the catalogue has them -> [count, ring radius, start angle, nozzle exit radius] */
const plumeRings = (stage) => stage.engines.map(([n, r, a, kind, steers]) => Object.assign([n, r, a, NOZZLE[kind]], { steers }));

/** Outline of the ship for the air that streams round it: hull, and the pair of
 *  flaps at each end as [x, y, half width, half height] in the ship's own frame. */
function outlineOf(ship) {
  ship.group.updateMatrixWorld(true);
  const inv = ship.group.matrixWorld.clone().invert();
  const flap = (name) => {
    const o = ship.group.getObjectByName(name);
    if (!o) return [0, 0, 0, 0];
    const box = new THREE.Box3();
    const m = new THREE.Matrix4();
    o.traverse((c) => {
      if (!c.isMesh) return;
      c.geometry.computeBoundingBox();
      box.union(c.geometry.boundingBox.clone().applyMatrix4(m.multiplyMatrices(inv, c.matrixWorld)));
    });
    return [(box.min.x + box.max.x) / 2, (box.min.y + box.max.y) / 2, (box.max.x - box.min.x) / 2, (box.max.y - box.min.y) / 2].map((v, i) => (i ? v : Math.abs(v)));
  };
  return { hull: [ship.radius, ship.nose, ship.height], aft: flap('FlapAftA'), fwd: flap('FlapFwdA') };
}

export function createLaunchFx({ renderer, scene, camera, rng, sunDir, booster, ship, body, scale, steps, propellant }) {
  const solo = !body.booster; // flies without one
  const BOOSTER_RINGS = solo ? [] : plumeRings(body.booster);
  const SHIP_RINGS = plumeRings(body.ship);
  const prop = PROPELLANTS[propellant] || PROPELLANTS.methalox;
  const field = makeFieldUniforms(makeNoise(renderer));
  const pass = new VolumetricPass(camera, field, { scale, steps });
  const U = pass.u;
  U.uSun.value.copy(sunDir).normalize();
  for (const [u, k] of [['uNozzle', 'nozzle'], ['uCore', 'core'], ['uAfter', 'after'], ['uEdge', 'edge'], ['uHigh', 'high'], ['uGlow', 'glow']]) {
    U[u].value.setRGB(...prop[k]);
  }
  U.uProp.value.set(prop.soot, prop.afterburn, prop.diamonds, 0.15);

  const o = outlineOf(ship);
  U.uHull.value.set(...o.hull);
  U.uFlapA.value.set(...o.aft);
  U.uFlapF.value.set(...o.fwd);

  const debris = buildDebris(rng);
  scene.add(debris.group);
  const water = buildWater(U);
  scene.add(water.mesh);
  // always in the scene: adding a light later would recompile every material
  const lamp = new THREE.PointLight(new THREE.Color(...prop.glow), 0, 900, 1.6);
  scene.add(lamp);
  // the ship's own flame, for when it hangs over the pad next to the booster
  const lampShip = lamp.clone();
  scene.add(lampShip);

  const dir = new THREE.Vector3();
  const quat = new THREE.Quaternion();

  function setPlume(i, group, rings, alt, thr, lit, gim, each) {
    const P = U.uP.value[i];
    let area = 0;
    let gx = 0;
    let gz = 0;
    let reach = 0.5;
    const total = rings.reduce((s, r) => s + r[0] * r[3] * r[3], 0);
    rings.forEach((r, k) => {
      const a = r[0] * r[3] * r[3] * lit[k];
      area += a;
      if (r.steers) { gx += a * gim[0]; gz += a * gim[1]; }
      if (lit[k] > 0.05) reach = Math.max(reach, r[1] + r[3]);
      P.ring[k].set(...r);
      P.lit.setComponent(k, lit[k]);
    });
    if (thr < 0.02 || area < 0.01) {
      P.a.set(1, 0, 1, 1);
      U.uJet.value[i].w = 0;
      return { on: false };
    }
    gx /= area;
    gz /= area;
    const share = area / total;
    const jet = jetAt(alt, prop);
    const air = Math.min(ambientPressure(alt) / 1.013, 1);
    const deq = 2 * Math.sqrt(area); // the lit engines as one nozzle
    const re = rings[0][3];
    // about 1.7x the 71 m booster at sea level, about 4x in thin air
    const len = deq * (16.5 + 26 * Math.pow(1 - air, 1.6)) * (0.45 + 0.55 * thr);
    const cellBig = jet.cell * deq * 0.62; // merged jet is part-mixed, so shorter than ideal
    const lit3 = rings.reduce((a, r, k) => a + r[0] * lit[k], 0);
    P.c.x = Math.min(Math.max((8 - lit3) / 4, 0), 1) * (rings.length === 3 || air > 0.5 ? 1 : 0.4);
    P.c.y = rings[1]?.steers ? 1 : 0;
    P.lit.w = Math.min(1, 0.25 + 0.75 * share) * Math.min(1, share * 4);
    P.a.set(len, thr, jet.expansion, air);
    const bound = reach * jet.expansion * 1.25 + 0.12 * len + Math.hypot(gx, gz) * len + 2 + 0.55 * len * Math.pow(1 - air, 6);
    P.b.set(jet.cell * re * 2, reach, cellBig, bound);
    P.gim.set(gim[0], gim[1], gx, gz);
    // a third of the ring is one engine
    P.eng.forEach((e, k) => e.set(each[k][0], each[k][1], Math.min(Math.max(lit[0] * 3 - k, 0), 1), 0));
    group.updateMatrixWorld(true);
    P.inv.copy(group.matrixWorld).invert();
    group.getWorldQuaternion(quat);
    dir.set(gx, -1, gz).normalize().applyQuaternion(quat);
    U.uJetB.value[i].set(dir.x, dir.y, dir.z, len);
    const o = U.uJet.value[i];
    const e = group.matrixWorld.elements;
    o.set(e[12], e[13], e[14], 64 * thr * Math.sqrt(share) * prop.afterburn);
    return { on: true, len, share, thr, air };
  }

  /** Turn the engine bells; the first three steer one by one. */
  function steer(list, gim, each) {
    (list || []).forEach((e, i) => {
      const [x, z] = each[i] || gim;
      e.obj.rotation.set(e.base.x - z, e.base.y, e.base.z + x);
    });
  }
  /** A push along world x and z, as the vehicle sees it after rolling by `yaw`. */
  const rolled = ([x, z], yaw) => [x * Math.cos(yaw) - z * Math.sin(yaw), x * Math.sin(yaw) + z * Math.cos(yaw)];
  const STILL = [[0, 0], [0, 0], [0, 0]];

  /** Re-entry glow. s.heat 0..1; s.wind = world direction of the air (default:
   *  the ship moving along +X, slightly downward). */
  function plasma(s, t) {
    const heat = Math.min(Math.max(s.heat || 0, 0), 1);
    U.uQ.value.set(heat > 0.01 ? heat : 0, t, 38 + 34 * heat, 170);
    if (heat <= 0.01) return 0;
    ship.group.updateMatrixWorld(true);
    pass.toShip.copy(ship.group.matrixWorld).invert();
    U.uQRot.value.setFromMatrix4(pass.toShip);
    dir.set(...(s.wind || [-1, 0.03, 0])).applyMatrix3(U.uQRot.value).normalize();
    U.uQDir.value.copy(dir);
    U.uShock.value.set(s.shock || 0, 4, ship.height || 50, 0);
    return heat;
  }

  /** Colour the flame: { rgb, share }, share 0 = its own colours. */
  function tintFlame(tint) {
    const k = tint?.share || 0;
    U.uTint.value.set(...(tint?.rgb || [1, 1, 1]), k);
    if (!k && !tinted) return;
    tinted = k > 0;
    for (const [u, name, bright] of [['uNozzle', 'nozzle', 1], ['uCore', 'core', 1.15], ['uAfter', 'after', 1], ['uEdge', 'edge', 0.55], ['uHigh', 'high', 1], ['uGlow', 'glow', 1]]) {
      const own = prop[name];
      const top = Math.max(...own);
      U[u].value.setRGB(...own.map((v, i) => v + (tint ? tint.rgb[i] * top * bright - v : 0) * k));
    }
  }
  let tinted = false;

  /** s: { t, booster:{alt,thr,lit,pitchAt,hover}, ship:{alt,thr,lit,heat,pitchAt,leanAt,hover,yaw,lamp}, altAt };
   *  lit = burning share of each ring, hover = how much the middle engines trim
   *  one by one, yaw = roll about its own axis, lamp = light the pad */
  function update(s) {
    const { t } = s;
    U.uTime.value = t;
    const gb = s.booster.gim || gimbalAt(s.booster.pitchAt, t); // a pilot's own steering, or the film's
    const push = s.ship.gim || gimbalAt(s.ship.pitchAt, t, s.ship.leanAt);
    const gs = rolled([push[0] + (s.ship.trim || 0), push[1]], s.ship.yaw || 0);
    tintFlame(s.ship.tint);
    const eb = engineGimbals(gb, t, s.booster.hover || 0, BOOSTER_RINGS[0]?.[2] || 0);
    const es = engineGimbals(gs, t + 40, s.ship.hover || 0, SHIP_RINGS[0][2]);
    const thrB = boosterThrottle(t, s.booster.thr);
    const b = solo ? { on: false } : setPlume(0, booster.group, BOOSTER_RINGS, s.booster.alt, thrB, s.booster.lit, gb, eb);
    const h = setPlume(1, ship.group, SHIP_RINGS, s.ship.alt, s.ship.thr, s.ship.lit, gs, es);
    steer(booster.gimbals, b.on ? gb : [0, 0], b.on ? eb : STILL);
    steer(ship.gimbals, h.on ? gs : [0, 0], h.on ? es : STILL);

    const c = cloudAt(t);
    U.uCloud.value.set(c.radius, c.height, c.density, c.dust);
    U.uCloudB.value.set(c.age, c.grow, c.lift, c.dome);
    U.uCloudC.value.set(...cloudSpot(t), c.drift[0], c.drift[1]);

    const m = mistAt(t);
    const at = booster.group.matrixWorld.elements;
    if (solo) Object.assign(m, { ground: 0, farm: 0, hull: 0 });
    U.uMist.value.set(m.ground, m.radius, m.height, m.farm);
    U.uMistB.value.set(m.hull, at[12], at[13], at[14]);
    m.layers.forEach((l, i) => U.uMistL.value[i].set(...l));

    smokeLayers(t).forEach((l, i) => {
      U.uLayA.value[i].set(l.sx, l.sy, l.turn, l.w);
      U.uLayB.value[i].set(...l.seed, l.grown);
    });

    // flame reaching the pad spreads sideways as a sheet of fire
    const [low, thrLow] = solo ? [h, s.ship.thr] : [b, b.thr];
    const e = (solo ? ship : booster).group.matrixWorld.elements;
    const hit = low.on ? Math.min(Math.max(1.15 - e[13] / low.len, 0), 1) : 0;
    U.uBlast.value.set(hit * hit * thrLow * (solo ? 0.75 : 2.4) || 0, solo ? 11 : 44, e[12], solo ? e[14] : 0);

    const heat = plasma(s.ship, t);
    const near = low.on && e[13] < 3000;
    lamp.position.set(e[12], Math.max(e[13] - (solo ? 12 : 26), solo ? 4 : 7), e[14] + 0.01);
    lamp.intensity = near ? (solo ? (body.ship.jet ? 9000 : 1100 * body.ship.engines[0][0]) : 26000) * low.thr * low.share * (1 + 0.06 * Math.sin(t * 37) + 0.04 * Math.sin(t * 53)) : 0;

    const over = ship.group.matrixWorld.elements;
    lampShip.position.set(over[12], Math.max(over[13] - 14, 7), over[14]);
    lampShip.intensity = s.ship.lamp && h.on && over[13] < 3000 ? 15000 * h.thr * h.share * (1 + 0.06 * Math.sin(t * 41) + 0.04 * Math.sin(t * 59)) : 0;

    if (heat > 0) {
      // the glow under the belly lights the hull and flaps
      lamp.position.set(0, 26, s.ship.shock || 15).applyMatrix4(ship.group.matrixWorld);
      lamp.intensity = 34 * heat * heat * (1 + 0.10 * Math.sin(t * 19) + 0.07 * Math.sin(t * 31));
    }
    if (heat > 0 && s.ship.shock) lamp.intensity *= 5; // brighter and further off than hot belly gas
    const tint = s.ship.tint?.share ? s.ship.tint.rgb.map((v, i) => prop.glow[i] + (v - prop.glow[i]) * s.ship.tint.share) : prop.glow;
    lamp.color.setRGB(...(heat > 0 ? (s.ship.shock ? GLOW.held : GLOW.heat) : tint));

    debris.update(solo ? 1e4 : t, s.altAt);
    water.update(solo ? 1e4 : t, near && !solo ? Math.min(hit * b.thr, 1) * 0.5 : 0);
    pass.setActive(b.on || h.on || c.density > 0.002 || heat > 0 || m.ground + m.hull + m.farm > 0.001);
  }

  /** Voxel grids of the current moment, for Blender (see capture.mjs vdb). */
  const bake = (opts) => {
    const out = bakeFields(renderer, field, { booster: booster.group, ship: ship.group }, opts);
    out.meta.water = waterRows(U.uTime.value);
    return out;
  };

  /** The same flame and smoke, drawn for another camera. */
  const views = [pass];
  const viewFrom = (cam) => {
    const v = new VolumetricPass(cam, field, { scale: pass.asked, share: U });
    v.toShip = pass.toShip;
    views.push(v);
    return v;
  };
  /** Sharpness of every view; they are redrawn at the new size after a resize. */
  const setQuality = ({ scale, steps, adapts }) => {
    U.uSteps.value = steps;
    for (const v of views) v.setQuality({ scale, adapts });
  };

  return { pass, update, uniforms: U, prop, bake, viewFrom, setQuality };
}
