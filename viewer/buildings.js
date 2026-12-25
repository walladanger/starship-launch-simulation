/* Launch-site and factory structures at their surveyed positions.
 * All coordinates live in assets/site/structures.json and houses.json; this
 * file only turns them into meshes.  Heights are metres above pad concrete.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundTexture, groundUV, groundY } from './terrain.js';
import S from './assets/site/structures.json';
import HOUSES from './assets/site/houses.json';

const Y = new THREE.Vector3(0, 1, 0);

/* Collects pieces per material so each material ends up as one mesh. */
class Batch {
  constructor(name) {
    this.group = new THREE.Group();
    this.group.name = name;
    this.parts = new Map();
    this.group.userData.solids = []; // walk-mode collision boxes, one per piece
  }
  add(geo, mat, solid = true) {
    if (solid) {
      geo.computeBoundingBox();
      this.group.userData.solids.push(geo.boundingBox);
    }
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(g);
  }
  box(w, h, d, x, y, z, mat, yaw = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    // texture in metres, so one panel is the same size on every building
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const side = Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i);
      uv.setXY(i, side / 12, (Math.abs(n.getY(i)) > 0.5 ? p.getZ(i) : p.getY(i) + h / 2) / 12);
    }
    g.rotateY(yaw);
    g.translate(x, y, z);
    const straight = Math.abs(Math.sin(2 * yaw)) < 0.05 || Math.max(w, d) < 3;
    this.add(g, mat, straight);
    if (!straight) {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      const at = (u, v) => [x + u * c + v * s, z - u * s + v * c];
      this.outline([at(-w / 2, -d / 2), at(w / 2, -d / 2), at(w / 2, d / 2), at(-w / 2, d / 2)], y - h / 2, y + h / 2);
    }
  }
  /* angled walls collide as a chain of small boxes: one big box would block the yard */
  outline(pts, y0, y1) {
    pts.forEach(([x0, z0], i) => {
      const [x1, z1] = pts[(i + 1) % pts.length];
      const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 4);
      for (let k = 0; k < n; k++) {
        const p = (t) => new THREE.Vector3(x0 + (x1 - x0) * t, 0, z0 + (z1 - z0) * t);
        const b = new THREE.Box3().setFromPoints([p(k / n), p((k + 1) / n)]);
        b.min.y = y0;
        b.max.y = y1;
        b.expandByVector(new THREE.Vector3(0.15, 0, 0.15));
        this.group.userData.solids.push(b);
      }
    });
  }
  /* cylinder between two points, optionally with domed ends */
  tube(a, b, r, mat, seg = 20, dome = false) {
    const A = new THREE.Vector3(...a);
    const B = new THREE.Vector3(...b);
    const dir = B.clone().sub(A);
    const len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(Y, dir.divideScalar(len));
    const mid = A.clone().add(B).multiplyScalar(0.5);
    const m = new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1));
    if (!dome) {
      this.add(new THREE.CylinderGeometry(r, r, len, seg).applyMatrix4(m), mat);
      return;
    }
    const k = r * 0.5; // 2:1 elliptical heads, as on real pressure tanks
    this.add(new THREE.CylinderGeometry(r, r, len - 2 * k, seg, 1, true).applyMatrix4(m), mat);
    for (const s of [1, -1]) {
      const cap = new THREE.SphereGeometry(r, seg, 6, 0, Math.PI * 2, 0, Math.PI / 2);
      cap.scale(1, 0.5, 1);
      if (s < 0) cap.rotateX(Math.PI);
      cap.translate(0, s * (len / 2 - k), 0);
      this.add(cap.applyMatrix4(m), mat);
    }
  }
  done() {
    for (const [mat, geos] of this.parts) {
      const m = new THREE.Mesh(mergeGeometries(geos), mat);
      m.name = `${this.group.name}_${this.group.children.length}`;
      m.castShadow = m.receiveShadow = true;
      this.group.add(m);
    }
    return this.group;
  }
}

