/* Starship full-stack viewer.
 *
 * URL contract:  ?shot=1&ui=0&az=0&el=2&dist=560&look=72&fov=17&camY=&sun=118&bloom=1
 * Walk mode:     ?walk=1[&wx=&wz=&wyaw=&wpitch=&walkfly=1&walkfov=]  (V toggles)
 * Automation:    window.BRAIN.{ready, error, setCam, setSun, option, stats,
 *                walk, walkTo, walkState, life}
 * Fly it:        ?anim=1&pilot=launch|catch|barge|arms|hop|flip|orbit   (Y takes over from the film)
 * Effects menu:  F6; settings live in fx/tuning.js, BRAIN.effects sets them
 * Birds, drones: B follows one after another; ?life=0 leaves them out; BRAIN.life
 */
import { installNotes } from '../annotate/index.js'; // stays first: it records where things are made
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { mulberry32, makeMaterials } from '../materials.js';
import { buildSky, SKIES, DEFAULT_SKY } from '../sky/index.js';
import { buildWorld } from '../model.js';
import { SHIP, setShip } from '../ships/active.js';
import { createLaunchAnim } from '../anim.js';
import { createFireball } from '../pilot/fireball.js';
import { createIonLight } from '../fx/ions.js';
import { createExotics } from '../fx/exotics/index.js';
import { groundY, setGroundCurve, setRidges } from '../terrain.js';
import { createLaunchFx } from '../fx/index.js';
import { TUNE, setTune, resetTune, changedTune, loadTune, onTune, loadSaved, saveNow } from '../fx/tuning.js';
import { createEffectsPanel } from '../effects/panel.js';
import { createSound } from '../sound/index.js';
import { aimCamera, createPictures } from '../views.js';
import { LEVELS, levelOf, nextLevel, settingsFor, savedLevel, saveLevel } from '../quality.js';
import { createOcean } from '../ocean/index.js';
import { seaOn } from '../ocean/coast.js';
import { boosterAt, FLIGHT, landing, setLanding, shipAt, showTimeOf } from '../flight.js';
import { buildLife } from '../life/index.js';
import { updateYard, yardLife } from '../yard/index.js';
import { asBuilt } from '../standing.js';
import { BERM } from '../padworks.js';
import { createFollow } from '../life/follow.js';
import { createTouch } from '../input/touch.js';
import { createTiltPad } from '../input/tiltpad.js';
import { sharedMotion } from '../input/motion.js';

// Smoothed edges sample a surface slightly outside its triangles, where a
// highlight can come out thousands of times too bright and flood the picture.
THREE.ShaderChunk.opaque_fragment = `outgoingLight = clamp(outgoingLight, 0.0, 16.0);\n${THREE.ShaderChunk.opaque_fragment}`;

const P = new URLSearchParams(location.search);
const SHOT = P.get('shot') === '1';
const SHOW_UI = P.get('ui') !== '0' && !SHOT;
const num = (k, d) => (P.has(k) ? parseFloat(P.get(k)) : d);
if (SHOT) document.body.classList.add('shot');

/* ------------------------------------------------------------------ boot */

window.BRAIN = {
  ready: false,
  error: null,
  frames: 0,
  invalidate: () => { dirty = true; }, // e.g. a ground photo finished decoding
  setCam: () => {},
  setSun: () => {},
  option: () => {},
  stats: () => ({}),
};

let renderer;
let scene;
let camera;
let composer;
let PICTURES = null; // draws the main picture and, after separation, the second
let sunLight;
let fillLight;
let hemiLight;
let SKY = null;
let glarePass = null;
let dirty = true;
let exposure = 1.0;
let bloomOn = P.get('bloom') !== '0';
let WORLD = null;
let FX = null; // volumetric flame, smoke and debris (?anim=1, ?launch=1)
let ANIM = null; // launch-cycle animation (?anim=1)
let SEA = null; // ocean and landing barge (?anim=1)
let shadowAt = 'pad'; // where the sun's shadow map is aimed, see aimSun()
const FIRE = P.get('anim') ? createFireball() : null; // for flights that go wrong
let EXOTICS = null; // the engines of Tomorrow's Rockets
let IONS = null; // the light of a ship's ion engines
let LIFE = null; // birds and drones (?life=0 leaves them out)
let FOLLOW = null; // camera that flies beside one of them (B)
// recorded pictures never depend on what someone picked in the menu
if (!SHOT && !P.has('export')) {
  loadSaved(localStorage);
  let saving;
  onTune(() => { clearTimeout(saving); saving = setTimeout(() => saveNow(localStorage), 300); });
}
let EFFECTS = null; // the F6 menu
let SOUND = null; // sound of the launch; none in recorded pictures
let quality = levelOf(P.get('quality') || (SHOT ? 'high' : savedLevel())).id;
let Q = qualityNow();
const skyViews = []; // each picture's scene and cloud passes
let lifeClock = num('lifet', 40); // seconds; stands still in ?shot=1
const view = {
  az: num('az', 0),
  el: num('el', 2),
  dist: num('dist', 560),
  look: num('look', 72),
  fov: num('fov', 17),
  tx: num('tx', 0), // look-at target x/z, so site shots can frame anywhere
  tz: num('tz', 0),
  camY: P.has('camY') ? parseFloat(P.get('camY')) : null,
};

// Must be declared before init() runs: init -> wireUI reads it, and `const` is
// in its temporal dead zone until this line is evaluated. It used to sit lower
// in the file, which only broke the interactive page (no ?shot=1), never the
// capture path — the capture harness returns from wireUI before touching it.
const VIEWS = [
  ['Front · heat shield', { az: 0, el: 2, dist: 560, look: 72, fov: 17 }],
  ['Front three-quarter', { az: 32, el: 3, dist: 540, look: 72, fov: 17 }],
  ['Profile · 90°', { az: 90, el: 2, dist: 560, look: 72, fov: 17 }],
  ['Rear three-quarter', { az: 148, el: 3, dist: 540, look: 72, fov: 17 }],
  ['Rear · leeward', { az: 180, el: 2, dist: 560, look: 72, fov: 17 }],
  ['Profile · 270°', { az: 270, el: 2, dist: 560, look: 72, fov: 17 }],
  ['Booster portrait', { az: 44, el: 4, dist: 235, look: 52, fov: 17 }],
  ['Ship portrait', { az: 12, el: 3, dist: 165, look: 113, fov: 18 }],
  ['Engine bay', { az: 15, el: -36, dist: 12.5, look: 18.5, fov: 62 }],
  ['Grid fins', { az: 84, el: 8, dist: 52, look: 82, fov: 22 }],
  ['Aft flaps', { az: 66, el: 2, dist: 44, look: 96, fov: 24 }],
  ['Nose + forward flaps', { az: 10, el: 4, dist: 44, look: 128, fov: 24 }],
  ['Wide · launch site', { az: 52, el: 2, dist: 900, look: 76, fov: 32 }],
];

/* -------------------------------------------------------------- walk mode */

/* Collision-less first-person walkthrough — the phase-1 preview of the UE5
 * experience.  WASD ground walk with terrain clamping, F toggles free fly,
 * V enters/exits, drag (or arrow keys) to look, Shift sprints.  Ground
 * height is bilinearly sampled from the rendered Terrain mesh's own
 * heightfield, so the feet always match what is visible, whatever site.js
 * does to the ground.  Must sit above init(): `const walk` is read from
 * listener closures and the ?walk=1 boot. */

