/* Real ground around Starbase: aerial photo draped over laser-scanned terrain.
 *
 * Six square tiers, sharpest first: near (launch site), south (the tidal flats
 * and islands below it), west (the beach ridges beside the highway), prod
 * (factory), mid
 * (6 km), far (25 km).  Coarser tiers dip under finer ones so nothing z-fights;
 * seams.js makes them meet at the edges.
 * Data and frame come from tools/site/build.py + frame.py; heights are int16
 * centimetres above the pad concrete, row-major, +X along a row, +Z down rows.
 *
 * Sources: NOAA NGS aerial photos (2025), USGS 3DEP lidar terrain (2023),
 * contains modified Copernicus Sentinel data 2024 (far tier only).
 */
import * as THREE from 'three';
import TIERS from './assets/site/tiers.json';
import nearImg from './assets/site/near.jpg';
import westImg from './assets/site/west.jpg';
import southImg from './assets/site/south.jpg';
import prodImg from './assets/site/prod.jpg';
import midImg from './assets/site/mid.jpg';
import farImg from './assets/site/far.jpg';
import nearBin from './assets/site/near.bin';
import westBin from './assets/site/west.bin';
import southBin from './assets/site/south.bin';
import prodBin from './assets/site/prod.bin';
import midBin from './assets/site/mid.bin';
import farBin from './assets/site/far.bin';
import { giveWay } from './ocean/coast.js';
import shrubBin from './assets/site/shrubs.bin';
import YARD from './assets/site/yard.json';
import { rim, seamPoint } from './seams.js';
import { TRENCH, fromTrench, inTrench, toTrench, trenchFloor } from './trench.js';

const IMG = { near: nearImg, west: westImg, south: southImg, prod: prodImg, mid: midImg, far: farImg };
const BIN = { near: nearBin, west: westBin, south: southBin, prod: prodBin, mid: midBin, far: farBin };
const FINER = { near: [], south: ['near'], west: ['near', 'south'], prod: [], mid: ['near', 'south', 'west', 'prod'], far: ['mid'] };

// esbuild's binary loader hands back a Uint8Array at any byte offset
const i16 = (u8) => new Int16Array(u8.slice().buffer);

const FIELD = {};
for (const k of Object.keys(TIERS)) {
  const t = TIERS[k];
  FIELD[k] = { ...t, n: t.cells + 1, step: t.size / t.cells, h: i16(BIN[k]) };
}

/* The beach ridges west of the pads really stand 0.5 to 1.5 m above the wet
 * ground between them, and so do the islands in the flats to the south, which
 * hardly shows from the air.  setRidges(k) makes them k times as high (1 = as
 * surveyed); dunes that are tall already grow less.  The wet ground, the highway and the edges
 * of the tiers keep their surveyed height. */
export const RIDGES = 2.2;
const ridge = { k: 1, after: [], on: [
  { t: FIELD.west, base: FIELD.west.h, reach: 13 },
  { t: FIELD.south, base: FIELD.south.h, reach: 30, most: 1.5 }, // lower than the ridges, so twice the growth, levelling off at most (metres)
] };