function facade(base, seam, band) {
  const c = document.createElement('canvas');
  c.width = c.height = 256; // 12 m x 12 m
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = seam;
  for (let x = 0; x < 256; x += 21.33) g.fillRect(x, 0, 1.6, 256);
  for (let y = 0; y < 256; y += 128) g.fillRect(0, y, 256, 2.5);
  if (band) {
    g.fillStyle = band;
    g.fillRect(0, 40, 256, 34);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function makeMaterials(M) {
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.1, ...o });
  return {
    white: std({ map: facade('#dcdcd8', 'rgba(90,90,90,.35)') }),
    grey: std({ map: facade('#a3a6a6', 'rgba(50,50,50,.4)') }),
    dark: std({ map: facade('#26292d', 'rgba(150,160,170,.35)'), roughness: 0.3, metalness: 0.4 }),
    house: std({ map: facade('#cdc6ba', 'rgba(80,70,60,.18)', '#3f474c') }),
    shingle: std({ color: 0x4b4e52, roughness: 0.95 }),
    tank: std({ color: 0xe4e1da, roughness: 0.45 }),
    pipe: std({ color: 0xb4b8ba, roughness: 0.4, metalness: 0.7 }),
    steel: std({ color: 0x55595d, roughness: 0.6, metalness: 0.5 }),
    concrete: M.concrete,
    earth: std({ color: 0xa0937f, roughness: 1, metalness: 0 }),
    hopper: std({ color: 0xaab0b3, roughness: 0.38, metalness: 0.85 }),
  };
}

