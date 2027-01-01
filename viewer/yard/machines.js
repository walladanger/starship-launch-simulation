/* Construction machines, cranes, trailers and site furniture, built with kit.js.
 * Every function draws in the kit's current local frame: +X is the front, Y up,
 * ground at y = 0.  Sizes are typical of each class, not of one maker's model.
 */
import * as THREE from 'three';
import { TAU } from '../kit.js';
import { yardMaterials } from './materials.js';

const Y = new Proxy({}, { get: (_, k) => yardMaterials()[k] });
const V2 = (x, y) => new THREE.Vector2(x, y);
const cyl = (r0, r1, h, seg = 16) => new THREE.CylinderGeometry(r0, r1, h, seg);

/* ------------------------------------------------------------- small parts */

export function wheel(k, x, y, z, r, w, hub = 'frame') {
  const s = Math.sign(z) || 1;
  const p = [[r * 0.55, -w / 2], [r * 0.93, -w / 2], [r, -w * 0.34], [r, w * 0.34], [r * 0.93, w / 2], [r * 0.55, w / 2]].map((q) => V2(...q));
  k.put('rubber', new THREE.LatheGeometry(p, 20).rotateX(Math.PI / 2).translate(x, y, z));
  k.put(hub, cyl(r * 0.57, r * 0.57, w * 0.5, 14).rotateX(Math.PI / 2).translate(x, y, z));
  k.put('dark', cyl(r * 0.2, r * 0.2, 0.05, 10).rotateX(Math.PI / 2).translate(x, y, z + s * w * 0.27));
  if (r > 0.55) { // lugs of an off-road tyre
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * TAU;
      k.put('rubber', new THREE.BoxGeometry(0.07, 0.09, w * 0.52).rotateX(0).translate(0, r, ((i % 2) - 0.5) * w * 0.45).rotateZ(a).translate(x, y, z));
    }
  }
}

/** Crawler track along X: a stadium loop with shoes, rollers and sprocket. */
export function track(k, L, H, W, z, mat) {
  const r = H / 2, half = L / 2 - r;
  const s = new THREE.Shape();
  s.absarc(half, r, r, -Math.PI / 2, Math.PI / 2, false);
  s.absarc(-half, r, r, Math.PI / 2, Math.PI * 1.5, false);
  const hole = new THREE.Path();
  hole.absarc(half, r, r * 0.8, -Math.PI / 2, Math.PI / 2, false);
  hole.absarc(-half, r, r * 0.8, Math.PI / 2, Math.PI * 1.5, false);
  s.holes.push(hole);
  k.put('dark', new THREE.ExtrudeGeometry(s, { depth: W, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, z - W / 2));
  const run = 4 * half + TAU * r;
  const n = Math.round(run / 0.21);
  for (let i = 0; i < n; i++) {
    let d = (i / n) * run, x, y, a;
    if (d < 2 * half) [x, y, a] = [-half + d, 0, 0];
    else if ((d -= 2 * half) < Math.PI * r) [x, y, a] = [half + Math.sin(d / r) * r, r - Math.cos(d / r) * r, d / r];
    else if ((d -= Math.PI * r) < 2 * half) [x, y, a] = [half - d, 2 * r, Math.PI];
    else { d -= 2 * half; [x, y, a] = [-half - Math.sin(d / r) * r, r + Math.cos(d / r) * r, Math.PI + d / r]; }
    k.put('dark', new THREE.BoxGeometry(0.15, 0.05, W + 0.06).translate(0, -0.012, 0).rotateZ(a).translate(x, y + (y === 0 ? 0.03 : 0), z));
  }
  for (const x of [-half, half]) k.put(mat, cyl(r * 0.72, r * 0.72, W * 0.7, 16).rotateX(Math.PI / 2).translate(x, r, z));
  k.box(mat, 2 * half, r * 0.7, W * 0.62, 0, r, z);
  for (let i = 0; i < 5; i++) k.put('dark', cyl(r * 0.24, r * 0.24, W * 0.75, 10).rotateX(Math.PI / 2).translate(-half + ((i + 0.5) / 5) * 2 * half, r * 0.36, z));
}

/** Tapered box beam from a to b in the XY plane. */
export function arm(k, mat, a, b, h0, h1, w, z = 0) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const s = new THREE.Shape([V2(0, -h0 / 2), V2(L, -h1 / 2), V2(L, h1 / 2), V2(0, h0 / 2)]);
  const g = new THREE.ExtrudeGeometry(s, { depth: w - 0.04, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 }).translate(0, 0, -w / 2 + 0.02);
  k.put(mat, g.rotateZ(Math.atan2(b[1] - a[1], b[0] - a[0])).translate(a[0], a[1], z));
}

function ram(k, a, b, r, z = 0) { // hydraulic cylinder: barrel and bright rod
  const m = [a[0] + (b[0] - a[0]) * 0.58, a[1] + (b[1] - a[1]) * 0.58];
  k.bar('dark', [...a, z], [...m, z], r, 10);
  k.bar('fin', [...m, z], [...b, z], r * 0.55, 8);
}

function cabin(k, x, y, z, w, h, d, mat) {
  k.box('glass', w - 0.06, h * 0.72, d - 0.06, x, y + h * 0.6, z);
  k.box(mat, w, h * 0.26, d, x, y + h * 0.13, z);
  k.box(mat, w + 0.08, 0.09, d + 0.08, x, y + h, z);
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.box('dark', 0.07, h * 0.76, 0.07, x + (a * (w - 0.07)) / 2, y + h * 0.6, z + (b * (d - 0.07)) / 2);
  k.box('dark', 0.05, h * 0.74, 0.05, x - w * 0.1, y + h * 0.6, z + d / 2);
  k.box('dark', 0.4, 0.5, 0.4, x - w * 0.1, y + h * 0.42, z); // seat
}

function beacon(k, x, y, z) {
  k.put('dark', cyl(0.07, 0.08, 0.05, 10).translate(x, y + 0.02, z));
  k.put(Y.amber, cyl(0.055, 0.065, 0.12, 10).translate(x, y + 0.1, z));
}

function lamps(k, x, y, zs) {
  for (const z of zs) {
    k.box('dark', 0.08, 0.13, 0.2, x, y, z);
    k.box('lamp', 0.02, 0.1, 0.16, x + 0.045, y, z);
  }
}

/* --------------------------------------------------------- earth machines */