const D2R = Math.PI / 180;
const AMBIENT_REF = 0.2; // average skylight of the default morning sky
const WALK_EYE = 1.75;
const WALK_FOV = num('walkfov', 55);
const walk = {
  on: false,
  fly: P.get('walkfly') === '1',
  pos: new THREE.Vector3(num('wx', 62), WALK_EYE, num('wz', 54)),
  yaw: num('wyaw', 49), // deg; 0 looks toward -Z (north), +90 toward +X (east)
  pitch: num('wpitch', 8),
  keys: new Set(),
  saved: null,
  speed: 34, // fly speed, m/s; the scroll wheel changes it
  ride: null, // vehicle group the fly camera travels with
  rideAt: new THREE.Vector3(),
};
let walkHint = null;
let walkBtn = null;
let walkBoxes = []; // world-space AABBs of solid structures, for walk collision

function groundEye() {
  if (walk.fly) return walk.pos.y;
  return Math.max(groundY(walk.pos.x, walk.pos.z), -3.2) + WALK_EYE;
}

function updateWalkCam() {
  if (walk.fly) {
    // stay above ground (the terrain data ends a few km out)
    walk.pos.y = Math.max(walk.pos.y, Math.max(groundY(walk.pos.x, walk.pos.z), -1) + 0.5);
  }
  camera.position.copy(walk.pos);
  camera.rotation.set(walk.pitch * D2R, walk.yaw * D2R, 0, 'YXZ');
  camera.fov = WALK_FOV;
  camera.updateProjectionMatrix();
  if (ANIM) ANIM.api.updateSky();
  dirty = true;
}

/* Fly camera during the launch.  It starts exactly where the film's camera is,
 * and can ride along with whichever vehicle is nearest. */
function enterFly() {
  const d = camera.getWorldDirection(new THREE.Vector3());
  walk.pos.copy(camera.position);
  walk.yaw = (Math.atan2(-d.x, -d.z) / D2R + 360) % 360;
  walk.pitch = Math.max(-85, Math.min(85, Math.asin(d.y) / D2R));
  walk.fly = true;
  // off the pad the vehicle would be gone in a second, so go along with it
  const v = nearestVehicle();
  walk.ride = v.position.y > 150 ? v : null;
  if (walk.ride) walk.rideAt.copy(v.position);
}

function nearestVehicle() {
  const d = (v) => v.position.distanceTo(walk.pos);
  const { booster, ship } = WORLD;
  return d(booster) < d(ship.group) ? booster : ship.group;
}

function rideAlong() {
  if (!walk.ride) return;
  walk.pos.add(walk.ride.position).sub(walk.rideAt);
  walk.rideAt.copy(walk.ride.position);
}

/** The corner panel: name and numbers of the ship on show. */
function shipPanel() {
  document.querySelector('#ui h1').textContent = SHIP.name.toUpperCase();
  document.querySelector('#ui .sub').textContent = SHIP.status;
  document.querySelector('#ui dl').replaceChildren(...SHIP.spec.slice(0, 5).flatMap(({ label, value }) => ['dt', 'dd'].map((tag, i) => {
    const e = document.createElement(tag);
    e.textContent = i ? value : label;
    return e;
  })));
}

function showFlyHelp() {
  if (!walkHint || !ANIM) return;
  const who = !walk.ride ? 'off' : walk.ride === WORLD.booster ? 'Super Heavy' : 'Starship';
  const v = walk.speed;
  const line = [
    ['W A S D', 'move'], ['E / Q', 'up / down'], ['Drag', 'look around'],
    ['Scroll', `speed: ${v < 10 ? v.toFixed(1) : Math.round(v)} m/s`], ['Shift', 'faster'],
    ['G', `ride with rocket: ${who}`], ['P', 'play / pause'], ['T', 'speed'],
    ['Y', 'fly the rocket yourself'],
    ['1 to 0', 'named cameras'], ['K', 'next sky'], ['F4', 'picture quality'],
    ['X', 'swap ship and booster'], ['L', 'small picture / side by side'],
    ['B', 'follow birds and drones'],
    ['H', 'hide the graphics'], ['V', 'leave fly camera'],
  ];
  walkHint.replaceChildren(...line.map(([k, what]) => {
    const row = document.createElement('div');
    const key = document.createElement('b');
    key.textContent = k;
    key.style.cssText = 'display:inline-block;width:64px;font-weight:600';
    row.append(key, what);
    return row;
  }));
}

function setWalk(on) {
  if (on === walk.on) return;
  walk.on = on;
  walk.keys.clear();
  if (on) {
    walk.saved = { ...view };
    if (ANIM) enterFly();
    walk.pos.y = groundEye();
    camera.near = 0.12;
    updateWalkCam();
  } else {
    camera.near = 1.0;
    if (walk.saved) Object.assign(view, walk.saved);
    applyCam();
  }
  if (ANIM) {
    ANIM.api.flying(on);
    if (!on) ANIM.api.seek(ANIM.state.t); // put the film's camera and sky back
    showFlyHelp();
  }
  if (walkHint) walkHint.style.display = on && !SHOT ? '' : 'none';
  if (walkBtn) walkBtn.textContent = on ? 'EXIT WALK' : 'WALK';
  dirty = true;
}

function stepWalk(dt) {
  if (!walk.on || dt <= 0) return;
  const k = walk.keys;
  const sp = (walk.fly ? walk.speed : 7.2) * (k.has('shift') ? 4.2 : 1);
  const yawR = walk.yaw * D2R;
  const pitchR = walk.pitch * D2R;
  const f = walk.fly
    ? new THREE.Vector3(
        -Math.sin(yawR) * Math.cos(pitchR),
        Math.sin(pitchR),
        -Math.cos(yawR) * Math.cos(pitchR)
      )
    : new THREE.Vector3(-Math.sin(yawR), 0, -Math.cos(yawR));
  const r = new THREE.Vector3(Math.cos(yawR), 0, -Math.sin(yawR));
  const mv = new THREE.Vector3();
  if (k.has('w')) mv.add(f);
  if (k.has('s')) mv.sub(f);
  if (k.has('d')) mv.add(r);
  if (k.has('a')) mv.sub(r);
  if (walk.fly) {
    if (k.has('e') || k.has(' ')) mv.y += 1;
    if (k.has('q') || k.has('c')) mv.y -= 1;
  }
  if (!mv.lengthSq()) return;
  mv.normalize().multiplyScalar(sp * dt);
  walk.pos.add(mv);
  if (!ANIM || !walk.fly) {
    walk.pos.x = Math.max(-4700, Math.min(1250, walk.pos.x));
    walk.pos.z = Math.max(-2500, Math.min(3450, walk.pos.z));
  }
  if (!walk.fly) {
    walk.pos.y = groundEye();
    resolveWalkCollisions();
  }
  updateWalkCam();
}

/* Push the walker out of any solid structure AABB (cylinder-radius test in
 * XZ). Boxes are collected from the built scene; transparent fences, the
 * terrain/water/roads and tiny parts are excluded. */
