/* Real ground around Starbase: aerial photo draped over laser-scanned terrain.
 *
 * Four square tiers, sharpest first: near (launch site), prod (factory), mid
 * (6 km), far (25 km).  Coarser tiers dip under finer ones so nothing z-fights.
 * Data and frame come from tools/site/build.py + frame.py; heights are int16
 * centimetres above the pad concrete, row-major, +X along a row, +Z down rows.
 *
 * Sources: NOAA NGS aerial photos (2025), USGS 3DEP lidar terrain (2023),
 * contains modified Copernicus Sentinel data 2024 (far tier only).
 */
import * as THREE from 'three';
import TIERS from './assets/site/tiers.json';
import nearImg from './assets/site/near.jpg';
import prodImg from './assets/site/prod.jpg';
import midImg from './assets/site/mid.jpg';
import farImg from './assets/site/far.jpg';
import nearBin from './assets/site/near.bin';
import prodBin from './assets/site/prod.bin';
import midBin from './assets/site/mid.bin';
import farBin from './assets/site/far.bin';
import { giveWay } from './ocean/coast.js';
import shrubBin from './assets/site/shrubs.bin';

const IMG = { near: nearImg, prod: prodImg, mid: midImg, far: farImg };
const BIN = { near: nearBin, prod: prodBin, mid: midBin, far: farBin };
const FINER = { near: [], prod: [], mid: ['near', 'prod'], far: ['mid'] };

// esbuild's binary loader hands back a Uint8Array at any byte offset
const i16 = (u8) => new Int16Array(u8.slice().buffer);

const FIELD = {};
for (const k of Object.keys(TIERS)) {
  const t = TIERS[k];
  FIELD[k] = { ...t, n: t.cells + 1, step: t.size / t.cells, h: i16(BIN[k]) };
}

const inside = (t, x, z, m = 0) => x > t.x0 + m && x < t.x0 + t.size - m && z > t.z0 + m && z < t.z0 + t.size - m;

function sample(t, x, z) {
  const fx = Math.min(Math.max((x - t.x0) / t.step, 0), t.cells - 1e-6);
  const fz = Math.min(Math.max((z - t.z0) / t.step, 0), t.cells - 1e-6);
  const ix = Math.floor(fx);
  const iz = Math.floor(fz);
  const tx = fx - ix;
  const tz = fz - iz;
  const i = iz * t.n + ix;
  const a = t.h[i] * (1 - tx) + t.h[i + 1] * tx;
  const b = t.h[i + t.n] * (1 - tx) + t.h[i + t.n + 1] * tx;
  return (a * (1 - tz) + b * tz) / 100;
}

/** Ground height (m, 0 = pad concrete) anywhere on the map. */
export function groundY(x, z) {
  for (const k of ['near', 'prod', 'mid']) if (inside(FIELD[k], x, z)) return sample(FIELD[k], x, z);
  return sample(FIELD.far, x, z);
}

const textures = {};
export function groundTexture(k) {
  if (!textures[k]) {
    const t = new THREE.TextureLoader().load(IMG[k], () => window.BRAIN?.invalidate?.());
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 16;
    t.userData.mimeType = 'image/jpeg'; // GLB export: keep photos as JPEG, not huge PNGs
    textures[k] = t;
  }
  return textures[k];
}

/** Texture coordinate of a ground point inside a tier's photo. */
export function groundUV(k, x, z) {
  const t = TIERS[k];
  return [(x - t.x0) / t.size, 1 - (z - t.z0) / t.size];
}

