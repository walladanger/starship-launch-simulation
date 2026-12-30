/* Cars, pickups and vans, modelled in code: a detailed body for close range and
 * a plain one for far away, drawn as instances so a hundred cost a few calls.
 *
 *   const field = createVehicles(list);   // [{ x, z, deg, kind, colour }]
 *   field.update(camera, viewHeight);     // sorts near from far, once per view
 *
 * Local frame: +X is the front, Y up, wheels on y = 0, metres.  Sizes are
 * typical of the class, not of a make.
 */
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

export const COLOURS = {
  white: 0xd6d7d4, black: 0x1b1d20, slate: 0x47505a, silver: 0x9ea3a6, maroon: 0x4d171b, red: 0x96201f, navy: 0x1d2f50, green: 0x263f37, blue: 0x2a5b96, yellow: 0xc9991c,
};

/* top: outline of the lower body from the front bumper over the bonnet to the
 * tail.  cab: greenhouse, [front, rear] at the belt and at the roof. */
export const KINDS = {
  pickup: {
    L: 5.9, W: 2.02, wheel: 0.41, axles: [1.93, -1.75], sill: 0.42, belt: 1.27, roof: 1.92,
    top: [[2.95, 0.52], [2.93, 0.98], [2.78, 1.16], [1.75, 1.24], [1.22, 1.27], [-1.05, 1.27], [-1.05, 0.88], [-2.92, 0.88], [-2.95, 0.55]],
    cab: { belt: [1.3, -1.08], roof: [0.5, -0.86], w: [0.93, 0.76] }, posts: [0.18, -0.62], bed: [-1.1, -2.93, 0.88, 1.36],
  },
  suv: {
    L: 4.95, W: 1.98, wheel: 0.38, axles: [1.48, -1.42], sill: 0.36, belt: 1.12, roof: 1.79,
    top: [[2.47, 0.45], [2.45, 0.86], [2.28, 1.02], [1.35, 1.1], [1.0, 1.12], [-2.3, 1.14], [-2.45, 0.98], [-2.47, 0.45]],
    cab: { belt: [1.12, -2.34], roof: [0.34, -2.05], w: [0.9, 0.72] }, posts: [0.0, -0.95, -1.72], rack: true,
  },
  sedan: {
    L: 4.8, W: 1.84, wheel: 0.33, axles: [1.42, -1.38], sill: 0.28, belt: 0.93, roof: 1.44,
    top: [[2.4, 0.36], [2.38, 0.66], [2.2, 0.8], [1.2, 0.92], [0.95, 0.94], [-1.7, 0.96], [-2.3, 0.94], [-2.4, 0.72], [-2.4, 0.36]],
    cab: { belt: [1.06, -1.86], roof: [0.16, -1.02], w: [0.83, 0.62] }, posts: [-0.24, -1.12],
  },
  van: {
    L: 5.95, W: 2.05, wheel: 0.36, axles: [1.95, -1.65], sill: 0.38, belt: 1.25, roof: 2.55,
    top: [[2.97, 0.45], [2.95, 0.9], [2.8, 1.08], [2.2, 1.22], [2.0, 1.25], [-2.92, 1.25], [-2.97, 0.45]],
    cab: { belt: [2.12, -2.95], roof: [1.3, -2.88], w: [0.99, 0.86] }, posts: [0.95], cargo: true,
  },
};

const linear = (hex) => new THREE.Color(hex);

