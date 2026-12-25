/* Propellant and water farm beside the launch pads, detailed enough to walk
 * through.
 *
 * Plan positions: NOAA 2025 photo.  Heights and diameters: USGS 2023 laser scan
 * for the six tanks, the berm and the vaporisers that stood then, copied to the
 * newer ones.  What sits between them (valves, supports, small pipes) is typical
 * cryogenic plant, placed where the photo shows pipework, not a survey.
 */
import * as THREE from 'three';
import { groundY } from './terrain.js';
import { mulberry32 } from './materials.js';
import { Kit, TAU } from './kit.js';
import S from './assets/site/structures.json';

const CREAM = [[1, 0.985, 0.95], [0.99, 0.965, 0.915], [1, 1, 0.985], [0.97, 0.945, 0.89]];

/** Lying tank in a local frame: axis along X, ground at y = 0. */
function lyingTank(k, rng, { len, d, clear = 0.45, ribs = 0, tint, ladder, fitted = true }) {
  const r = d / 2;
  const cy = r + clear;
  const head = r * 0.5; // 2:1 heads
  const half = len / 2;
  const pts = [];
  for (let i = 0; i <= 9; i++) {
    const a = (i / 9) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(0.001, Math.sin(a) * r), -half + head * (1 - Math.cos(a))));
  }
  for (let i = 9; i >= 0; i--) pts.push(new THREE.Vector2(pts[i].x, -pts[i].y));
  const g = new THREE.LatheGeometry(pts, 48);
  const uv = g.attributes.uv, p = g.attributes.position;
  const shift = Math.floor(rng() * 4) * 3 + rng() * 0.6;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (p.getY(i) + shift) / 12, uv.getX(i));
  g.rotateZ(-Math.PI / 2).translate(0, cy, 0);
  k.put('tank', g, { uv: true, tint });
  k.solid(len, d, d, 0, cy, 0);

  const ring = (x, R, w, mat = 'white') =>
    k.put(mat, new THREE.CylinderGeometry(R, R, w, 48, 1, false).rotateZ(Math.PI / 2).translate(x, cy, 0));
  for (const s of [-1, 1]) ring(s * (half - head), r + 0.012, 0.09); // head weld
  for (let i = 0; i < ribs; i++) ring(-half + head + ((i + 0.5) * (len - 2 * head)) / ribs, r + 0.09, 0.12);

  // saddles: wrap plate, webs, base plate on a concrete pier
  const n = Math.max(2, Math.round(len / 9));
  for (let i = 0; i < n; i++) {
    const x = -half + (len * (i + 0.5)) / n;
    const arc = Math.PI * 0.66;
    k.put('frame', new THREE.CylinderGeometry(r + 0.03, r + 0.03, 0.75, 24, 1, true, 1.5 * Math.PI - arc / 2, arc)
      .rotateZ(Math.PI / 2).translate(x, cy, 0));
    const half2 = Math.sin(arc / 2) * r;
    const web = new THREE.Shape();
    web.moveTo(-half2, clear * 0.55);
    web.lineTo(half2, clear * 0.55);
    for (let j = 0; j <= 14; j++) {
      const a = arc / 2 - (arc * j) / 14;
      web.lineTo(Math.sin(a) * (r + 0.02), cy - Math.cos(a) * (r + 0.02));
    }
    for (const dx of [-0.2, 0.2]) {
      k.put('frame', new THREE.ExtrudeGeometry(web, { depth: 0.03, bevelEnabled: false }).rotateY(Math.PI / 2).translate(x + dx, 0, 0));
    }
    for (const f of [-0.75, -0.35, 0, 0.35, 0.75]) {
      const z = f * half2;
      const y1 = cy - Math.sqrt(r * r - z * z);
      k.box('frame', 0.62, y1 - clear * 0.5, 0.03, x, (y1 + clear * 0.5) / 2, z);
    }
    k.box('frame', 0.8, 0.05, half2 * 2 + 0.3, x, clear * 0.55, 0);
    k.box('concrete', 1.15, clear * 0.55 + 1.6, half2 * 2 + 0.7, x, clear * 0.275 - 0.8 - 0.02, 0);
    for (const sx of [-0.32, 0.32]) for (const sz of [-1, 1]) k.bar('dark', [x + sx, clear * 0.5, sz * (half2 + 0.08)], [x + sx, clear * 0.55 + 0.12, sz * (half2 + 0.08)], 0.025, 6);
  }
  if (!fitted) return cy;

  // along the crown: nozzles, manway, relief valves, lifting lugs
  const topY = cy + r;
  const m = Math.max(2, Math.round(len / 7));
  for (let i = 0; i < m; i++) {
    const x = -half + head + ((i + 0.5) * (len - 2 * head)) / m;
    const z = 0.12 * r;
    k.bar('white', [x, topY - 0.15, z], [x, topY + 0.28, z], 0.11, 12);
    k.flange([x, topY + 0.3, z], [0, 1, 0], 0.11);
    for (const s of [-1, 1]) k.box('white', 0.03, 0.3, 0.22, x + 2.2 * s, topY + 0.08, 0);
  }
  const mx = half - head - 2.2;
  k.put('white', new THREE.CylinderGeometry(0.36, 0.36, 0.5, 24).translate(mx, topY + 0.12, 0));
  k.flange([mx, topY + 0.38, 0], [0, 1, 0], 0.33);
  const rx = -half + head + 1.4;
  k.pipe('frame', [[rx, topY - 0.1, 0], [rx, topY + 0.7, 0], [rx + 1.1, topY + 0.7, 0]], 0.06, 0.12);
  for (const s of [0.35, 0.95]) {
    k.bar('yellow', [rx + s, topY + 0.7, 0], [rx + s, topY + 1.15, 0], 0.05, 10);
    k.pipe('frame', [[rx + s, topY + 1.1, 0], [rx + s, topY + 1.5, 0], [rx + s + 0.3, topY + 1.7, 0]], 0.035, 0.1, 8);
  }
  // level gauge column and small-bore lines on the far head
  const ex = half + 0.12;
  k.bar('frame', [ex, cy - r * 0.72, 0.25], [ex, cy + r * 0.6, 0.25], 0.03, 8);
  for (const y of [-0.6, -0.2, 0.2, 0.5]) k.bar('frame', [half - head * 0.6, cy + r * y, 0.25], [ex, cy + r * y, 0.25], 0.02, 6);
  k.box('white', 0.06, 0.5, 0.36, ex + 0.05, cy - r * 0.1, 0.62);
  if (ladder) {
    k.at(half + 0.05, 0, -r * 0.45, Math.PI / 2, () => k.ladder('frame', 0, 0.12, 0, topY));
    const w = 1.1;
    k.box('grating', 2.4, 0.05, w, half - 1.0, topY + 0.16, -r * 0.45);
    k.rail('frame', [[half + 0.1, topY + 0.18, -r * 0.45 - w / 2], [half - 2.2, topY + 0.18, -r * 0.45 - w / 2], [half - 2.2, topY + 0.18, -r * 0.45 + w / 2], [half + 0.1, topY + 0.18, -r * 0.45 + w / 2]]);
  }
  return cy;
}

