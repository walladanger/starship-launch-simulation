/* Civil works round the launch pads: blast berm, walls and fences, sheds and
 * floodlight masts.  Outlines come from structures.json; doors, vents, bolts and
 * fence posts are typical fittings, not surveyed.
 */
import * as THREE from 'three';
import { groundY } from './terrain.js';
import { mulberry32 } from './materials.js';
import { Kit } from './kit.js';
import { FenceKit, stand } from './standing.js';
import { MAST } from './fx/blastPhysics.js';
import S from './assets/site/structures.json';

/* ------------------------------------------------------------------ berm */

/** What it shelters from the blast: see fx/blastPhysics.js. */
export const BERM = { x0: S.berm.x0 - 9, x1: S.berm.x1, z: -57.4, h: 9 };

/* The ridge runs along X, then turns back towards the tanks at its west end.
 * Profile offsets are measured from the ridge, so the bend mitres itself. */
function berm(k) {
  const { x0, x1, bench, wing, profile } = S.berm;
  const ridge = -57.4;
  const y = groundY(0, ridge);
  const off = profile.map(([z, h]) => [z - ridge, h]);
  const path = [[...wing], [x0, ridge], [x1, ridge]];
  const normal = (a, b) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; // points to the pad side
  };
  const n0 = normal(path[0], path[1]), n1 = normal(path[1], path[2]);
  const mid = [n0[0] + n1[0], n0[1] + n1[1]];
  const s = 2 / (mid[0] ** 2 + mid[1] ** 2);
  const N = [n0, [mid[0] * s, mid[1] * s], n1];
  const at = (i, [o, h]) => new THREE.Vector3(path[i][0] + N[i][0] * o, y + h, path[i][1] + N[i][1] * o);
  const pos = [], uv = [];
  const quad = (a, b, c, d, L, H, u = 0, v = 0) => {
    for (const [p, s0, t0] of [[a, 0, 0], [b, L, 0], [c, L, H], [a, 0, 0], [c, L, H], [d, 0, H]]) {
      pos.push(p.x, p.y, p.z);
      uv.push((s0 + u) / 7, (t0 + v) / 7);
    }
  };
  let u = 0;
  for (let i = 0; i < 2; i++) {
    let v = 0;
    const L = Math.hypot(path[i + 1][0] - path[i][0], path[i + 1][1] - path[i][1]);
    for (let j = 1; j < off.length; j++) {
      const H = Math.hypot(off[j][0] - off[j - 1][0], off[j][1] - off[j - 1][1]);
      quad(at(i, off[j - 1]), at(i, off[j]), at(i + 1, off[j]), at(i + 1, off[j - 1]), 0, 0);
      // rewrite uv: along the wall, up the slope
      const q = [[0, 0], [0, H], [L, H], [0, 0], [L, H], [L, 0]];
      for (let m = 0; m < 6; m++) uv.splice(uv.length - 12 + m * 2, 2, (q[m][0] + u) / 7, (q[m][1] + v) / 7);
      v += H;
    }
    u += L;
  }
  for (const [i, flip] of [[0, true], [2, false]]) {
    const ring = off.map((o) => at(i, o));
    for (let j = 1; j < ring.length - 1; j++) {
      const t = flip ? [ring[0], ring[j + 1], ring[j]] : [ring[0], ring[j], ring[j + 1]];
      for (const p of t) {
        pos.push(p.x, p.y, p.z);
        uv.push(p.z / 7, p.y / 7);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  // face outwards whatever the winding: compare one slope normal with +Z
  const nn = g.attributes.normal;
  if (nn.getY(6 * 6) < 0) {
    const p = g.attributes.position.array, w = g.attributes.uv.array;
    for (let t = 0; t < p.length / 9; t++) {
      for (let c = 0; c < 3; c++) [p[t * 9 + 3 + c], p[t * 9 + 6 + c]] = [p[t * 9 + 6 + c], p[t * 9 + 3 + c]];
      for (let c = 0; c < 2; c++) [w[t * 6 + 2 + c], w[t * 6 + 4 + c]] = [w[t * 6 + 4 + c], w[t * 6 + 2 + c]];
    }
    g.computeVertexNormals();
  }
  k.put('concrete', g, { uv: true });

  // precast bench along the pad side: 6 m panels, joints, cap, drain slots
  const [b0, b1] = bench;
  const n = Math.round((b1 - b0) / 5);
  const w = (b1 - b0) / n;
  k.box('concrete', b1 - b0, 0.25, 6.2, (b0 + b1) / 2, y + 3.15, -50.6);
  for (let i = 0; i < n; i++) {
    const x = b0 + (i + 0.5) * w;
    k.box('concrete', w - 0.05, 4.2, 0.35, x, y + 1.05, -47.6);
    k.box('dark', 0.05, 4.0, 0.2, x + w / 2, y + 1.05, -47.62);
    k.box('dark', 0.5, 0.18, 0.06, x, y + 0.25, -47.42);
    for (const s of [-1, 1]) for (const h of [0.9, 2.4]) k.box('frame', 0.18, 0.18, 0.05, x + s * (w / 2 - 0.45), y + h, -47.41);
  }
  k.box('concrete', b1 - b0 + 0.2, 0.18, 0.55, (b0 + b1) / 2, y + 3.24, -47.6);
  for (const x of [b0, b1]) k.box('concrete', 0.35, 4.2, 6.2, x, y + 1.05, -50.6);
  k.rail('yellow', [[b0 + 0.3, y + 3.33, -47.6], [b1 - 0.3, y + 3.33, -47.6]]);
  k.solid(x1 - x0, 9, 14, (x0 + x1) / 2, y + 4.5, -55);
}

/* ------------------------------------------------------- walls and fences */

let mesh = null;
/** Chain-link mesh, 60 mm diamonds, one tile a metre. */
export function chainLink() {
  if (mesh) return mesh;
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.strokeStyle = '#a9aeb0';
  g.lineWidth = 2.2;
  for (let i = -16; i <= 32; i++) {
    g.beginPath();
    g.moveTo(i * 16, 0);
    g.lineTo(i * 16 + 256, 256);
    g.moveTo(i * 16, 0);
    g.lineTo(i * 16 - 256, 256);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  mesh = new THREE.MeshStandardMaterial({ name: 'ChainLink', map: t, transparent: true, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.5, depthWrite: false });
  return mesh;
}

/** One outline of structures.json: a concrete wall goes into the kit k, a fence
 *  into the FenceKit F, which the exhaust can shake. */
export function wallRun(k, w, F) {
  const wall = w.kind === 'wall';
  const P = [], turns = [];
  for (let i = 1; i < w.pts.length; i++) {
    const [ax, az] = w.pts[i - 1], [bx, bz] = w.pts[i];
    const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / (wall ? 6 : 3)));
    for (let j = i > 1 ? 1 : 0; j <= n; j++) {
      const x = ax + ((bx - ax) * j) / n, z = az + ((bz - az) * j) / n;
      P.push([x, groundY(x, z), z]);
      if (j) turns.push(j - 1); // how far along its straight each bay is
    }
  }
  const bay = (j, fn) => {
    const [x0, y0, z0] = P[j], [x1, y1, z1] = P[j + 1];
    fn([(x0 + x1) / 2, Math.max(y0, y1), (z0 + z1) / 2, -Math.atan2(z1 - z0, x1 - x0)], Math.hypot(x1 - x0, z1 - z0));
  };
  for (let j = 0; j + 1 < P.length; j++) {
    bay(j, ([x, y, z, yaw], l) => k.at(x, y, z, yaw, () => {
      k.solid(l, w.h, 0.4, 0, w.h / 2, 0);
      if (w.kind === 'fence') k.box('concrete', l + 0.02, 2.2, 0.5, 0, -0.85, 0); // kerb over the drop
      if (!wall) return;
      k.box('concrete', l - 0.04, w.h + 1.5, 0.28, 0, w.h / 2 - 0.75, 0);
      k.box('concrete', 0.55, w.h + 1.7, 0.6, l / 2, w.h / 2 - 0.65, 0);
      k.box('concrete', l + 0.02, 0.16, 0.5, 0, w.h + 0.06, 0);
    }));
  }
  if (wall) return;
  F.run(w.kind, w.h, P, (j, m) => bay(j, ([x, y, z, yaw], l) => m.at(x, y, z, yaw, () => {
    m.bar('frame', [-l / 2, w.h, 0], [l / 2, w.h, 0], 0.022, 6);
    m.bar('frame', [-l / 2, 0.32, 0], [l / 2, 0.32, 0], 0.015, 6);
    for (const e of j ? [1] : [-1, 1]) {
      m.bar('frame', [(e * l) / 2, -0.2, 0], [(e * l) / 2, w.h + 0.05, 0], 0.036, 8);
      m.bar('frame', [(e * l) / 2, w.h, 0], [(e * l) / 2, w.h + 0.38, 0.3], 0.018, 6);
    }
    if (turns[j] % 6 === 0) m.bar('frame', [-l / 2, 0.3, 0], [l / 2, w.h, 0], 0.015, 6);
    for (const t of [0.12, 0.24, 0.36]) m.bar('frame', [-l / 2, w.h + t, t * 0.8], [l / 2, w.h + t, t * 0.8], 0.006, 4);
    // cloth or mesh, cut fine enough to belly out
    const cloth = w.kind === 'screen';
    const g = cloth ? new THREE.BoxGeometry(l - 0.1, w.h - 0.3, 0.02, 6, 4, 1).translate(0, w.h / 2 + 0.1, 0.03) : new THREE.PlaneGeometry(l, w.h - 0.3, 6, 4).translate(0, w.h / 2 + 0.15, 0);
    if (!cloth) {
      const uv = g.attributes.uv;
      for (let q = 0; q < uv.count; q++) uv.setXY(q, uv.getX(q) * l, uv.getY(q) * (w.h - 0.3));
    }
    const mat = cloth ? 'screen' : chainLink();
    m.put(mat, g, { uv: !cloth });
    const list = m.parts.get(mat);
    list[list.length - 1].userData.cloth = true;
  })));
}

/* ----------------------------------------------------------------- sheds */

/** Prefabricated steel building: ribbed walls, trims, doors, vents, plant. */
export function shed(k, rng, w, h, d, skin) {
  const sheet = skin === 'grey' ? 'sheetGrey' : 'sheetWhite';
  k.box('concrete', w + 0.6, 1.4, d + 0.6, 0, -0.55, 0);
  k.box(sheet, w, h - 0.15, d, 0, h / 2 + 0.07, 0);
  // roof: shallow gable with standing seams and eaves
  const long = w >= d;
  const L = long ? w : d, T = long ? d : w;
  const put = (g, mat) => k.put(mat, long ? g : g.rotateY(Math.PI / 2));
  const rise = Math.min(0.9, T * 0.06);
  const s = new THREE.Shape([[-T / 2 - 0.25, h - 0.02], [T / 2 + 0.25, h - 0.02], [T / 2 + 0.25, h + 0.1], [0, h + 0.1 + rise], [-T / 2 - 0.25, h + 0.1]].map((q) => new THREE.Vector2(...q)));
  put(new THREE.ExtrudeGeometry(s, { depth: L + 0.5, bevelEnabled: false }).translate(0, 0, -L / 2 - 0.25).rotateY(Math.PI / 2), sheet);
  const pitch = Math.atan2(rise, T / 2);
  for (let x = -L / 2; x <= L / 2 + 0.01; x += 0.6) {
    for (const q of [-1, 1]) {
      put(new THREE.BoxGeometry(0.04, 0.05, T / 2 / Math.cos(pitch) + 0.24).rotateX(q * pitch).translate(x, h + 0.12 + rise / 2, (q * T) / 4), sheet);
    }
  }
  put(new THREE.BoxGeometry(L + 0.5, 0.06, 0.4).translate(0, h + 0.14 + rise, 0), 'frame');
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.box('frame', 0.16, h, 0.16, (a * w) / 2, h / 2 + 0.05, (b * d) / 2);
  // both long sides: personnel doors, louvres, lamps, gutters, a roller door
  for (const q of [-1, 1]) {
    k.at(0, 0, 0, (long ? 0 : Math.PI / 2) + (q < 0 ? Math.PI : 0), () => {
      const z = T / 2;
      k.box('frame', L + 0.4, 0.14, 0.16, 0, h - 0.02, z + 0.3);
      for (const x of [-L / 2 + 0.4, L / 2 - 0.4]) k.pipe('frame', [[x, h - 0.05, z + 0.3], [x, h - 0.35, z + 0.08], [x, 0.3, z + 0.08], [x, 0.15, z + 0.4]], 0.05, 0.1, 8);
      k.box('frame', L, 0.18, 0.05, 0, 0.22, z + 0.02);
      const slots = Math.max(2, Math.floor(L / 4.5));
      for (let i = 0; i < slots; i++) {
        const x = -L / 2 + (L * (i + 0.5)) / slots;
        const kind = i === Math.floor(slots / 2) && q > 0 && h > 4 ? 'roll' : ['door', 'vent', 'panel'][(i + (q > 0 ? 0 : 1)) % 3];
        if (kind === 'door') {
          k.box('frame', 1.12, 2.25, 0.08, x, 1.25, z + 0.02);
          k.box('sheetGrey', 0.96, 2.12, 0.09, x, 1.2, z + 0.035);
          k.box('dark', 0.05, 0.16, 0.08, x + 0.36, 1.15, z + 0.11);
          k.box('glass', 0.3, 0.4, 0.02, x, 1.75, z + 0.085);
          k.box('grating', 1.5, 0.05, 1.1, x, 0.14, z + 0.6);
          k.box('dark', 0.34, 0.16, 0.2, x, 2.65, z + 0.1);
          k.box('lamp', 0.28, 0.04, 0.14, x, 2.56, z + 0.12);
        } else if (kind === 'vent') {
          const vw = 1.9, vh = 1.3, vy = Math.min(h - 1.2, 2.3);
          k.box('dark', vw, vh, 0.05, x, vy, z + 0.02);
          for (const e of [-1, 1]) {
            k.box('frame', 0.08, vh + 0.16, 0.14, x + (e * vw) / 2, vy, z + 0.05);
            k.box('frame', vw + 0.16, 0.08, 0.14, x, vy + (e * vh) / 2, z + 0.05);
          }
          for (let j = 0; j < 9; j++) k.put('frame', new THREE.BoxGeometry(vw, 0.02, 0.13).rotateX(0.7).translate(x, vy - vh / 2 + 0.12 + j * 0.135, z + 0.07));
        } else if (kind === 'panel') {
          k.box('sheetGrey', 1.3, 1.9, 0.45, x, 1.1, z + 0.26);
          k.box('dark', 0.02, 1.8, 0.02, x, 1.1, z + 0.49);
          for (const e of [-0.35, 0.1, 0.4]) k.pipe('frame', [[x + e, 2.0, z + 0.25], [x + e, h - 0.6, z + 0.25], [x + e, h - 0.4, z - 0.1]], 0.04, 0.15, 8);
          k.box('yellow', 0.22, 0.2, 0.01, x - 0.35, 1.55, z + 0.495);
        } else {
          k.box('frame', 3.5, 3.7, 0.12, x, 1.95, z + 0.02);
          k.box('dark', 3.2, 3.5, 0.13, x, 1.8, z + 0.03);
          for (let j = 0; j < 17; j++) k.box('sheetGrey', 3.2, 0.17, 0.06, x, 0.2 + j * 0.2, z + 0.1);
          for (const e of [-1, 1]) k.bar('yellow', [x + e * 1.95, -0.2, z + 0.6], [x + e * 1.95, 1.1, z + 0.6], 0.09, 12);
        }
      }
    });
  }
  // rooftop air handlers
  const m = Math.max(1, Math.round(L / 9));
  for (let i = 0; i < m; i++) {
    const a = -L / 2 + (L * (i + 0.5)) / m, b = (rng() - 0.5) * T * 0.3;
    k.at(long ? a : b, h + 0.1 + rise * 0.6, long ? b : a, 0, () => {
      k.box('sheetWhite', 1.7, 1.0, 1.3, 0, 0.75, 0);
      k.box('frame', 1.9, 0.25, 1.5, 0, 0.15, 0);
      k.put('dark', new THREE.CylinderGeometry(0.45, 0.45, 0.12, 24).translate(-0.3, 1.3, 0));
      for (let j = 0; j < 4; j++) k.box('frame', 0.9, 0.02, 0.03, -0.3, 1.38, 0, (j / 4) * Math.PI);
      for (let j = 0; j < 6; j++) k.box('dark', 0.02, 0.6, 1.0, 0.855, 0.75, 0);
      k.pipe('pipe', [[0.6, 1.2, 0.3], [0.6, 1.5, 0.3], [1.2, 1.5, 0.3], [1.2, 0.0, 0.3]], 0.05, 0.15, 8);
    });
  }
  k.solid(w, h, d, 0, h / 2, 0);
}

/* ------------------------------------------------------ floodlight masts */

/** Floodlight mast at the origin, lamps towards +Z. */
export function mast(k, h) {
  k.at(0, 0, 0, 0, () => {
    k.put('concrete', new THREE.CylinderGeometry(0.75, 0.75, 1.6, 24).translate(0, -0.3, 0));
    k.put('frame', new THREE.CylinderGeometry(0.62, 0.62, 0.06, 24).translate(0, 0.53, 0));
    for (let i = 0; i < 10; i++) k.bar('dark', [Math.cos(i * 0.628) * 0.53, 0.5, Math.sin(i * 0.628) * 0.53], [Math.cos(i * 0.628) * 0.53, 0.68, Math.sin(i * 0.628) * 0.53], 0.028, 6);
    // tapered pole in three slip-jointed lengths
    for (let i = 0; i < 3; i++) {
      const r0 = 0.4 - i * 0.075;
      k.put('frame', new THREE.CylinderGeometry(r0 - 0.07, r0, h / 3 + 0.5, 12).translate(0, 0.5 + (i + 0.5) * (h / 3), 0));
    }
    k.box('dark', 0.24, 0.6, 0.06, 0, 1.3, 0.37);
    k.box('sheetGrey', 0.7, 1.0, 0.35, 0.75, 0.8, 0);
    k.pipe('frame', [[0.75, 1.3, 0], [0.75, 1.7, 0], [0.3, 1.9, 0]], 0.03, 0.1, 6);
    for (let y = 3; y < h; y += 0.4) k.bar('frame', [-0.22 - 0.2 * (1 - y / h), y, 0], [-0.5 - 0.1 * (1 - y / h), y, 0], 0.012, 5);
    // head frame: two tiers of four floodlights with a service platform
    k.box('grating', 4.6, 0.05, 1.3, 0, h - 1.0, 0);
    k.rail('frame', [[-2.3, h - 1, 0.65], [-2.3, h - 1, -0.65], [2.3, h - 1, -0.65], [2.3, h - 1, 0.65]]);
    for (const y of [h + 0.2, h + 1.25]) {
      k.beam('frame', [-2.3, y - 0.45, 0.2], [2.3, y - 0.45, 0.2], 0.16);
      for (let i = 0; i < 4; i++) {
        const px = -1.75 + i * 1.166;
        const tilt = 0.5;
        const put = (mat, g) => k.put(mat, g.rotateX(tilt).translate(px, y, 0.45));
        put('dark', new THREE.BoxGeometry(0.84, 0.62, 0.16));
        put('lamp', new THREE.BoxGeometry(0.72, 0.5, 0.02).translate(0, 0, 0.09));
        for (let f = 0; f < 9; f++) put('dark', new THREE.BoxGeometry(0.02, 0.56, 0.16).translate(-0.36 + f * 0.09, 0, -0.15));
        for (const s of [-1, 1]) k.bar('frame', [px + s * 0.47, y - 0.45, 0.25], [px + s * 0.47, y, 0.45], 0.022, 5);
        k.pipe('cable', [[px, y - 0.1, 0.3], [px, y - 0.4, 0.05], [0, y - 0.6, 0]], 0.015, 0.1, 5);
      }
    }
    k.bar('frame', [0, h, 0], [0, h + 3.4, 0], 0.03, 6); // lightning rod
  });
}

export function buildPadWorks() {
  const rng = mulberry32(3307);
  const k = new Kit('LaunchSite_Works');
  berm(k);
  const fences = new FenceKit('LaunchSite_Fence');
  for (const w of S.walls) wallRun(k, w, fences);
  for (const s of S.boxes) k.at(s.x, groundY(s.x, s.z) + 0.1, s.z, ((s.yaw || 0) * Math.PI) / 180, () => shed(k, rng, s.w, s.h, s.d, s.mat));
  // the first one stands beside the way out of the flame trench, not in it
  const masts = [[-68, -44], [46, -60], [-132, -58], [-50, 44], [118, -62], [-230, -70]];
  stand('pad', {
    fences,
    masts: { kit: (m) => mast(m, MAST.h), at: masts.map(([x, z]) => [x, groundY(x, z), z, Math.atan2(-x, -z)]) }, // lamps face the pad
  });
  return k.done();
}
