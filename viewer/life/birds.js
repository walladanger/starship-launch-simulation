/* Draws the recorded flight of flock.js: one instanced mesh per species and
 * detail level, with the wing bend done on the graphics card. */
import * as THREE from 'three';
import { buildBird, SPECIES, LOD_COUNT } from './birdModel.js';
import { birdMaterials } from './birdMaterial.js';
import { createFlight, FLIGHT } from './flock.js';

const LAUNCH_T0 = -60;
const LAUNCH_MAX = 900; // past this the last calm stretch repeats
const IDLE_LOOP = 600;
// a bird this many pixels across switches to the next simpler model
const LOD_PIXELS = [110, 16];

export function buildBirds({ ground, seed }) {
  const group = new THREE.Group();
  group.name = 'Birds';
  const kinds = Object.keys(SPECIES);
  const flights = {};
  const flight = (launch) => (flights[launch] ||= createFlight({ ground, rng: seed(launch ? 71 : 72), launch, t0: launch ? LAUNCH_T0 : 0 }));

  const roster = flight(false).birds;
  const N = roster.length;
  const data = new Float32Array(N * flight(false).fields);
  const meshes = {};
  for (const key of kinds) {
    const n = roster.filter((b) => b.kind === key).length;
    const { mat, depth } = birdMaterials(key);
    meshes[key] = Array.from({ length: LOD_COUNT }, (_, lod) => {
      const geo = buildBird(key, lod);
      const flap = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
      flap.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aFlap', flap);
      const m = new THREE.InstancedMesh(geo, mat, n);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.name = `Bird_${key}_${lod}`;
      m.customDepthMaterial = depth;
      m.castShadow = lod < 2;
      m.receiveShadow = lod === 0;
      m.frustumCulled = false;
      m.count = 0;
      group.add(m);
      return m;
    });
  }

  const pos = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const one = new THREE.Vector3(1, 1, 1);
  const size = new THREE.Vector3();
  const mat4 = new THREE.Matrix4();
  // no two birds of a flock are exactly the same size
  const scales = roster.map((_, i) => 0.94 + 0.12 * ((i * 0.618) % 1));

  /** Place bird i from the sampled record: fills pos and quat, returns its flap. */
  function place(i) {
    const o = i * 10;
    const sp = SPECIES[roster[i].kind];
    const [vx, vy, vz, bank, phase, amp, fold] = data.subarray(o + 3, o + 10);
    const hs = Math.hypot(vx, vz) || 1;
    euler.set(-Math.atan2(vy, hs) * 0.75 + amp * 0.05 * Math.sin(phase + 0.6), Math.atan2(vx, vz), bank);
    quat.setFromEuler(euler);
    // the body rides up as the wings push down
    pos.set(data[o], data[o + 1] - 0.045 * sp.span * amp * Math.cos(phase - 0.5), data[o + 2]);
    return [phase, amp, fold, FLIGHT[roster[i].kind].lift];
  }

  function sampleAt(idleTime, launchTime) {
    if (launchTime == null) {
      flight(false).sample(((idleTime % IDLE_LOOP) + IDLE_LOOP) % IDLE_LOOP, data);
    } else {
      const over = launchTime - LAUNCH_MAX;
      flight(true).sample(over > 0 ? LAUNCH_MAX - 400 + (over % 400) : launchTime, data);
    }
  }

  function update(idleTime, { camera, launchTime = null, height = 1080 }) {
    sampleAt(idleTime, launchTime);
    flight(launchTime != null).ahead(2, launchTime != null ? LAUNCH_MAX + 1 : IDLE_LOOP + 1);
    for (const k of kinds) for (const m of meshes[k]) m.count = 0;
    const px = height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    for (let i = 0; i < N; i++) {
      const flap = place(i);
      const { kind } = roster[i];
      const wide = (SPECIES[kind].span * px) / Math.max(pos.distanceTo(camera.position), 0.1);
      if (wide < 0.35) continue; // far below one pixel
      const lod = wide > LOD_PIXELS[0] ? 0 : wide > LOD_PIXELS[1] ? 1 : 2;
      const m = meshes[kind][lod];
      const s = m.count++;
      m.setMatrixAt(s, mat4.compose(pos, quat, size.copy(one).multiplyScalar(scales[i])));
      m.geometry.attributes.aFlap.setXYZW(s, ...flap);
    }
    for (const k of kinds) for (const m of meshes[k]) {
      m.visible = m.count > 0;
      m.instanceMatrix.needsUpdate = true;
      m.geometry.attributes.aFlap.needsUpdate = true;
    }
  }

  /** Where bird i is after the last update: for the follow camera and exports. */
  const at = (i) => { const flap = place(i); return { pos: pos.clone(), quat: quat.clone(), flap, scale: scales[i], heading: Math.atan2(data[i * 10 + 3], data[i * 10 + 5]) }; };

  return { group, update, sampleAt, at, roster };
}
