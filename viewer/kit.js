/* Construction kit for ground equipment that is looked at from a few metres:
 * pipes with real bends, bolted flanges, valves, ladders, stairs, handrails,
 * corrugated sheds and weathered tanks.
 *
 * Pieces are collected per material and merged into one mesh each, so a whole
 * tank farm costs a dozen draw calls.  Texture coordinates are in metres: every
 * texture says how many metres one tile covers.
 */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from './materials.js';
import { paint } from './olm.js';

export const TAU = Math.PI * 2;
const V = (a) => new THREE.Vector3(...a);
const UP = new THREE.Vector3(0, 1, 0);

/* ------------------------------------------------------------- materials */

function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  return c;
}

function texture(c, srgb, repeat = 1) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat, repeat);
  t.anisotropy = 8;
  return t;
}

/** Tangent-space normal map from a height function h(u, v), tiling 0..1. */
function normalMap(w, h, height, strength) {
  return canvas(w, h, (g) => {
    const d = g.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (height((x + 1) / w, y / h) - height((x - 1) / w, y / h)) * strength;
        const dy = (height(x / w, (y - 1) / h) - height(x / w, (y + 1) / h)) * strength;
        const l = Math.hypot(dx, dy, 1);
        const i = (y * w + x) * 4;
        d.data[i] = 127.5 - (dx / l) * 127.5;
        d.data[i + 1] = 127.5 - (dy / l) * 127.5;
        d.data[i + 2] = 127.5 + (1 / l) * 127.5;
        d.data[i + 3] = 255;
      }
    }
    g.putImageData(d, 0, 0);
  });
}

/* Tank shell: one tile is 12 m of length (across) by one full turn (up).
 * The top of the tank sits a quarter of the way down the canvas, so rain
 * streaks run away from that line and grime collects half a turn from it. */
function tankSkin(rng) {
  const W = 2048;
  const H = 1024;
  const top = H * 0.25;
  const map = canvas(W, H, (g) => {
    g.fillStyle = '#eceae4';
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 260; i++) { // faint patches of older and newer paint
      const x = rng() * W, y = rng() * H, r = 40 + rng() * 170;
      const k = rng() < 0.55 ? '150,140,120' : '255,255,252';
      for (const dx of [0, W, -W]) {
        for (const dy of [0, H, -H]) {
          const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
          gr.addColorStop(0, `rgba(${k},0.055)`);
          gr.addColorStop(1, `rgba(${k},0)`);
          g.fillStyle = gr;
          g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
        }
      }
    }
    for (let y = 0; y < H; y++) { // dusty underside, road spray on the flanks
      const a = Math.abs((((y - top) / H + 1.5) % 1) - 0.5) * 2; // 0 top, 1 bottom
      g.fillStyle = `rgba(112,98,76,${0.2 * a ** 3})`;
      g.fillRect(0, y, W, 1);
    }
    const streak = (x, from, len, w, col, alpha) => {
      for (const s of [1, -1]) {
        if (rng() < 0.35) continue;
        const y0 = top + s * from;
        for (const wrap of [0, H]) {
          const gr = g.createLinearGradient(0, y0 + wrap, 0, y0 + s * len + wrap);
          gr.addColorStop(0, `rgba(${col},0)`);
          gr.addColorStop(0.15, `rgba(${col},${alpha})`);
          gr.addColorStop(1, `rgba(${col},0)`);
          g.fillStyle = gr;
          g.fillRect(x, Math.min(y0, y0 + s * len) + wrap, w, len);
        }
      }
    };
    for (let i = 0; i < 420; i++) {
      const rust = rng() < 0.1;
      streak(rng() * W, 10 + rng() * 180, 90 + rng() * 260, 1 + rng() * (rust ? 3 : 7), rust ? '132,74,36' : '92,84,70', rust ? 0.2 : 0.09);
    }
    for (let k = 0; k < 4; k++) { // a girth weld every 3 m, staggered seams between
      const x = k * 512;
      g.fillStyle = 'rgba(88,82,72,0.30)';
      g.fillRect(x, 0, 3, H);
      g.fillStyle = 'rgba(255,255,255,0.5)';
      g.fillRect(x + 3, 0, 2, H);
      g.fillStyle = 'rgba(88,82,72,0.22)';
      g.fillRect(x, top + (k % 2 ? 150 : -120), 512, 2);
      for (let i = 0; i < 40; i++) streak(x + rng() * 6, rng() * 220, 40 + rng() * 120, 2 + rng() * 5, '120,84,54', 0.1);
    }
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `rgba(${rng() < 0.7 ? '96,86,70' : '255,255,255'},${0.05 + rng() * 0.12})`;
      g.fillRect(rng() * W, rng() * H, 1 + rng() * 2, 1 + rng() * 2);
    }
  });
  const bump = canvas(1024, 512, (g, w, h) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 300; i++) { // plates are never quite flat
      const x = rng() * w, y = rng() * h, r = 20 + rng() * 60;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      const k = rng() < 0.5 ? 0 : 255;
      gr.addColorStop(0, `rgba(${k},${k},${k},0.05)`);
      gr.addColorStop(1, `rgba(${k},${k},${k},0)`);
      g.fillStyle = gr;
      g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    g.fillStyle = '#e0e0e0';
    for (let k = 0; k < 4; k++) {
      g.fillRect(k * 256, 0, 2.5, h);
      g.fillRect(k * 256, h * 0.25 + (k % 2 ? 75 : -60), 256, 1.5);
    }
  });
  return { map: texture(map, true), bumpMap: texture(bump, false) };
}