/** Upright tank on a skirt, ground at y = 0. */
function uprightTank(k, rng, d, h) {
  const r = d / 2;
  const pts = [[r, 0], [r, 1.0]];
  const body = [];
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    body.push(new THREE.Vector2(Math.max(0.001, Math.sin(a) * r), 1.2 + r * 0.5 * (1 - Math.cos(a))));
  }
  for (let i = 8; i >= 0; i--) body.push(new THREE.Vector2(body[i].x, h + 1.2 - (body[i].y - 1.2)));
  const g = new THREE.LatheGeometry(body, 40);
  const uv = g.attributes.uv, p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getY(i) / 12, 0.27 + uv.getX(i) * 0.4); // the clean flank of the skin
  k.put('tank', g, { uv: true, tint: CREAM[Math.floor(rng() * 4)] });
  k.put('white', new THREE.LatheGeometry(pts.map((q) => new THREE.Vector2(...q)).concat(new THREE.Vector2(r, 1.2 + r * 0.5)), 40));
  k.put('concrete', new THREE.CylinderGeometry(r + 0.7, r + 0.7, 2, 8).rotateY(Math.PI / 8).translate(0, -0.75, 0));
  for (let i = 0; i < 12; i++) k.box('frame', 0.05, 0.4, 0.22, Math.cos((i / 12) * TAU) * (r + 0.1), 0.45, Math.sin((i / 12) * TAU) * (r + 0.1), -(i / 12) * TAU);
  k.box('dark', 0.1, 0.75, 0.6, 0, 0.75, r - 0.02);
  k.ladder('frame', 0, r + 0.2, 0.25, h + 1.1);
  k.pipe('pipe', [[r * 0.5, h + 0.7, 0], [r * 0.5, h + 1.8, 0], [r + 0.35, h + 1.8, 0], [r + 0.35, 0.9, 0], [r + 1.6, 0.9, 0]], 0.09, 0.3);
  for (let y = 2.5; y < h; y += 3) k.box('frame', 0.4, 0.06, 0.1, r + 0.15, y, 0);
  k.valve([r + 1.0, 0.9, 0], [1, 0, 0], 0.09, 'red');
  k.solid(d + 1, h, d + 1, 0, h / 2, 0);
}