export function excavator(k, { mat = 'catYellow', scale = 1, swing = 0, pose = 'rest' } = {}) {
  const M = Y[mat];
  k.solid(4 * scale, 2.6 * scale, 3 * scale, 0, 1.3 * scale, 0);
  const sub = (fn) => {
    const top = k.stack[k.stack.length - 1];
    k.stack.push(top.clone().multiply(new THREE.Matrix4().makeScale(scale, scale, scale)));
    fn();
    k.stack.pop();
  };
  sub(() => {
    for (const s of [-1, 1]) track(k, 4.3, 0.95, 0.6, s * 1.2, 'dark');
    k.box('dark', 2.2, 0.45, 1.9, 0, 0.72, 0);
    k.put('dark', cyl(0.75, 0.75, 0.25, 24).translate(0, 1.02, 0));
    k.at(0, 0, 0, swing, () => {
      k.box(M, 3.1, 0.9, 2.55, -0.55, 1.62, 0);
      k.put(M, cyl(1.32, 1.32, 0.95, 20).scale(0.62, 1, 0.96).translate(-2.05, 1.65, 0));
      k.box(M, 1.9, 0.42, 1.5, -0.9, 2.25, -0.4);
      for (let i = 0; i < 7; i++) k.box('dark', 0.05, 0.42, 1.1, -1.5 + i * 0.16, 1.7, -0.75);
      k.pipe('dark', [[-1.3, 2.4, -0.7], [-1.3, 3.0, -0.7], [-1.5, 3.12, -0.7]], 0.06, 0.12, 8);
      cabin(k, 0.35, 1.2, 0.82, 1.55, 1.75, 0.92, M);
      beacon(k, -0.1, 3.0, 0.82);
      lamps(k, 1.12, 2.86, [0.55, 1.08]);
      k.rail('dark', [[-1.6, 2.46, 0.3], [-1.6, 2.46, -1.15], [0, 2.46, -1.15]], 0.7);
      const P = pose === 'dig'
        ? { b: [0.6, 1.75], e: [3.2, 4.3], t: [5.6, 4.0], s: [6.5, 1.4], q: [6.0, 0.55] }
        : { b: [0.6, 1.75], e: [3.0, 4.2], t: [5.3, 3.5], s: [4.6, 1.0], q: [3.8, 0.4] };
      const z = -0.12;
      arm(k, M, P.b, P.e, 0.55, 0.72, 0.46, z);
      arm(k, M, P.e, P.t, 0.7, 0.42, 0.44, z);
      arm(k, M, [P.t[0] + (P.t[0] - P.s[0]) * 0.18, P.t[1] + (P.t[1] - P.s[1]) * 0.18], P.s, 0.5, 0.28, 0.36, z);
      for (const s of [-1, 1]) ram(k, [1.0, 1.5], [P.e[0] - 0.35, P.e[1] - 0.15], 0.09, z + s * 0.34);
      ram(k, [P.e[0] + 0.1, P.e[1] + 0.5], [P.t[0] + 0.25, P.t[1] + 0.55], 0.08, z);
      ram(k, [P.t[0] + 0.05, P.t[1] + 0.35], [P.s[0] + 0.35, P.s[1] + 0.5], 0.07, z);
      const u = new THREE.Shape([V2(0, 0.1), V2(0.75, 0.12), V2(1.0, -0.4), V2(0.6, -0.85), V2(0.02, -0.78), V2(-0.1, -0.3)]);
      const g = new THREE.ExtrudeGeometry(u, { depth: 1.1, bevelEnabled: false }).translate(0, 0, -0.55).rotateZ(pose === 'dig' ? -1.1 : -2.2);
      k.put('dark', g.translate(P.s[0], P.s[1], z));
      for (let i = 0; i < 5; i++) k.box('fin', 0.16, 0.05, 0.07, P.q[0] - 0.1, P.q[1] - 0.12, z - 0.44 + i * 0.22);
    });
  });
}

export function wheelLoader(k, { mat = 'catYellow', raise = 0.25 } = {}) {
  const M = Y[mat];
  for (const x of [1.55, -1.5]) for (const s of [-1, 1]) wheel(k, x, 0.78, s * 1.05, 0.78, 0.56, M);
  k.box(M, 2.3, 0.95, 1.5, -1.7, 1.55, 0);
  k.box(M, 0.4, 1.15, 1.62, -2.8, 1.35, 0);
  for (let i = 0; i < 6; i++) k.box('dark', 0.03, 0.09, 1.2, -3.01, 1.0 + i * 0.14, 0);
  k.box('dark', 1.6, 0.6, 0.9, 0.7, 1.05, 0);
  cabin(k, -0.2, 1.5, 0, 1.35, 1.75, 1.45, M);
  beacon(k, -0.4, 3.3, 0.4);
  k.bar('dark', [-1.7, 2.0, -0.4], [-1.7, 2.75, -0.4], 0.06, 10);
  const tip = [3.0, 0.45 + raise * 2.4];
  for (const s of [-1, 1]) {
    arm(k, M, [0.7, 1.95], [2.1, 1.35 + raise], 0.34, 0.42, 0.14, s * 0.5);
    arm(k, M, [2.05, 1.38 + raise], tip, 0.4, 0.26, 0.14, s * 0.5);
    ram(k, [0.7, 1.15], [2.0, 1.25 + raise], 0.07, s * 0.5);
  }
  const b = new THREE.Shape([V2(0, -0.35), V2(1.2, -0.42), V2(1.22, -0.36), V2(0.35, -0.2), V2(0.12, 0.2), V2(0.35, 0.72), V2(0.15, 0.8), V2(-0.12, 0.25)]);
  k.put(M, new THREE.ExtrudeGeometry(b, { depth: 2.75, bevelEnabled: false }).translate(tip[0], tip[1], -1.375));
  for (const s of [-1, 1]) k.put(M, new THREE.ExtrudeGeometry(new THREE.Shape([V2(0, -0.35), V2(1.2, -0.42), V2(0.35, 0.72), V2(-0.1, 0.3)]), { depth: 0.05, bevelEnabled: false }).translate(tip[0], tip[1], s * 1.36 - 0.025));
  lamps(k, 0.55, 2.0, [-0.62, 0.62]);
  k.solid(6.5, 2.8, 2.7, 0.2, 1.4, 0);
}

export function dozer(k, { mat = 'catYellow' } = {}) {
  const M = Y[mat];
  for (const s of [-1, 1]) track(k, 3.4, 0.95, 0.5, s * 0.95, M);
  k.box(M, 1.9, 0.85, 1.05, 0.75, 1.3, 0);
  for (let i = 0; i < 5; i++) k.box('dark', 0.03, 0.09, 0.8, 1.72, 1.05 + i * 0.14, 0);
  cabin(k, -0.75, 1.05, 0, 1.25, 1.75, 1.45, M);
  beacon(k, -0.9, 2.85, 0.4);
  k.bar('dark', [0.9, 1.7, -0.3], [0.9, 2.4, -0.3], 0.05, 10);
  for (const s of [-1, 1]) arm(k, M, [-0.3, 0.55], [2.2, 0.45], 0.2, 0.2, 0.14, s * 1.28);
  const blade = new THREE.CylinderGeometry(1.2, 1.2, 3.1, 14, 1, true, Math.PI * 1.22, 0.95).rotateX(Math.PI / 2);
  k.put(new THREE.MeshStandardMaterial({ name: 'DozerBlade', color: 0xb88a20, roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide }), blade.translate(3.45, 0.95, 0));
  k.box('dark', 0.1, 0.1, 3.1, 2.42, 0.18, 0);
  k.solid(4.8, 2.6, 2.8, 0.4, 1.3, 0);
}