/** Ring-by-ring body: sections of { y, x0, x1, w, r } from the bottom up. */
function loft(sections, corner = 3) {
  const ring = ({ y, x0, x1, w, r }) => {
    const pts = [];
    for (const [cx, cz, a0] of [[x1 - r, w - r, 0], [x0 + r, w - r, 1], [x0 + r, r - w, 2], [x1 - r, r - w, 3]]) {
      for (let i = 0; i <= corner; i++) {
        const a = ((a0 + i / corner) * Math.PI) / 2;
        pts.push([cx + Math.cos(a) * r, y, cz + Math.sin(a) * r]);
      }
    }
    return pts;
  };
  const R = sections.map(ring);
  const n = R[0].length;
  const pos = [];
  const tri = (...v) => v.forEach((p) => pos.push(...p));
  for (let s = 1; s < R.length; s++) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [a, b, c, d] = [R[s - 1][i], R[s - 1][j], R[s][j], R[s][i]];
      tri(a, d, c);
      tri(a, c, b);
    }
  }
  const top = R[R.length - 1];
  for (let i = 1; i < n - 1; i++) tri(top[0], top[i + 1], top[i]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

/** Lower body: side outline with wheel arches, extruded and drawn in at the ends. */
function lowerBody(k, fine) {
  const s = new THREE.Shape();
  const arch = k.wheel + 0.075;
  s.moveTo(k.top[0][0], k.sill);
  s.lineTo(...k.top[0]);
  k.top.slice(1).forEach((p) => s.lineTo(...p));
  s.lineTo(k.top[k.top.length - 1][0], k.sill);
  for (const x of [...k.axles].reverse()) {
    const half = Math.sqrt(Math.max(arch ** 2 - (k.sill - k.wheel) ** 2, 0.01));
    s.lineTo(x - half, k.sill);
    const a = Math.atan2(k.sill - k.wheel, half);
    s.absarc(x, k.wheel, arch, Math.PI - a, a, true);
  }
  s.closePath();
  const bevel = fine ? 0.06 : 0;
  const g = new THREE.ExtrudeGeometry(s, {
    depth: k.W - 2 * bevel, steps: 1, curveSegments: fine ? 10 : 3, bevelEnabled: fine, bevelThickness: bevel, bevelSize: 0.03, bevelOffset: -0.03, bevelSegments: 2,
  }).translate(0, 0, -k.W / 2 + bevel);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const e = THREE.MathUtils.smoothstep(Math.abs(p.getX(i)) / (k.L / 2), 0.72, 1);
    const up = THREE.MathUtils.smoothstep(p.getY(i), 0.7 * k.belt, k.belt);
    p.setZ(i, p.getZ(i) * (1 - 0.1 * e - 0.045 * up));
  }
  for (const n of ['uv', 'normal']) g.deleteAttribute(n);
  return g.index ? g.toNonIndexed() : g;
}

/** Collects simple shapes with a colour per vertex. */
class Parts {
  constructor() { this.list = []; }
  add(g, hex) {
    const q = g.index ? g.toNonIndexed() : g;
    q.deleteAttribute('uv');
    if (!q.attributes.normal) q.computeVertexNormals();
    const c = linear(hex);
    const a = new Float32Array(q.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i);
    q.setAttribute('color', new THREE.BufferAttribute(a, 3));
    this.list.push(q);
  }
  box(hex, w, h, d, x, y, z) { this.add(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex); }
  done() { return mergeGeometries(this.list); }
}

function wheels(parts, k, fine) {
  const r = k.wheel;
  const wide = k.bed ? 0.28 : 0.23;
  for (const x of k.axles) {
    for (const s of [-1, 1]) {
      const z = s * (k.W / 2 - wide / 2 - 0.02);
      const lie = (g) => g.rotateX(Math.PI / 2).translate(x, r, z);
      if (!fine) {
        parts.add(lie(new THREE.CylinderGeometry(r, r, wide, 10)), 0x1a1a1a);
        parts.add(lie(new THREE.CylinderGeometry(r * 0.6, r * 0.6, wide + 0.02, 8)), 0x7d8082);
        continue;
      }
      const tyre = [[r * 0.62, -wide / 2], [r * 0.93, -wide / 2], [r, -wide * 0.36], [r, wide * 0.36], [r * 0.93, wide / 2], [r * 0.62, wide / 2]].map((q) => new THREE.Vector2(...q));
      parts.add(lie(new THREE.LatheGeometry(tyre, 26)), 0x1c1b1a);
      parts.add(new THREE.CylinderGeometry(r * 0.63, r * 0.63, 0.02, 20).rotateX(Math.PI / 2).translate(x, r, z + s * wide * 0.12), 0x2a2b2c);
      parts.add(new THREE.TorusGeometry(r * 0.61, 0.018, 6, 24).translate(x, r, z + s * wide * 0.46), 0xb4b8ba);
      for (let i = 0; i < 6; i++) {
        parts.add(new THREE.BoxGeometry(r * 0.56, 0.055, 0.03).translate(r * 0.32, 0, 0).rotateZ((i / 6) * Math.PI * 2).translate(x, r, z + s * wide * 0.36), 0xaab0b3);
      }
      parts.add(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 12).rotateX(Math.PI / 2).translate(x, r, z + s * wide * 0.4), 0x8f9598);
      parts.add(new THREE.CylinderGeometry(r + 0.06, r + 0.06, 0.42, 14, 1, true, Math.PI / 2, Math.PI).rotateX(Math.PI / 2).scale(1, 1, 1).translate(x, r, s * (k.W / 2 - 0.27)), 0x0c0c0d);
    }
  }
}

