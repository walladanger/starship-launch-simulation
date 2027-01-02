/* Launch effects controller: turns "time t, vehicles here" into flame, cloud,
 * debris, engine steering and flame light. */
import * as THREE from 'three';
import { PROPELLANTS, jetAt, ambientPressure } from './plumePhysics.js';
import { boosterThrottle, engineGimbals, cloudAt, cloudSpot, smokeLayers, wavesAt, WAVE } from './launchState.js';
import { mistAt } from './mist.js';
import { VolumetricPass, makeNoise, makeFieldUniforms } from './volumetrics.js';
import { bakeFields } from './bake.js';
import { buildDebris } from './debris.js';
import { standing } from '../standing.js';
import { buildWater, waterRows, sprayAt } from './water.js';
import { Gas, howFrom } from './gas.js';
import { pushOfOne } from './gasPhysics.js';
import { TUNE, onTune } from './tuning.js';
import { launchJet } from '../ships/heliotrope.js';
import { BURST } from '../flights/tomorrow.js';

const NOZZLE = { sea: 0.62, vac: 1.15, mag: 2.5, cell: 0.56, light: 1.27 }; // exit radius, metres; mag: a flame held by magnet rings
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

export function createLaunchFx({ renderer, scene, camera, rng, sunDir, booster, ship, body, scale, steps, propellant, gasLevel = { grid: 'high' }, live = false, rocks = true }) {
  const solo = !body.booster; // flies without one
  const BOOSTER_RINGS = solo ? [] : plumeRings(body.booster);
  const SHIP_RINGS = plumeRings(body.ship);
  let prop;
  const field = makeFieldUniforms(makeNoise(renderer));
  const pass = new VolumetricPass(camera, field, { scale, steps });
  const U = pass.u;
  U.uSun.value.copy(sunDir).normalize();
  let gas = null; // the smoke simulation, made when it is first wanted
  let world = null;
  let level = gasLevel;
  let last = null; // what the gas was last asked for
  const lifts = solo ? body.ship : body.booster; // the stage that blows on the pad
  const each = pushOfOne(body); // N, one engine at sea level
  const most = each * lifts.engines.reduce((n, r) => n + (r[3] === 'vac' ? 0 : r[0]), 0);
  const blows = (at) => (t) => {
    const v = at(t);
    return { ...v, thrust: v.thr * each * lifts.engines.reduce((n, r, k) => n + (r[3] === 'vac' ? 0 : r[0]) * (v.lit?.[k] ?? 0), 0) };
  };
  /** Brings the simulated smoke to this moment. Returns whether there is any. */
  function flow(s) {
    const G = TUNE.gas;
    U.uGas.value = 0;
    if (!G.on || !TUNE.smoke.on || !s.lowestAt) { last = null; return false; }
    if (!gas) { gas = new Gas(renderer, U, { most, solo }); if (world) gas.land(world); }
    const back = last && (s.flown !== last.flown || (s.flown && s.t < last.t)); // the flight will go on differently
    last = s;
    if (!gas.goTo(s.t, howFrom({ ...G, ...TUNE.gasCost }, level), blows(s.lowestAt), { most: live ? 10 : Infinity, changed: back })) return false;
    U.uGas.value = 1;
    return true;
  }
  /** Live only: carry on where a jump in time left the gas behind. */
  const catchUp = () => { if (gas?.behind && last) flow(last); return !!gas?.behind; };
  /** Colours and burning of the fuel, with any the effects menu overrules. */
  function setFuel() {
    prop = PROPELLANTS[TUNE.flame.fuel || propellant] || PROPELLANTS.methalox;
    const F = TUNE.flame;
    for (const [u, k] of [['uNozzle', 'nozzle'], ['uCore', 'core'], ['uAfter', 'after'], ['uEdge', 'edge'], ['uHigh', 'high'], ['uGlow', 'glow']]) {
      U[u].value.setRGB(...prop[k]);
      const own = F[k === 'glow' ? 'after' : k]; // the light it throws follows the fire
      if (own) U[u].value.setStyle(own);
    }
    U.uProp.value.set(prop.soot * F.soot, prop.afterburn * F.fire, prop.diamonds * F.diamonds, 0.15 * F.bright);
  }
  setFuel();
  onTune((path) => { if (path.startsWith('flame.')) setFuel(); });

  const o = outlineOf(ship);
  U.uHull.value.set(...o.hull);
  U.uFlapA.value.set(...o.aft);
  U.uFlapF.value.set(...o.fwd);

  const debris = buildDebris(rng, { field: U, live, rocks });
  scene.add(debris.group);
  const water = buildWater(U);
  scene.add(water.mesh);
  // always in the scene: adding a light later would recompile every material
  const lamp = new THREE.PointLight(U.uGlow.value.clone(), 0, 900, 1.6);
  scene.add(lamp);
  // the ship's own flame, for when it hangs over the pad next to the booster
  const lampShip = lamp.clone();
  scene.add(lampShip);

  const dir = new THREE.Vector3();
  const quat = new THREE.Quaternion();

  function setPlume(i, group, rings, alt, thr, lit, gim, each, beam = 0) {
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
    const F = TUNE.flame;
    const jet = jetAt(alt, prop);
    jet.expansion *= F.width;
    jet.cell *= F.spacing;
    const air = Math.min(ambientPressure(alt) / 1.013, 1);
    const deq = 2 * Math.sqrt(area); // the lit engines as one nozzle
    const re = rings[0][3];
    // about 1.7x the 71 m booster at sea level, about 4x in thin air
    let len = deq * (16.5 + 26 * Math.pow(1 - air, 1.6)) * (0.45 + 0.55 * thr) * F.length;
    const cellBig = jet.cell * deq * 0.62; // merged jet is part-mixed, so shorter than ideal
    const lit3 = rings.reduce((a, r, k) => a + r[0] * lit[k], 0);
    P.c.x = Math.min(Math.max((8 - lit3) / 4, 0), 1) * (rings.length === 3 || air > 0.5 ? 1 : 0.4);
    P.c.y = rings[1]?.steers ? 1 : 0;
    P.lit.w = Math.min(1, 0.25 + 0.75 * share) * Math.min(1, share * 4);
    P.a.set(len, thr, jet.expansion, air);
    const bound = reach * jet.expansion * 1.25 + 0.12 * len + Math.hypot(gx, gz) * len + 2 + 0.55 * len * Math.pow(1 - air, 6);
    P.b.set(jet.cell * re * 2, reach, cellBig, bound);
    P.c.z = beam;
    if (beam) { // held in by magnets: a narrow column of shock diamonds, no fire round it
      const j = launchJet(air, thr);
      const r = j.radius * F.width;
      len = 2.2 * j.core * F.length;
      P.a.set(len, thr, 1, air);
      P.b.set(j.cell * F.spacing, r, j.cell * F.spacing, 4.2 * r + 0.02 * len + Math.hypot(gx, gz) * len);
      P.c.w = j.core * F.length;
    }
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
    o.set(e[12], e[13], e[14], (beam ? 34 : 64) * thr * Math.sqrt(share) * prop.afterburn * F.glowSmoke);
    if (!F.on) P.a.y = o.w = 0; // the engines still steer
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
    const E = TUNE.entry;
    const heat = E.on ? Math.max(Math.min(s.heat || 0, 1) * E.heat, 0) : 0;
    U.uQ.value.set(heat > 0.01 ? heat : 0, t, (38 + 34 * heat) * E.wake, 170 * E.speed);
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
    setFuel(); // the colours it would have without the tint
    for (const [u, name, bright] of [['uNozzle', 'nozzle', 1], ['uCore', 'core', 1.15], ['uAfter', 'after', 1], ['uEdge', 'edge', 0.55], ['uHigh', 'high', 1], ['uGlow', 'glow', 1]]) {
      const own = U[u].value.toArray();
      const top = Math.max(...own);
      U[u].value.setRGB(...own.map((v, i) => v + (tint ? tint.rgb[i] * top * bright - v : 0) * k));
    }
  }
  let tinted = false;

  /** s: { t, booster:{alt,thr,lit,gim,hover}, ship:{alt,thr,lit,heat,gim,hover,yaw,lamp}, altAt };
   *  lit = burning share of each ring, hover = how much the middle engines trim
   *  one by one, yaw = roll about its own axis, lamp = light the pad */
  function update(s) {
    const { t } = s;
    const { flame: F, smoke: K, fog: V, entry: E } = TUNE;
    U.uTime.value = t;
    U.uTuneA.value.set(F.speed, F.ragged, K.billow, 1 / K.billowSize);
    U.uTuneB.value.set(K.shadow, V.vents, V.fall, E.bright);
    U.uTuneD.value.x = F.bright;
    U.uTuneC.value.set(1 / V.billowSize, V.billow, K.shade);
    const gb = s.booster.gim; // how far the engines swing, from flight.js
    const push = s.ship.gim;
    const gs = rolled([push[0] + (s.ship.trim || 0), push[1]], s.ship.yaw || 0);
    tintFlame(s.ship.tint);
    const eb = engineGimbals(gb, t, s.booster.hover || 0, BOOSTER_RINGS[0]?.[2] || 0);
    const es = engineGimbals(gs, t + 40, s.ship.hover || 0, SHIP_RINGS[0][2]);
    const thrB = boosterThrottle(t, s.booster.thr);
    const b = solo ? { on: false } : setPlume(0, booster.group, BOOSTER_RINGS, s.booster.alt, thrB, s.booster.lit, gb, eb);
    const h = setPlume(1, ship.group, SHIP_RINGS, s.ship.alt, s.ship.thr * (s.ship.flame ?? 1), s.ship.lit, gs, es, s.ship.beam);
    steer(booster.gimbals, b.on ? gb : [0, 0], b.on ? eb : STILL);
    steer(ship.gimbals, h.on ? gs : [0, 0], h.on ? es : STILL);

    const c = cloudAt(t);
    const sim = flow(s);
    U.uCloud.value.set(c.radius * K.radius, c.height * K.height, K.on ? c.density * K.density : 0, c.dust * K.dirt);
    if (sim) {
      const L = TUNE.gasLook;
      U.uCloud.value.set(c.radius, c.height, 1, 1);
      U.uTuneA.value.z = L.fold;
      U.uTuneB.value.x = L.shadow;
      U.uTuneC.value.z = L.shade;
      U.uGLook.value.set(L.density, L.fine, L.soft, L.clear);
      U.uGTint.value.set(L.dirt, L.glow, L.hollow, L.puff);
      if (solo) U.uJet.value[1].w *= Math.min((most / 74.4e6) * 1.5, 1); // a small flame throws less light on the smoke round it
    } else if (TUNE.gas.on && s.lowestAt) U.uCloud.value.z = 0;
    U.uCloudB.value.set(c.age, c.grow, c.lift, c.dome);
    U.uCloudC.value.set(...cloudSpot(t), c.drift[0] * K.drift, c.drift[1] * K.drift);

    const m = mistAt(t, V.start);
    if (!V.on) m.ground = m.farm = m.hull = 0;
    const at = booster.group.matrixWorld.elements;
    if (solo) Object.assign(m, { ground: 0, farm: 0, hull: 0 }); // no tank farm, tower or deluge where it stands
    U.uMist.value.set(m.ground * V.pad, m.radius * V.reach, m.height * V.height, m.farm * V.farm);
    U.uMistB.value.set(m.hull * V.hull, at[12], at[13], at[14]);
    U.uPull.value.set(m.top, m.run * V.fall, m.draw * V.pull, 0);
    if (V.pull < 1) U.uPull.value.x += (118 - m.top) * (1 - V.pull); // less pull: the vapour stays up
    const W = TUNE.water;
    const w = W.on && !solo && (t < 100 || W.atCatch) ? sprayAt(t, W) : { press: 0, thick: 0 };
    U.uSpray.value.set(w.press, w.thick * W.spray, W.height, W.reach);
    m.layers.forEach(([go, ...l], i) => U.uMistL.value[i].set(go * V.roll, ...l));

    smokeLayers(t).forEach((l, i) => {
      U.uLayA.value[i].set(l.sx, l.sy, l.turn * K.churn, l.w);
      U.uLayB.value[i].set(...l.seed, l.grown);
    });

    // flame reaching the pad spreads sideways as a sheet of fire
    const [low, thrLow] = solo ? [h, s.ship.thr] : [b, b.thr];
    const e = (solo ? ship : booster).group.matrixWorld.elements;
    const hit = low.on ? Math.min(Math.max(1.15 - e[13] / low.len, 0), 1) : 0;
    U.uBlast.value.set((F.on && hit * hit * thrLow * (s.ship.beam ? 0.25 : solo ? 0.75 : 2.4) * F.pad) || 0, solo ? 11 : t < 100 ? 56 : 44, e[12], solo ? e[14] : 0);
    U.uSplash.value = Math.min(Math.max((e[13] - 22) / 45, 0), 1);

    const A = TUNE.waves;
    const wv = wavesAt(t, e[13], A.on && b.on ? b.thr : 0, b.on ? b.share : 0);
    U.uWave.value.set(solo ? 0 : 2.6 * wv.power * A.strength, t, A.mist, wv.start * A.start);
    U.uWaveB.value.set(wv.from, (WAVE.speed * A.speed) / (WAVE.spacing * A.spacing), WAVE.speed * A.speed, A.smoke);
    U.uWaveC.value.set(e[12], wv.y, e[14]);

    const heat = plasma(s.ship, t);
    const near = low.on && e[13] < 3000;
    const glow = F.on ? F.glowGround : 0;
    const shiver = (a, b) => 1 + F.flicker * (0.06 * Math.sin(t * a) + 0.04 * Math.sin(t * b));
    lamp.position.set(e[12], Math.max(e[13] - (solo ? 12 : 26), solo ? 4 : 7), e[14] + 0.01);
    lamp.intensity = near ? (solo ? (body.ship.jet ? 9000 : 1100 * body.ship.engines[0][0]) : 26000) * low.thr * low.share * glow * shiver(37, 53) : 0;
    if (near && s.ship.firstLight) lamp.intensity += 30000 * s.ship.firstLight * F.flash;

    const over = ship.group.matrixWorld.elements;
    lampShip.position.set(over[12], Math.max(over[13] - 14, 7), over[14]);
    lampShip.intensity = s.ship.lamp && h.on && over[13] < 3000 ? 15000 * h.thr * h.share * glow * shiver(41, 59) : 0;

    if (heat > 0) {
      // the glow under the belly lights the hull and flaps
      lamp.position.set(0, 26, s.ship.shock || 15).applyMatrix4(ship.group.matrixWorld);
      lamp.intensity = 34 * E.hull * heat * heat * (1 + 0.10 * Math.sin(t * 19) + 0.07 * Math.sin(t * 31));
    }
    if (heat > 0 && s.ship.shock) lamp.intensity *= 5; // brighter and further off than hot belly gas
    if (heat > 0) lamp.color.setRGB(...(s.ship.shock ? GLOW.held : GLOW.heat));
    else lamp.color.copy(U.uGlow.value); // follows the effects menu and the flame's tint
    lampShip.color.copy(U.uGlow.value);
    if (s.ship.flash !== undefined) { // blasts under a plate: for a moment they light everything
      const f = F.on ? s.ship.flash * F.bright : 0;
      lamp.position.set(0, -BURST, 0).applyMatrix4(ship.group.matrixWorld);
      lamp.position.y = Math.max(lamp.position.y, 5);
      lamp.intensity = e[13] < 3000 ? 60000 * f * F.glowGround : 0;
      lamp.color.setRGB(0.8, 0.7, 1);
      U.uJet.value[1].set(lamp.position.x, lamp.position.y, lamp.position.z, 260 * f * F.glowSmoke);
      U.uJetB.value[1].set(0, -1, 0, 20);
    }

    debris.update(t, s.altAt, solo ? { on: false } : TUNE.debris, solo ? { on: false } : TUNE.rubble); // no ice to shed, no trench to throw rocks from
    standing.update(t, TUNE.blast, live, TUNE.life.clear);
    water.update(solo ? 1e4 : t, near && !solo ? Math.min(hit * b.thr, 1) * 0.5 : 0, TUNE.water);
    pass.setActive((F.on && (b.on || h.on)) || U.uCloud.value.z > 0.002 || heat > 0 || m.ground + m.hull + m.farm + w.press * w.thick > 0.001);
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
  const setQuality = ({ scale, steps, adapts, gas: g }) => {
    if (g) level = g;
    U.uSteps.value = steps;
    for (const v of views) v.setQuality({ scale, adapts });
  };

  U.uGas.value = TUNE.gas.on ? 1 : 0;
  if (live) pass.warm(renderer);

  return { pass, update, catchUp, get gas() { return gas; }, land: (w) => { world = w; gas?.land(w); debris.land(w); standing.land(w); }, uniforms: U, get prop() { return prop; }, bake, viewFrom, setQuality };
}
