/* Fittings on the production site: glass fronts, doors, pilasters, rooftop
 * units, the steel frames outside the bay doors, and windows on the village
 * houses.  Building outlines and heights are measured (buildings.js); the
 * frames and roof units follow the 2025 photo in kind, spacing is typical.
 */
import * as THREE from 'three';
import { groundY } from './terrain.js';
import { mulberry32 } from './materials.js';
import { Kit } from './kit.js';
import S from './assets/site/structures.json';
import HOUSES from './assets/site/houses.json';

function inPoly(poly, x, z) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[j];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) hit = !hit;
  }
  return hit;
}

function edgeGap(poly, x, z) {
  let best = 1e9;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[j];
    const l2 = (bx - ax) ** 2 + (bz - az) ** 2;
    const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l2));
    best = Math.min(best, Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t));
  }
  return best;
}

function dressWall(k, rng, L, y0, h, kind) {
  // local frame: X along the wall from 0 to L, +Z outside, y absolute
  k.box('frame', L + 0.5, 0.5, 0.35, L / 2, h + 0.15, 0.05); // parapet cap
  k.box('concrete', L, 1.6, 0.35, L / 2, y0 + 0.1, 0.08);
  const n = Math.max(1, Math.round(L / 9));
  const p = L / n;
  if (kind === 'dark') {
    // curtain wall: glass bays between mullions, solid band at each floor
    k.box('glass', L - 0.4, h - y0 - 2.2, 0.08, L / 2, (h + y0) / 2 + 0.4, 0.12);
    const m = Math.max(1, Math.round(L / 3));
    for (let i = 0; i <= m; i++) k.box('dark', i % 3 ? 0.09 : 0.2, h - y0 - 1.2, 0.26, (L * i) / m, (h + y0) / 2 + 0.3, 0.2);
    for (let y = y0 + 1.6; y < h; y += 2.1) k.box('dark', L, 0.08, 0.22, L / 2, y, 0.2);
    for (let y = y0 + 5.2; y < h; y += 6.3) k.box('dark', L, 0.8, 0.2, L / 2, y, 0.16);
    return;
  }
  for (let i = 0; i <= n; i++) k.box('frame', 0.3, h - y0, 0.18, p * i, (h + y0) / 2, 0.08);
  for (let i = 0; i < n; i++) {
    const x = p * (i + 0.5);
    if (p < 5) continue;
    if (i % 4 === 1 && h > 10) {
      const w = 5.4, dh = 6.2;
      k.box('frame', w + 0.5, dh + 0.3, 0.2, x, y0 + 0.5 + dh / 2, 0.08);
      k.box('dark', w, dh, 0.22, x, y0 + 0.5 + dh / 2, 0.1);
      for (let j = 0; j < 20; j++) k.box('sheetGrey', w, 0.27, 0.06, x, y0 + 0.7 + j * 0.31, 0.22);
      for (const s of [-1, 1]) k.bar('yellow', [x + s * (w / 2 + 0.5), y0 + 0.2, 1], [x + s * (w / 2 + 0.5), y0 + 1.7, 1], 0.1, 10);
    } else if (i % 4 === 3) {
      k.box('frame', 1.2, 2.4, 0.18, x, y0 + 1.7, 0.1);
      k.box('sheetWhite', 1.0, 2.2, 0.2, x, y0 + 1.65, 0.12);
      k.box('glass', 0.35, 0.5, 0.02, x, y0 + 2.2, 0.23);
      k.box('dark', 0.4, 0.18, 0.3, x, y0 + 3.2, 0.2);
      k.box('lamp', 0.32, 0.03, 0.2, x, y0 + 3.1, 0.25);
    }
    // clerestory strip
    k.box('dark', p * 0.8, 1.5, 0.1, x, h - 2.4, 0.06);
    k.box('glass', p * 0.8 - 0.2, 1.3, 0.12, x, h - 2.4, 0.07);
    for (let q = 1; q < 4; q++) k.box('frame', 0.06, 1.3, 0.16, x - p * 0.4 + (p * 0.8 * q) / 4, h - 2.4, 0.07);
    if (rng() < 0.5) k.pipe('frame', [[x + p * 0.42, h - 0.2, 0.25], [x + p * 0.42, y0 + 1.2, 0.25], [x + p * 0.42, y0 + 0.9, 0.6]], 0.08, 0.2, 8);
  }
}