/* Insulated pipe: metal jacket with a clamping band every metre (tile 7 m). */
function jacket(rng, base) {
  return canvas(1024, 256, (g, W, H) => {
    g.fillStyle = base;
    g.fillRect(0, 0, W, H);
    const m = W / 7;
    for (let k = 0; k < 7; k++) {
      g.fillStyle = `rgba(${rng() < 0.5 ? '0,0,0' : '255,255,255'},${rng() * 0.09})`;
      g.fillRect(k * m, 0, m, H);
      g.fillStyle = 'rgba(30,30,30,0.45)';
      g.fillRect(k * m, 0, 2, H);
      g.fillStyle = 'rgba(255,255,255,0.4)';
      g.fillRect(k * m + 2, 0, 5, H);
      g.fillStyle = 'rgba(30,30,30,0.25)';
      g.fillRect(k * m + 7, 0, 1.5, H);
    }
    for (let i = 0; i < 900; i++) {
      g.fillStyle = `rgba(${rng() < 0.6 ? '60,50,40' : '255,255,255'},${rng() * 0.12})`;
      g.fillRect(rng() * W, rng() * H, 2 + rng() * 30, 1 + rng() * 2);
    }
  });
}

/* Precast or poured concrete with form lines, tie holes and water stains. */
function formwork(rng, base) {
  return canvas(1024, 1024, (g, W) => {
    const m = W / 7;
    g.fillStyle = base;
    g.fillRect(0, 0, W, W);
    for (let i = 0; i < 700; i++) {
      const x = rng() * W, y = rng() * W, r = 10 + rng() * 80;
      const k = rng() < 0.5 ? '255,250,238' : '70,60,48';
      for (const dx of [0, W, -W]) {
        const gr = g.createRadialGradient(x + dx, y, 0, x + dx, y, r);
        gr.addColorStop(0, `rgba(${k},0.07)`);
        gr.addColorStop(1, `rgba(${k},0)`);
        g.fillStyle = gr;
        g.fillRect(x + dx - r, y - r, 2 * r, 2 * r);
      }
    }
    for (let i = 0; i < 240; i++) {
      const x = rng() * W, y = rng() * W, h = 40 + rng() * 260;
      const gr = g.createLinearGradient(0, y, 0, y + h);
      const k = rng() < 0.75 ? '62,54,44' : '240,235,225';
      gr.addColorStop(0, `rgba(${k},${0.05 + rng() * 0.13})`);
      gr.addColorStop(1, `rgba(${k},0)`);
      g.fillStyle = gr;
      g.fillRect(x, y, 1 + rng() * 7, h);
    }
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = rng() < 0.5 ? 'rgba(40,34,26,0.16)' : 'rgba(255,250,240,0.14)';
      const s = 0.8 + rng() * 2.2;
      g.fillRect(rng() * W, rng() * W, s, s);
    }
    g.fillStyle = 'rgba(50,42,32,0.30)';
    for (let k = 0; k < 7; k += 2.3334) g.fillRect(0, k * m, W, 2);
    for (let k = 0; k < 7; k += 1.75) g.fillRect(k * m, 0, 1.5, W);
    for (let x = 0; x < 4; x++) {
      for (let y = 0; y < 6; y++) {
        g.fillStyle = 'rgba(30,24,18,0.5)';
        g.beginPath();
        g.arc((x * 1.75 + 0.875) * m, (y * 1.1667 + 0.58) * m, 3.4, 0, TAU);
        g.fill();
      }
    }
  });
}

