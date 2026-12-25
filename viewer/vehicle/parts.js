/* Fins, flaps, chines and other fittings.  Local frames in metres. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const flat = (g) => {
  const n = g.index ? g.toNonIndexed() : g;
  n.computeVertexNormals();
  return n;
};

export function merge(geos, mat, name) {
  const m = new THREE.Mesh(mergeGeometries(geos.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (!['position', 'normal'].includes(k)) n.deleteAttribute(k);
    return n;
  })), mat);
  m.name = name;
  m.castShadow = m.receiveShadow = true;
  return m;
}

/* Box between two points in the XZ plane, standing `h` tall on Y. */
function bar(a, b, w, h) {
  const d = new THREE.Vector2().subVectors(b, a);
  const g = new THREE.BoxGeometry(d.length(), h, w);
  g.rotateY(-Math.atan2(d.y, d.x));
  g.translate((a.x + b.x) / 2, 0, (a.y + b.y) / 2);
  return g;
}

/* Where an infinite line crosses a convex outline. */
function clip(outline, p, dir) {
  const hits = [];
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i];
    const e = new THREE.Vector2().subVectors(outline[(i + 1) % outline.length], a);
    const den = dir.x * e.y - dir.y * e.x;
    if (Math.abs(den) < 1e-9) continue;
    const s = ((a.x - p.x) * dir.y - (a.y - p.y) * dir.x) / den;
    if (s < 0 || s > 1) continue;
    hits.push(new THREE.Vector2(a.x + e.x * s, a.y + e.y * s));
  }
  return hits.length >= 2 ? hits.slice(0, 2) : null;
}

/** Grid fin, deployed: +X outward from the hull, lattice open along Y so the
 *  airflow runs through it. */
export function gridFin(mat) {
  const outline = [[0.55, -1.05], [1.05, -1.95], [3.55, -1.95], [3.95, -1.5], [3.95, 1.5], [3.55, 1.95], [1.05, 1.95], [0.55, 1.05]]
    .map(([x, z]) => new THREE.Vector2(x, z));
  const geos = [];
  const depth = 0.5;
  outline.forEach((a, i) => geos.push(bar(a, outline[(i + 1) % outline.length], 0.085, depth + 0.04)));
  const cell = 0.44;
  for (const s of [1, -1]) {
    const dir = new THREE.Vector2(Math.SQRT1_2, s * Math.SQRT1_2);
    for (let k = -9; k <= 9; k++) {
      const p = new THREE.Vector2(2.25 - dir.y * k * cell, dir.x * k * cell);
      const seg = clip(outline, p, dir);
      if (seg && seg[0].distanceTo(seg[1]) > 0.15) geos.push(bar(seg[0], seg[1], 0.032, depth));
    }
  }
  // spine and hinge shaft
  const spine = new THREE.CylinderGeometry(0.2, 0.3, 1.5, 20);
  spine.rotateZ(-Math.PI / 2);
  spine.translate(0.35, 0, 0);
  geos.push(spine);
  for (const z of [-0.5, 0.5]) geos.push(bar(new THREE.Vector2(0.1, z * 0.5), new THREE.Vector2(0.95, z * 2.2), 0.12, 0.42));
  const collar = new THREE.CylinderGeometry(0.62, 0.7, 0.24, 28);
  collar.rotateZ(-Math.PI / 2);
  collar.translate(0.1, 0, 0);
  geos.push(collar);
  return merge(geos, mat, 'GridFin');
}