function resolveWalkCollisions() {
  const R = 0.45;
  for (const b of walkBoxes) {
    const gy = groundY(walk.pos.x, walk.pos.z);
    if (b.max.y < gy + 0.4) continue; // buried or a floor slab
    if (walk.pos.y < b.min.y - 0.3 || walk.pos.y > b.max.y + 1.9) continue;
    const cx = Math.max(b.min.x, Math.min(walk.pos.x, b.max.x));
    const cz = Math.max(b.min.z, Math.min(walk.pos.z, b.max.z));
    const dx = walk.pos.x - cx;
    const dz = walk.pos.z - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= R * R) continue;
    if (d2 < 1e-9) {
      // inside the box: leave through the nearest side
      const { x, z } = walk.pos;
      const [out, axis, to] = [
        [x - b.min.x, 'x', b.min.x - R], [b.max.x - x, 'x', b.max.x + R],
        [z - b.min.z, 'z', b.min.z - R], [b.max.z - z, 'z', b.max.z + R],
      ].reduce((a, c) => (c[0] < a[0] ? c : a));
      if (out >= 0) walk.pos[axis] = to;
      continue;
    }
    const d = Math.sqrt(d2);
    const push = (R - d) / d;
    walk.pos.x += dx * push;
    walk.pos.z += dz * push;
  }
}

function buildWalkColliders(root) {
  walkBoxes = [];
  root.updateMatrixWorld(true);
  const add = (bb) => {
    const dx = bb.max.x - bb.min.x;
    const dy = bb.max.y - bb.min.y;
    const dz = bb.max.z - bb.min.z;
    if (dy < 1.1 || dy > 260 || dx < 0.25 || dz < 0.25) return;
    if (bb.min.y > 40) return; // overhead trusses don't block a walk
    walkBoxes.push(bb);
  };
  root.traverse((o) => {
    // merged groups (buildings.js) carry one box per original piece
    if (o.userData.solids) {
      o.userData.solids.forEach(add);
      delete o.userData.solids; // userData is written into GLB exports
      o.userData.merged = true;
      return;
    }
    if (o.parent && o.parent.userData.merged) return;
    if (!o.isMesh || !o.geometry) return;
    if (o.material && o.material.transparent) return;
    let p = o;
    let skip = false;
    while (p) {
      const n = p.name || '';
      if (n === 'Ground' || n === 'Water' || n === 'Scrub' || n === 'Brush' || n === 'Boiloff' || n === 'PadSmoke' || n === 'Ocean') {
        skip = true;
        break;
      }
      p = p.parent;
    }
    if (skip) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    add(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld));
  });
}

function installWalk() {
  window.addEventListener('keydown', (e) => {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    const k = e.key.toLowerCase();
    if (k === 'f4' && !e.repeat && !e.altKey) {
      e.preventDefault();
      return pickQuality(nextLevel(quality));
    }
    if (k === 'v') {
      setWalk(!walk.on);
      return;
    }
    if (k === 'k' && !e.repeat && !e.ctrlKey) { // next sky
      const names = Object.keys(SKIES);
      return setSky(names[(names.indexOf(SKY.look.name || P.get('sky') || DEFAULT_SKY) + 1) % names.length]);
    }
    if (ANIM && !e.repeat && !e.ctrlKey && !e.altKey) {
      if (k === 'y') {
        ANIM.api.takeControls();
        if (!ANIM.api.pilot) showToast('Not at this moment', 'You can take over during the launch, and in the last minute before a landing.');
        return;
      }
      if (k === 'p') return ANIM.api.toggle();
      if (k === 'm' && SOUND) return SOUND.toggle();
      if (k === 't') return ANIM.api.cycleRate();
      if (/^[0-9]$/.test(k)) {
        const v = ANIM.api.views[(Number(k) + 9) % 10]; // 1 is the film
        if (v && FOLLOW) FOLLOW.leave();
        return v && ANIM.api.setView(v.id);
      }
      if (k === 'x') return ANIM.api.swapPictures();
      if (k === 'c' && !walk.on) return ANIM.api.cameraPanel(); // flying, C goes down
      if (k === 'l') return ANIM.api.setLayout();
      if (k === ']') return ANIM.api.skip(1);
      if (k === '[') return ANIM.api.skip(-1);
      if (k === 'h') {
        const on = !ANIM.api.graphicsShown();
        ANIM.api.showGraphics(on);
        if (walkHint) walkHint.style.display = on && walk.on ? '' : 'none';
        return;
      }
      if (k === 'g' && walk.on) {
        walk.ride = walk.ride ? null : nearestVehicle();
        if (walk.ride) walk.rideAt.copy(walk.ride.position);
        return showFlyHelp();
      }
    }
    if (k === 'escape' && walk.on) {
      setWalk(false);
      return;
    }
    if (!walk.on) return;
    if (k === 'f') {
      walk.fly = !walk.fly;
      if (!walk.fly) {
        walk.pos.y = groundEye();
        walk.ride = null;
      }
      showFlyHelp();
      updateWalkCam();
      return;
    }
    if (k === 'arrowleft') { walk.yaw = (walk.yaw + 4) % 360; updateWalkCam(); return; }
    if (k === 'arrowright') { walk.yaw = (walk.yaw - 4 + 360) % 360; updateWalkCam(); return; }
    if (k === 'arrowup') { walk.pitch = Math.min(85, walk.pitch + 3); updateWalkCam(); return; }
    if (k === 'arrowdown') { walk.pitch = Math.max(-85, walk.pitch - 3); updateWalkCam(); return; }
    walk.keys.add(k);
    if (k === ' ') e.preventDefault();
  });
  window.addEventListener('keyup', (e) => walk.keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => walk.keys.clear());
}

try {
  init();
} catch (err) {
  window.BRAIN.error = String(err && err.stack ? err.stack : err);
  console.error(err);
  throw err;
}