export function skidSteer(k, { mat = 'catYellow', forks = false } = {}) {
  const M = Y[mat];
  for (const x of [0.55, -0.55]) for (const s of [-1, 1]) wheel(k, x, 0.4, s * 0.72, 0.4, 0.28, M);
  k.box(M, 2.1, 0.7, 1.05, -0.15, 0.85, 0);
  k.box(M, 0.6, 0.75, 1.2, -1.1, 1.1, 0);
  cabin(k, 0.1, 0.9, 0, 1.1, 1.15, 0.95, M);
  for (const s of [-1, 1]) {
    arm(k, M, [-1.15, 1.5], [0.9, 1.25], 0.18, 0.18, 0.12, s * 0.66);
    arm(k, M, [0.86, 1.28], [1.35, 0.35], 0.2, 0.16, 0.12, s * 0.66);
  }
  if (forks) {
    k.box('dark', 0.08, 0.7, 1.25, 1.42, 0.5, 0);
    for (const s of [-0.35, 0.35]) k.box('dark', 1.15, 0.05, 0.13, 2.0, 0.15, s);
  } else k.put('dark', new THREE.ExtrudeGeometry(new THREE.Shape([V2(0, -0.2), V2(0.8, -0.22), V2(0.2, -0.05), V2(0.3, 0.42), V2(0.05, 0.4)]), { depth: 1.75, bevelEnabled: false }).translate(1.35, 0.3, -0.875));
  k.solid(3, 2, 1.7, 0.1, 1, 0);
}

export function roller(k, { mat = 'catYellow' } = {}) {
  const M = Y[mat];
  k.put('frame', cyl(0.72, 0.72, 2.0, 28).rotateX(Math.PI / 2).translate(1.6, 0.72, 0));
  for (const s of [-1, 1]) {
    k.box(M, 2.1, 0.24, 0.16, 1.5, 0.78, s * 1.1);
    wheel(k, -1.25, 0.68, s * 0.85, 0.68, 0.5, M);
  }
  k.box(M, 0.2, 0.3, 2.3, 0.5, 0.8, 0);
  k.box(M, 1.9, 0.8, 1.35, -1.3, 1.45, 0);
  k.box('dark', 0.7, 0.15, 1.2, 0.05, 1.1, 0);
  for (const a of [-0.35, 0.55]) for (const s of [-1, 1]) k.bar('dark', [a, 1.1, s * 0.62], [a, 2.75, s * 0.62], 0.035, 8);
  k.box(M, 1.5, 0.08, 1.6, 0.1, 2.8, 0);
  k.box('dark', 0.5, 0.6, 0.55, -0.1, 1.55, 0);
  beacon(k, 0.1, 2.84, 0);
  k.solid(4.4, 2.5, 2.2, 0, 1.25, 0);
}

/* ---------------------------------------------------------------- lifting */

/** Rough-terrain forklift with a telescoping boom. */
export function telehandler(k, { mat = 'orange', lift = 0.06, reach = 0 } = {}) {
  const M = Y[mat];
  for (const x of [1.55, -1.45]) for (const s of [-1, 1]) wheel(k, x, 0.62, s * 0.95, 0.62, 0.42, M);
  k.box('dark', 4.4, 0.45, 1.2, 0, 0.82, 0);
  k.box(M, 2.1, 0.55, 0.6, -0.2, 1.2, -0.86);
  k.box(M, 1.1, 0.7, 1.3, -1.9, 1.25, 0);
  cabin(k, -0.1, 1.0, 0.8, 1.25, 1.55, 0.78, M);
  const a = [-2.1, 1.95], L = 5.1 + reach;
  const b = [a[0] + L * Math.cos(lift), a[1] + L * Math.sin(lift) - 0.5];
  arm(k, M, a, [a[0] + (b[0] - a[0]) * 0.72, a[1] + (b[1] - a[1]) * 0.72], 0.42, 0.42, 0.36, 0);
  arm(k, 'dark', [a[0] + (b[0] - a[0]) * 0.4, a[1] + (b[1] - a[1]) * 0.4], b, 0.3, 0.3, 0.26, 0);
  arm(k, M, b, [b[0] + 0.35, b[1] - 0.8], 0.3, 0.22, 0.24, 0);
  k.box('dark', 0.08, 0.95, 1.25, b[0] + 0.45, b[1] - 0.85, 0);
  for (const s of [-0.35, 0.35]) k.box('dark', 1.2, 0.06, 0.13, b[0] + 1.05, b[1] - 1.3, s);
  ram(k, [-0.6, 1.0], [0.9, 1.75], 0.09, -0.02);
  beacon(k, -0.1, 2.6, 0.8);
  k.solid(6.2, 2.4, 2.3, 0.3, 1.2, 0);
}

/** Boom lift: an aerial work platform.  Folded low, or raised with a basket. */
export function boomLift(k, { mat = 'orange', angle = 0.05, length = 7, swing = 0 } = {}) {
  const M = Y[mat];
  for (const x of [1.25, -1.25]) for (const s of [-1, 1]) wheel(k, x, 0.5, s * 0.95, 0.5, 0.36, Y.boxWhite);
  k.box(M, 3.0, 0.4, 1.45, 0, 0.72, 0);
  k.at(0, 0, 0, swing, () => {
    k.put('dark', cyl(0.5, 0.5, 0.2, 20).translate(0, 1.0, 0));
    k.box(M, 2.5, 0.75, 0.62, -0.5, 1.45, 0.72);
    k.box(M, 2.5, 0.75, 0.62, -0.5, 1.45, -0.72);
    k.box('dark', 0.6, 0.95, 2.0, -1.85, 1.5, 0);
    const a = [-1.5, 2.05];
    const at = (t) => [a[0] + Math.cos(angle) * length * t, a[1] + Math.sin(angle) * length * t];
    arm(k, Y.boxWhite, a, at(0.6), 0.4, 0.36, 0.32);
    arm(k, 'frame', at(0.45), at(0.85), 0.28, 0.26, 0.23);
    arm(k, 'dark', at(0.8), at(1), 0.2, 0.18, 0.16);
    ram(k, [-0.4, 1.45], at(0.35), 0.09);
    const [bx, by] = at(1);
    k.box(M, 0.2, 0.2, 0.9, bx + 0.1, by - 0.1, 0);
    k.box('grating', 0.95, 0.06, 2.2, bx + 0.75, by - 0.45, 0);
    k.rail(M, [[bx + 0.28, by - 0.42, -1.1], [bx + 1.22, by - 0.42, -1.1], [bx + 1.22, by - 0.42, 1.1], [bx + 0.28, by - 0.42, 1.1], [bx + 0.28, by - 0.42, -1.1]], 1.05);
    k.box('dark', 0.25, 0.3, 0.5, bx + 0.4, by + 0.5, 0);
  });
  k.solid(4, 2, 2.3, 0, 1, 0);
}

export function scissorLift(k, { mat = 'skyBlue', up = 1.6 } = {}) {
  const M = Y[mat];
  for (const x of [0.75, -0.75]) for (const s of [-1, 1]) wheel(k, x, 0.22, s * 0.5, 0.22, 0.16);
  k.box(M, 2.1, 0.5, 1.05, 0, 0.55, 0);
  const n = 3, h = up / n;
  for (let i = 0; i < n; i++) for (const s of [-0.4, 0.4]) {
    k.bar(M, [-0.9, 0.85 + i * h, s], [0.9, 0.85 + (i + 1) * h, s], 0.04, 6);
    k.bar(M, [0.9, 0.85 + i * h, s], [-0.9, 0.85 + (i + 1) * h, s], 0.04, 6);
  }
  const y = 0.95 + up;
  k.box('grating', 2.3, 0.1, 1.1, 0, y, 0);
  k.rail(M, [[-1.12, y, -0.52], [1.12, y, -0.52], [1.12, y, 0.52], [-1.12, y, 0.52], [-1.12, y, -0.52]]);
  k.solid(2.4, 2, 1.2, 0, 1, 0);
}