/* Fine grit so the 25 cm photo does not turn to mush at eye level. */
function addGrit(mat, rng) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const d = g.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) {
    const v = 128 + (rng() + rng() + rng() - 1.5) * 90;
    d.data[i] = d.data[i + 1] = d.data[i + 2] = v;
    d.data[i + 3] = 255;
  }
  g.putImageData(d, 0, 0);
  const grit = new THREE.CanvasTexture(c);
  grit.wrapS = grit.wrapT = THREE.RepeatWrapping;
  grit.anisotropy = 8;
  mat.onBeforeCompile = (s) => {
    s.uniforms.uGrit = { value: grit };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGritPos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGritPos = position.xz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uGrit;\nvarying vec2 vGritPos;')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float grit = texture2D(uGrit, vGritPos * 0.31).r + texture2D(uGrit, vGritPos * 0.047).r;
        diffuseColor.rgb *= mix(1.0, 0.45 + grit * 0.55, exp(-vViewPosition.z / 90.0));`
      );
  };
}

function tierMesh(k, rng) {
  const t = FIELD[k];
  const n = t.n;
  const pos = new Float32Array(n * n * 3);
  const uv = new Float32Array(n * n * 2);
  for (let j = 0, i = 0; j < n; j++) {
    for (let c = 0; c < n; c++, i++) {
      const x = t.x0 + c * t.step;
      const z = t.z0 + j * t.step;
      const under = FINER[k].some((f) => inside(FIELD[f], x, z, t.step * 0.5));
      pos[i * 3] = x;
      pos[i * 3 + 1] = t.h[i] / 100 - (under ? 9 : FINER[k].length ? 0.12 : 0);
      pos[i * 3 + 2] = z;
      uv[i * 2] = c / t.cells;
      uv[i * 2 + 1] = 1 - j / t.cells;
    }
  }
  const idx = new Uint32Array(t.cells * t.cells * 6);
  for (let j = 0, q = 0; j < t.cells; j++) {
    for (let c = 0; c < t.cells; c++) {
      const a = j * n + c;
      idx[q++] = a; idx[q++] = a + n; idx[q++] = a + 1;
      idx[q++] = a + 1; idx[q++] = a + n; idx[q++] = a + n + 1;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ map: groundTexture(k), color: 0xc4c4c4, roughness: 0.96, metalness: 0, envMapIntensity: 0.5 });
  if (k === 'near' || k === 'prod') addGrit(mat, rng);
  const m = new THREE.Mesh(geo, mat);
  m.name = k === 'near' ? 'Terrain' : `Terrain_${k}`;
  m.receiveShadow = true;
  return m;
}

/* Plain sea (side 1) or land (side -1) from the coast to past the horizon.
 * It tucks under the photo and, past 25 km, curves away with the planet in
 * earth.js, taking on the planet map's colour, so the hand-over has no hard
 * edge. Built for the 1/10 planet; setGroundCurve flattens it low down. */
const curved = [];
export function setGroundCurve(planetScale, east = 0) {
  // the globe stays under the vehicle, not the pad: lean the same way, but only
  // once it takes over, so the sea stays level for anything near it
  const over = Math.min(Math.max((10 - planetScale) / 1.5, 0), 1);
  const lean = (east / (637100 * planetScale)) * over;
  for (const m of curved) {
    // a touch steeper than the planet, so far out the sea slips under the globe
    // and its rim never stands above the globe's while it fades
    m.scale.y = 1.05 / planetScale;
    m.rotation.z = lean;
    m.position.y = -2.6 - (east * lean) / 2;
  }
}

function apron(side, color, far, rough) {
  const t = TIERS.far;
  const R = 637100;
  const line = [];
  for (let v = 0; v <= 16000; v += 1000) line.push(v);
  while (line[line.length - 1] < 400000) line.push(line[line.length - 1] * 1.25);
  const zs = [...line.slice(1).reverse().map((v) => -v), ...line];
  const pos = [];
  const idx = [];
  const col = [];
  const ca = new THREE.Color(color);
  const cb = new THREE.Color(far);
  const cc = new THREE.Color();
  const w = line.length;
  zs.forEach((z, j) => {
    line.forEach((u, i) => {
      // the coast, as a straight line; land and sea overlap and coast.js draws the real shore
      const x = (side > 0 ? u - 1200 : 1200 - u) + 0.3186 * z + 590;
      const under = inside(t, x, z, -1200);
      const drop = Math.max(0, x * x + z * z - 25000 ** 2) / (2 * R); // stays level with the planet's own curve
      pos.push(x, (under ? -14 : side > 0 ? -0.8 : 0) - drop, z);
      cc.copy(ca).lerp(cb, Math.min(Math.max((Math.hypot(x, z) - 14000) / 46000, 0), 1));
      col.push(cc.r, cc.g, cc.b);
      if (!i || !j) return;
      const a = (j - 1) * w + i - 1;
      if (side > 0) idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
      else idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w);
    });
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: 0 }));
  m.position.y = -2.6;
  curved.push(m);
  m.name = side > 0 ? 'Terrain_sea' : 'Terrain_land';
  return m;
}

/** near + prod: stay solid. mid + far + open sea: fade out for the orbit phase. */
export function buildGround(rng) {
  const near = new THREE.Group();
  near.name = 'Ground';
  near.add(tierMesh('near', rng), tierMesh('prod', rng));

  const wide = new THREE.Group();
  wide.name = 'Water'; // anim.js fades this group as the planet takes over
  const [mid, far, land] = [tierMesh('mid', rng), tierMesh('far', rng), apron(-1, 0x77705f, 0x6d6a4e, 0.97)];
  giveWay(mid.material);
  giveWay(far.material);
  giveWay(land.material, true);
  wide.add(mid, far, apron(1, 0x4d6b68, 0x142a4a, 0.5), land);
  return { near, wide };
}

/** Low scrub where the photo shows plants, as one instanced mesh. */
export function buildShrubs(rng) {
  const p = i16(shrubBin);
  const count = p.length / 2;
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const v = geo.attributes.position;
  for (let i = 0; i < v.count; i++) {
    // push vertices by position, not index: the icosahedron repeats corners
    const s = 0.82 + 0.3 * Math.abs(Math.sin(v.getX(i) * 12.9 + v.getY(i) * 78.2 + v.getZ(i) * 37.7));
    v.setXYZ(i, v.getX(i) * s, v.getY(i) * s, v.getZ(i) * s);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, flatShading: true }), count);
  mesh.name = 'Scrub';
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const col = new THREE.Color();
  for (let i = 0; i < count; i++) {
    const x = p[i * 2] / 10;
    const z = p[i * 2 + 1] / 10;
    const s = 0.35 + rng() * 0.75;
    q.setFromAxisAngle(up, rng() * Math.PI * 2);
    m4.compose(new THREE.Vector3(x, groundY(x, z) + s * 0.25, z), q, new THREE.Vector3(s, s * 0.6, s));
    mesh.setMatrixAt(i, m4);
    const k = 0.75 + rng() * 0.5;
    mesh.setColorAt(i, col.setRGB(0.075 * k, 0.078 * k, 0.045 * k));
  }
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}