/* The bays carry an open steel frame outside each tall door, for the door leaves
 * and stairs; the photo shows it clearly, and so does its shadow. */
function doorFrame(k, w, h, y0, z) {
  const depth = 5;
  const lift = 8.2;
  const n = Math.round((h - y0 - 2) / lift);
  const step = (h - y0) / n;
  const xs = [-w * 0.48, -w * 0.33, w * 0.33, w * 0.48];
  for (const x of xs) {
    k.beam('frame', [x, y0, z + depth], [x, h, z + depth], 0.6, true);
    for (let i = 0; i < n; i++) {
      const y = y0 + i * step;
      k.beam('frame', [x, y + step, z], [x, y + step, z + depth], 0.4);
      k.bar('frame', [x, y, z + (i % 2 ? depth : 0)], [x, y + step, z + (i % 2 ? 0 : depth)], 0.13, 6);
    }
  }
  for (let i = 1; i <= n; i++) {
    const y = y0 + i * step;
    for (const [a, b] of [[xs[0], xs[1]], [xs[2], xs[3]]]) {
      k.beam('frame', [a, y, z + depth], [b, y, z + depth], 0.4);
      k.bar('frame', [a, y - step, z + depth], [b, y, z + depth], 0.12, 6);
      k.bar('frame', [b, y - step, z + depth], [a, y, z + depth], 0.12, 6);
      k.box('grating', b - a, 0.06, depth, (a + b) / 2, y + 0.24, z + depth / 2);
      k.rail('yellow', [[a, y + 0.27, z + depth], [b, y + 0.27, z + depth]]);
    }
  }
  for (const y of [h - 0.6, h - 5]) k.beam('frame', [xs[1], y, z + depth], [xs[2], y, z + depth], 0.9);
  for (let i = 0; i < 10; i++) {
    const a = xs[1] + ((xs[2] - xs[1]) * i) / 10, b = xs[1] + ((xs[2] - xs[1]) * (i + 1)) / 10;
    k.bar('frame', [a, i % 2 ? h - 0.6 : h - 5, z + depth], [b, i % 2 ? h - 5 : h - 0.6, z + depth], 0.14, 6);
  }
}

function roofUnit(k, rng) {
  k.box('frame', 3.0, 0.4, 2.3, 0, 0.2, 0);
  k.box('sheetWhite', 2.7, 1.5, 2.0, 0, 1.1, 0);
  for (const x of [-0.6, 0.6]) {
    k.put('dark', new THREE.CylinderGeometry(0.48, 0.48, 0.14, 18).translate(x, 1.9, 0));
    k.box('frame', 1.0, 0.03, 0.05, x, 1.99, 0, rng() * 3);
  }
  for (let i = 0; i < 5; i++) k.box('dark', 0.02, 0.1, 1.7, 1.36, 0.7 + i * 0.22, 0);
  k.pipe('pipe', [[-1.35, 1.0, 0.4], [-1.9, 1.0, 0.4], [-1.9, 0.0, 0.4]], 0.14, 0.2, 8);
}