/** Four-chord lattice boom between two points in the local frame. */
export function lattice(k, mat, a, b, w, { bay = 2.4, taper = 6, chord = 0.07 } = {}) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const L = A.distanceTo(B);
  const d = B.clone().sub(A).normalize();
  const side = Math.abs(d.y) > 0.98 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0).cross(d).normalize();
  const up = d.clone().cross(side).normalize();
  const P = (t, i) => {
    const s = (w / 2) * Math.min(1, 0.22 + (0.78 * Math.min(t, L - t)) / taper);
    const [u, v] = [[1, 1], [1, -1], [-1, -1], [-1, 1]][i % 4];
    return A.clone().addScaledVector(d, t).addScaledVector(side, u * s).addScaledVector(up, v * s).toArray();
  };
  const n = Math.max(2, Math.round(L / bay));
  const marks = [0, ...[taper].filter((t) => t < L / 2), ...[L - taper].filter((t) => t > L / 2), L];
  for (let i = 0; i < 4; i++) for (let m = 1; m < marks.length; m++) k.bar(mat, P(marks[m - 1], i), P(marks[m], i), chord, 6);
  for (let j = 0; j < n; j++) {
    const t0 = (L * j) / n, t1 = (L * (j + 1)) / n;
    for (let i = 0; i < 4; i++) {
      const [p, q] = (j + i) % 2 ? [i, i + 1] : [i + 1, i];
      k.bar(mat, P(t0, p), P(t1, q), chord * 0.5, 4);
      if (j % 4 === 0) k.bar(mat, P(t0, i), P(t0, i + 1), chord * 0.5, 4);
    }
  }
  return P;
}

/** Crawler crane.  angle: boom above the horizon; a laid-down boom rests on cribbing. */
export function crawlerCrane(k, { mat = 'craneYellow', boomMat = mat, boom = 60, angle = 1.1, counter = 'dark' } = {}) {
  const M = Y[mat] || mat, B = Y[boomMat] || boomMat;
  for (const s of [-1, 1]) track(k, 9.6, 1.5, 1.2, s * 3.6, 'dark');
  k.box('dark', 2.2, 0.8, 7, 0, 1.1, 0);
  k.put('dark', cyl(1.5, 1.5, 0.4, 28).translate(0, 1.7, 0));
  k.box(M, 8.6, 1.9, 3.1, -1.6, 2.95, 0);
  for (let i = 0; i < 9; i++) k.box('dark', 0.06, 1.1, 0.03, -4.4 + i * 0.3, 3.0, 1.57);
  for (const s of [-1, 1]) {
    for (let j = 0; j < 5; j++) k.box(counter, 1.9, 0.52, 1.5, -6.4, 2.3 + j * 0.56, s * 1.75);
    k.rail('dark', [[-5.2, 3.9, s * 1.5], [2.4, 3.9, s * 1.5]]);
  }
  k.at(2.3, 1.9, 2.2, 0, () => cabin(k, 0, 0, 0, 1.9, 2.0, 1.1, M));
  for (const x of [-3.4, -1.7]) k.put('dark', cyl(0.62, 0.62, 2.1, 20).rotateX(Math.PI / 2).translate(x, 4.15, 0)); // rope drums
  const foot = [2.2, 2.6, 0];
  const tip = [foot[0] + Math.cos(angle) * boom, foot[1] + Math.sin(angle) * boom, 0];
  lattice(k, B, foot, tip, 2.3, { bay: 2.3 });
  const mast = angle < 0.2 ? [-1.5, 13, 0] : [foot[0] - 7.5, 14.5, 0];
  lattice(k, B, [1.4, 3.2, 0], mast, 1.3, { bay: 1.8, taper: 3, chord: 0.05 });
  for (const s of [-0.5, 0.5]) {
    k.bar('cable', [mast[0], mast[1], s], [tip[0], tip[1] + 0.6, s], 0.028, 5); // pendants
    k.bar('cable', [mast[0], mast[1], s], [-6.6, 4.9, s], 0.028, 5);
  }
  k.put('dark', cyl(0.65, 0.65, 0.5, 18).rotateX(Math.PI / 2).translate(tip[0] + 0.3, tip[1], 0));
  if (angle > 0.2) {
    const drop = Math.min(tip[1] - 5, boom * 0.55);
    for (const s of [-0.12, 0.12]) k.bar('cable', [tip[0] + 0.9, tip[1], s], [tip[0] + 0.9, tip[1] - drop, s], 0.018, 4);
    k.box(M, 0.5, 1.1, 0.5, tip[0] + 0.9, tip[1] - drop - 0.5, 0);
    k.pipe('dark', [[tip[0] + 0.9, tip[1] - drop - 1.0, 0], [tip[0] + 0.9, tip[1] - drop - 1.6, 0], [tip[0] + 1.2, tip[1] - drop - 1.8, 0], [tip[0] + 1.35, tip[1] - drop - 1.45, 0]], 0.07, 0.2, 8);
  } else {
    for (let t = 12; t < boom; t += 14) k.box(Y.wood, 1.2, Math.max(foot[1] + Math.sin(angle) * t - 1.15, 0.3), 2.8, foot[0] + t, Math.max(foot[1] + Math.sin(angle) * t - 1.15, 0.3) / 2, 0);
  }
  beacon(k, tip[0], tip[1] + 0.7, 0);
  k.solid(11, 5, 8.4, -1, 2.5, 0);
}

/** All-terrain crane: carrier on five axles, telescoping boom. */
export function mobileCrane(k, { mat = 'craneYellow', angle = 0.9, length = 26, swing = 0, crawler = false } = {}) {
  const M = Y[mat];
  if (crawler) {
    for (const s of [-1, 1]) track(k, 5.6, 1.0, 0.75, s * 1.9, 'dark');
    k.box('dark', 2, 0.6, 3.4, 0, 0.95, 0);
  } else {
    for (const x of [4.2, 2.6, -0.6, -2.2, -3.8]) for (const s of [-1, 1]) wheel(k, x, 0.68, s * 1.05, 0.68, 0.5, M);
    k.box(M, 11.4, 0.5, 2.6, 0.1, 1.35, 0);
    k.box(M, 1.9, 1.35, 2.6, 5.6, 1.95, 0);
    k.box('glass', 0.08, 0.7, 2.2, 6.56, 2.3, 0);
    lamps(k, 6.56, 1.55, [-1, 1]);
    for (const x of [3.4, -4.9]) for (const s of [-1, 1]) { // outriggers on pads
      k.box(M, 0.35, 0.3, 2.4, x, 1.1, s * 2.4);
      k.bar('fin', [x, 1.1, s * 3.5], [x, 0.15, s * 3.5], 0.09, 10);
      k.box(Y.wood, 1.2, 0.14, 1.2, x, 0.07, s * 3.5);
    }
  }
  k.at(-1.2, 0, 0, swing, () => {
    k.put('dark', cyl(0.85, 0.85, 0.3, 24).translate(0, 1.7, 0));
    k.box(M, 3.6, 1.0, 2.1, -1.0, 2.3, 0);
    k.box('dark', 1.0, 1.3, 2.7, -3.1, 2.4, 0);
    cabin(k, 0.8, 1.85, 1.35, 1.6, 1.6, 0.85, M);
    const a = [-1.6, 3.1];
    const at = (t) => [a[0] + Math.cos(angle) * length * t, a[1] + Math.sin(angle) * length * t];
    arm(k, M, a, at(0.42), 0.95, 0.9, 0.75);
    arm(k, M, at(0.3), at(0.63), 0.78, 0.74, 0.62);
    arm(k, 'dark', at(0.55), at(0.82), 0.62, 0.58, 0.5);
    arm(k, M, at(0.75), at(1), 0.48, 0.42, 0.38);
    ram(k, [0.4, 2.2], at(0.28), 0.17);
    const [x, y] = at(1);
    k.put('dark', cyl(0.3, 0.3, 0.5, 14).rotateX(Math.PI / 2).translate(x, y - 0.2, 0));
    const drop = Math.max(y - 3.5, 1) * 0.6;
    k.bar('cable', [x + 0.25, y - 0.2, 0], [x + 0.25, y - drop, 0], 0.02, 5);
    k.box('red', 0.3, 0.6, 0.3, x + 0.25, y - drop - 0.3, 0);
  });
  k.solid(crawler ? 6 : 12, 3.4, 4, 0, 1.7, 0);
}