function init() {
  const canvas = document.getElementById('c');

  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
    logarithmicDepthBuffer: true, // the planet is 637 km in radius — linear depth dies at that range
  });
  renderer.info.autoReset = false;
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = exposure;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  scene = new THREE.Scene();

  const rng = mulberry32(20261030);
  const MAT = makeMaterials(rng);

  // ---------------- sky, reflections and haze (viewer/sky)
  SKY = buildSky({ renderer, scene, preset: P.get('sky') || DEFAULT_SKY, live: !SHOT, clouds: P.get('clouds') !== '0' });
  scene.environmentIntensity = 1.15;
  const sunDir = SKY.light.sunDir;

  // ---------------- lights: colour and direction follow the sky, see lightFromSky()
  sunLight = new THREE.DirectionalLight(0xffffff, 3.2);
  sunLight.target.position.set(0, 60, 0);
  sunLight.castShadow = true;
  const sc = sunLight.shadow;
  sc.mapSize.set(Q.shadows, Q.shadows);
  sc.camera.left = -235;
  sc.camera.right = 235;
  sc.camera.top = 275;
  sc.camera.bottom = -150;
  sc.camera.near = 1;
  sc.camera.far = 1300;
  sc.bias = -0.0006;
  sc.normalBias = 0.22;
  scene.add(sunLight);
  scene.add(sunLight.target);

  fillLight = new THREE.DirectionalLight(0xbcd2e8, 0.38);
  scene.add(fillLight);

  hemiLight = new THREE.HemisphereLight(0xa7c6e4, 0x6b6350, 0.32);
  scene.add(hemiLight);

  // warm bounce off the concrete pad — keeps shadowed steel from going blue-black
  const bounce = new THREE.DirectionalLight(0xc79c6b, 0.3);
  bounce.position.set(20, -120, 30);
  scene.add(bounce);

  // ---------------- world
  setShip(P.get('ship') || 'v3'); // viewer/ships/catalogue.js
  shipPanel();
  const world = buildWorld(MAT, rng, {
    catch: P.get('catch') === '1',
    launch: P.get('launch') === '1',
    anim: P.get('anim') === '1',
    meshFx: P.get('export') === 'glb',
  });
  scene.add(world.root);
  window.__tiles = world.tiles;

  // camera first: the volumetric flame/smoke pass and the animation both use it
  camera = new THREE.PerspectiveCamera(18, window.innerWidth / window.innerHeight, 1.0, 3000000);
  if (P.get('anim') === '1' && world.ship.setIons) IONS = window.BRAIN.ions = createIonLight(world.ship);
  if (P.get('anim') === '1') EXOTICS = createExotics(world.ship, SHIP.id);
  if (P.get('export') !== 'glb' && (P.get('anim') === '1' || P.get('launch') === '1')) {
    FX = createLaunchFx({
      live: !SHOT,
      renderer, scene, camera, sunDir,
      rng: mulberry32(33),
      booster: { group: world.booster, gimbals: world.booster.userData.gimbals },
      ship: world.ship,
      body: SHIP.body,
      scale: Q.smoke, // share of screen resolution: 1 = sharpest
      steps: Q.smokeSteps,
      gasLevel: Q.gas,
      propellant: P.get('prop') || 'methalox', // methalox | kerolox | hydrolox
      rocks: P.get('debris') !== '0', // ?debris=0 leaves out the thrown rocks
    });
    window.BRAIN.fx = FX;
  }

  SKY.onChange(lightFromSky);

  // launch-cycle animation: deterministic seek(t), webcast HUD, auto camera
  if (P.get('anim') === '1') {
    // camera shake, off unless asked for in the effects menu: rumble at liftoff and at the catch — pure
    // deterministic sines of t, so recorded frames stay reproducible.
    // ?shakerate=0.35 for 24 pictures a second: at full speed (up to 12 a second)
    // they would catch it at opposite ends each time, which looks like flicker
    const shakeRate = Number(P.get('shakerate')) || 1;
    const shakeFn = (t, heat) => {
      let amp = 0.5 * heat; // re-entry buffet
      if (t >= -2 && t <= 14) amp = 2.4 * Math.min((t + 2) / 2, 1) * Math.exp(-Math.max(t, 0) * 0.28); // liftoff rumble
      else if (t >= 380 && t <= 397) amp = 1.3 * Math.min(1, (t - 380) / 3, 397 - t); // catch
      amp *= TUNE.sky.shake;
      if (amp > 0.001) {
        camera.position.x += amp * 0.5 * Math.sin(t * shakeRate * 61);
        camera.position.y += amp * 0.35 * Math.sin(t * shakeRate * 73 + 1.1);
        camera.position.z += amp * 0.5 * Math.sin(t * shakeRate * 47 + 2.6);
      }
    };
    const away = () => landing !== 'barge' || !SHIP.body.booster;
    SEA = createOcean({
      renderer, scene, sunDir, sky: SKY, rng: mulberry32(71), away, radius: world.ship.radius, foot: world.ship.foot, touchdown: showTimeOf(FLIGHT.touchdown),
      shipAt: (t) => (away() ? { alt: 1e6, thr: 0, east: 0 } : shipAt(t)),
    });
    setLanding(P.get('landing') || 'barge'); // barge | tower
    window.BRAIN.sea = SEA;
    ANIM = createLaunchAnim({
      sea: SEA,
      fireball: FIRE,
      ions: IONS,
      exotics: EXOTICS,
      booster: world.booster,
      ship: world.ship,
      fx: FX,
      boiloff: world.boiloff,
      earth: world.earth,
      tower: world.tower,
      tower2: world.root.getObjectByName('Tower2'),
      olm: world.olm,
      water: world.root.getObjectByName('Water'),
      applyCam,
      view,
      free: P.get('free') === '1', // user-driven orbit; target tracks the vehicle
      autoplay: P.get('autoplay') === '1',
      shakeFn,
      setFly: (on) => setWalk(on),
      // a camera that stands or flies on its own sees the sky of its own height
      flyHeight: () => (walk.on || FOLLOW?.state.on || (ANIM && ANIM.state.view !== 'film' && !ANIM.state.free) ? camera.position.y : null),
      placeCam,
      toast: showToast,
      quality: { levels: LEVELS.map((l) => ({ id: l.id, name: `${l.name}: ${l.about}` })), current: () => quality, pick: pickQuality },
      flyVehicle: () => ((walk.ride || nearestVehicle()) === WORLD.booster ? 'booster' : 'ship'),
      dirtyFn: () => {
        dirty = true;
      },
    });
    window.BRAIN.anim = ANIM.api;
    window.BRAIN.animState = () => ({ ...ANIM.state });
  }
  WORLD = world;
  buildWalkColliders(world.root); // solid AABBs so walk mode can't pass through structures
  if (FX) {
    // the climb of the planned flight, whatever is flown later
    const rise = Array.from({ length: 500 }, (_, i) => boosterAt(i / 10 - 5).alt - boosterAt(-5).alt);
    FX.land({
      atOnce: P.get('launch') === '1', // a still picture
      ground: groundY,
      boxes: walkBoxes.map(({ min, max }) => [min.x, min.y, min.z, max.x, max.y, max.z]),
      berm: BERM,
      climb: (t) => rise[Math.min(Math.max(Math.round((t + 5) * 10), 0), 499)],
    });
    if (P.get('launch') === '1') {
      const alt = world.booster.position.y;
      FX.update({
        t: num('fxt', 7.5),
        booster: { alt, thr: 1, lit: [1, 1, 1], gim: [0, 0] },
        ship: { alt, thr: 0, lit: [0, 0], gim: [0, 0] },
        altAt: () => alt,
      });
    }
  }

  // ?export=glb  ->  bake the scene into a single GLB for an external renderer
  // ?export=site ->  ground and buildings only, for Blender / Unity
  const exporting = P.get('export');
  if (exporting === 'glb' || exporting === 'site') {
    // the export uses the geometric tiles and full engines
    world.detail.full();
    const site = world.root.getObjectByName('Starbase');
    // the mount lines the trench, which is an open hole in the ground without it
    if (exporting === 'site') site.attach(world.root.getObjectByName('OLM1'));
    setTimeout(() => {
      exportGLB(exporting === 'site' ? site : world.root)
        .then(() => {
          window.BRAIN.exported = true;
        })
        .catch((e) => {
          window.BRAIN.error = 'export failed: ' + e;
          console.error(e);
        });
    }, 400);
  }

  // ---------------- camera
  applyCam();

  // ---------------- birds and drones
  if (!P.has('export') && P.get('life') !== '0') {
    const aim = world.booster.position;
    LIFE = buildLife({ ground: groundY, seed: mulberry32, target: () => [aim.x, aim.y + 60, aim.z] });
    scene.add(LIFE.group);
    FOLLOW = createFollow({
      life: LIFE, camera, dom: canvas, quiet: !SHOW_UI && !ANIM,
      onChange: (on) => {
        dirty = true;
        if (on && ANIM && !walk.on && ANIM.state.view !== 'film') ANIM.api.setView('film');
        if (on) placeFollow(); else if (walk.on) updateWalkCam(); else if (ANIM) ANIM.api.seek(ANIM.state.t); else applyCam();
        if (ANIM) ANIM.api.updateSky();
      },
    });
    window.BRAIN.life = { watch: FOLLOW.watch, leave: FOLLOW.leave, subjects: LIFE.subjects.map((s) => s.id), setClock: (t) => { lifeClock = t; dirty = true; }, model: LIFE,
      camera: () => {
        const on = FOLLOW.state.on;
        const { x, y, z } = camera.position;
        const gap = on ? LIFE.locate(LIFE.subjects[FOLLOW.state.i], lifeClock, lifeLaunchTime()).pos.distanceTo(camera.position) : null;
        return { x, y, z, fov: camera.fov, near: camera.near, follow: on ? LIFE.subjects[FOLLOW.state.i].id : null, gap };
      } };
  }

  // ---------------- post
  composer = new EffectComposer(renderer);
  composer.setPixelRatio(1);
  composer.setSize(window.innerWidth, window.innerHeight);
  glarePass = addScene(composer, camera, FX && FX.pass);
  const bloom = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.20,
    0.55,
    1.15
  );
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  if (ANIM) {
    PICTURES = createPictures({
      renderer, camera, composer, fx: FX, steady: SHOT,
      addScene: (comp, cam, fxPass) => addScene(comp, cam, fxPass, !SHOT),
      prepare: (cam, picture) => {
        ANIM.api.updateSky(picture ? picture.vehicle : null);
        setSurroundings(cam, !picture, picture ? picture.second.h : renderer.domElement.height);
      },
    });
  }

  window.addEventListener('resize', onResize);
  onResize();
  wireUI();
  installOrbit();
  installWalk();
  // phones and touch screens: a stick and buttons that press the same keys
  if (!SHOT && P.get('touch') !== '0') {
    const touch = createTouch({
      canvas: renderer.domElement,
      force: P.get('touch') === '1',
      mode: () => (ANIM && ANIM.api.piloting ? (ANIM.api.graphicsShown() ? 'pilot' : null) : walk.on ? (walk.fly ? 'fly' : 'walk') : 'film'),
    });
    // tilt steering: Off, Assist, Tilt, Full, beside the flying controls
    createTiltPad({ motion: sharedMotion(), shown: () => touch.mode === 'pilot', debug: P.get('motion') === 'debug' });
  }
  if (!SHOT) {
    walkHint = document.createElement('div');
    walkHint.id = 'walkHint';
    walkHint.textContent =
      'WALK · WASD move · drag look · Shift fast · F fly (Space/E up, Q/C down) · V exit';
    walkHint.style.cssText =
      'position:fixed;left:50%;bottom:14px;transform:translateX(-50%);padding:6px 14px;' +
      'border-radius:14px;background:rgba(10,12,16,.62);color:#dfe5ea;' +
      'font:12px/1.4 system-ui,sans-serif;letter-spacing:.04em;pointer-events:none;display:none;z-index:9;';
    if (ANIM) {
      // the launch graphics fill the bottom, so the key list sits at the left
      walkHint.style.cssText =
        'position:fixed;left:18px;top:104px;padding:10px 14px;border-radius:6px;background:rgba(8,10,14,.6);' +
        'color:#e9edf2;font:12px/1.7 "Segoe UI",system-ui,sans-serif;pointer-events:none;display:none;z-index:41;';
    }
    document.body.appendChild(walkHint);
  }
  if (P.get('walk') === '1') setWalk(true);
  if (ANIM && P.has('pilot')) ANIM.api.fly(P.get('pilot'));
  // ?anim=1&fly=1 -> launch paused at the countdown, camera ready to fly
  if (ANIM && P.get('fly') === '1') {
    ANIM.api.play();
    ANIM.api.pause();
    ANIM.api.seek(-12);
    setWalk(true);
  }

  // first frame
  render();
  window.BRAIN.frames = 1;
  window.BRAIN.ready = true;

  // ---------------- automation API
  window.BRAIN.setCam = (o = {}) => {
    setWalk(false); // scripted cameras always take over from the walkthrough
    const hadCamY = Object.prototype.hasOwnProperty.call(o, 'camY');
    Object.assign(view, o);
    if (!hadCamY && o.el !== undefined) view.camY = null;
    applyCam();
    dirty = true;
  };
  window.BRAIN.setSun = (azDeg, elDeg) => {
    SKY.setSun(azDeg, elDeg);
    dirty = true;
  };
  /* where the camera and sun are now, in scene axes (metres, y up), for Blender */
  window.BRAIN.view = () => {
    camera.updateMatrixWorld(true);
    SKY.update({ t: ANIM ? ANIM.state.t : 0, camera, planetKm: WORLD.earth ? WORLD.earth.radiusKm() : 6371 }); // no picture has been drawn yet at this time
    const d = SKY.light.sunDir;
    const c = SKY.light.sunColor;
    return { matrix: camera.matrixWorld.toArray(), fov: camera.fov, aspect: camera.aspect, sun: [d.x, d.y, d.z], sunColor: [c.r, c.g, c.b], wind: SKY.uniforms.uWind.value.toArray() };
  };
  window.BRAIN.sky = SKY;
  window.BRAIN.skies = Object.fromEntries(Object.entries(SKIES).map(([k, v]) => [k, v.label]));
  window.BRAIN.setSky = setSky;
  window.BRAIN.yard = { life: yardLife, set: TUNE.life };
  window.BRAIN.effects = { TUNE, set: setTune, reset: resetTune, load: loadTune, changed: changedTune, get panel() { return EFFECTS; } };
  window.BRAIN.quality = () => ({ level: quality, ...Q, smokeNow: FX ? FX.pass.scale : null, pixelRatio: renderer.getPixelRatio() });
  window.BRAIN.setQuality = pickQuality;
  window.BRAIN.option = (k, v) => {
    if (k === 'bloom') {
      bloomOn = !!v;
      bloom.enabled = bloomOn;
      // UnrealBloomPass stays in the chain; disabling it is a no-op pass
    }
    if (k === 'exposure') {
      exposure = v;
      renderer.toneMappingExposure = v * SKY.light.gain;
    }
    if (k === 'tiles') {
      WORLD.detail.tiles(v); // 'geo' | 'far' | 'auto'
    }
    dirty = true;
  };
  window.BRAIN.stats = () => ({
    tiles: window.__tiles,
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    size: [window.innerWidth, window.innerHeight],
  });
  /** World position of a point given in a stage's own frame ('booster' | 'ship'). */
  window.BRAIN.stagePoint = (stage, x, y, z) => WORLD.detail.point(stage, x, y, z);
  window.BRAIN.walk = (on) => setWalk(!!on);
  window.BRAIN.walkTo = (o = {}) => {
    if (!walk.on) setWalk(true);
    if (o.x !== undefined) walk.pos.x = o.x;
    if (o.z !== undefined) walk.pos.z = o.z;
    if (o.y !== undefined) walk.pos.y = o.y;
    else if (!walk.fly || o.fly === false) walk.pos.y = groundEye();
    if (o.yaw !== undefined) walk.yaw = o.yaw;
    if (o.pitch !== undefined) walk.pitch = o.pitch;
    if (o.fly !== undefined) walk.fly = !!o.fly;
    updateWalkCam();
  };
  window.BRAIN.walkState = () => ({
    on: walk.on,
    fly: walk.fly,
    x: +walk.pos.x.toFixed(2),
    y: +walk.pos.y.toFixed(2),
    z: +walk.pos.z.toFixed(2),
    yaw: walk.yaw,
    pitch: walk.pitch,
  });

  // which heat-shield LOD is actually drawing (geo tiles vs the flat shell)
  window.BRAIN.sceneInfo = () => {
    const out = { geo: 0, shell: 0, geoVisible: 0, shellVisible: 0, tileFarColor: null };
    scene.traverse((o) => {
      if (o.name === 'tileGeo') {
        out.geo++;
        if (o.visible) out.geoVisible++;
      }
      if (o.name === 'tileShell') {
        out.shell++;
        if (o.visible) out.shellVisible++;
      }
      if (o.isMesh && o.material && o.material.name === '') {
        // no-op; keeps the traversal shape stable
      }
    });
    return out;
  };

  installNotes({ scene, camera, renderer });

  // ---------------- effects menu: what fx/ does not read by itself each frame
  const brush = scene.getObjectByName('Brush');
  let shown = null; // the picture is redrawn once however many settings changed
  function applyTune(path) {
    const [part, id] = path.split('.');
    if (part === 'sky') {
      if (/^(preset|az|el|haze|cloud|cirrus)$/.test(id)) applySky();
      if (id === 'exposure') window.BRAIN.option('exposure', TUNE.sky.exposure);
      if (id === 'bloom') Object.assign(bloom, { strength: TUNE.sky.bloom, enabled: bloomOn && TUNE.sky.bloom > 0 });
      if (id === 'glare') for (const v of skyViews) v.glare.amount = num('glare', 1) * TUNE.sky.glare;
    }
    if (id === 'ridges') setRidges(TUNE.life.ridges);
    if (id === 'brush' && brush) brush.visible = TUNE.life.brush;
    if (id === 'shadows') sunLight.castShadow = TUNE.perf.shadows;
    else if (part === 'perf') setQuality(quality);
    dirty = true;
    shown ||= requestAnimationFrame(() => {
      shown = null;
      if (SEA) SEA.refresh();
      if (ANIM && !ANIM.state.playing) ANIM.api.seek(ANIM.state.t); // a frozen moment shows the change
    });
  }
  onTune(applyTune);
  Object.keys(changedTune()).forEach(applyTune);
  if (!SHOT && !P.has('export')) {
    const U = FX && FX.uniforms;
    const hex = (c) => `#${c.clone().getHexString()}`;
    const fuel = { core: 'uCore', after: 'uAfter', edge: 'uEdge', nozzle: 'uNozzle', high: 'uHigh' };
    let hot = null; // show times between which the ship glows
    const moments = () => {
      if (!hot) {
        const T = [];
        for (let t = 400; t < ANIM.state.dur; t++) if ((shipAt(t).heat || 0) > 0.6) T.push(t);
        hot = T.length ? [T[0], Math.min(T[0] + 25, T[T.length - 1])] : [];
      }
      const down = showTimeOf(FLIGHT.touchdown);
      return { flame: [-3.5, 22], waves: [-3.5, 12], sound: [-10, 30], smoke: [-4, 40], gas: [-4, 40], gasLook: [-4, 40], fog: [TUNE.fog.start, -4], water: [TUNE.water.start - 0.5, 6], debris: [-3.2, 16], rubble: [-3.2, 16], blast: [-3.2, 16],
        entry: hot.length ? hot : null, sea: landing === 'barge' ? [down - 12, down + 4] : null, sky: [-3, 14] };
    };
    if (ANIM) window.BRAIN.sound = SOUND = createSound(ANIM.api);
    EFFECTS = createEffectsPanel({
      anim: ANIM && ANIM.api,
      only: ANIM ? ['rubble', 'blast', 'flame', 'waves', 'gas', 'gasLook', 'gasCost', 'smoke', 'fog', 'water', 'debris', 'entry', 'sea', 'sky', 'life', 'sound', 'perf'] : ['sky', 'life', 'perf'],
      moments,
      auto: (path) => {
        const id = path.split('.')[1];
        if (id === 'fuel') return P.get('prop') || 'methalox';
        if (fuel[id]) return hex(U[fuel[id]].value);
        if (id === 'preset') return SKY.look.name || P.get('sky') || DEFAULT_SKY;
        if (id === 'haze') return SKY.look.haze[0];
        if (id === 'sharp') return Q.smoke;
        if (id === 'steps') return Q.smokeSteps;
        return SKY.look[id];
      },
      levels: LEVELS, quality: () => quality, pickQuality,
      speed: (fps) => `${fps.toFixed(0)} frames a second${FX ? `, smoke drawn at ${(FX.pass.scale * 100).toFixed(0)}% sharpness` : ''}`,
    });
  }
  requestAnimationFrame(loop);
}

