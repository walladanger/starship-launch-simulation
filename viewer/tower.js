/* The launch tower: a textured model cut out of the "Rocket" diorama by
 * tools/site/tower.py, with its chopsticks and quick-disconnect arm split off as
 * hinged parts.  Frame: metres, Y up, tower axis at the origin, +Z to the mount.
 *
 * Every node name starts with the tower's own name, and Blender and Unity see
 * the same names in the GLB export:
 *   Tower1_Structure, Tower1_Carriage, Tower1_ArmLeft, Tower1_ArmRight,
 *   Tower1_QDArm
 */
import * as THREE from 'three';
import bin from './assets/tower/tower.bin';
import colorImg from './assets/tower/tower_color.jpg';
import normalImg from './assets/tower/tower_normal.jpg';
import ormImg from './assets/tower/tower_orm.jpg';

const MODEL_H = 148;

let shared = null;

function load() {
  if (shared) return shared;
  const view = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const hl = view.getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(bin.subarray(4, 4 + hl)));
  const data = bin.slice(4 + hl).buffer; // re-based so typed arrays are aligned
  const geo = {};
  for (const [k, p] of Object.entries(head)) {
    const q = new Uint16Array(data, p.off[0], p.verts * 3);
    const pos = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) {
      const a = i % 3;
      pos[i] = p.lo[a] + (q[i] / 65535) * (p.hi[a] - p.lo[a]);
    }
    const u = new Uint16Array(data, p.off[1], p.verts * 2);
    const n = new Int8Array(data, p.off[2], p.verts * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    // plain floats: the GLB exporter and the merge helpers both want them
    g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(n, (v) => v / 127), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(Float32Array.from(u, (v, i) => (i % 2 ? 1 - v / 65535 : v / 65535)), 2));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(data, p.off[3], p.index), 1));
    geo[k] = g;
  }
  const tex = (url, srgb) => {
    const t = new THREE.TextureLoader().load(url, () => window.BRAIN?.invalidate?.());
    t.flipY = false;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const orm = tex(ormImg);
  const mat = new THREE.MeshStandardMaterial({
    name: 'LaunchTower',
    map: tex(colorImg, true),
    normalMap: tex(normalImg),
    roughnessMap: orm,
    metalnessMap: orm,
    roughness: 1,
    metalness: 1,
    side: THREE.DoubleSide,
  });
  shared = { head, geo, mat };
  return shared;
}

/** One launch tower of height H at (x, z), turned to face the mount. */
export function buildTower(name, x, z, H, yaw) {
  const { head, geo, mat } = load();
  const g = new THREE.Group();
  g.name = name;
  const part = (key, node) => {
    const m = new THREE.Mesh(geo[key], mat);
    m.name = `${name}_${node}`;
    m.position.set(...head[key].at);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return m;
  };
  // only the fixed column stretches to the surveyed height; the arms keep level
  part('fixed', 'Structure').scale.y = H / MODEL_H;
  part('carriage', 'Carriage');
  part('armL', 'ArmLeft');
  part('armR', 'ArmRight');
  part('qd', 'QDArm');
  g.position.set(x, 0, z);
  g.rotation.y = yaw;
  setTowerArms(g, 0.3);
  setTowerQD(g, 0);
  // walk mode: the column is solid, the space under the arms is not
  g.userData.solids = [new THREE.Box3(new THREE.Vector3(x - 8, -1, z - 8), new THREE.Vector3(x + 8, H, z + 8))];
  return g;
}

/** Swing a tower's chopsticks: 0 = closed around the vehicle, radians outward. */
export function setTowerArms(tower, open) {
  tower.getObjectByName(`${tower.name}_ArmLeft`).rotation.y = -open;
  tower.getObjectByName(`${tower.name}_ArmRight`).rotation.y = open;
}

/** Quick-disconnect arm: 0 = gripping the stack, 1 = clear of it.  The claw
 *  backs off along the arm before the arm swings, so it never cuts the hull. */
export function setTowerQD(tower, open) {
  const qd = tower.getObjectByName(`${tower.name}_QDArm`);
  const back = Math.min(open / 0.4, 1);
  qd.position.z = load().head.qd.at[2] - 9 * back;
  qd.rotation.y = -1.1 * Math.max((open - 0.4) / 0.6, 0);
}