/* -------------------------------------------------------- trucks, trailers */

export function tractorCab(k, x, mat) {
  const M = Y[mat] || mat;
  k.box('dark', 4.2, 0.28, 0.9, x - 0.7, 0.85, 0);
  for (const a of [1.0, -1.5, -2.65]) for (const s of [-1, 1]) wheel(k, x + a, 0.5, s * 1.05, 0.5, a > 0 ? 0.3 : 0.5, 'fin');
  k.box(M, 1.5, 0.95, 1.5, x + 1.2, 1.45, 0);
  k.box(M, 1.75, 2.0, 2.3, x - 0.35, 1.95, 0);
  k.put(M, new THREE.BoxGeometry(1.5, 0.6, 2.1).translate(x - 0.5, 3.2, 0));
  k.box('glass', 0.06, 0.75, 2.0, x + 0.55, 2.35, 0);
  for (const s of [-1, 1]) {
    k.box('glass', 0.8, 0.65, 0.04, x - 0.1, 2.4, s * 1.16);
    k.box(M, 1.3, 0.12, 0.45, x + 1.05, 1.12, s * 1.0);
    k.bar('fin', [x - 1.35, 1, s * 1.05], [x - 1.35, 3.6, s * 1.05], 0.07, 10);
    k.put('fin', cyl(0.3, 0.3, 1.0, 14).rotateZ(Math.PI / 2).translate(x - 0.5, 0.75, s * 1.0));
    k.box('dark', 0.1, 0.5, 0.22, x + 0.45, 2.35, s * 1.32);
  }
  k.box('fin', 0.05, 0.75, 1.0, x + 1.97, 1.45, 0);
  k.box('fin', 0.15, 0.3, 2.2, x + 2.05, 0.75, 0);
  lamps(k, x + 1.95, 1.2, [-0.85, 0.85]);
}

export function flatbedTruck(k, { mat = 'boxWhite', deck = 7, load = null } = {}) {
  const x0 = -deck / 2;
  tractorCab(k, deck / 2 + 1.6, mat);
  k.box('dark', deck, 0.24, 0.9, 0, 0.95, 0);
  k.box(Y.wood, deck, 0.12, 2.45, 0, 1.2, 0);
  for (const s of [-1, 1]) k.box('frame', deck, 0.18, 0.06, 0, 1.18, s * 1.24);
  for (const a of [0.9, 2.1]) for (const s of [-1, 1]) wheel(k, x0 + a, 0.5, s * 1.0, 0.5, 0.5, 'fin');
  if (load) k.at(0, 1.26, 0, 0, () => load(k));
  k.solid(deck + 6, 2.8, 2.5, 1.4, 1.4, 0);
}

function axles(k, x, n = 2) {
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) wheel(k, x - i * 1.25, 0.5, s * 0.98, 0.5, 0.5, 'fin');
  k.box('dark', n * 1.3, 0.25, 1.0, x - ((n - 1) * 1.25) / 2, 0.85, 0);
}
function landingLegs(k, x) {
  for (const s of [-1, 1]) {
    k.box('frame', 0.12, 1.0, 0.12, x, 0.6, s * 0.75);
    k.box('frame', 0.3, 0.05, 0.3, x, 0.12, s * 0.75);
  }
}

/** Box, reefer or office trailer on wheels. */
export function semiTrailer(k, { mat = 'boxWhite', L = 13, H = 2.7, W = 2.55 } = {}) {
  const M = Y[mat];
  k.box(M, L, H, W, 0, 1.15 + H / 2, 0);
  for (let i = 0; i <= Math.round(L / 1.2); i++) for (const s of [-1, 1]) k.box('frame', 0.05, H - 0.16, 0.03, -L / 2 + 0.05 + (i * (L - 0.1)) / Math.round(L / 1.2), 1.15 + H / 2, s * (W / 2 + 0.01));
  k.box('frame', L, 0.14, W + 0.06, 0, 1.2, 0);
  k.box('frame', L + 0.02, 0.09, W + 0.05, 0, 1.12 + H, 0);
  for (const s of [-0.62, 0.62]) {
    k.box('frame', 0.03, H - 0.25, 0.02, -L / 2 - 0.02, 1.2 + H / 2, s * 0.02);
    k.bar('fin', [-L / 2 - 0.05, 1.3, s], [-L / 2 - 0.05, H + 1.0, s], 0.02, 6);
  }
  k.box('red', 0.04, 0.12, W * 0.9, -L / 2 - 0.02, 0.98, 0);
  axles(k, -L / 2 + 2.4);
  landingLegs(k, L / 2 - 2.6);
  k.solid(L, H + 1.1, W, 0, (H + 1.1) / 2, 0);
}

export function flatTrailer(k, { L = 14.6, W = 2.5, load = null } = {}) {
  k.box(Y.wood, L, 0.12, W, 0, 1.32, 0);
  for (const s of [-1, 1]) {
    k.beam('frame', [-L / 2, 1.05, s * 0.5], [L / 2, 1.05, s * 0.5], 0.4);
    k.box('frame', L, 0.16, 0.06, 0, 1.3, (s * W) / 2);
  }
  axles(k, -L / 2 + 2.2);
  landingLegs(k, L / 2 - 3);
  if (load) k.at(0, 1.38, 0, 0, () => load(k));
  k.solid(L, 1.5, W, 0, 0.75, 0);
}

export function mixerTruck(k) {
  tractorCab(k, 2.6, 'boxWhite');
  k.box('dark', 6, 0.28, 0.9, -0.8, 0.95, 0);
  for (const x of [-1.6, -2.9]) for (const s of [-1, 1]) wheel(k, x, 0.5, s * 1.0, 0.5, 0.5, 'fin');
  const p = [[0.3, -2.4], [0.75, -2.2], [1.18, -0.6], [1.2, 0.5], [0.7, 1.9], [0.5, 2.3]].map((q) => V2(...q));
  k.put(Y.boxWhite, new THREE.LatheGeometry(p, 24).rotateZ(Math.PI / 2 - 0.22).translate(-1.4, 2.5, 0));
  for (const s of [-1, 1]) k.bar('frame', [-3.4, 1.1, s * 0.6], [-3.4, 2.7, s * 0.4], 0.07, 6);
  k.put('frame', new THREE.BoxGeometry(1.6, 0.1, 0.5).rotateZ(0.9).translate(-4.3, 1.9, 0));
  k.solid(9, 3.4, 2.5, 0, 1.7, 0);
}