export function buildFactoryDetail() {
  const rng = mulberry32(6120);
  const k = new Kit('ProductionSite_Detail');
  for (const c of S.campus) {
    const pts = c.poly.slice();
    let area = 0;
    pts.forEach(([x, z], i) => {
      const [u, v] = pts[(i + 1) % pts.length];
      area += x * v - u * z;
    });
    if (area > 0) pts.reverse(); // so the outside is local +Z below
    const y0 = Math.min(...pts.map(([x, z]) => groundY(x, z)));
    pts.forEach(([ax, az], i) => {
      const [bx, bz] = pts[(i + 1) % pts.length];
      const L = Math.hypot(bx - ax, bz - az);
      k.at(ax, 0, az, Math.atan2(-(bz - az), bx - ax), () => dressWall(k, rng, L, y0, c.h, c.wall));
    });
    if (c.h < 15) continue;
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
    for (let x = Math.min(...xs); x < Math.max(...xs); x += 34) {
      for (let z = Math.min(...zs); z < Math.max(...zs); z += 34) {
        const u = x + rng() * 14, v = z + rng() * 14;
        if (inPoly(pts, u, v) && edgeGap(pts, u, v) > 6) k.at(u, c.h, v, 0.5, () => roofUnit(k, rng));
      }
    }
  }
  for (const s of S.bays) {
    const y0 = groundY(s.x, s.z);
    k.at(s.x, 0, s.z, (s.yaw * Math.PI) / 180, () => {
      doorFrame(k, s.w, s.h, y0, s.d / 2 + 0.3);
      k.at(0, 0, 0, Math.PI, () => doorFrame(k, s.w, s.h, y0, s.d / 2 + 0.3));
      for (const [w, d, x, z] of [[s.w + 0.6, 0.4, 0, s.d / 2], [s.w + 0.6, 0.4, 0, -s.d / 2], [0.4, s.d + 0.6, s.w / 2, 0], [0.4, s.d + 0.6, -s.w / 2, 0]]) {
        k.box('frame', w, 0.6, d, x, s.h + 0.2, z);
        k.box('concrete', w + 0.2, 1.8, d + 0.2, x, y0 + 0.3, z);
      }
      for (const a of [-1, 1]) for (const b of [-1, 1]) k.box('frame', 0.7, s.h - y0, 0.7, (a * s.w) / 2, (s.h + y0) / 2, (b * s.d) / 2);
      // tall side walls: pilasters every 9 m
      const n = Math.round(s.d / 9);
      for (let i = 1; i < n; i++) for (const a of [-1, 1]) if (a < 0 || s.name === 'High Bay') k.box('frame', 0.3, s.h - y0, 0.35, a * (s.w / 2 + 0.05), (s.h + y0) / 2, -s.d / 2 + (s.d * i) / n);
      for (const [x, z] of [[-s.w * 0.32, 0], [s.w * 0.34, s.d * 0.2], [s.w * 0.34, -s.d * 0.25]]) k.at(x, s.h, z, 0, () => roofUnit(k, rng));
    });
  }
  // village: windows, doors and trims, so the walls are not blank
  for (const [x, z, w, d, yaw, h] of HOUSES) {
    const y = groundY(x, z);
    const wall = Math.max(2.6, h - 1.2);
    k.at(x, y, z, (yaw * Math.PI) / 180, () => {
      const W = w * 0.92, D = d * 0.92;
      const floors = Math.max(1, Math.round(wall / 3));
      [[W, D / 2, 0], [W, D / 2, Math.PI], [D, W / 2, Math.PI / 2], [D, W / 2, -Math.PI / 2]].forEach(([L, o, a], side) => {
        k.at(0, 0, 0, a, () => {
          k.box('concrete', L + 0.1, 0.5, 0.12, 0, 0.1, o);
          const n = Math.max(1, Math.floor(L / 3.2));
          for (let i = 0; i < n; i++) {
            const px = -L / 2 + (L * (i + 0.5)) / n;
            for (let f = 0; f < floors; f++) {
              const py = f * (wall / floors);
              if (side === 0 && f === 0 && i === Math.floor(n / 2)) {
                k.box('white', 1.15, 2.2, 0.08, px, 1.15, o);
                k.box('blue', 0.92, 2.05, 0.1, px, 1.1, o);
                k.box('concrete', 1.6, 0.2, 1.2, px, 0.05, o + 0.6);
                continue;
              }
              k.box('white', 1.3, 1.3, 0.07, px, py + 1.55, o);
              k.box('glass', 1.1, 1.1, 0.1, px, py + 1.55, o);
              k.box('white', 0.05, 1.1, 0.12, px, py + 1.55, o);
              k.box('white', 1.1, 0.05, 0.12, px, py + 1.55, o);
            }
          }
        });
      });
    });
  }
  delete k.group.userData.solids;
  return k.done();
}