/** Geometry of one kind: { paint, glass, trim }, all in metres. */
export function vehicleModel(name, fine = true) {
  const k = KINDS[name];
  const { belt: B, roof: R, w: [wb, wr] } = k.cab;
  const h = k.roof - k.belt;
  // the cabin leans in from belt to roof; at(t) gives its plan size on the way up
  const at = (t) => ({ x1: B[0] + (R[0] - B[0]) * t, x0: B[1] + (R[1] - B[1]) * t, w: wb + (wr - wb) * t, y: k.belt + h * t });
  const cabin = fine
    ? loft([{ ...at(0), y: k.belt - 0.06, r: 0.08 }, { ...at(0.5), r: 0.1 }, { ...at(0.88), r: 0.12 }, { ...at(1), y: k.roof - 0.03, x1: R[0] - 0.05, x0: R[1] + 0.04, r: 0.14 }, { ...at(1), x1: R[0] - 0.2, x0: R[1] + 0.16, w: wr - 0.14, r: 0.14 }])
    : loft([{ ...at(0), y: k.belt - 0.05, r: 0.05 }, { ...at(1), r: 0.08 }], 1);
  const paint = [toCreasedNormals(lowerBody(k, fine), 0.7), toCreasedNormals(cabin, 0.6)];
  const paintBox = (w, hh, d, x, y, z) => {
    const g = new THREE.BoxGeometry(w, hh, d).translate(x, y, z).toNonIndexed();
    g.deleteAttribute('uv');
    paint.push(g);
  };

  // windows: flat panes a few millimetres proud of the cabin
  const panes = [];
  const quad = (a, b, c, d, flip) => {
    const g = new THREE.BufferGeometry();
    const v = flip ? [a, c, b, a, d, c] : [a, b, c, a, c, d];
    g.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3));
    g.computeVertexNormals();
    panes.push(g);
  };
  const lo = at(0.1), hi = at(0.86), gap = 0.012;
  const slope = (R[0] - B[0]) / h, tail = (R[1] - B[1]) / h;
  const nf = gap * Math.hypot(1, slope), nr = gap * Math.hypot(1, tail);
  quad([lo.x1 + nf, lo.y, lo.w - 0.09], [lo.x1 + nf, lo.y, 0.09 - lo.w], [hi.x1 + nf, hi.y, 0.1 - hi.w], [hi.x1 + nf, hi.y, hi.w - 0.1]);
  if (!k.cargo) quad([lo.x0 - nr, lo.y, 0.12 - lo.w], [lo.x0 - nr, lo.y, lo.w - 0.12], [hi.x0 - nr, hi.y, hi.w - 0.14], [hi.x0 - nr, hi.y, 0.14 - hi.w]);
  else for (const s of [-1, 1]) quad([lo.x0 - nr, k.belt + 0.5, s * 0.42 - 0.3], [lo.x0 - nr, k.belt + 0.5, s * 0.42 + 0.3], [lo.x0 - nr + 0.02, k.belt + 1.05, s * 0.4 + 0.27], [lo.x0 - nr + 0.02, k.belt + 1.05, s * 0.4 - 0.27]);
  const edges = [null, ...k.posts, null];
  for (const s of [-1, 1]) {
    for (let i = 0; i < edges.length - 1; i++) {
      if (k.cargo && i > 0) break;
      const front = edges[i] === null ? [lo.x1 - 0.13, hi.x1 - 0.1] : [edges[i] - 0.045, edges[i] - 0.045];
      const back = edges[i + 1] === null ? [lo.x0 + 0.12, hi.x0 + 0.1] : [edges[i + 1] + 0.045, edges[i + 1] + 0.045];
      if (front[1] - back[1] < 0.12) continue;
      const zl = s * (lo.w + gap), zh = s * (hi.w + gap);
      quad([back[0], lo.y, zl], [front[0], lo.y, zl], [front[1], hi.y, zh], [back[1], hi.y, zh], s < 0);
    }
  }

  const t = new Parts();
  wheels(t, k, fine);
  const nose = k.L / 2, wide = k.W;
  t.box(0x111213, k.L * 0.8, 0.22, wide * 0.72, 0, k.sill, 0); // floor pan
  const lampY = k.top[1][1] - 0.02;
  for (const s of [-1, 1]) {
    t.box(0xe9ecec, 0.1, 0.15, 0.36, nose - 0.05, lampY - 0.05, s * (wide / 2 - 0.34));
    t.box(0x8e1413, 0.06, k.cargo ? 0.42 : 0.2, k.cargo ? 0.12 : 0.24, -nose + 0.012, k.cargo ? 1.0 : k.bed ? 1.14 : k.belt - 0.13, s * (wide / 2 - (k.cargo ? 0.16 : 0.25)));
  }
  t.box(0x151617, 0.08, lampY - k.sill - 0.16, wide * 0.52, nose - 0.025, (lampY + k.sill) / 2 + 0.1, 0); // grille
  t.box(k.bed ? 0xa7abad : 0x26282a, 0.16, 0.17, wide * 0.86, nose - 0.03, k.sill + 0.1, 0);
  t.box(k.bed ? 0xa7abad : 0x26282a, 0.16, 0.17, wide * 0.86, -nose + 0.03, k.sill + 0.12, 0);
  if (k.bed) {
    const [x1, x0, y0, y1] = k.bed;
    for (const s of [-1, 1]) paintBox(x1 - x0, y1 - y0 + 0.02, 0.09, (x0 + x1) / 2, (y0 + y1) / 2, s * (wide / 2 - 0.115));
    paintBox(0.07, y1 - y0, wide - 0.26, x0 + 0.035, (y0 + y1) / 2, 0);
    t.box(0x17181a, x1 - x0 - 0.1, 0.03, wide - 0.3, (x0 + x1) / 2, y0 + 0.02, 0);
    if (fine) {
      for (let i = 0; i < 9; i++) t.box(0x25272a, x1 - x0 - 0.12, 0.015, 0.05, (x0 + x1) / 2, y0 + 0.04, -0.68 + i * 0.17);
      for (const s of [-1, 1]) t.box(0x202224, 0.75, (y1 - y0) * 0.45, 0.2, k.axles[1], y0 + 0.12, s * (wide / 2 - 0.26)); // wheel boxes
      t.box(0x2b2d2f, 0.02, 0.05, 0.34, x0 - 0.005, y1 - 0.13, 0);
    }
  }
  if (fine) {
    const side = (x, y) => { // z of the painted flank there
      const e = THREE.MathUtils.smoothstep(Math.abs(x) / (k.L / 2), 0.72, 1);
      return (wide / 2) * (1 - 0.1 * e - 0.045 * THREE.MathUtils.smoothstep(y, 0.7 * k.belt, k.belt));
    };
    const doors = k.cargo ? [1.62, 0.9, -0.3] : [B[0] - 0.24, ...k.posts.slice(0, 2)];
    if (k.bed) doors.push(-1.03);
    for (const s of [-1, 1]) {
      for (const x of doors) t.box(0x0d0e0f, 0.012, k.belt - k.sill - 0.13, 0.012, x, (k.belt + k.sill) / 2, s * (side(x, 0.8) - 0.004));
      for (const x of doors.slice(1)) t.box(0x3a3d40, 0.17, 0.03, 0.03, x + 0.17, k.belt - 0.12, s * (side(x, k.belt) + 0.012));
      t.box(0x1a1b1d, k.axles[0] - k.axles[1] - 2 * k.wheel - 0.24, 0.07, 0.04, (k.axles[0] + k.axles[1]) / 2, k.sill + 0.03, s * (wide / 2 - 0.02));
      const mx = B[0] - 0.42;
      t.box(0x202224, 0.12, k.bed || k.cargo ? 0.26 : 0.15, 0.2, mx, k.belt + 0.17, s * (wide / 2 + 0.07));
      t.box(0x202224, 0.05, 0.04, 0.16, mx, k.belt + 0.08, s * (wide / 2 - 0.05));
      if (k.rack) {
        t.box(0x33363a, 2.0, 0.035, 0.035, -0.85, k.roof + 0.06, s * (wr - 0.1));
        for (const x of [0.1, -0.85, -1.8]) t.box(0x33363a, 0.05, 0.07, 0.035, x, k.roof + 0.02, s * (wr - 0.1));
      }
      if (k.bed) t.box(0x25272a, 1.9, 0.05, 0.16, 0.15, 0.4, s * (wide / 2 + 0.02)); // running board
      t.box(0xc07a1c, 0.02, 0.07, 0.1, nose - 0.16, lampY - 0.05, s * (wide / 2 - 0.115));
    }
    for (const [x, y] of [[nose + 0.055, k.sill + 0.12], [-nose - 0.055, k.sill + 0.16]]) t.box(0xd8d9d4, 0.012, 0.15, 0.31, x, y, 0);
    t.box(0x0d0e0f, 0.9, 0.012, 0.012, (B[0] + nose) / 2, k.top[3][1] + 0.0, wide * 0.38);
    t.box(0x0d0e0f, 0.9, 0.012, 0.012, (B[0] + nose) / 2, k.top[3][1] + 0.0, -wide * 0.38);
    for (const z of [-0.35, 0.25]) t.add(new THREE.BoxGeometry(0.016, 0.52, 0.016).rotateX(0.9).translate(lo.x1 + nf - 0.05, lo.y + 0.1, z), 0x0d0e0f);
    // seats and dash catch the light behind the glass from close by
  }
  const glass = mergeGeometries(panes);
  return { paint: mergeGeometries(paint), glass, trim: t.done() };
}