/** Pipe rack along X: portal frames, two pipe levels and a cable tray. */
function rack(k, rng, x0, x1, z, top = 5) {
  const L = x1 - x0;
  const n = Math.round(L / 6);
  const xs = Array.from({ length: n + 1 }, (_, i) => x0 + (L * i) / n);
  const gy = xs.map((x) => groundY(x, z));
  const y0 = Math.max(...gy);
  const lo = y0 + top - 1.7, hi = y0 + top;
  xs.forEach((x, i) => {
    for (const s of [-1.6, 1.6]) {
      k.beam('frame', [x, gy[i] + 0.25, z + s], [x, hi, z + s], 0.26, true);
      k.box('frame', 0.42, 0.04, 0.42, x, gy[i] + 0.27, z + s);
      k.box('concrete', 0.75, 1.2, 0.75, x, gy[i] - 0.35, z + s);
      k.solid(0.4, top, 0.4, x, gy[i] + top / 2, z + s);
      k.bar('frame', [x, lo - 0.7, z + s], [x, lo - 0.1, z + s * 0.6], 0.05, 4);
    }
    k.beam('frame', [x, lo - 0.13, z - 1.7], [x, lo - 0.13, z + 1.7], 0.24);
    k.beam('frame', [x, hi - 0.13, z - 1.9], [x, hi - 0.13, z + 1.9], 0.24);
    if (!i) return;
    for (const s of [-1.6, 1.6]) {
      k.beam('frame', [xs[i - 1], lo + 0.75, z + s], [x, lo + 0.75, z + s], 0.18);
      if (i % 4 === 1) {
        k.bar('frame', [xs[i - 1], gy[i - 1] + 0.4, z + s], [x, lo - 0.2, z + s], 0.045, 6);
        k.bar('frame', [xs[i - 1], lo - 0.2, z + s], [x, gy[i] + 0.4, z + s], 0.045, 6);
      }
    }
  });
  const runs = [[-1.15, 0, 0.26, 'pipeWhite'], [-0.45, 0, 0.2, 'pipe'], [0.15, 0, 0.13, 'pipe'], [0.75, 0, 0.26, 'pipeWhite'], [1.25, 0, 0.08, 'frame'],
    [-1.3, 1, 0.3, 'pipe'], [-0.55, 1, 0.22, 'pipe'], [0.0, 1, 0.09, 'frame'], [0.25, 1, 0.06, 'frame']];
  for (const [dz, lvl, r, mat] of runs) {
    const y = (lvl ? hi : lo) + r + 0.06;
    k.pipe(mat, [[x0 - 0.6, y, z + dz], [x1 + 0.6, y, z + dz]], r, 0, 12);
    xs.forEach((x) => k.box('frame', 0.3, 0.07, r * 1.1, x, y - r - 0.02, z + dz));
    for (let x = x0 + 4 + rng() * 9; x < x1 - 2; x += 11 + rng() * 16) {
      if (rng() < 0.6) k.flange([x, y, z + dz], [1, 0, 0], r);
      else k.valve([x, y, z + dz], [1, 0, 0], r, rng() < 0.4 ? 'can' : 'red');
    }
  }
  // ladder-type cable tray with a bundle of cables
  const ty = hi + 0.1;
  for (const s of [0.75, 1.55]) k.box('frame', L, 0.1, 0.025, (x0 + x1) / 2, ty + 0.05, z + s);
  for (let x = x0; x <= x1; x += 0.6) k.box('frame', 0.04, 0.02, 0.8, x, ty + 0.01, z + 1.15);
  for (let i = 0; i < 9; i++) k.bar('cable', [x0, ty + 0.05 + (i % 2) * 0.035, z + 0.82 + i * 0.08], [x1, ty + 0.05 + ((i + 1) % 2) * 0.035, z + 0.82 + i * 0.08], 0.03, 5);
  return { lo, hi };
}

/** Drop from a rack to a tank head: isolation valve, flanges, cold insulation. */
function tankTail(k, rng, x, zHead, yLow, zRack, yRack, r = 0.16) {
  const y = yLow;
  k.pipe('pipeWhite', [[x, y, zHead + 0.6], [x, y, zHead - 2.2], [x, yRack + 0.3, zHead - 2.2], [x, yRack + 0.3, zRack]], r, r * 3);
  k.flange([x, y, zHead - 0.25], [0, 0, 1], r);
  k.valve([x, y, zHead - 1.1], [0, 0, 1], r, rng() < 0.65 ? 'can' : 'blue');
  k.bar('frame', [x, groundY(x, zHead - 1.7) - 0.2, zHead - 1.7], [x, y - r, zHead - 1.7], 0.06, 4);
  k.pipe('frame', [[x + 0.45, y + 0.9, zHead + 0.8], [x + 0.45, y + 0.9, zHead - 1.4], [x + 0.45, yRack + 0.7, zHead - 1.4], [x + 0.45, yRack + 0.7, zRack]], 0.045, 0.2, 7);
  k.valve([x + 0.45, y + 0.9, zHead - 0.7], [0, 0, 1], 0.045, 'red');
}