/* Tanks, water farm, piping, walls and huts around the two launch pads. */
export function buildLaunchSite(M0) {
  const M = makeMaterials(M0);
  const b = new Batch('LaunchSite');

  const lying = (x0, z0, x1, z1, d) => {
    const y = Math.max(groundY((x0 + x1) / 2, (z0 + z1) / 2), 0) + d / 2 + 1.1;
    b.tube([x0, y, z0], [x1, y, z1], d / 2, M.tank, 28, true);
    const len = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(2, Math.round(len / 9));
    const yaw = Math.atan2(x1 - x0, z1 - z0);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      b.box(d * 0.8, 1.9, 0.7, x0 + (x1 - x0) * t, y - d / 2, z0 + (z1 - z0) * t, M.concrete, yaw);
    }
  };
  for (const t of S.tanksZ) for (const x of t.x) lying(x, t.z - t.len / 2, x, t.z + t.len / 2, t.d);
  for (const t of S.tanksX) for (const z of t.z) lying(t.x - t.len / 2, z, t.x + t.len / 2, z, t.d);
  for (const w of S.waterFarm) {
    const a = (w.yaw * Math.PI) / 180;
    const ux = Math.cos(a), uz = -Math.sin(a), vx = Math.sin(a), vz = Math.cos(a);
    for (let i = 0; i < w.n; i++) {
      const o = (i - (w.n - 1) / 2) * w.pitch;
      const cx = w.x + ux * o, cz = w.z + uz * o;
      lying(cx - (vx * w.len) / 2, cz - (vz * w.len) / 2, cx + (vx * w.len) / 2, cz + (vz * w.len) / 2, w.d);
    }
  }
  for (const t of S.tanksV) {
    for (const x of t.x) {
      const y = groundY(x, t.z);
      b.tube([x, y + 1, t.z], [x, y + t.h, t.z], t.d / 2, M.tank, 24, true);
      b.box(t.d, 1.4, t.d, x, y + 0.7, t.z, M.concrete);
    }
  }
  for (const s of S.boxes) {
    const y = groundY(s.x, s.z);
    b.box(s.w, s.h + 0.5, s.d, s.x, y + s.h / 2 - 0.25, s.z, M[s.mat], ((s.yaw || 0) * Math.PI) / 180);
  }
  for (const r of S.racks) {
    const y = groundY(r.x, r.z);
    for (let i = 0; i <= r.len / 6; i++) {
      const x = r.x - r.len / 2 + i * 6;
      for (const s of [-1.6, 1.6]) b.box(0.3, 5, 0.3, x, y + 2.5, r.z + s, M.steel);
      b.box(0.3, 0.3, 3.5, x, y + 3.2, r.z, M.steel);
      b.box(0.3, 0.3, 3.5, x, y + 5, r.z, M.steel);
    }
    for (const [dz, dy, rad] of [[-1.1, 3.6, 0.28], [-0.3, 3.55, 0.2], [0.5, 3.6, 0.28], [1.2, 3.5, 0.14], [-0.8, 5.45, 0.32], [0.4, 5.4, 0.24]]) {
      b.tube([r.x - r.len / 2, y + dy, r.z + dz], [r.x + r.len / 2, y + dy, r.z + dz], rad, M.pipe, 10);
    }
  }
  // tank farm feed line running down to the launch mount
  for (const dx of [-0.9, 0, 0.9]) b.tube([12 + dx, 1.2, -62], [12 + dx, 1.2, -16], 0.32, M.pipe, 10);

  // sloped-side earth berm shielding the tanks from the pad
  {
    const { x, z, w, d, h } = S.berm;
    const sh = new THREE.Shape([[-d / 2, -0.5], [d / 2, -0.5], [d / 5, h], [-d / 5, h]].map((p) => new THREE.Vector2(...p)));
    const g = new THREE.ExtrudeGeometry(sh, { depth: w, bevelEnabled: false });
    g.rotateY(Math.PI / 2);
    g.translate(x - w / 2, 0, z);
    b.add(g, M.earth);
  }
  for (const w of S.walls) {
    for (let i = 1; i < w.pts.length; i++) {
      const [x0, z0] = w.pts[i - 1];
      const [x1, z1] = w.pts[i];
      const len = Math.hypot(x1 - x0, z1 - z0);
      const n = Math.ceil(len / 12); // short panels, so the wall follows the ground
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
        b.box(len / n + 0.05, w.h + 2, 0.45, x, groundY(x, z) + w.h / 2 - 1, z, M.concrete, -Math.atan2(z1 - z0, x1 - x0));
      }
    }
  }

  // Starhopper on its lot across the highway
  {
    const { x, z } = S.starhopper;
    const y = groundY(x, z);
    b.tube([x, y + 3, z], [x, y + 16, z], 4.5, M.hopper, 40);
    const cap = new THREE.SphereGeometry(4.5, 40, 10, 0, Math.PI * 2, 0, Math.PI / 2);
    cap.scale(1, 0.55, 1);
    cap.translate(x, y + 16, z);
    b.add(cap, M.hopper);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      const c = Math.cos(a), s = Math.sin(a);
      b.tube([x + c * 7.2, y, z + s * 7.2], [x + c * 4.4, y + 14, z + s * 4.4], 0.75, M.hopper, 14);
      b.tube([x + c * 7.2, y + 1.4, z + s * 7.2], [x + c * 3.4, y + 5, z + s * 3.4], 0.4, M.hopper, 10);
      b.box(2.4, 0.3, 2.4, x + c * 7.2, y + 0.15, z + s * 7.2, M.steel);
    }
  }
  return b.done();
}