let cached = null;

/** Shared materials; textures cover 7 m per tile unless noted. */
export function kitMaterials() {
  if (cached) return cached;
  const rng = mulberry32(5150);
  const std = (o) => new THREE.MeshStandardMaterial({ envMapIntensity: 0.8, ...o });
  const wear = (map, o, bump = 0.4) => {
    const b = texture(map, false);
    return std({ map: texture(map, true), bumpMap: b, bumpScale: bump, ...o });
  };
  // 4 ribs a metre, trapezoid profile
  const rib = (u) => Math.min(1, Math.max(0, 1.6 - Math.abs((((u * 4) % 1) + 1) % 1 - 0.5) * 5));
  const ribMap = normalMap(256, 4, rib, 7);
  const ribs = texture(ribMap, false, 7);
  // expanded grating, 8 bars a metre
  const grate = canvas(128, 128, (g, w) => {
    g.fillStyle = '#5d6163';
    g.fillRect(0, 0, w, w);
    g.fillStyle = '#1b1c1d';
    for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) g.fillRect(x * 8 + 1.5, y * 32 + 2, 5.5, 28);
  });
  const sheet = (base) => {
    const m = paint(rng, base, { scorch: 0.15, metalness: 0.25, roughness: 0.55 });
    m.bumpMap = null;
    m.normalMap = ribs;
    m.normalScale.set(0.8, 0.8);
    return m;
  };
  cached = {
    tank: std({ ...tankSkin(rng), bumpScale: 0.6, roughness: 0.42, metalness: 0.05, vertexColors: true }),
    frame: paint(rng, '#6d7173', { scorch: 0.2, metalness: 0.45, roughness: 0.55 }), // galvanised steel
    dark: paint(rng, '#2e3133', { scorch: 0.2, metalness: 0.35, roughness: 0.6 }),
    steelCol: paint(rng, '#a39d90', { scorch: 0.3, metalness: 0.2, roughness: 0.65 }), // tan tower steel
    clad: paint(rng, '#141418', { scorch: 0.3, metalness: 0.1, roughness: 0.6, bump: 0.08 }),
    white: paint(rng, '#dcdad3', { scorch: 0.12, metalness: 0.1, roughness: 0.5 }),
    pipe: wear(jacket(rng, '#c3c6c7'), { metalness: 0.75, roughness: 0.36 }, 0.5),
    pipeWhite: wear(jacket(rng, '#e6e6e2'), { metalness: 0.05, roughness: 0.6 }, 0.4),
    concrete: wear(formwork(rng, '#aca596'), { roughness: 0.93, metalness: 0 }, 0.5),
    vessel: paint(rng, '#8d9395', { scorch: 0.25, metalness: 0.5, roughness: 0.45 }),
    fin: std({ color: 0xaeb4b6, metalness: 0.7, roughness: 0.45 }),
    yellow: paint(rng, '#c9991c', { scorch: 0.2, metalness: 0.2, roughness: 0.55 }),
    red: std({ color: 0x9c2a20, metalness: 0.2, roughness: 0.5 }),
    blue: std({ color: 0x27518c, metalness: 0.2, roughness: 0.5 }),
    green: std({ color: 0x2d5a3c, metalness: 0.2, roughness: 0.55 }),
    cable: std({ color: 0x17181a, roughness: 0.8 }),
    screen: std({ color: 0x4b524f, roughness: 0.95 }), // windscreen cloth on the road fence
    rubber: std({ color: 0x1d1c1b, roughness: 0.95 }),
    grating: std({ map: texture(grate, true, 7), metalness: 0.4, roughness: 0.6 }),
    sheetWhite: sheet('#d3d2cc'),
    sheetGrey: sheet('#8f9495'),
    sheetTan: sheet('#c0b5a0'),
    glass: std({ color: 0x0f1518, metalness: 0.2, roughness: 0.12, envMapIntensity: 1.3 }),
    lamp: std({ color: 0xf4f1e6, emissive: 0xfff3d6, emissiveIntensity: 0.35, roughness: 0.4 }),
  };
  cached.ribs = (tileMetres) => texture(ribMap, false, tileMetres);
  return cached;
}