function ridgeRise({ t, base: h, reach: R, most }) {
  const n = t.n;
  // rows, then columns; both filters slide along, so a wide reach costs no more
  const pass = (src, line) => {
    const run = (from, step, next) => {
      const out = new Float32Array(n * n);
      for (let j = 0; j < n; j++) line(from, out, j * next, step);
      return out;
    };
    return run(run(src, 1, n), n, 1);
  };
  const queue = new Int32Array(n);
  const floor = pass(h, (a, out, o, s) => { // lowest within R
    let head = 0, tail = 0;
    for (let i = 0; i < n + R; i++) {
      if (i < n) {
        while (tail > head && a[o + queue[tail - 1] * s] >= a[o + i * s]) tail--;
        queue[tail++] = i;
      }
      if (i < R) continue;
      if (queue[head] < i - 2 * R) head++;
      out[o + (i - R) * s] = a[o + queue[head] * s];
    }
  });
  const low = pass(floor, (a, out, o, s) => { // mean within R
    let m = 0, c = 0;
    for (let i = 0; i < n + R; i++) {
      if (i < n) { m += a[o + i * s]; c++; }
      if (i > 2 * R) { m -= a[o + (i - 2 * R - 1) * s]; c--; }
      if (i >= R) out[o + (i - R) * s] = m / c;
    }
  });
  const road = [...YARD.highwayWest, ...YARD.road];
  const roadEnd = Math.max(...road.map((p) => p[1])) + 34;
  const out = new Float32Array(n * n);
  const ease = (v, a, b) => { const u = Math.min(Math.max((v - a) / (b - a), 0), 1); return u * u * (3 - 2 * u); };
  for (let j = 0, q = 0; j < n; j++) {
    for (let i = 0; i < n; i++, q++) {
      const x = t.x0 + i * t.step, z = t.z0 + j * t.step;
      const edge = Math.min(i, j, n - 1 - i, n - 1 - j) * t.step;
      const up = Math.max(h[q] - low[q], 0);
      if (edge <= 4 || !up) continue;
      let d = Infinity;
      for (let k = z < roadEnd ? 1 : road.length; k < road.length; k++) {
        const [ax, az] = road[k - 1], [bx, bz] = road[k];
        const u = Math.min(Math.max(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0), 1);
        d = Math.min(d, Math.hypot(ax + u * (bx - ax) - x, az + u * (bz - az) - z));
      }
      const beside = t === FIELD.west ? ease(TIERS.near.x0 - x, 4, 60) : 1;
      out[q] = (most ? 2 * up / (1 + up / (50 * most)) : up) * ease(edge, 4, 60) * beside * ease(d, 11, 34);
    }
  }
  return out;
}

export function setRidges(k) {
  if (k === ridge.k) return;
  ridge.k = k;
  for (const r of ridge.on) {
    const { t, mesh } = r;
    r.rise ||= ridgeRise(r);
    const last = t.h;
    t.h = Float32Array.from(r.base, (v, i) => v + r.rise[i] * (k - 1));
    if (!mesh) continue;
    const { position: pos, normal: nor } = mesh.geometry.attributes;
    for (let i = 0; i < t.h.length; i++) pos.array[i * 3 + 1] += (t.h[i] - last[i]) / 100;
    pos.needsUpdate = true;
    nor.array.set(slopes(t));
    nor.needsUpdate = true;
  }
  ridge.after.forEach((f) => f());
}
/** Things standing on the ridges say how to follow them. */
export const onRidges = (f) => ridge.after.push(f);
setRidges(RIDGES);

/** Normals from the ground's own heights, not the mesh: where a square dips under
 *  a finer one, the steep part would shade its edge as a dark or bright line. */