/** Rows of tall finned tubes that boil liquid with outside air. */
function vaporiser(k, x, z, w, len, h) {
  const nx = Math.max(2, Math.round(w / 0.56));
  const nz = Math.round(len / 0.56);
  const tube = [];
  for (let a = 0; a < 4; a++) tube.push(new THREE.BoxGeometry(0.27, h, 0.014).rotateY((a / 4) * Math.PI + 0.39));
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < nz; j++) {
      const px = x + (i - (nx - 1) / 2) * (w / nx), pz = z + (j - (nz - 1) / 2) * (len / nz);
      for (const t of tube) k.put('fin', t.clone().translate(px, h / 2 + 1.0, pz));
      if (j % 2 === 0 && j + 1 < nz) {
        const q = len / nz;
        k.pipe('fin', [[px, h + 0.95, pz], [px, h + 1.2, pz], [px, h + 1.2, pz + q], [px, h + 0.95, pz + q]], 0.025, 0.12, 6);
      }
    }
  }
  for (const y of [1.0, h * 0.5 + 0.6, h + 0.9]) {
    for (const s of [-1, 1]) {
      k.box('fin', 0.06, 0.12, len, x + (s * w) / 2, y, z);
      k.box('fin', w, 0.12, 0.06, x, y, z + (s * len) / 2);
    }
  }
  for (const sx of [-1, 1]) for (const f of [-0.5, 0, 0.5]) k.box('fin', 0.12, h + 1, 0.12, x + (sx * w) / 2, (h + 1) / 2, z + f * len);
  for (const s of [-1, 1]) k.pipe('pipeWhite', [[x - w / 2 - 0.1, 0.8, z + (s * len) / 2 - s * 0.3], [x + w / 2 + 0.1, 0.8, z + (s * len) / 2 - s * 0.3]], 0.07, 0, 8);
  k.solid(w, h, len, x, h / 2, z);
}

/** Pump and valve skids in parallel lanes along Z, with a cross header. */
function pumpSkid(k, rng, x0, z0, lanes, pitch, len) {
  const w = lanes * pitch;
  k.box('concrete', w + 1.2, 1.3, len + 1, x0 + w / 2 - pitch / 2, -0.47, z0 + len / 2);
  for (const [z, y, r] of [[z0 + 0.5, 1.3, 0.22], [z0 + len - 0.4, 1.0, 0.18]]) {
    k.pipe('pipeWhite', [[x0 - 0.9, y, z], [x0 + w - pitch + 0.9, y, z]], r, 0, 14);
    for (const x of [x0 - 0.9, x0 + w - pitch + 0.9]) k.flange([x, y, z], [1, 0, 0], r);
  }
  for (let i = 0; i < lanes; i++) {
    const x = x0 + i * pitch;
    const r = 0.13;
    k.pipe('pipeWhite', [[x, 1.3, z0 + 0.5], [x, 2.0, z0 + 0.5], [x, 2.0, z0 + 2.1], [x, 0.95, z0 + 2.1], [x, 0.95, z0 + len * 0.45]], r, 0.3);
    k.valve([x, 2.0, z0 + 1.35], [0, 0, 1], r, 'can');
    k.valve([x, 0.95, z0 + 3.1], [0, 0, 1], r, rng() < 0.5 ? 'blue' : 'red');
    // submerged-pump can with its motor on top
    const zc = z0 + len * 0.45 + 0.55;
    k.put('vessel', new THREE.CylinderGeometry(0.5, 0.5, 1.7, 24).translate(x, 1.05, zc));
    k.flange([x, 1.95, zc], [0, 1, 0], 0.42);
    k.put('blue', new THREE.CylinderGeometry(0.3, 0.3, 0.95, 18).translate(x, 2.55, zc));
    for (let a = 0; a < 12; a++) k.box('blue', 0.03, 0.8, 0.09, x + Math.cos((a / 12) * TAU) * 0.33, 2.52, zc + Math.sin((a / 12) * TAU) * 0.33, -(a / 12) * TAU + Math.PI / 2);
    k.put('dark', new THREE.CylinderGeometry(0.33, 0.33, 0.12, 18).translate(x, 3.05, zc));
    k.box('dark', 0.3, 0.34, 0.24, x + 0.4, 2.6, zc);
    k.pipe('pipeWhite', [[x, 1.2, zc + 0.4], [x, 1.2, z0 + len - 1.6], [x, 1.0, z0 + len - 0.4]], 0.11, 0.2);
    k.valve([x, 1.2, zc + 1.5], [0, 0, 1], 0.11, 'can');
    k.flange([x, 1.2, zc + 2.3], [0, 0, 1], 0.11);
    for (const z of [z0 + 2.6, zc + 1.1]) {
      k.box('frame', 0.5, 0.06, 0.08, x, 0.72, z);
      for (const s of [-0.2, 0.2]) k.box('frame', 0.06, 0.6, 0.06, x + s, 0.42, z);
    }
    k.pipe('cable', [[x + 0.4, 2.45, zc], [x + 0.4, 0.3, zc + 0.1], [x + 0.55, 0.22, z0 + len + 0.4]], 0.03, 0.2, 6);
  }
  k.solid(w + 1, 3, len, x0 + w / 2 - pitch / 2, 1.5, z0 + len / 2);
}