/** ISO container or office box standing on the ground. */
export function container(k, { mat = 'boxGrey', L = 6.06, W = 2.44, H = 2.59, office = false, open = false } = {}) {
  const M = Y[mat];
  k.box('frame', L, 0.16, W, 0, 0.1, 0);
  const sheet = 'frame';
  for (const s of [-1, 1]) {
    k.box(M, L - 0.1, H - 0.2, 0.05, 0, H / 2 + 0.05, s * (W / 2 - 0.05));
    const n = Math.round(L / 0.28);
    if (!office) for (let i = 0; i < n; i++) k.box(M, 0.14, H - 0.34, 0.05, -L / 2 + ((i + 0.5) * L) / n, H / 2 + 0.05, s * (W / 2 - 0.012));
  }
  for (const s of [-1, 1]) {
    k.box(M, 0.05, H - 0.2, W - 0.1, s * (L / 2 - 0.05), H / 2 + 0.05, 0);
    for (const q of [-1, 1]) k.box(M, 0.14, H, 0.14, s * (L / 2 - 0.06), H / 2 + 0.05, q * (W / 2 - 0.06));
  }
  if (!open) k.box(M, L, 0.08, W, 0, H + 0.03, 0);
  else k.box(Y.gravel, L - 0.2, 0.1, W - 0.2, 0, H * 0.62, 0);
  if (office) {
    k.box('frame', L + 0.1, 0.1, W + 0.1, 0, H + 0.08, 0);
    const n = Math.max(2, Math.round(L / 3));
    for (let i = 0; i < n; i++) {
      const x = -L / 2 + ((i + 0.5) * L) / n;
      for (const s of [-1, 1]) {
        if (i === 1 && s > 0) {
          k.box('sheetGrey', 0.95, 2.05, 0.05, x, 1.2, s * (W / 2));
          k.box('grating', 1.3, 0.06, 1.2, x, 0.3, s * (W / 2 + 0.6));
          for (let j = 0; j < 2; j++) k.box('grating', 1.1, 0.05, 0.28, x, 0.2 - j * 0.1, s * (W / 2 + 1.3 + j * 0.28));
          k.rail('frame', [[x - 0.65, 0.33, s * (W / 2 + 0.1)], [x - 0.65, 0.33, s * (W / 2 + 1.2)]]);
          continue;
        }
        k.box('frame', 1.2, 0.95, 0.05, x, 1.65, s * (W / 2));
        k.box('glass', 1.08, 0.83, 0.06, x, 1.65, s * (W / 2 + 0.005));
      }
    }
    k.box('sheetWhite', 0.4, 0.75, 0.8, L / 2 + 0.2, 1.5, 0);
    k.box('dark', 0.02, 0.5, 0.6, L / 2 + 0.41, 1.5, 0);
    for (let i = 0; i <= 4; i++) for (const s of [-1, 1]) k.box('concrete', 0.4, 0.3, 0.4, -L / 2 + 0.3 + (i * (L - 0.6)) / 4, 0, s * (W / 2 - 0.3));
  } else {
    for (const z of [-0.55, -0.2, 0.2, 0.55]) k.bar(sheet, [-L / 2 - 0.03, 0.25, z], [-L / 2 - 0.03, H - 0.1, z], 0.02, 6);
    k.box('dark', 0.02, H - 0.25, 0.02, -L / 2 - 0.02, H / 2 + 0.05, 0);
  }
  k.solid(L, H, W, 0, H / 2, 0);
}

export function generator(k, { mat = 'boxGrey', L = 4.4, W = 1.7, H = 2.0, towed = true } = {}) {
  const M = Y[mat];
  const y = towed ? 0.55 : 0.12;
  k.box('dark', L, 0.2, W, 0, y, 0);
  k.box(M, L, H, W, 0, y + H / 2 + 0.1, 0);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) k.box('dark', 0.015, H * 0.8, 0.02, -L / 2 + ((i + 1) * L) / 4, y + H / 2 + 0.1, s * (W / 2 + 0.005));
    for (let i = 0; i < 9; i++) k.box('dark', L * 0.2, 0.04, 0.03, -L * 0.36, y + 0.5 + i * 0.13, s * (W / 2 + 0.01));
    k.box('yellow', 0.3, 0.2, 0.01, L * 0.12, y + H * 0.8, s * (W / 2 + 0.008));
  }
  for (let i = 0; i < 10; i++) k.box('dark', 0.03, 0.05, W * 0.8, L / 2 + 0.01, y + 0.45 + i * 0.13, 0);
  k.pipe('dark', [[-L * 0.3, y + H, 0], [-L * 0.3, y + H + 0.45, 0], [-L * 0.3 - 0.2, y + H + 0.55, 0]], 0.09, 0.12, 10);
  if (towed) {
    for (const x of [-0.35, 0.35]) for (const s of [-1, 1]) wheel(k, x, 0.34, s * (W / 2 + 0.02), 0.34, 0.2, 'fin');
    k.bar('dark', [L / 2, 0.5, 0.5], [L / 2 + 1.1, 0.45, 0], 0.05, 6);
    k.bar('dark', [L / 2, 0.5, -0.5], [L / 2 + 1.1, 0.45, 0], 0.05, 6);
    k.bar('frame', [L / 2 + 0.9, 0.0, 0], [L / 2 + 0.9, 0.7, 0], 0.04, 6);
  }
  k.solid(L, H + y, W, 0, (H + y) / 2, 0);
}

/** Towable light tower with four lamps on a telescoping mast. */
export function lightTower(k, { h = 8 } = {}) {
  generator(k, { mat: 'boxWhite', L: 2.2, W: 1.2, H: 1.1 });
  k.bar('frame', [0, 1.6, 0], [0, h * 0.6, 0], 0.07, 4);
  k.bar('frame', [0, h * 0.5, 0], [0, h, 0], 0.05, 4);
  k.box('frame', 0.08, 0.08, 1.7, 0, h, 0);
  for (const z of [-0.75, -0.25, 0.25, 0.75]) {
    k.put('dark', new THREE.BoxGeometry(0.16, 0.3, 0.42).rotateZ(-0.5).translate(0.12, h + 0.1, z));
    k.put('lamp', new THREE.BoxGeometry(0.02, 0.24, 0.36).rotateZ(-0.5).translate(0.2, h + 0.06, z));
  }
  for (const s of [-1, 1]) for (const x of [-0.9, 0.9]) k.bar('frame', [x, 0.5, s * 0.6], [x * 1.3, 0.02, s * 1.5], 0.035, 6);
}

/** Side-by-side utility cart. */
export function cart(k, { mat = 'frameGreen' } = {}) {
  const M = Y[mat];
  for (const x of [0.95, -0.95]) for (const s of [-1, 1]) wheel(k, x, 0.32, s * 0.62, 0.32, 0.24);
  k.box(M, 2.6, 0.32, 1.25, 0, 0.55, 0);
  k.put(M, new THREE.BoxGeometry(0.75, 0.3, 1.25).translate(1.05, 0.82, 0));
  k.box('dark', 0.45, 0.45, 1.15, -0.05, 0.85, 0);
  k.box(M, 1.0, 0.3, 1.3, -0.95, 0.9, 0);
  k.box('dark', 0.9, 0.04, 1.15, -0.95, 1.03, 0);
  for (const s of [-1, 1]) {
    k.bar('dark', [0.75, 0.9, s * 0.6], [0.35, 1.85, s * 0.6], 0.03, 6);
    k.bar('dark', [-0.42, 0.9, s * 0.6], [-0.42, 1.85, s * 0.6], 0.03, 6);
  }
  k.box('dark', 0.95, 0.05, 1.3, -0.04, 1.88, 0);
  lamps(k, 1.42, 0.85, [-0.45, 0.45]);
  k.solid(2.9, 1.8, 1.4, 0, 0.9, 0);
}

