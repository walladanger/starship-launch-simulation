/* The scrub on the old beach ridges west of the pads.
 *
 * Every bush is one the 2023 laser scan saw: its place, height and width are
 * measured (tools/site/build.py, brush) and its colour is the photo's.  Only the
 * shape of the leaves is invented.  Split into squares so that the ones out of
 * sight cost nothing.
 */
import * as THREE from 'three';
import data from './assets/site/brush.bin';
import { groundY, onRidges, APRON } from './terrain.js';
import { inTrench } from './trench.js';
import { mulberry32 } from './materials.js';

const COLS = 7; // x, z in dm; height, half width in cm; r, g, b
const CELL = 320;
export const BRUSH = new Int16Array(data.slice().buffer);

/** A spray of small leaves on forked twigs, seen flat. */
function sprayTexture(rng) {
  const N = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  const g = cv.getContext('2d');
  const leaf = (x, y, a, r) => {
    const v = 150 + rng() * 105;
    g.fillStyle = `rgb(${v},${v},${v * 0.92})`;
    g.beginPath();
    g.ellipse(x + Math.cos(a) * r, y + Math.sin(a) * r, r, r * 0.42, a, 0, 7);
    g.fill();
  };
  const twig = (x, y, a, len, w) => {
    const n = Math.ceil(len / 6);
    for (let i = 0; i < n; i++) {
      const nx = x + Math.cos(a) * 6, ny = y + Math.sin(a) * 6;
      g.strokeStyle = '#6d6355';
      g.lineWidth = w * (1 - (i / n) * 0.6);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(nx, ny);
      g.stroke();
      [x, y] = [nx, ny];
      a += (rng() - 0.5) * 0.35;
      if (len < 110 || i > n * 0.35) for (const s of [-1, 1]) leaf(x, y, a + s * (0.6 + rng() * 0.7), 4.5 + rng() * 4.5);
      if (len > 55 && i > 2 && rng() < 0.42) twig(x, y, a + (rng() < 0.5 ? -1 : 1) * (0.45 + rng() * 0.5), len * (0.35 + rng() * 0.25), w * 0.6);
    }
  };
  for (let i = 0; i < 5; i++) twig(N / 2 + (i - 2) * 9, N - 2, -Math.PI / 2 + (i - 2) * 0.27 + (rng() - 0.5) * 0.1, 150 + rng() * 60, 4);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** One bush, 1 m tall and 1 m from middle to edge: sprays leaning outwards. */
function bush(rng) {
  const pos = [], nor = [], col = [], uv = [];
  const n = 13;
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + rng() * 0.5, lean = 0.12 + 0.85 * Math.sqrt(i / n), s = 0.62 + rng() * 0.3;
    const dir = new THREE.Vector3(Math.cos(a) * lean, 1.05 - lean * 0.6, Math.sin(a) * lean).normalize();
    const side = new THREE.Vector3(rng() - 0.5, (rng() - 0.5) * 0.4, rng() - 0.5).cross(dir).normalize().multiplyScalar(s * 0.62);
    const foot = new THREE.Vector3(Math.cos(a) * 0.12 * lean, -0.14, Math.sin(a) * 0.12 * lean);
    const tip = foot.clone().addScaledVector(dir, s * (1.12 - 0.1 * lean));
    const quad = [[foot.clone().sub(side), 0, 0], [foot.clone().add(side), 1, 0], [tip.clone().add(side), 1, 1], [tip.clone().sub(side), 0, 1]];
    for (const o of [[0, 1, 2, 0, 2, 3], [1, 0, 2, 2, 0, 3]]) for (const v of o) { // both faces, so neither turns dark
      const [p, x, y] = quad[v];
      pos.push(p.x, p.y, p.z);
      const m = new THREE.Vector3(p.x, 0.45 + p.y, p.z).normalize(); // lit as one round bush
      nor.push(m.x, m.y, m.z);
      const shade = 0.62 + 0.55 * p.y;
      col.push(shade, shade, shade);
      uv.push(x, y);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

export function buildBrush() {
  const rng = mulberry32(6133);
  const group = new THREE.Group();
  group.name = 'Brush';
  const geo = bush(rng);
  const mat = new THREE.MeshStandardMaterial({ name: 'Brush', map: sprayTexture(rng), alphaTest: 0.4, vertexColors: true, roughness: 1, metalness: 0, envMapIntensity: 0.6 });
  const cells = new Map();
  for (let i = 0; i < BRUSH.length; i += COLS) {
    const k = `${Math.floor(BRUSH[i] / 10 / CELL)},${Math.floor(BRUSH[i + 1] / 10 / CELL)}`;
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(i);
  }
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  const follow = [];
  for (const list of cells.values()) {
    const m = new THREE.InstancedMesh(geo, mat, list.length);
    list.forEach((i, n) => {
      const x = BRUSH[i] / 10, z = BRUSH[i + 1] / 10, h = BRUSH[i + 2] / 100, w = BRUSH[i + 3] / 100;
      m4.compose(new THREE.Vector3(x, groundY(x, z) - 0.05, z), q.setFromAxisAngle(up, rng() * Math.PI * 2), new THREE.Vector3(w, h, w * (0.8 + rng() * 0.4)).multiplyScalar(inTrench(x, z, APRON) ? 0 : 1));
      m.setMatrixAt(n, m4);
      follow.push([m.instanceMatrix, n * 16 + 13, x, z]);
      m.setColorAt(n, c.setRGB(BRUSH[i + 4] / 255, BRUSH[i + 5] / 255, BRUSH[i + 6] / 255, THREE.SRGBColorSpace).multiplyScalar(1 + rng() * 0.4));
    });
    m.name = 'Brush';
    m.receiveShadow = true;
    m.computeBoundingSphere();
    group.add(m);
  }
  onRidges(() => {
    for (const [a, i, x, z] of follow) a.array[i] = groundY(x, z) - 0.05;
    group.children.forEach((m) => { m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); });
  });
  return group;
}