function applyCam() {
  if (FOLLOW?.state.on) {
    if (walk.on) rideAlong(); // keep the visitor's own place up to date
    placeFollow();
    dirty = true;
    return;
  }
  if (walk.on) {
    // the launch moves on underneath, but the camera stays the visitor's
    rideAlong();
    updateWalkCam();
    return;
  }
  camera.near = 1; // the named cameras come closer
  aimCamera(camera, view, camera.aspect);
  dirty = true;
}

/** Puts the camera exactly somewhere: used by the named launch cameras. */
function placeCam({ pos, target, up, fov }) {
  camera.position.set(...pos);
  camera.up.set(...up);
  camera.fov = fov;
  camera.near = 0.3;
  camera.updateProjectionMatrix();
  camera.lookAt(...target);
  dirty = true;
}

/* -------------------------------------------------------------- GLB export */

/* GLTFExporter does not serialise InstancedMesh, so each instance is baked into
 * a merged geometry with its per-instance colour promoted to COLOR_0. Blender
 * then gets one 100k-tri tile object instead of 8k nodes. */
function bakeInstanced(im) {
  const base = im.geometry;
  const own = im.material.vertexColors ? base.attributes.color : null;
  if (!im.count) return 0;
  const parts = [];
  const m = new THREE.Matrix4();
  const c = new THREE.Color();
  for (let i = 0; i < im.count; i++) {
    const g = base.clone();
    im.getMatrixAt(i, m);
    g.applyMatrix4(m);
    const n = g.attributes.position.count;
    const colors = new Float32Array(n * 3);
    if (im.instanceColor) {
      c.fromBufferAttribute(im.instanceColor, i);
      for (let k = 0; k < n; k++) {
        colors[k * 3] = c.r;
        colors[k * 3 + 1] = c.g;
        colors[k * 3 + 2] = c.b;
      }
    } else {
      colors.fill(1);
    }
    if (own) for (let k = 0; k < n * 3; k++) colors[k] *= own.array[k];
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(g);
  }
  const merged = mergeGeometries(parts, false);
  const mesh = new THREE.Mesh(merged, im.material);
  mesh.name = im.name + "_baked";
  mesh.castShadow = im.castShadow;
  mesh.receiveShadow = im.receiveShadow;
  im.parent.add(mesh);
  im.parent.remove(im);
  return parts.length;
}