/** High-pressure gas tubes stacked in a frame, axis along Z. */
function tubeModule(k, x, z, w, len, layers) {
  const d = 0.56;
  const cols = Math.max(3, Math.round(w / 0.62));
  const p = w / cols;
  for (let l = 0; l < layers; l++) {
    const y0 = 0.5 + l * 2.6;
    for (let r = 0; r < 4; r++) {
      const y = y0 + 0.35 + r * 0.6;
      for (let c = 0; c < cols; c++) {
        // only the outside of the stack can be seen
        if (r > 0 && c > 0 && c < cols - 1 && !(l === layers - 1 && r === 3)) {
          k.put('white', new THREE.CircleGeometry(d / 2, 12).translate(x + (c - (cols - 1) / 2) * p, y, z + len / 2 - 0.5));
          continue;
        }
        const px = x + (c - (cols - 1) / 2) * p;
        const pr = [[0.001, -len / 2 + 0.15], [0.09, -len / 2 + 0.15], [0.1, -len / 2 + 0.4], [d * 0.4, -len / 2 + 0.6], [d / 2, -len / 2 + 0.85]];
        const prof = [...pr, ...pr.slice().reverse().map(([a, b]) => [a, -b])].map((q) => new THREE.Vector2(...q));
        k.put('white', new THREE.LatheGeometry(prof, 14).rotateX(Math.PI / 2).translate(px, y, z));
      }
    }
    for (const dz of [-len / 2 + 0.08, -len / 4, 0, len / 4, len / 2 - 0.08]) {
      for (const s of [-1, 1]) k.box('dark', 0.12, 2.55, 0.12, x + (s * (w + 0.1)) / 2, y0 + 1.25, z + dz);
      for (const y of [0, 2.5]) k.box('dark', w + 0.2, 0.12, 0.12, x, y0 + y, z + dz);
    }
    for (const s of [-1, 1]) for (const y of [0, 2.5]) k.box('dark', 0.12, 0.12, len, x + (s * (w + 0.1)) / 2, y0 + y, z);
    k.bar('frame', [x - w / 2, y0 + 1.25, z + len / 2 - 0.05], [x + w / 2, y0 + 1.25, z + len / 2 - 0.05], 0.04, 8);
    k.valve([x, y0 + 1.25, z + len / 2 - 0.05], [1, 0, 0], 0.04, 'red');
  }
  k.box('concrete', w + 0.5, 1.5, len + 0.3, x, -0.27, z);
  k.solid(w, layers * 2.6, len, x, layers * 1.3, z);
}

/** Steel dust hopper with a peaked cover, open legs. */
function hopper(k, x, z, w, d, h) {
  const s = new THREE.Shape([[-w / 2, h * 0.45], [w / 2, h * 0.45], [w / 2, h * 0.8], [0, h], [-w / 2, h * 0.8]].map((q) => new THREE.Vector2(...q)));
  k.put('sheetTan', new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(x, 0, z - d / 2));
  for (const a of [-1, 1]) for (const b of [-1, 0, 1]) {
    k.beam('frame', [x + a * (w / 2 - 0.15), 0, z + b * (d / 2 - 0.2)], [x + a * (w / 2 - 0.15), h * 0.46, z + b * (d / 2 - 0.2)], 0.25, true);
  }
  k.solid(w, h, d, x, h / 2, z);
}