/* ----------------------------------------------------- stores and furniture */

export function pallet(k, x = 0, z = 0, y = 0) {
  for (let i = 0; i < 6; i++) k.box(Y.wood, 1.2, 0.025, 0.11, x, y + 0.13, z - 0.44 + i * 0.176);
  for (const s of [-0.5, 0, 0.5]) k.box(Y.wood, 0.1, 0.1, 1.0, x + s, y + 0.06, z);
}

export function palletLoad(k, rng, kind = Math.floor(rng() * 5)) {
  pallet(k);
  const h = 0.5 + rng() * 0.8;
  if (kind === 0) for (let i = 0; i < 4; i++) k.box(Y.boxWhite, 1.1, h / 4 - 0.02, 0.92, 0, 0.15 + (i + 0.5) * (h / 4), 0);
  else if (kind === 1) k.box('dark', 1.1, h, 0.9, 0, 0.15 + h / 2, 0);
  else if (kind === 2) for (const a of [-0.28, 0.28]) for (const b of [-0.24, 0.24]) k.put(rng() < 0.5 ? 'blue' : 'dark', cyl(0.27, 0.27, 0.88, 14).translate(a, 0.58, b));
  else if (kind === 3) { // tote in a cage
    k.box('white', 1.05, 0.95, 0.9, 0, 0.65, 0);
    for (let i = 0; i < 5; i++) k.box('frame', 1.12, 0.03, 0.97, 0, 0.22 + i * 0.23, 0);
    for (const a of [-0.55, -0.18, 0.18, 0.55]) for (const b of [-0.48, 0.48]) k.box('frame', 0.03, 1.0, 0.02, a, 0.65, b);
  } else for (let i = 0; i < 3; i++) k.box(Y.wood, 1.1 - i * 0.1, 0.28, 0.85, 0, 0.3 + i * 0.3, 0);
  k.solid(1.2, 1.2, 1, 0, 0.6, 0);
}

export function pipeStack(k, { n = 5, L = 6, r = 0.16, mat = 'frame' } = {}) {
  for (const x of [-L * 0.32, L * 0.32]) k.box(Y.wood, 0.14, 0.14, n * 2 * r + 0.3, x, 0.07, 0);
  for (let j = 0; j < Math.min(n, 4); j++) for (let i = 0; i < n - j; i++) k.put(mat, new THREE.CylinderGeometry(r, r, L, 10, 1, r < 0.1).rotateZ(Math.PI / 2).translate(((i * 7 + j * 3) % 5) * 0.04, 0.14 + r + j * r * 1.74, (i - (n - j - 1) / 2) * 2 * r));
  k.solid(L, 1.2, n * 2 * r, 0, 0.6, 0);
}

export function bundle(k, rng, { L = 8, W = 1, H = 0.35, mat = Y.rebar, bars = 40, r = 0.018 } = {}) {
  for (const x of [-L * 0.36, 0, L * 0.36]) k.box(Y.wood, 0.12, 0.12, W + 0.2, x, 0.06, 0);
  for (let i = 0; i < bars; i++) k.bar(mat, [-L / 2 + rng() * 0.3, 0.14 + rng() * H, (rng() - 0.5) * W], [L / 2 - rng() * 0.3, 0.14 + rng() * H, (rng() - 0.5) * W], r, 4);
}

export function plates(k, { L = 6, W = 2.4, n = 3, mat = Y.rust } = {}) {
  for (let i = 0; i < n; i++) k.box(mat, L, 0.1, W, i * 0.05, 0.06 + i * 0.11, i * 0.04);
}

export function timber(k, rng, { L = 3.6, W = 1.2, H = 0.9 } = {}) {
  for (const x of [-L * 0.3, L * 0.3]) k.box(Y.wood, 0.1, 0.1, W, x, 0.05, 0);
  const rows = Math.round(H / 0.1), cols = Math.round(W / 0.15);
  for (let j = 0; j < rows; j++) {
    const l = L - rng() * 0.12;
    k.box(Y.wood, l, 0.088, cols * 0.15 - 0.01, (rng() - 0.5) * 0.12, 0.15 + j * 0.1, 0);
  }
  for (let i = 1; i < cols; i++) for (const s of [-1, 1]) k.box('dark', 0.01, rows * 0.1, 0.012, s * (L / 2 + 0.005), 0.1 + rows * 0.05, -W / 2 + i * 0.15);
  k.solid(L, 1.1, W, 0, 0.55, 0);
}

/** Wall-form panels standing in a rack: plywood face, steel walers behind. */
export function formPanel(k, L, H, mat = Y.wood) {
  k.box(mat, L, H, 0.05, 0, H / 2, 0);
  for (let i = 0; i <= Math.round(H / 0.6); i++) k.box(Y.craneYellow, L, 0.09, 0.09, 0, 0.1 + (i * (H - 0.2)) / Math.round(H / 0.6), -0.07);
  for (let i = 0; i <= Math.round(L / 1.2); i++) k.box(Y.craneYellow, 0.07, H, 0.14, -L / 2 + 0.05 + (i * (L - 0.1)) / Math.round(L / 1.2), H / 2, -0.16);
}

export function barrel(k) { // striped channelizer drum
  k.put('rubber', cyl(0.42, 0.44, 0.09, 12).translate(0, 0.045, 0));
  for (let i = 0; i < 5; i++) k.put(i % 2 ? 'white' : Y.hiVisOrange, cyl(0.235 - i * 0.004, 0.24 - i * 0.004, 0.19, 14).translate(0, 0.18 + i * 0.19, 0));
  k.box('dark', 0.16, 0.05, 0.04, 0, 1.13, 0);
}

export function cone(k, x, z) {
  k.box(Y.hiVisOrange, 0.36, 0.04, 0.36, x, 0.02, z);
  k.put(Y.hiVisOrange, cyl(0.03, 0.14, 0.68, 12).translate(x, 0.38, z));
  k.put('white', cyl(0.068, 0.092, 0.14, 12).translate(x, 0.46, z));
}

export function drum(k) { // 200 litre steel drum
  k.put('blue', cyl(0.286, 0.286, 0.86, 20).translate(0, 0.44, 0));
  for (const y of [0.02, 0.3, 0.58, 0.86]) k.put('blue', cyl(0.298, 0.298, 0.035, 20).translate(0, y, 0));
  k.put('dark', cyl(0.27, 0.27, 0.012, 20).translate(0, 0.872, 0));
  k.put('frame', cyl(0.035, 0.035, 0.03, 8).translate(0.17, 0.885, 0));
}

export function bin(k) { // wheeled rubbish bin
  const s = new THREE.Shape([V2(-0.25, 0.1), V2(0.22, 0.06), V2(0.29, 0.98), V2(-0.29, 0.98)]);
  k.put('green', new THREE.ExtrudeGeometry(s, { depth: 0.58, bevelEnabled: false }).translate(0, 0, -0.29));
  k.box('green', 0.66, 0.06, 0.66, 0, 1.02, 0);
  for (const z of [-0.25, 0.25]) k.put('rubber', cyl(0.1, 0.1, 0.05, 14).rotateX(Math.PI / 2).translate(-0.24, 0.1, z));
}