/* -------------------------------------------------------------- geometry */

/** Texture coordinates along each face's main axis, one tile every 7 m. */
function metreUV(g) {
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    if (ay > ax && ay > az) uv.set([x / 7, z / 7], i * 2);
    else uv.set([(ax > az ? z : x) / 7, y / 7], i * 2);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** Tube along a list of points with rounded corners; uv in 7 m tiles. */
export function sweep(points, r, bend = r * 3, seg = 10) {
  const P = points.map((p) => (p.isVector3 ? p.clone() : V(p)));
  const path = [P[0]];
  for (let i = 1; i < P.length - 1; i++) {
    const a = P[i - 1].clone().sub(P[i]);
    const b = P[i + 1].clone().sub(P[i]);
    const la = a.length(), lb = b.length();
    a.divideScalar(la);
    b.divideScalar(lb);
    const half = Math.acos(THREE.MathUtils.clamp(a.dot(b), -1, 1)) / 2;
    if (half > 1.55) continue; // straight on
    const t = Math.min(bend / Math.tan(half), la * 0.48, lb * 0.48);
    const p0 = P[i].clone().addScaledVector(a, t);
    const p1 = P[i].clone().addScaledVector(b, t);
    // true arc: sweep about the bend centre
    const rad = t * Math.tan(half);
    const c = P[i].clone().add(a.clone().add(b).normalize().multiplyScalar(rad / Math.sin(half)));
    const u = p0.clone().sub(c), w = p1.clone().sub(c);
    const turn = Math.PI - 2 * half;
    const n = Math.max(2, Math.ceil(turn / 0.32));
    for (let k = 0; k <= n; k++) {
      const s = Math.sin(turn);
      path.push(c.clone().addScaledVector(u, Math.sin(turn * (1 - k / n)) / s).addScaledVector(w, Math.sin((turn * k) / n) / s));
    }
  }
  path.push(P[P.length - 1]);
  const T = path.map((p, i) => path[Math.min(i + 1, path.length - 1)].clone().sub(path[Math.max(i - 1, 0)]).normalize());
  const N = Math.abs(T[0].y) > 0.9 ? new THREE.Vector3(1, 0, 0) : UP.clone();
  const pos = [], nor = [], uv = [], idx = [];
  let run = 0;
  path.forEach((p, i) => {
    if (i) run += p.distanceTo(path[i - 1]);
    N.addScaledVector(T[i], -N.dot(T[i])).normalize();
    const B = T[i].clone().cross(N);
    for (let k = 0; k <= seg; k++) {
      const a = (k / seg) * TAU;
      const d = N.clone().multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
      pos.push(p.x + d.x * r, p.y + d.y * r, p.z + d.z * r);
      nor.push(d.x, d.y, d.z);
      uv.push(run / 7, k / seg);
      if (i && k) {
        const q = i * (seg + 1) + k;
        idx.push(q - seg - 2, q - 1, q - seg - 1, q - seg - 1, q - 1, q);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

export class Kit {
  constructor(name) {
    this.group = new THREE.Group();
    this.group.name = name;
    this.group.userData.solids = [];
    this.parts = new Map();
    this.stack = [new THREE.Matrix4()];
  }

  /** Run `fn` in a local frame at (x, y, z), turned by yaw about Y. */
  at(x, y, z, yaw, fn) {
    const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, y, z);
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(m));
    fn();
    this.stack.pop();
  }

  put(mat, geo, { uv = false, tint = null } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    if (!uv) metreUV(g);
    if (mat === 'tank') {
      const c = new Float32Array(g.attributes.position.count * 3);
      const t = tint || [1, 1, 1];
      for (let i = 0; i < c.length; i++) c[i] = t[i % 3];
      g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    } else g.deleteAttribute('color');
    g.applyMatrix4(this.stack[this.stack.length - 1]);
    if (!this.parts.has(mat)) this.parts.set(mat, []);
    this.parts.get(mat).push(g);
  }

  /** Walk-mode obstacle, given in the local frame. */
  solid(w, h, d, x, y, z) {
    const b = new THREE.Box3().setFromCenterAndSize(new THREE.Vector3(x, y, z), new THREE.Vector3(w, h, d));
    this.group.userData.solids.push(b.applyMatrix4(this.stack[this.stack.length - 1]));
  }

  box(mat, w, h, d, x, y, z, yaw = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    metreUV(g);
    if (yaw) g.rotateY(yaw);
    this.put(mat, g.translate(x, y, z), { uv: true });
  }

  /** Straight round or square bar. */
  bar(mat, a, b, r, seg = 8) {
    const A = V(a), B = V(b);
    const g = new THREE.CylinderGeometry(r, r, A.distanceTo(B), seg);
    if (seg === 4) g.rotateY(Math.PI / 4);
    metreUV(g);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, B.clone().sub(A).normalize()));
    const m = A.add(B).multiplyScalar(0.5);
    this.put(mat, g.translate(m.x, m.y, m.z), { uv: true });
  }

  pipe(mat, points, r, bend, seg) {
    this.put(mat, sweep(points, r, bend, seg), { uv: true });
  }

  /** I-section member from a to b, depth h. */
  beam(mat, a, b, h, side = false) {
    const A = V(a), B = V(b);
    const L = A.distanceTo(B);
    const dir = B.clone().sub(A).normalize();
    const z = Math.abs(dir.y) > 0.99 ? new THREE.Vector3(side ? 1 : 0, 0, side ? 0 : 1) : UP.clone().cross(dir).normalize();
    const y = dir.clone().cross(z).normalize().negate();
    const M = new THREE.Matrix4().makeBasis(dir, y, dir.clone().cross(y)).setPosition(A.add(B).multiplyScalar(0.5));
    const t = h * 0.08;
    for (const [hh, dd, yy] of [[h - 2 * t, t, 0], [t, h * 0.8, h / 2 - t / 2], [t, h * 0.8, -h / 2 + t / 2]]) {
      const g = new THREE.BoxGeometry(L, hh, dd).translate(0, yy, 0);
      metreUV(g);
      this.put(mat, g.applyMatrix4(M), { uv: true });
    }
  }

  /** Bolted flange pair across a pipe of radius r. */
  flange(p, axis, r, mat = 'frame') {
    const q = new THREE.Quaternion().setFromUnitVectors(UP, V(axis).normalize());
    const R = r * 1.55 + 0.03;
    const t = 0.03 + r * 0.12;
    for (const s of [-1, 1]) {
      const g = new THREE.CylinderGeometry(R, R, t, 16).translate(0, s * (t * 0.62), 0);
      this.put(mat, g.applyQuaternion(q).translate(...p));
    }
    const n = r > 0.12 ? 10 : 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const g = new THREE.BoxGeometry(0.022 + r * 0.1, t * 4, 0.022 + r * 0.1);
      const c = (r + R) / 2 + 0.01;
      this.put('dark', g.translate(Math.cos(a) * c, 0, Math.sin(a) * c).applyQuaternion(q).translate(...p));
    }
  }

  /** Valve on a pipe: a hand wheel, or an actuator can on a yoke. */
  valve(p, axis, r, kind = 'red') {
    const dir = V(axis).normalize();
    const g = new THREE.SphereGeometry(r * 1.45, 14, 10);
    this.put('vessel', g.translate(...p));
    for (const s of [-1, 1]) this.flange(V(p).addScaledVector(dir, s * r * 2).toArray(), axis, r);
    const [x, y, z] = p;
    const h = r * 2.6 + 0.25;
    this.bar('frame', [x, y, z], [x, y + h, z], Math.max(0.025, r * 0.3), 8);
    if (kind === 'can') {
      const w = r * 1.5 + 0.09;
      this.put('vessel', new THREE.CylinderGeometry(w, w, w * 1.5, 16).translate(x, y + h + w * 0.7, z));
      this.put('blue', new THREE.CylinderGeometry(w * 1.12, w * 1.12, 0.05, 16).translate(x, y + h + w * 0.7, z));
      this.put('dark', new THREE.BoxGeometry(w * 1.1, w * 0.8, w * 0.8).translate(x + w * 1.2, y + h + w * 0.4, z));
    } else {
      const R = r * 1.5 + 0.09;
      this.put(kind, new THREE.TorusGeometry(R, 0.018 + r * 0.05, 6, 20).rotateX(Math.PI / 2).translate(x, y + h, z));
      for (const a of [0, Math.PI / 3, -Math.PI / 3]) {
        const c = Math.cos(a) * R, s = Math.sin(a) * R;
        this.bar(kind, [x - c, y + h, z - s], [x + c, y + h, z + s], 0.014 + r * 0.03, 5);
      }
    }
  }

  /** Vertical ladder facing local +Z, with a safety cage when it is tall. */
  ladder(mat, x, z, y0, y1, face = 1) {
    for (const s of [-0.24, 0.24]) this.bar(mat, [x + s, y0, z], [x + s, y1 + 1.0, z], 0.026, 6);
    for (let y = y0 + 0.3; y < y1; y += 0.3) this.bar(mat, [x - 0.24, y, z], [x + 0.24, y, z], 0.014, 5);
    if (y1 - y0 < 5) return;
    const pts = [];
    for (let k = 0; k <= 8; k++) {
      const a = (k / 8) * Math.PI;
      pts.push([x + Math.cos(a) * 0.36, Math.sin(a) * 0.72 * face + z]);
    }
    for (let y = y0 + 2.3; y <= y1 + 0.95; y += 0.9) this.pipe(mat, pts.map(([a, b]) => [a, y, b]), 0.014, 0.2, 5);
    for (const k of [1, 2.7, 4, 5.3, 7]) {
      const a = (k / 8) * Math.PI;
      const c = [x + Math.cos(a) * 0.36, Math.sin(a) * 0.72 * face + z];
      this.bar(mat, [c[0], y0 + 2.3, c[1]], [c[0], y1 + 0.95, c[1]], 0.012, 5);
    }
  }

  /** Handrail along points, with posts, mid rail and toe board. */
  rail(mat, pts, h = 1.07) {
    for (let i = 1; i < pts.length; i++) {
      const a = V(pts[i - 1]), b = V(pts[i]);
      const n = Math.max(1, Math.round(a.distanceTo(b) / 1.5));
      for (const y of [h, h * 0.53]) this.bar(mat, [a.x, a.y + y, a.z], [b.x, b.y + y, b.z], 0.022, 6);
      this.bar(mat, [a.x, a.y + 0.07, a.z], [b.x, b.y + 0.07, b.z], 0.05, 4);
      for (let k = i === 1 ? 0 : 1; k <= n; k++) {
        const p = a.clone().lerp(b, k / n);
        this.bar(mat, [p.x, p.y, p.z], [p.x, p.y + h, p.z], 0.022, 6);
      }
    }
  }

  /** Straight flight from (x, y0, z) rising to y1 along +X. */
  stairs(mat, x, y0, z, y1, w = 0.9, pitch = 0.75) {
    const rise = y1 - y0;
    const run = rise / pitch;
    const n = Math.round(rise / 0.2);
    for (let i = 1; i <= n; i++) this.box('grating', run / n + 0.03, 0.035, w, x + (run * (i - 0.5)) / n, y0 + (rise * i) / n - 0.02, z);
    for (const s of [-1, 1]) {
      const zz = z + (s * w) / 2;
      this.beam(mat, [x, y0, zz], [x + run, y1, zz], 0.22);
      this.rail(mat, [[x, y0 + 0.1, zz], [x + run, y1 + 0.1, zz]], 1.0);
    }
    return run;
  }

  done(prefix = this.group.name) {
    const M = kitMaterials();
    for (const [key, geos] of this.parts) {
      const m = new THREE.Mesh(mergeVertices(mergeGeometries(geos), 1e-4), M[key] || key);
      m.name = `${prefix}_${typeof key === 'string' ? key : m.material.name || 'part'}`;
      m.castShadow = m.receiveShadow = true;
      this.group.add(m);
    }
    this.parts.clear();
    return this.group;
  }
}