/** Long cover lying on the hull: +X outward, Y along the vehicle, base at y=0. */
export function chine(mat, name, len, width, proud, nose) {
  const w = width / 2;
  const s = new THREE.Shape();
  s.moveTo(-0.12, -w);
  s.lineTo(proud * 0.45, -w * 0.93);
  s.quadraticCurveTo(proud, -w * 0.82, proud, -w * 0.5);
  s.lineTo(proud, w * 0.5);
  s.quadraticCurveTo(proud, w * 0.82, proud * 0.45, w * 0.93);
  s.lineTo(-0.12, w);
  s.closePath();
  const steps = 40;
  const g = new THREE.ExtrudeGeometry(s, { depth: len, steps, bevelEnabled: false, curveSegments: 8 });
  g.rotateX(-Math.PI / 2); // extrusion now runs up Y
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const t = Math.min(1, (len - y) / nose); // leading end fairs into the hull
    const k = Math.sqrt(Math.max(0, 1 - (1 - t) ** 2));
    p.setX(i, -0.12 + (p.getX(i) + 0.12) * (0.25 + 0.75 * k));
    p.setZ(i, p.getZ(i) * (0.45 + 0.55 * k));
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat);
  m.name = name;
  m.castShadow = m.receiveShadow = true;
  return m;
}

/* Split a mesh's triangles into two materials by a test on their centres. */
function split(geo, test, mats) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const src = {};
  const names = ['position', 'normal'];
  for (const k of names) src[k] = g.attributes[k].array;
  const order = [[], []];
  for (let i = 0; i < src.position.length; i += 9) {
    const p = src.position;
    const n = src.normal;
    const c = [0, 1, 2].map((a) => (p[i + a] + p[i + 3 + a] + p[i + 6 + a]) / 3);
    const nn = [0, 1, 2].map((a) => n[i + a] + n[i + 3 + a] + n[i + 6 + a]);
    order[test(c, nn) ? 0 : 1].push(i);
  }
  const out = new THREE.BufferGeometry();
  for (const k of names) {
    const a = new Float32Array(src[k].length);
    let o = 0;
    for (const i of [...order[0], ...order[1]]) for (let j = 0; j < 9; j++) a[o++] = src[k][i + j];
    out.setAttribute(k, new THREE.BufferAttribute(a, 3));
  }
  out.addGroup(0, order[0].length * 3, 0);
  out.addGroup(order[0].length * 3, order[1].length * 3, 1);
  const m = new THREE.Mesh(out, mats);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** Flap: +X outward from the hinge, Y along the vehicle, `wind` = Z sign of the
 *  windward (tiled) face.  Returns the panel plus what the tile layer needs. */
export function flap({ chord, len, tipLow, tipHigh, root, tip }, wind, blackMat, steelMat) {
  const c = chord / 2;
  const s = new THREE.Shape();
  const rc = 0.45;
  s.moveTo(0, -c);
  s.lineTo(len - rc, -c + (tipLow * (len - rc)) / len);
  s.quadraticCurveTo(len, -c + tipLow, len, -c + tipLow + rc);
  s.lineTo(len, c - tipHigh - rc);
  s.quadraticCurveTo(len, c - tipHigh, len - rc, c - tipHigh + (tipHigh * rc) / len);
  s.lineTo(0, c);
  s.closePath();
  const bevel = 0.1;
  const g = new THREE.ExtrudeGeometry(s, {
    depth: 1 - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: 0.09, bevelOffset: -0.09, bevelSegments: 4, curveSegments: 10,
  });
  g.translate(0, 0, bevel - 0.5);
  const thick = (x) => root + (tip - root) * Math.min(1, Math.max(0, x / len));
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * thick(p.getX(i)));
  const panel = split(flat(g), (_, n) => n[2] * wind > -0.3, [blackMat, steelMat]);
  const pts = s.getPoints(10);
  const inside = (x, y) => {
    // keep a tile's width clear of every edge
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const e = new THREE.Vector2().subVectors(pts[i + 1], a);
      const L = e.length();
      if (L < 1e-6) continue;
      if ((e.x * (y - a.y) - e.y * (x - a.x)) / L < 0.2) return false;
    }
    return x > 0.62;
  };
  return { panel, inside, box: [0.4, -c, len, c], zAt: (x) => thick(x) / 2 };
}

/** Rounded cover over a flap hinge, black on its windward half. */
export function hingeCover(chord, wind, blackMat, steelMat) {
  const r = 0.58;
  const g = new THREE.CapsuleGeometry(r, chord - r * 0.6, 12, 32);
  g.scale(0.92, 1, 1);
  return split(g, (c) => c[2] * wind > -0.05, [blackMat, steelMat]);
}
