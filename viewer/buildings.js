/* Launch-site and factory structures at their surveyed positions.
 * All coordinates live in assets/site/structures.json and houses.json; this
 * file only turns them into meshes.  Heights are metres above pad concrete.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundTexture, groundUV, groundY } from './terrain.js';
import { buildFarm } from './farm.js';
import { buildPadWorks } from './padworks.js';
import { buildFactoryDetail } from './factory.js';
import { kitMaterials } from './kit.js';
import { mulberry32 } from './materials.js';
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

/* Metal wall sheeting: 12 m square, girts every 6 m, rain streaks, dusty foot. */
function facade(base, seam, band) {
  const N = 1024;
  const rng = mulberry32(base.charCodeAt(1) * 77 + base.charCodeAt(3));
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, N, N);
  for (let x = 0; x < 12; x++) { // sheets differ slightly from their neighbours
    for (let y = 0; y < 2; y++) {
      g.fillStyle = `rgba(${rng() < 0.5 ? '0,0,0' : '255,255,255'},${rng() * 0.05})`;
      g.fillRect((x * N) / 12, (y * N) / 2, N / 12, N / 2);
    }
  }
  for (let i = 0; i < 360; i++) {
    const y = rng() < 0.6 ? (Math.floor(rng() * 2) * N) / 2 : rng() * N;
    const h = 40 + rng() * 300;
    const gr = g.createLinearGradient(0, y, 0, y + h);
    gr.addColorStop(0, `rgba(70,62,50,${0.04 + rng() * 0.1})`);
    gr.addColorStop(1, 'rgba(70,62,50,0)');
    g.fillStyle = gr;
    g.fillRect(rng() * N, y, 1 + rng() * 6, h);
  }
  g.fillStyle = seam;
  for (let x = 0; x < 12; x++) g.fillRect((x * N) / 12, 0, 2, N);
  for (let y = 0; y < N; y += N / 2) g.fillRect(0, y, N, 5);
  for (let x = 0; x < N; x += N / 48) for (let y = 12; y < N; y += N / 8) g.fillRect(x + 3, y, 2.5, 2.5); // screws
  if (band) {
    g.fillStyle = band;
    g.fillRect(0, N * 0.16, N, N * 0.13);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

function makeMaterials(M) {
  const ribs = kitMaterials().ribs(12);
  const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.7, metalness: 0.1, ...o });
  return {
    white: std({ normalMap: ribs, map: facade('#dcdcd8', 'rgba(90,90,90,.35)') }),
    grey: std({ normalMap: ribs, map: facade('#a3a6a6', 'rgba(50,50,50,.4)') }),
    dark: std({ normalMap: ribs, map: facade('#26292d', 'rgba(150,160,170,.35)'), roughness: 0.45, metalness: 0.4, normalScale: new THREE.Vector2(0.35, 0.35) }),
    house: std({ map: facade('#cdc6ba', 'rgba(80,70,60,.18)') }),
    shingle: std({ color: 0x4b4e52, roughness: 0.95 }),
    tank: std({ color: 0xe4e1da, roughness: 0.45 }),
    pipe: std({ color: 0xb4b8ba, roughness: 0.4, metalness: 0.7 }),
    steel: std({ color: 0x55595d, roughness: 0.6, metalness: 0.5 }),
    concrete: M.concrete,
    earth: std({ color: 0xa0937f, roughness: 1, metalness: 0 }),
    hopper: std({ color: 0xaab0b3, roughness: 0.38, metalness: 0.85 }),
  };
}

/* The launch site proper: farm.js and padworks.js, plus Starhopper. */
export function buildLaunchSite(M0) {
  const M = makeMaterials(M0);
  const b = new Batch('LaunchSite');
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
  const g = b.done();
  g.add(buildFarm(), buildPadWorks());
  return g;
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
  g.add(...faces, buildFactoryDetail());
  return g;
}

export const TOWERS = [S.tower1, S.tower2];