export function stopSign(k) { // folding sign on a stand
  for (const z of [-0.45, 0.45]) for (const e of [-1, 1]) k.bar('frame', [e * 0.28, 0, z], [e * 0.02, 1.0, z], 0.014, 6);
  k.put(Y.hiVisOrange, new THREE.BoxGeometry(0.02, 0.8, 1.1).rotateZ(0.2).translate(0.13, 0.68, 0));
  k.put('white', new THREE.BoxGeometry(0.022, 0.14, 0.8).rotateZ(0.2).translate(0.13, 0.7, 0));
  k.box('dark', 0.5, 0.05, 0.16, 0, 0.03, 0);
}

export function jersey(k, L = 3) {
  const s = new THREE.Shape([V2(-0.3, 0), V2(0.3, 0), V2(0.3, 0.08), V2(0.12, 0.33), V2(0.08, 0.82), V2(-0.08, 0.82), V2(-0.12, 0.33), V2(-0.3, 0.08)]);
  k.put('concrete', new THREE.ExtrudeGeometry(s, { depth: L - 0.05, bevelEnabled: false }).translate(0, 0, -L / 2 + 0.025).rotateY(Math.PI / 2));
  k.solid(L, 1.2, 0.6, 0, 0.6, 0);
}

export function vaultPad(k, s = 2.7) { // precast vault lid with a round hatch
  k.box('concrete', s, 1.6, s, 0, -0.55, 0);
  k.put('dark', cyl(0.46, 0.46, 0.05, 24).translate(0, 0.27, 0));
  k.put('frame', new THREE.TorusGeometry(0.47, 0.03, 6, 24).rotateX(Math.PI / 2).translate(0, 0.28, 0));
  for (const a of [-1, 1]) for (const b of [-1, 1]) k.pipe('frame', [[a * s * 0.36 - 0.1, 0.24, b * s * 0.36], [a * s * 0.36 - 0.1, 0.36, b * s * 0.36], [a * s * 0.36 + 0.1, 0.36, b * s * 0.36], [a * s * 0.36 + 0.1, 0.24, b * s * 0.36]], 0.014, 0.05, 5);
}

export function toilet(k) {
  k.box(Y.skyBlue, 1.12, 2.15, 1.12, 0, 1.17, 0);
  k.box('dark', 1.2, 0.12, 1.2, 0, 0.06, 0);
  k.box('white', 0.03, 1.85, 0.72, 0.565, 1.15, 0);
  k.box('white', 1.18, 0.14, 1.18, 0, 2.3, 0);
  k.bar('dark', [-0.4, 2.3, 0.4], [-0.4, 2.6, 0.4], 0.05, 8);
}

export function dumpster(k, { mat = 'boxBlue', L = 6 } = {}) {
  const M = Y[mat];
  const s = new THREE.Shape([V2(-L / 2 + 0.5, 0.2), V2(L / 2, 0.2), V2(L / 2, 1.6), V2(-L / 2, 1.6)]);
  for (const z of [-1.15, 1.09]) k.put(M, new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false }).translate(0, 0, z));
  k.box(M, L - 0.5, 0.06, 2.3, 0.25, 0.23, 0);
  k.box(M, 0.06, 1.4, 2.3, L / 2, 0.9, 0);
  k.put(M, new THREE.BoxGeometry(0.06, 1.5, 2.3).rotateZ(0.34).translate(-L / 2 + 0.25, 0.9, 0));
  for (let i = 0; i < 7; i++) for (const q of [-1, 1]) k.box(M, 0.09, 1.35, 0.09, -L / 2 + 0.9 + i * ((L - 1.2) / 6), 0.92, q * 1.18);
  k.box(Y.wood, L - 1.1, 0.5, 2.1, 0.3, 1.05, 0);
  k.solid(L, 1.6, 2.4, 0, 0.8, 0);
}

export function spool(k, r = 0.9, w = 0.8) {
  for (const s of [-1, 1]) k.put(Y.wood, cyl(r, r, 0.07, 26).rotateX(Math.PI / 2).translate(0, r, (s * w) / 2));
  k.put('cable', cyl(r * 0.72, r * 0.72, w - 0.08, 24).rotateX(Math.PI / 2).translate(0, r, 0));
}

/** Shade umbrella over a round table with four stools. */
export function umbrella(k, rng) {
  const R = 1.15;
  k.put(Y.boxGrey, new THREE.ConeGeometry(R, 0.42, 8, 1).translate(0, 2.55, 0));
  k.bar('frame', [0, 0, 0], [0, 2.7, 0], 0.025, 8);
  k.put('frame', cyl(0.55, 0.55, 0.04, 20).translate(0, 0.74, 0));
  k.put('dark', cyl(0.3, 0.34, 0.08, 16).translate(0, 0.04, 0));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + rng() * 0.4;
    k.put('frame', cyl(0.18, 0.18, 0.04, 12).translate(Math.cos(a) * 0.95, 0.46, Math.sin(a) * 0.95));
    k.bar('frame', [Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95], [Math.cos(a) * 0.95, 0.46, Math.sin(a) * 0.95], 0.03, 6);
  }
}

/** Heap of loose ground, irregular and with a slumped edge. */
export function mound(k, rng, { r = 5, h = 2, mat = Y.dirt, sx = 1, sz = 1 } = {}) {
  const rings = 12, seg = 40;
  const ph = [rng() * 6, rng() * 6, rng() * 6];
  const pos = [], idx = [];
  for (let j = 0; j <= rings; j++) {
    for (let i = 0; i < seg; i++) {
      const a = (i / seg) * TAU;
      const wob = 1 + 0.13 * Math.sin(2 * a + ph[0]) + 0.08 * Math.sin(3 * a + ph[1]) + 0.04 * Math.sin(7 * a + ph[2]);
      const t = j / rings;
      const y = h * (1 - THREE.MathUtils.smoothstep(t, 0, 1)) * (0.92 + 0.16 * Math.sin(a * 3 + t * 9 + ph[1]) * t) + (j < rings ? (rng() - 0.5) * 0.1 : -0.12);
      pos.push(Math.cos(a) * r * t * wob * sx, y, Math.sin(a) * r * t * wob * sz);
      if (j < rings) {
        const p = j * seg + i, q = j * seg + ((i + 1) % seg);
        idx.push(p, q, p + seg, q, q + seg, p + seg);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const uv = new Float32Array((pos.length / 3) * 2);
  for (let i = 0; i < pos.length / 3; i++) uv.set([pos[i * 3] / 7, pos[i * 3 + 2] / 7], i * 2);
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  k.put(mat, g, { uv: true });
  k.solid(r * sx, h * 0.8, r * sz, 0, h * 0.4, 0);
}

/** Road sign on a post, facing +X. */
export function sign(k, { w = 0.75, h = 0.9, mat = 'white', diamond = false, y = 2.1 } = {}) {
  k.box('frame', 0.05, y + h / 2, 0.05, 0, (y + h / 2) / 2, 0);
  const g = new THREE.BoxGeometry(0.02, h, w);
  if (diamond) g.rotateX(Math.PI / 4);
  k.put(mat, g.translate(0.04, y, 0));
}

export { beacon, cabin, ram };
