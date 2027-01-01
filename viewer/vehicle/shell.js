/* Hull skins that do not go straight round: a heat shield whose edge wanders,
 * and bodies turned from any profile. */
import * as THREE from 'three';
import { SKIN_H } from './skin.js';
import { mark } from './hull.js';

/** Body turned from r(y), with the steel's weld rings kept at their real size. */
export function turned(mat, y0, y1, rAt, { steps = 90, seg = 128, ease = 1.6, repeat = 1 } = {}) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const y = y0 + (y1 - y0) * (1 - (1 - i / steps) ** ease); // finer steps towards the tip
    pts.push(new THREE.Vector2(Math.max(rAt(y), 0.012), y));
  }
  const g = new THREE.LatheGeometry(pts, seg);
  let len = y0;
  const run = pts.map((p, i) => (i ? (len += p.distanceTo(pts[i - 1])) : len));
  const { uv } = g.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * repeat, run[i % (steps + 1)] / SKIN_H);
  return mark(new THREE.Mesh(g, mat));
}

/** Patch lying `out` metres off a turned body, from -half(y) to +half(y) about
 *  the belly line. */
export function patch(name, mat, y0, y1, rAt, half, out, rows = 160, cols = 96) {
  const pos = [];
  const uv = []; // metres along and up
  const idx = [];
  for (let j = 0; j <= rows; j++) {
    const y = y0 + ((y1 - y0) * j) / rows;
    const r = Math.max(rAt(y), 0.01) + out;
    const h = half(y);
    for (let i = 0; i <= cols; i++) {
      const a = -h + (2 * h * i) / cols;
      pos.push(r * Math.sin(a), y, r * Math.cos(a));
      uv.push(r * a, y);
      if (i < cols && j < rows) {
        const k = j * (cols + 1) + i;
        idx.push(k, k + 1, k + cols + 2, k, k + cols + 2, k + cols + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.name = name;
  m.receiveShadow = true;
  return m;
}

/** Straight lines between [y, value] points. */
export const steps = (points) => (y) => {
  let i = 0;
  while (i < points.length - 2 && y > points[i + 1][0]) i++;
  const [[a, u], [b, v]] = [points[i], points[i + 1]];
  return u + (v - u) * Math.min(Math.max((y - a) / (b - a), 0), 1);
};