export function buildFarm() {
  const rng = mulberry32(8842);
  const k = new Kit('LaunchSite_Farm');
  const base = (x, z) => groundY(x, z);

  // ---- lying tanks along Z: local X points to +Z
  for (const t of S.tanksZ) {
    t.x.forEach((x, i) => {
      const y = base(x, t.z);
      const z0 = t.z - t.len / 2;
      const clear = t.clear ?? 0.45;
      k.at(x, y, t.z, -Math.PI / 2, () =>
        lyingTank(k, rng, { len: t.len, d: t.d, clear, ribs: t.ribs, tint: CREAM[Math.floor(rng() * 4)], ladder: i % 3 === 0 && t.d > 4, fitted: t.d > 3 }));
      if (t.rack) tankTail(k, rng, x, z0, y + clear + t.d * 0.24, t.rack[0], base(x, t.rack[0]) + t.rack[1], t.d > 5 ? 0.18 : 0.13);
      if (t.diamond) {
        // hazard diamond on the flank, as on the photo
        for (const s of [-1, 1]) {
          const m = [['red', 0, 1], ['blue', -1, 0], ['yellow', 1, 0], ['white', 0, -1]];
          for (const [mat, a, b] of m) {
            const g = new THREE.CircleGeometry(0.5, 4).translate(a * 0.51, b * 0.51, 0);
            g.rotateX(-0.35).rotateY((s * Math.PI) / 2).translate(x + s * (t.d / 2 - 0.02 - 0.0), y + clear + t.d * 0.66, t.z + 1);
            g.translate(s * -0.16 * 1, 0, 0);
            k.put(mat, g);
          }
        }
      }
    });
  }
  for (const t of S.tanksX) {
    for (const z of t.z) {
      k.at(t.x, base(t.x, z), z, 0, () => lyingTank(k, rng, { len: t.len, d: t.d, clear: t.clear, tint: CREAM[1], ladder: z === t.z[0] }));
      const y = base(t.x, z) + t.clear + t.d * 0.25;
      const x1 = t.x + t.len / 2;
      k.pipe('pipeWhite', [[x1 - 0.5, y, z], [x1 + 2.2, y, z], [x1 + 2.2, y, t.z[0] - 3]], 0.14, 0.4);
      k.valve([x1 + 1.0, y, z], [1, 0, 0], 0.14, 'can');
    }
  }

  // ---- water farm: two overhead mains cross the tanks and run to the pad
  for (const w of S.waterFarm) {
    k.at(w.x, Math.max(base(w.x, w.z), 0), w.z, (w.yaw * Math.PI) / 180, () => {
      for (let i = 0; i < w.n; i++) {
        const x = (i - (w.n - 1) / 2) * w.pitch;
        k.at(x, 0, 0, -Math.PI / 2, () => lyingTank(k, rng, { len: w.len, d: w.d, clear: 0.9, tint: CREAM[2] }));
      }
    });
  }
  const mains = [
    [[[-103.5, 24], [-73.5, 19.4], [-65.6, 18.1], [-59.6, 31.8]], 0.5],
    [[[-90, 14], [-73.8, 10.7], [-63.6, 13], [-57.4, 29.8]], 0.5],
  ];
  for (const [m, r] of mains) {
    const top = 5.7;
    const pts = [[m[0][0], top, m[0][1]], [m[1][0], top, m[1][1]], [m[2][0], top, m[2][1]], [m[2][0] + 0.5, 1.4, m[2][1] + 1.2], [m[3][0], 1.4, m[3][1]], [m[3][0] + 0.5, -1.5, m[3][1] + 1.2]];
    k.pipe('white', pts, r, 1.0, 22);
    const a = new THREE.Vector3(...pts[0]), b = new THREE.Vector3(...pts[1]);
    const dir = b.clone().sub(a).normalize();
    for (let s = 1.2; s < a.distanceTo(b); s += 3.76) {
      const p = a.clone().addScaledVector(dir, s);
      k.pipe('white', [[p.x, top, p.z], [p.x, top - 1.3, p.z]], 0.24, 0, 14); // down to a tank's crown nozzle
      k.flange([p.x, top - 0.72, p.z], [0, 1, 0], 0.24);
      k.flange([p.x + dir.x * 1.8, top, p.z + dir.z * 1.8], dir.toArray(), r);
    }
    k.valve(b.clone().lerp(new THREE.Vector3(...pts[2]), 0.5).toArray(), new THREE.Vector3(...pts[2]).sub(b).toArray(), r * 0.8, 'can');
    for (const t of [0.15, 0.85]) {
      const p = b.clone().lerp(new THREE.Vector3(...pts[2]), t);
      k.beam('frame', [p.x, 0, p.z], [p.x, top - r, p.z], 0.35, true);
    }
    const c = new THREE.Vector3(...pts[3]), d = new THREE.Vector3(...pts[4]);
    const run = d.clone().sub(c).normalize();
    for (const t of [0.25, 0.6, 0.9]) {
      const p = c.clone().lerp(d, t);
      k.box('concrete', 1.6, 1.7, 0.7, p.x, 0.05, p.z, Math.atan2(run.x, run.z));
      k.flange(c.clone().lerp(d, t - 0.1).toArray(), run.toArray(), r);
    }
  }
  // gas tubes that push the water out
  k.at(-121.2, base(-121, 32), 31.5, 0.17, () => tubeModule(k, 0, 0, 6.6, 13, 1));
  k.at(-110, base(-110, 29), 29.2, 0.17 + Math.PI / 2, () => tubeModule(k, 0, 0, 7.2, 12, 1));
  k.at(-112.6, base(-112, 21), 20.8, 0.17 + Math.PI / 2, () => vaporiser(k, 0, 0, 2.2, 14, 2.4));

  for (const t of S.tanksV) for (const x of t.x) k.at(x, base(x, t.z), t.z, Math.PI, () => uprightTank(k, rng, t.d, t.h));

  // ---- racks, joined by a riser bundle where the photo shows the step
  for (const r of S.racks) rack(k, rng, r.x - r.len / 2, r.x + r.len / 2, r.z, r.h ?? 5);
  for (let i = 0; i < 4; i++) {
    const y = base(-90, -126) + 4.1 + (i % 2) * 1.5;
    k.pipe('pipe', [[-88 + i * 0.7, y, -131.5 + i * 0.5], [-91 - i * 0.7, y, -131.5 + i * 0.5], [-91 - i * 0.7, y, -121.8 + i * 0.5], [-94, y, -121.8 + i * 0.5]], 0.24, 0.8);
  }
  // expansion loops at the east end
  for (const x of [41.5, 46.5]) {
    const y = base(x, -132) + 5.5;
    k.pipe('pipe', [[x - 2, y, -132.8], [x - 1.4, y, -132.8], [x - 1.4, y, -128.4], [x + 1.6, y, -128.4], [x + 1.6, y, -132.8], [x + 3, y, -132.8]], 0.26, 0.7);
    for (const z of [-132.6, -128.6]) k.beam('frame', [x, base(x, z), z], [x, y - 0.3, z], 0.24, true);
  }

  // ---- the process yard between the tall tanks and the white pair
  const y1 = base(-17, -110);
  k.at(0, y1, 0, 0, () => {
    pumpSkid(k, rng, -22.6, -121.5, 5, 2.5, 9.5);
    for (let i = 0; i < 5; i++) vaporiser(k, -22.2 + i * 2.45, -105.5, 1.25, 8.4, 7.4);
    // grey vessels
    k.at(-19.5, 0, -95.8, 0, () => vessel(k, 12.5, 3.4, 1.6));
    for (const x of [-2.1, 1.9, 5.8]) k.at(x, 0, -101.6, -Math.PI / 2, () => vessel(k, 11.5, 3.6, 1.3));
    k.pipe('pipe', [[-13.2, 2.2, -95.8], [-7, 2.2, -95.8], [-7, 2.2, -92.6], [7.5, 2.2, -92.6]], 0.2, 0.6);
    for (const x of [-2.1, 1.9, 5.8]) {
      k.pipe('pipe', [[x, 1.6, -95.8], [x, 1.6, -94.4], [x, 2.2, -92.6]], 0.16, 0.4);
      k.valve([x, 1.6, -95.0], [0, 0, 1], 0.16, 'can');
    }
    for (const x of [-6.5, -2, 3, 7]) k.beam('frame', [x, 0, -92.6], [x, 1.95, -92.6], 0.2, true);
  });
  for (const z of [-109.5, -104]) k.at(16.5, base(16.5, z), z, 0, () => uprightTank(k, rng, 2.7, 12.5));

  // ---- the yard east of the white pair: same plant, twice as long
  k.at(0, base(60, -105), 0, 0, () => {
    pumpSkid(k, rng, 54.8, -122.5, 5, 2.7, 9.5);
    for (let i = 0; i < 5; i++) vaporiser(k, 54.9 + i * 2.7, -106.5, 1.35, 8.0, 7.4);
    for (let i = 0; i < 3; i++) vaporiser(k, 55.0 + i * 2.7, -95.2, 1.3, 7.0, 6.2);
    for (let i = 0; i < 3; i++) {
      const x = 62.4 + i * 1.45;
      k.pipe('pipeWhite', [[x - 4.6 - i * 0.4, 1.6, -101.2 + i * 1.3], [x - 1.4, 1.6, -101.2 + i * 1.3], [x, 1.6, -98.4 + i * 1.0], [x, 1.6, -82.6], [x, -1, -82.2]], 0.36, 1.1, 16);
      for (const z of [-94, -88.5]) {
        k.flange([x, 1.6, z], [0, 0, 1], 0.36);
        k.box('concrete', 1.0, 2.4, 0.6, x, 0.05, z + 1.4);
      }
    }
    k.box('sheetTan', 7.4, 2.6, 2.4, 53.2, 1.5, -87.6); // storage box
  });

  // ---- gas tube modules behind the berm
  k.at(0, base(24, -73), 0, 0, () => {
    for (const [x0, x1, n, l] of [[11.7, 14.7, 3, 11.4], [15.0, 17.5, 2, 11.4], [18.4, 21.2, 3, 11.4], [21.6, 24.0, 3, 11.2], [24.4, 26.9, 2, 9.2], [30.3, 33.8, 3, 11.8], [36.0, 38.8, 3, 11.0]]) {
      tubeModule(k, (x0 + x1) / 2, -67.6 - l / 2, x1 - x0 - 0.2, l, n);
    }
    k.pipe('frame', [[11, 0.35, -66.6], [39.5, 0.35, -66.6]], 0.06, 0, 8);
    for (const [x, w] of [[13.2, 3], [20, 4.6], [31.2, 3], [36.2, 4]]) k.box('dark', w, 1.7, 1.7, x, 0.95, -65.6);
  });

  for (const x of [-46.4, -35]) k.at(0, base(x, -126), 0, 0, () => hopper(k, x, -126.2, 11, 5, 6));

  // ---- low containment walls round the tank groups
  const wall = (x0, z0, x1, z1, h) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const y = base((x0 + x1) / 2, (z0 + z1) / 2);
    const yaw = -Math.atan2(z1 - z0, x1 - x0);
    k.at((x0 + x1) / 2, y, (z0 + z1) / 2, yaw, () => {
      k.box('concrete', len, h + 1, 0.3, 0, h / 2 - 0.5, 0);
      k.box('concrete', len + 0.1, 0.12, 0.42, 0, h + 0.04, 0);
      k.solid(len, h, 0.4, 0, h / 2, 0);
    });
  };
  wall(-48.2, -121.5, -48.2, -66.5, 2.1);
  wall(-26.6, -121.5, -26.6, -90, 2.1);
  wall(47.6, -124, 47.6, -99, 2.1);
  wall(-85.6, -118, -85.6, -64.5, 1.2);
  return k.done();
}

