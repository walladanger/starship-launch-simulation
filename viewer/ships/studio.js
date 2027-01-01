/* A ship by itself on a dark stage, slowly turning: the start screen's 3D view
 * and the source of the pictures on the ship cards. */
import * as THREE from 'three';
import { mulberry32, makeMaterials } from '../materials.js';
import { makeSkin } from '../vehicle/skin.js';
import { buildVehicle } from '../vehicle/stack.js';
import { createDetail } from '../vehicle/detail.js';
import { shipById } from './catalogue.js';
import { HELIO } from './heliotrope.js';

/* Long soft lamps around a dark room, for the steel to mirror. */
function lamps(renderer) {
  const room = new THREE.Scene();
  room.background = new THREE.Color(0x07080a);
  const lamp = (w, h, x, y, z, v, tint = 0xffffff) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(v), side: THREE.DoubleSide }));
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    room.add(m);
  };
  lamp(5, 22, -13, 3, 6, 9);
  lamp(2.4, 22, 14, 2, 4, 5, 0xdfe8ff);
  lamp(3, 18, 5, 2, -14, 3, 0xcfdcff);
  lamp(14, 5, 0, 15, 2, 1.6);
  lamp(30, 30, 0, -12, 0, 0.05);
  const pm = new THREE.PMREMGenerator(renderer);
  const env = pm.fromScene(room, 0.03).texture;
  pm.dispose();
  return env;
}

export function createStudio(canvas, { alpha = true } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha, preserveDrawingBuffer: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.environment = lamps(renderer);
  scene.environmentIntensity = 0.9;
  const key = new THREE.DirectionalLight(0xffffff, 1.7);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.normalBias = 0.12;
  scene.add(key, key.target);
  const cam = new THREE.PerspectiveCamera(20, 1, 1, 4000);
  const turn = new THREE.Group();
  scene.add(turn);

  const rng = mulberry32(7331);
  const MAT = { ...makeMaterials(mulberry32(1337)), ...makeSkin(rng, 0.5) };
  const built = new Map(); // ships already looked at
  let now = null;
  let zoom = 1;
  let tilt = 0.06;

  function show(id) {
    const ship = shipById(id);
    if (!built.has(ship.id)) {
      const v = buildVehicle(MAT, mulberry32(7331), ship);
      const g = new THREE.Group();
      const boosterH = ship.body.booster ? ship.body.booster.height : 0;
      if (v.booster) g.add(v.booster.group);
      v.ship.group.position.y = boosterH;
      g.add(v.ship.group);
      const all = [v.ship, v.booster].filter(Boolean);
      for (const s of all) for (const f of [...s.frost, ...s.soot]) f.visible = false; // as it left the factory
      const shown = v.ship.show || (v.ship.pose && { open: 0.62, heat: HELIO.cruise.heat, rings: 1, legsDown: 0 });
      if (shown) v.ship.pose(shown);
      const stands = !boosterH && !(shown && !shown.legsDown); // on its own legs
      const detail = createDetail(v.booster, { ...v.ship, frost: [], soot: [] }, boosterH + 0.5);
      if (v.booster) { v.booster.frost = []; v.booster.soot = []; }
      built.set(ship.id, { g, detail, height: boosterH + ship.body.ship.height, foot: stands ? v.ship.foot : 0, wide: v.ship.wide || (v.ship.pose ? 46 : ship.body.dia * 1.9), turns: v.ship.turns && ((a) => v.ship.pose({ ...shown, t: a * 2, fx: { ...shown.fx, spin: (shown.fx.spin || 0) + a * v.ship.turns } })) });
    }
    turn.clear();
    now = built.get(ship.id);
    turn.add(now.g);
  }

  /** Draw it turned to `angle` radians. */
  function draw(angle, w, h, ratio = 1) {
    if (!now || !w || !h) return;
    const size = renderer.getSize(new THREE.Vector2());
    if (size.x !== w || size.y !== h || renderer.getPixelRatio() !== ratio) {
      renderer.setPixelRatio(ratio);
      renderer.setSize(w, h, false);
    }
    cam.aspect = w / h;
    const half = Math.tan((cam.fov * Math.PI) / 360);
    const tall = now.height + now.foot;
    const dist = Math.max((tall * 0.57) / half, (now.wide * 0.57) / (half * cam.aspect)) / zoom + now.wide / 2;
    const mid = tall / 2 - now.foot;
    cam.position.set(0, mid + dist * Math.sin(tilt), dist * Math.cos(tilt));
    cam.near = Math.max(dist - tall, 0.5);
    cam.far = dist + tall * 2;
    cam.lookAt(0, mid, 0);
    cam.updateProjectionMatrix();
    turn.rotation.y = angle;
    now.turns?.(angle); // rings that turn by themselves
    key.position.set(-tall * 0.8, mid + tall * 0.7, tall * 1.1);
    key.target.position.set(0, mid, 0);
    const c = key.shadow.camera;
    c.left = c.bottom = -tall * 0.62;
    c.right = c.top = tall * 0.62;
    c.near = 1;
    c.far = tall * 3.4;
    c.updateProjectionMatrix();
    scene.updateMatrixWorld(true);
    now.detail.update(cam, h * ratio);
    renderer.render(scene, cam);
  }

  return {
    show, draw, renderer,
    zoom(k) { zoom = Math.min(Math.max(zoom * k, 0.8), 6); },
    tilt(d) { tilt = Math.min(Math.max(tilt + d, -0.5), 1.2); },
    reset() { zoom = 1; tilt = 0.06; },
  };
}