async function exportGLB(root) {
  asBuilt(root);
  const instances = [];
  const unseen = [];
  root.traverse((o) => {
    if (o.isInstancedMesh) instances.push(o);
    if (o.name.endsWith('_ShadowOnly')) unseen.push(o);
  });
  for (const o of unseen) o.removeFromParent();
  let baked = 0;
  for (const im of instances) baked += bakeInstanced(im);

  const exporter = new GLTFExporter();
  const glb = await exporter.parseAsync(root, { binary: true, onlyVisible: false });
  const blob = new Blob([glb], { type: 'model/gltf-binary' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = P.get('export') === 'site' ? 'starbase-site.glb' : P.get('catch') === '1' ? 'starship-catch.glb' : P.get('launch') === '1' ? 'starship-launch.glb' : 'starship.glb';
  document.body.appendChild(a);
  a.click();
  a.remove();
  console.log(`glb: ${(glb.byteLength / 1e6).toFixed(1)} MB, baked ${baked} instances`);
}

/** Seconds from liftoff for the birds and drones, or null with no launch. */
function lifeLaunchTime() {
  if (ANIM) return ANIM.state.t;
  return P.get('launch') === '1' ? num('fxt', 7.5) : null;
}

function placeFollow() {
  FOLLOW.apply(lifeClock, lifeLaunchTime(), groundY);
}

/* Everything that is lit by the sky but not drawn by it. */
function lightFromSky(light) {
  const c = light.sunColor;
  const peak = Math.max(c.r, c.g, c.b, 1e-4);
  sunLight.color.copy(light.sunTint);
  sunLight.intensity = peak;
  // from the horizon up, so shadows never stretch without end
  const d = light.sunDir;
  placeSun();
  fillLight.position.set(-d.x * 300, 120, -d.z * 300);
  const a = light.ambient;
  const amb = (a.r + a.g + a.b) / 3 / AMBIENT_REF;
  fillLight.intensity = 0.38 * amb;
  hemiLight.intensity = 0.32 * amb;
  renderer.toneMappingExposure = exposure * light.gain;
  if (IONS) IONS.setSky(light, SKY.look);
  if (FX) {
    // the smoke was tuned under a 23 degree morning sun; keep it there and scale
    const u = FX.uniforms;
    u.uSun.value.copy(d);
    u.uSunCol.value.setRGB(c.r * 0.44, c.g * 0.44, c.b * 0.44);
    u.uSkyCol.value.setRGB(0.20, 0.265, 0.36).multiplyScalar(amb);
    u.uGndCol.value.setRGB(0.12, 0.105, 0.085).multiplyScalar((amb + peak / 3.4) / 2);
    u.uFog.value.copy(light.horizon).lerp(light.sunGlow, 0.3);
  }
  dirty = true;
}

function setSky(name) {
  if (!SKIES[name]) return false;
  if (!setTune('sky.preset', name)) applySky();
  return true;
}

/** The chosen sky, with whatever the effects menu overrules. */
function applySky() {
  const T = TUNE.sky;
  const name = T.preset || P.get('sky') || DEFAULT_SKY;
  const base = SKIES[name] || SKIES[DEFAULT_SKY];
  const own = Object.fromEntries(['az', 'el', 'cloud', 'cirrus'].filter((k) => T[k] !== null).map((k) => [k, T[k]]));
  SKY.tune({ ...base, name, haze: [T.haze ?? base.haze[0], base.haze[1]], ...own });
  const pick = document.getElementById('sky');
  if (pick) pick.value = name;
  dirty = true;
}

function placeSun() {
  sunLight.position.copy(SKY.light.sunDir).multiplyScalar(420).add(sunLight.target.position);
}

/* The sun's shadow map covers a few hundred metres, so it moves out to the
 * barge when the camera is there. */
function aimSun(where) {
  if (where === shadowAt) return;
  shadowAt = where;
  const [x, y, box] = {
    sea: [17000, 25, [-85, 85, 95, -75]],
    pad: [0, 60, [-235, 235, 275, -150]],
    towers: [-180, 60, [-235, 235, 330, -260]], // Tower 1 to Tower 2, 350 m apart
  }[where];
  sunLight.target.position.set(x, y, 0);
  const c = sunLight.shadow.camera;
  [c.left, c.right, c.top, c.bottom] = box;
  c.updateProjectionMatrix();
  placeSun();
}

function cloudQuality(inset) {
  const { clouds, cloudSteps } = inset ? Q.inset : Q;
  return { scale: clouds, steps: cloudSteps };
}
function pixelRatio() {
  return SHOT ? 1 : Math.min(Math.max(window.devicePixelRatio || 1, 1), Q.pixels);
}

/** The level's settings, with what the effects menu overrules. */
function qualityNow() {
  const q = settingsFor(quality, P);
  const { sharp, steps, ease } = TUNE.perf;
  if (sharp !== null) q.smoke = sharp;
  if (steps !== null) q.smokeSteps = steps;
  q.adapts = q.adapts && ease;
  return q;
}

/** Switch the picture quality while everything keeps running. */
function setQuality(id) {
  quality = levelOf(id).id;
  Q = qualityNow();
  if (FX) FX.setQuality({ scale: Q.smoke, steps: Q.smokeSteps, adapts: Q.adapts, gas: Q.gas });
  for (const v of skyViews) {
    v.scenePass.setSamples(Q.edges);
    v.clouds.setQuality(cloudQuality(v.inset));
  }
  const s = sunLight.shadow;
  if (s.mapSize.x !== Q.shadows) {
    s.mapSize.set(Q.shadows, Q.shadows);
    if (s.map) s.map.dispose();
    s.map = null; // made again at the new size
  }
  onResize();
  const pick = document.getElementById('quality');
  if (pick) pick.value = quality;
}
function pickQuality(id) {
  setQuality(id);
  saveLevel(quality);
  showToast(`Quality: ${levelOf(quality).name}`, levelOf(quality).about);
}

let toast = null;
function showToast(title, text) {
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'toast';
    toast.setAttribute('role', 'status');
    toast.style.cssText = 'position:fixed;left:50%;top:70px;transform:translateX(-50%);z-index:70;padding:9px 16px;border-radius:6px;' +
      'background:rgba(8,10,14,.8);color:#e9edf2;font:14px/1.4 "Segoe UI",system-ui,sans-serif;text-align:center;pointer-events:none';
    document.body.appendChild(toast);
  }
  const b = document.createElement('b');
  b.textContent = title;
  toast.replaceChildren(b, document.createElement('br'), text);
  toast.style.display = '';
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { toast.style.display = 'none'; }, 3000);
}