/* Starfactory, bays and tents: real outlines, real roofs from the photo. */
export function buildFactory(M0) {
  const M = makeMaterials(M0);
  const b = new Batch('ProductionSite');
  const roofMat = new THREE.MeshStandardMaterial({ map: groundTexture('prod'), roughness: 0.75, metalness: 0.05 });

  const prism = (poly, h, wall) => {
    const pts = poly.map(([x, z]) => new THREE.Vector2(x, z));
    if (THREE.ShapeUtils.area(pts) > 0) pts.reverse();
    const y0 = Math.min(...pts.map((p) => groundY(p.x, p.y))) - 0.5;
    const pos = [], uv = [], rp = [], ru = [];
    let run = 0;
    pts.forEach((p, i) => {
      const q = pts[(i + 1) % pts.length];
      const len = p.distanceTo(q);
      const u0 = run / 12, u1 = (run + len) / 12, v = (h - y0) / 12;
      run += len;
      pos.push(p.x, y0, p.y, q.x, y0, q.y, q.x, h, q.y, p.x, y0, p.y, q.x, h, q.y, p.x, h, p.y);
      uv.push(u0, 0, u1, 0, u1, v, u0, 0, u1, v, u0, v);
    });
    for (const [i0, i1, i2] of THREE.ShapeUtils.triangulateShape(pts, [])) {
      const [a, c, e] = [pts[i0], pts[i1], pts[i2]];
      const up = (c.y - a.y) * (e.x - a.x) - (c.x - a.x) * (e.y - a.y) > 0;
      for (const i of up ? [i0, i1, i2] : [i0, i2, i1]) {
        rp.push(pts[i].x, h, pts[i].y);
        ru.push(...groundUV('prod', pts[i].x, pts[i].y));
      }
    }
    const make = (P, U) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
      g.computeVertexNormals();
      return g;
    };
    b.add(make(pos, uv), wall, false);
    b.add(make(rp, ru), roofMat, false);
    b.outline(pts.map((p) => [p.x, p.y]), y0, h);
  };

  for (const c of S.campus) prism(c.poly, c.h, M[c.wall]);

  const faces = [];
  for (const s of S.bays) {
    const a = (s.yaw * Math.PI) / 180;
    const at = (u, v) => [s.x + u * Math.cos(a) + v * Math.sin(a), s.z - u * Math.sin(a) + v * Math.cos(a)];
    const y0 = groundY(s.x, s.z) - 0.5;
    b.box(s.w, s.h - y0, s.d, s.x, (s.h + y0) / 2, s.z, s.name === 'High Bay' ? M.white : M.grey, a);
    for (const v of [-1, 1]) {
      // full-height door openings with a glazed bar at the top
      const [dx, dz] = at(0, v * (s.d / 2 + 0.2));
      b.box(s.w * 0.62, s.h * 0.82, 0.5, dx, s.h * 0.41, dz, M.dark, a);
    }
    const [rx, rz] = at(0, 0);
    b.box(s.w * 0.4, 3, s.d * 0.3, rx, s.h + 1.5, rz, M.steel, a);
    if (s.name !== 'High Bay') {
      const [fx, fz] = at(s.w / 2 + 0.35, 0);
      const f = new THREE.Mesh(new THREE.PlaneGeometry(s.d * 0.94, s.h * 0.55), M0.megaBayFace);
      f.position.set(fx, s.h * 0.68, fz);
      f.rotation.y = a + Math.PI / 2;
      faces.push(f);
    }
  }

  for (const [x, z, w, d, yaw, h] of HOUSES) {
    const y = groundY(x, z);
    const a = (yaw * Math.PI) / 180;
    const wall = Math.max(2.6, h - 1.2);
    b.box(w * 0.92, wall + 0.4, d * 0.92, x, y + wall / 2 - 0.2, z, M.house, a);
    // hip roof: a four-sided cone, stretched to the plan
    const roof = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1).toNonIndexed();
    roof.rotateY(Math.PI / 4);
    roof.scale(w * 1.02, Math.max(1.6, h * 0.4), d * 1.02);
    roof.computeVertexNormals();
    roof.rotateY(a);
    roof.translate(x, y + wall + Math.max(1.6, h * 0.4) / 2, z);
    b.add(roof, M.shingle, false);
  }
  const g = b.done();
  g.add(...faces);
  return g;
}

export const TOWERS = [S.tower1, S.tower2];