function slopes(t) {
  const { n, h, step } = t;
  const out = new Float32Array(n * n * 3);
  for (let j = 0, i = 0; j < n; j++) {
    const up = j ? n : 0, down = j < n - 1 ? n : 0;
    for (let c = 0; c < n; c++, i++) {
      const l = c ? 1 : 0, r = c < n - 1 ? 1 : 0;
      const gx = (h[i + r] - h[i - l]) / (100 * step * (l + r));
      const gz = (h[i + down] - h[i - up]) / (100 * step * ((up + down) / n));
      const k = 1 / Math.hypot(gx, 1, gz);
      out[i * 3] = -gx * k;
      out[i * 3 + 1] = k;
      out[i * 3 + 2] = -gz * k;
    }
  }
  return out;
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

/** Surveyed ground height (m, 0 = pad concrete), as if there were no trench. */
export function surveyY(x, z) {
  for (const k of ['near', 'south', 'west', 'prod', 'mid']) if (inside(FIELD[k], x, z)) return sample(FIELD[k], x, z);
  return sample(FIELD.far, x, z);
}

/** Height of the finer ground at a point on its outline. */
function rimY(finer, x, z) {
  return sample(FIELD[finer.find((f) => inside(FIELD[f], x, z, -0.01))], x, z);
}

/** Ground height anywhere on the map: the floor of the flame trench inside it. */
export function groundY(x, z) {
  return inTrench(x, z) ? trenchFloor(toTrench(x, z)[0]) : surveyY(x, z);
}

/* The photo ground is cut away under the trench, whole squares at a time; the
 * concrete apron round the trench (olm.js) covers the ragged edge. */
export const APRON = TRENCH.wall + 5;
const cut = [];
{
  const t = FIELD.near, L = TRENCH.half, W = TRENCH.width + TRENCH.wall;
  for (let s = -L; s <= L; s += 0.5) {
    for (let q = -W; q <= W; q += 0.5) {
      const [x, z] = fromTrench(s, q);
      cut[Math.floor((z - t.z0) / t.step) * t.cells + Math.floor((x - t.x0) / t.step)] = true;
    }
  }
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

/* The photo has one pixel every 25 cm, which turns to mush at eye level.  Near
 * the camera it gets smoothed pixels plus invented close-up detail: aggregate,
 * stains and hairline cracks on paving, pebbles and clods on bare soil.  Paving
 * is told from soil by the photo's own colour. */
function detailMaps(rng) {
  const N = 1024; // one tile is 6 m
  const make = (draw) => {
    const c = document.createElement('canvas');
    c.width = c.height = N;
    draw(c.getContext('2d'));
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 16;
    return t;
  };
  const around = (x, y, r, fn) => {
    for (const dx of [0, N, -N]) {
      for (const dy of [0, N, -N]) {
        if (x + dx + r > 0 && x + dx - r < N && y + dy + r > 0 && y + dy - r < N) fn(x + dx, y + dy);
      }
    }
  };
  const blobs = (g, n, r0, r1, a) => {
    for (let i = 0; i < n; i++) {
      const x = rng() * N, y = rng() * N, r = r0 + rng() * (r1 - r0);
      const v = rng() < 0.5 ? 0 : 255;
      around(x, y, r, (X, Y) => {
        const gr = g.createRadialGradient(X, Y, 0, X, Y, r);
        gr.addColorStop(0, `rgba(${v},${v},${v},${a})`);
        gr.addColorStop(1, `rgba(${v},${v},${v},0)`);
        g.fillStyle = gr;
        g.fillRect(X - r, Y - r, 2 * r, 2 * r);
      });
    }
  };
  const paving = make((g) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, N, N);
    blobs(g, 160, 40, 190, 0.07);
    blobs(g, 700, 6, 30, 0.07);
    for (let i = 0; i < 52000; i++) { // aggregate showing through
      const v = 60 + rng() * 150;
      g.fillStyle = `rgba(${v},${v},${v},0.34)`;
      const s = 0.8 + rng() * 2;
      g.fillRect(rng() * N, rng() * N, s, s);
    }
    for (let i = 0; i < 9; i++) { // hairline cracks
      let x = rng() * N, y = rng() * N, a = rng() * 6.28;
      for (let k = 0; k < 60; k++) {
        const nx = x + Math.cos(a) * 9, ny = y + Math.sin(a) * 9;
        around(x, y, 12, (X, Y) => {
          g.strokeStyle = 'rgba(20,20,20,0.55)';
          g.lineWidth = 0.8 + rng() * 0.8;
          g.beginPath();
          g.moveTo(X, Y);
          g.lineTo(X + nx - x, Y + ny - y);
          g.stroke();
        });
        x = (nx + N) % N;
        y = (ny + N) % N;
        a += (rng() - 0.5) * 0.9;
      }
    }
  });
  const soil = make((g) => {
    g.fillStyle = '#7c7c7c';
    g.fillRect(0, 0, N, N);
    blobs(g, 500, 14, 90, 0.12);
    blobs(g, 3000, 3, 12, 0.2);
    for (let i = 0; i < 6500; i++) { // pebbles: lit rim over a shadow
      const x = rng() * N, y = rng() * N, r = 0.8 + rng() ** 3 * 6;
      g.fillStyle = 'rgba(30,30,30,0.5)';
      g.beginPath();
      g.ellipse(x + r * 0.35, y + r * 0.35, r, r * 0.8, rng() * 3, 0, 7);
      g.fill();
      const v = 130 + rng() * 90;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.beginPath();
      g.ellipse(x, y, r, r * 0.75, rng() * 3, 0, 7);
      g.fill();
    }
  });
  return { paving, soil };
}