/** First passes of a picture: the scene, clouds and haze, flame and smoke, glare.
 *  Returns the glare pass; call its aim() before each draw. */
function addScene(comp, cam, fxPass, inset = false) {
  const [scenePass, clouds] = SKY.makePasses(cam, { samples: Q.edges, ...cloudQuality(inset) });
  comp.addPass(scenePass);
  comp.addPass(clouds);
  if (fxPass) {
    fxPass.sceneDepth = clouds; // the scene's depth, for hiding smoke behind things
    comp.addPass(fxPass);
    if (FIRE) comp.addPass(FIRE.makePass(cam, clouds));
    if (IONS) comp.addPass(IONS.makePass(cam, clouds));
    if (EXOTICS) comp.addPass(EXOTICS.makePass(cam, clouds));
  }
  const glare = SKY.makeGlare(cam, clouds, num('glare', 1) * TUNE.sky.glare);
  skyViews.push({ scenePass, clouds, inset, glare });
  comp.addPass(glare);
  return glare;
}

/** Everything that depends on where a camera is: hull detail, birds, sea, sky
 *  and haze. The shadow map follows the main picture. */
function setSurroundings(cam, main, viewHeight = renderer.domElement.height) {
  WORLD.detail.update(cam, viewHeight);
  updateYard(lifeLaunchTime() ?? lifeClock, { camera: cam, height: viewHeight, set: TUNE.life });
  if (LIFE) {
    LIFE.update(lifeClock, { camera: cam, launchTime: lifeLaunchTime(), height: viewHeight });
    LIFE.group.visible = TUNE.life.birds;
  }
  if (SEA) {
    const { active, nearBarge } = SEA.update(ANIM.state.t, cam);
    if (main) aimSun(nearBarge ? 'sea' : landing === 'tower' && ANIM.state.t > 600 ? 'towers' : 'pad');
    // the flat stand-in sea and the photo's open water give way to the real one
    WORLD.root.getObjectByName('Terrain_sea').visible = !active;
    seaOn.value = active ? 1 : 0;
  }
  cam.updateMatrixWorld();
  const planetKm = WORLD.earth ? WORLD.earth.radiusKm() : 6371;
  setGroundCurve(planetKm / 637.1, WORLD.earth ? WORLD.earth.group.position.x : 0);
  SKY.update({
    t: ANIM ? ANIM.state.t : SHOT ? 0 : performance.now() / 1000,
    camera: cam,
    planetKm,
  });
  if (main) glarePass.aim();
  // smoke hazes with distance like the ground does
  if (FX) FX.uniforms.uFogR.value.set(1500, 3.9e3 / SKY.look.haze[0]);
}