/** Plain grey pressure vessel along X on steel legs. */
function vessel(k, len, d, clear) {
  const r = d / 2, cy = r + clear, h = len / 2, e = r * 0.5;
  const pts = [];
  for (let i = 0; i <= 7; i++) {
    const a = (i / 7) * (Math.PI / 2);
    pts.push(new THREE.Vector2(Math.max(0.001, Math.sin(a) * r), -h + e * (1 - Math.cos(a))));
  }
  for (let i = 7; i >= 0; i--) pts.push(new THREE.Vector2(pts[i].x, -pts[i].y));
  k.put('vessel', new THREE.LatheGeometry(pts, 36).rotateZ(-Math.PI / 2).translate(0, cy, 0));
  for (const x of [-h + e, -h * 0.35, h * 0.3, h - e]) k.put('vessel', new THREE.CylinderGeometry(r + 0.05, r + 0.05, 0.12, 36).rotateZ(Math.PI / 2).translate(x, cy, 0));
  for (const s of [-0.6, 0.6]) {
    for (const z of [-0.7, 0.7]) k.beam('frame', [s * h, 0, z * r], [s * h, cy - r * 0.6, z * r], 0.28, true);
    k.beam('frame', [s * h, clear * 0.7, -r * 0.7], [s * h, clear * 0.7, r * 0.7], 0.2);
    k.bar('frame', [s * h, 0.2, -r * 0.7], [s * h, clear * 0.7, r * 0.7], 0.04, 6);
  }
  for (const x of [-h * 0.5, 0, h * 0.5]) {
    k.bar('vessel', [x, cy + r - 0.1, 0], [x, cy + r + 0.4, 0], 0.14, 12);
    k.flange([x, cy + r + 0.42, 0], [0, 1, 0], 0.14);
  }
  k.box('grating', len * 0.7, 0.05, 0.9, 0, cy + r + 0.08, -r * 0.55);
  k.rail('frame', [[-len * 0.35, cy + r + 0.1, -r * 0.55 - 0.45], [len * 0.35, cy + r + 0.1, -r * 0.55 - 0.45]]);
  k.solid(len, d, d, 0, cy, 0);
}