let detail = null;
function addDetail(mat, rng, px) {
  detail = detail || detailMaps(rng);
  mat.onBeforeCompile = (s) => {
    s.uniforms.uPaving = { value: detail.paving };
    s.uniforms.uSoil = { value: detail.soil };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vGround;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround = position.xz;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uPaving, uSoil;
        varying vec2 vGround;
        float gRelief; // close-up height, metres
        // cubic B-spline from four bilinear taps: no visible photo pixels
        vec4 smoothPhoto(sampler2D t, vec2 uv) {
          vec2 st = uv * ${px.toFixed(1)} - 0.5, f = fract(st);
          st -= f;
          vec2 f2 = f * f, f3 = f2 * f;
          vec2 w0 = (1.0 - f) * (1.0 - f) * (1.0 - f) / 6.0, w1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0;
          vec2 w3 = f3 / 6.0, w2 = 1.0 - w0 - w1 - w3;
          vec2 a = w0 + w1, b = w2 + w3;
          vec2 p = (st - 0.5 + w1 / a) / ${px.toFixed(1)}, q = (st + 1.5 + w3 / b) / ${px.toFixed(1)};
          return (texture2D(t, p) * a.x + texture2D(t, vec2(q.x, p.y)) * b.x) * a.y
               + (texture2D(t, vec2(p.x, q.y)) * a.x + texture2D(t, q) * b.x) * b.y;
        }
        float ground2(sampler2D t, vec2 p) { // two turned scales hide the tiling
          return texture2D(t, p / 6.0).r * 0.6 + texture2D(t, mat2(0.8, 0.6, -0.6, 0.8) * p / 14.7).r * 0.4;
        }`
      )
      .replace(
        '#include <map_fragment>',
        `float gNear = exp(-vViewPosition.z / 110.0);
        vec4 sampledDiffuseColor = texture2D(map, vMapUv);
        if (gNear > 0.02) sampledDiffuseColor = mix(sampledDiffuseColor, smoothPhoto(map, vMapUv), min(gNear * 2.0, 1.0));
        diffuseColor *= sampledDiffuseColor;
        float gMax = max(sampledDiffuseColor.r, max(sampledDiffuseColor.g, sampledDiffuseColor.b));
        float gMin = min(sampledDiffuseColor.r, min(sampledDiffuseColor.g, sampledDiffuseColor.b));
        float gPaved = smoothstep(0.20, 0.36, gMax) * (1.0 - smoothstep(0.20, 0.32, (gMax - gMin) / (gMax + 0.001)));
        float gTone = mix(ground2(uSoil, vGround), ground2(uPaving, vGround), gPaved);
        gRelief = gTone * mix(0.035, 0.008, gPaved) * gNear;
        float gWide = texture2D(uSoil, vGround / 47.0, 5.0).r; // blurred: broad patches only
        diffuseColor.rgb *= mix(1.0, 1.0 + (gTone - 0.5) * mix(1.9, 1.9, gPaved) + (gWide - 0.48) * 0.5, gNear);`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          vec3 slope = sign(det) * (dFdx(gRelief) * r1 + dFdy(gRelief) * r2);
          normal = normalize(abs(det) * normal - slope);
        }`
      );
  };
}