let mats = null;
export function vehicleMaterials() {
  mats ||= {
    paint: new THREE.MeshStandardMaterial({ name: 'CarPaint', metalness: 0.35, roughness: 0.36, envMapIntensity: 0.9 }),
    glass: new THREE.MeshStandardMaterial({ name: 'CarGlass', color: 0x11171a, metalness: 0.3, roughness: 0.1, envMapIntensity: 1.3 }),
    trim: new THREE.MeshStandardMaterial({ name: 'CarTrim', vertexColors: true, metalness: 0.25, roughness: 0.55 }),
  };
  return mats;
}

const NEAR_PIXELS = 46; // a five-metre car wider than this on screen gets the detailed body

/** Instanced vehicles.  Each entry of `list` may be moved by changing its
 *  `matrix` and calling update(); hidden ones have `show = false`. */
export function createVehicles(name, list) {
  const group = new THREE.Group();
  group.name = name;
  const M = vehicleMaterials();
  const byKind = {};
  for (const v of list) (byKind[v.kind] ||= []).push(v);
  const sets = [];
  const white = new THREE.Color(1, 1, 1);
  for (const [kind, all] of Object.entries(byKind)) {
    for (const fine of [true, false]) {
      const g = vehicleModel(kind, fine);
      const meshes = Object.entries(g).map(([part, geo]) => {
        const m = new THREE.InstancedMesh(geo, M[part], all.length);
        m.name = `${name}_${kind}_${fine ? 'near' : 'far'}_${part}`;
        m.castShadow = part !== 'glass';
        m.receiveShadow = true;
        m.frustumCulled = false; // the bounds of the first instance would cull the rest
        if (part === 'paint') m.setColorAt(0, white); // makes the colour buffer
        m.count = 0;
        group.add(m);
        return m;
      });
      sets.push({ all, fine, meshes });
    }
  }
  const p = new THREE.Vector3();
  const colour = new THREE.Color();
  let stamp = '';
  function update(camera, viewHeight, moved = false) {
    const px = viewHeight / (2 * Math.tan((camera.fov * Math.PI) / 360));
    const c = camera.position;
    const now = [c.x, c.y, c.z].map((v) => Math.round(v * 2)).join() + Math.round(px);
    if (now === stamp && !moved) return;
    stamp = now;
    for (const s of sets) {
      let n = 0;
      for (const v of s.all) {
        if (v.show === false) continue;
        const d = p.setFromMatrixPosition(v.matrix).distanceTo(c);
        const wide = (5 * px) / Math.max(d, 1);
        if (wide < 1 || (wide > NEAR_PIXELS) !== s.fine) continue;
        for (const m of s.meshes) {
          m.setMatrixAt(n, v.matrix);
          if (m.instanceColor) m.setColorAt(n, colour.set(COLOURS[v.colour] ?? 0x888888));
        }
        n++;
      }
      for (const m of s.meshes) {
        m.count = n;
        m.visible = n > 0;
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
    }
  }
  return { group, list, update, touch: () => { stamp = ''; } };
}

/** Stand a vehicle on uneven ground: wheels follow the slope. */
export function standOn(ground, x, z, deg, length = 4, width = 1.7, target = new THREE.Matrix4()) {
  const a = (deg * Math.PI) / 180;
  const f = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
  const s = new THREE.Vector3(-f.z, 0, f.x);
  const h = (u, v) => ground(x + f.x * u + s.x * v, z + f.z * u + s.z * v);
  const [hf, hr, hl, hs] = [h(length / 2, 0), h(-length / 2, 0), h(0, width / 2), h(0, -width / 2)];
  f.y = THREE.MathUtils.clamp((hf - hr) / length, -0.25, 0.25);
  s.y = THREE.MathUtils.clamp((hl - hs) / width, -0.25, 0.25);
  f.normalize();
  const up = s.clone().cross(f).normalize(); // s x f points up in this handedness
  if (up.y < 0) up.negate();
  s.copy(f).cross(up);
  return target.makeBasis(f, up, s).setPosition(x, (hf + hr) / 2, z);
}