function render() {
  if (LIFE) placeFollow();
  const pictures = PICTURES && ANIM.api.pictures(window.innerWidth, window.innerHeight);
  if (pictures) {
    const aspect = pictures.main.w / Math.max(pictures.main.h, 1);
    if (Math.abs(camera.aspect - aspect) > 1e-6) {
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
    }
    PICTURES.render(pictures);
  } else {
    setSurroundings(camera, true);
    composer.render();
  }
  renderer.info.reset(); // counts every pass of a frame, not just the last
  window.BRAIN.frames++;
  dirty = false;
}

let lastT = performance.now();
let flowDt = 1 / 60;
/* Show-time follows the screen's own frame clock. One late frame must not make
 * the smoke and vehicle leap ahead, so the step is evened out over a few frames
 * and a long stall is not caught up. */
function loop(now) {
  const dt = Math.max(now - lastT, 0) / 1000;
  lastT = now;
  flowDt += (Math.min(dt, 0.25) - flowDt) * 0.12;
  if (ANIM) ANIM.tick(flowDt);
  if (SEA && !SHOT && ANIM.state.t >= ANIM.state.dur) {
    SEA.runOn(ANIM.state.t, flowDt);
    ANIM.api.resettle();
  }
  if (FX) FX.pass.live = !SHOT;
  if (FX && !SHOT) { FX.pass.pace(dt); FX.catchUp(); }
  stepWalk(Math.min(dt, 0.1));
  if (!SHOT) lifeClock += Math.min(dt, 0.25);
  if (!SHOT || dirty) render();
  if (EFFECTS) EFFECTS.tick();
  if (SOUND) SOUND.update({ t: ANIM.state.t, playing: ANIM.state.playing, rate: ANIM.state.rate, landing: ANIM.api.landing, flying: ANIM.api.piloting }, camera);
  requestAnimationFrame(loop);
}

function onResize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const k = pixelRatio(); // changes when the window moves to another screen
  if (renderer.getPixelRatio() !== k) renderer.setPixelRatio(k);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  composer.setSize(w * k, h * k);
  if (PICTURES) PICTURES.invalidate();
  dirty = true;
}

/* --------------------------------------------------------------- interact */

function installOrbit() {
  const el = renderer.domElement;
  let down = false;
  let px = 0;
  let py = 0;
  el.addEventListener('pointerdown', (e) => {
    down = true;
    px = e.clientX;
    py = e.clientY;
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener('pointerup', (e) => {
    down = false;
    try {
      el.releasePointerCapture(e.pointerId);
    } catch {}
  });
  el.addEventListener('pointermove', (e) => {
    if (!down) return;
    const dx = e.clientX - px;
    const dy = e.clientY - py;
    px = e.clientX;
    py = e.clientY;
    if (walk.on) {
      walk.yaw = (walk.yaw - dx * 0.16 + 360) % 360;
      walk.pitch = Math.max(-85, Math.min(85, walk.pitch - dy * 0.12));
      updateWalkCam();
      return;
    }
    if (ANIM && !ANIM.state.free) ANIM.api.setFree(true); // taking hold of the view
    view.az = (view.az - dx * 0.28 + 360) % 360;
    // a fixed camera height (camY) overrides el, so start from the angle on screen
    const elDeg = view.camY != null ? Math.atan2(view.camY - view.look, view.dist) / D2R : view.el;
    view.el = Math.max(-24, Math.min(80, elDeg + dy * 0.18));
    view.camY = null;
    applyCam();
  });
  el.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      if (walk.on) {
        if (!walk.fly) return;
        walk.speed = Math.max(1, Math.min(5000, walk.speed * (e.deltaY < 0 ? 1.25 : 0.8)));
        showFlyHelp();
        return;
      }
      view.dist = Math.max(28, Math.min(1400, view.dist * (1 + Math.sign(e.deltaY) * 0.08)));
      applyCam();
    },
    { passive: false }
  );
}

/* ------------------------------------------------------------------- UI */

function wireUI() {
  const panel = document.getElementById('ui');
  const strip = document.getElementById('views');
  if (!SHOW_UI) {
    panel.style.display = 'none';
    return;
  }
  VIEWS.forEach(([label, v], i) => {
    const b = document.createElement('button');
    b.textContent = label;
    b.onclick = () => {
      setWalk(false);
      Object.assign(view, v);
      view.camY = null;
      applyCam();
      [...strip.children].forEach((c) => c.classList.remove('on'));
      b.classList.add('on');
    };
    if (i === 0) b.classList.add('on');
    strip.appendChild(b);
  });

  // walkthrough toggle — the complex is meant to be explored on foot
  walkBtn = document.createElement('button');
  walkBtn.textContent = walk.on ? 'EXIT WALK' : 'WALK';
  walkBtn.id = 'walkBtn';
  walkBtn.onclick = () => setWalk(!walk.on);
  strip.appendChild(walkBtn);

  const lifeBtn = document.createElement('button');
  lifeBtn.textContent = 'BIRDS & DRONES';
  lifeBtn.id = 'lifeBtn';
  lifeBtn.onclick = () => FOLLOW && FOLLOW.choose(FOLLOW.state.i + 1);
  strip.appendChild(lifeBtn);

  document.getElementById('hide').onclick = () => toggleUI(false);
  window.addEventListener('keydown', (e) => {
    if (ANIM) return; // H shows and hides the launch graphics instead
    if (e.key === 'h' || e.key === 'H') toggleUI(panel.style.display === 'none');
  });
  const pill = document.getElementById('pill');
  pill.onclick = () => toggleUI(true);

  const sun = document.getElementById('sun');
  sun.value = SKY.look.az;
  sun.oninput = () => setTune('sky.az', parseFloat(sun.value));
  const pick = document.getElementById('sky');
  for (const [k, v] of Object.entries(SKIES)) pick.add(new Option(v.label, k));
  pick.value = P.get('sky') || DEFAULT_SKY;
  pick.onchange = () => { setSky(pick.value); sun.value = SKY.look.az; };
  const level = document.getElementById('quality');
  for (const l of LEVELS) level.add(new Option(l.name, l.id));
  level.value = quality;
  level.onchange = () => { pickQuality(level.value); level.blur(); };
  const exp = document.getElementById('exp');
  exp.value = TUNE.sky.exposure;
  exp.oninput = () => setTune('sky.exposure', parseFloat(exp.value));
  // The panel never opens by itself when a scene starts: the pill (or H)
  // opens it. ?ui=1 starts with it open.
  if (P.get('ui') !== '1') {
    panel.style.display = 'none';
    pill.style.display = 'block';
  }
}

function toggleUI(on) {
  document.getElementById('ui').style.display = on ? '' : 'none';
  document.getElementById('pill').style.display = on ? 'none' : 'block'; // the page's style hides it
  if (walkHint) walkHint.style.display = on && walk.on && !SHOT ? '' : 'none';
}