function tierMesh(k, rng) {
  const t = FIELD[k];
  const n = t.n;
  const finer = FINER[k].map((f) => FIELD[f]);
  const pos = new Float32Array(n * n * 3);
  const uv = new Float32Array(n * n * 2);
  for (let j = 0, i = 0; j < n; j++) {
    for (let c = 0; c < n; c++, i++) {
      let x = t.x0 + c * t.step;
      let z = t.z0 + j * t.step;
      let y = t.h[i] / 100 - (FINER[k].length ? 0.12 : 0);
      const seam = seamPoint(finer, x, z, t.step);
      if (seam === 'under') y -= 16;
      else if (seam) {
        [x, z] = seam;
        y = rimY(FINER[k], x, z) - 0.02;
      }
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      uv[i * 2] = (x - t.x0) / t.size;
      uv[i * 2 + 1] = 1 - (z - t.z0) / t.size;
    }
  }
  let idx = new Uint32Array(t.cells * t.cells * 6);
  let q = 0;
  for (let j = 0; j < t.cells; j++) {
    for (let c = 0; c < t.cells; c++) {
      if (k === 'near' && cut[j * t.cells + c]) continue;
      const a = j * n + c;
      idx[q++] = a; idx[q++] = a + n; idx[q++] = a + 1;
      idx[q++] = a + 1; idx[q++] = a + n; idx[q++] = a + n + 1;
    }
  }
  idx = idx.slice(0, q);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.setAttribute('normal', new THREE.BufferAttribute(slopes(t), 3));
  const mat = new THREE.MeshStandardMaterial({ map: groundTexture(k), color: 0xc4c4c4, roughness: 0.96, metalness: 0, envMapIntensity: 0.5 });
  if (k !== 'mid' && k !== 'far') addDetail(mat, rng, t.px);
  const m = new THREE.Mesh(geo, mat);
  m.name = k === 'near' ? 'Terrain' : `Terrain_${k}`;
  m.receiveShadow = true;
  const grows = ridge.on.find((r) => r.t === t);
  if (grows) grows.mesh = m;
  if (k !== 'far') m.add(hem(geo, mat, n));
  return m;
}

/* A short strip hanging from the edge of a square.  The coarser ground beside it
 * has far fewer points, so between them it runs a little lower than the edge;
 * the strip fills that with the edge's own colour and light. */
const HEM = 6; // metres
function hem(geo, mat, n) {
  const ring = rim(n);
  const src = geo.attributes;
  const pos = [], nor = [], uv = [], idx = [];
  ring.forEach((v, i) => {
    for (const d of [0, HEM]) {
      pos.push(src.position.getX(v), src.position.getY(v) - d, src.position.getZ(v));
      nor.push(src.normal.getX(v), src.normal.getY(v), src.normal.getZ(v));
      uv.push(src.uv.getX(v), src.uv.getY(v));
    }
    const a = i * 2, b = ((i + 1) % ring.length) * 2;
    idx.push(a, b, a + 1, b, b + 1, a + 1); // faces outwards
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, mat);
  m.name = 'Terrain_hem';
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
      const under = inside(t, x, z, -1200); // well below the flame trench, even when flattened
      const drop = Math.max(0, x * x + z * z - 25000 ** 2) / (2 * R); // stays level with the planet's own curve
      pos.push(x, (under ? -120 : side > 0 ? -0.8 : 0) - drop, z);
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
  near.add(tierMesh('near', rng), tierMesh('prod', rng), tierMesh('south', rng), tierMesh('west', rng));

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
    m4.compose(new THREE.Vector3(x, groundY(x, z) + s * 0.25, z), q, new THREE.Vector3(s, s * 0.6, s).multiplyScalar(inTrench(x, z, APRON) ? 0 : 1));
    mesh.setMatrixAt(i, m4);
    const k = 0.75 + rng() * 0.5;
    mesh.setColorAt(i, col.setRGB(0.075 * k, 0.078 * k, 0.045 * k));
  }
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  return mesh;
}
