/* Hardware that real rockets have, shared by the ships of Tomorrow's Rockets:
 * painted tanks with weld rings, hinged flaps, folding legs, thruster pods,
 * hatches, cable covers and lettering. Metres, Y up, +Z the belly side. */
import * as THREE from 'three';
import { mulberry32 } from '../../materials.js';
import { flap, chine, gridFin } from '../parts.js';
import { bar, pt, sheet, merge, mark, mount, D2R } from './kit.js';

/** Paint over the same welded rings the steel ships have. */
export function paint(MAT, name, color, { rough = 0.5, metal = 0, coat = 0.25, bump = 1 } = {}) {
  const h = MAT.hull;
  const m = new THREE.MeshPhysicalMaterial({ name, color, roughness: rough, metalness: metal, clearcoat: coat, clearcoatRoughness: 0.35, envMapIntensity: 0.9 });
  if (bump && h.normalMap) { m.normalMap = h.normalMap; m.normalScale.copy(h.normalScale).multiplyScalar(bump); }
  return m;
}
/** Bare metal of another colour, brushed and welded like the steel. */
export const alloy = (MAT, name, color) => { const m = MAT.hull.clone(); m.name = name; m.color.set(color); return m; };

/** Smooth rounded nose from (R, y0) to the tip at y1; a smaller `b` is blunter. */
export const noseOf = (y0, y1, R, a = 1.9, b = 0.66) => (y) => R * Math.max(1 - Math.min(Math.max((y - y0) / (y1 - y0), 0), 1) ** a, 0) ** b;

/** Six-sided black tiles, a third of a metre across, no two quite alike. Needs
 *  texture coordinates in metres, as `patch` has them. */
let hexes = null;
export function tiles(name) {
  if (!hexes) {
    const [N, M, P] = [12, 14, 84]; // columns, rows, pixels a tile
    const [W, H] = [N * P, Math.round(M * P * 0.866)];
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const x = c.getContext('2d');
    x.fillStyle = '#0c0c0d'; x.fillRect(0, 0, W, H);
    const rng = mulberry32(977);
    const tone = Array.from({ length: N * M }, () => 44 + Math.round(9 * rng()));
    for (let j = -1; j <= M; j++) for (let i = -1; i <= N; i++) {
      const v = tone[((j + M) % M) * N + ((i + N) % N)];
      const [cx, cy] = [(i + 0.5 + (((j + M) % 2) * 0.5)) * P, ((j + 0.5) * H) / M];
      x.fillStyle = `rgb(${v},${v},${v + 2})`;
      x.beginPath();
      for (let k = 0; k < 6; k++) x.lineTo(cx + P * 0.545 * Math.sin((k * Math.PI) / 3), cy + P * 0.545 * Math.cos((k * Math.PI) / 3));
      x.fill();
    }
    const map = new THREE.CanvasTexture(c);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 16;
    map.repeat.set(1 / (N * 0.34), 1 / (M * 0.34 * 0.866));
    hexes = map;
  }
  return new THREE.MeshStandardMaterial({ name, map: hexes, roughness: 0.5, metalness: 0, envMapIntensity: 0.75 });
}

/** Hinged flaps at the sides, ±90°. rows: [y, chord, span, name]. */
export function flaps(g, MAT, rAt, rows, { face = MAT.fitting, back = MAT.fitting } = {}) {
  for (const [y, chord, len, name] of rows) for (const side of [1, -1]) {
    const h = mount(g, side * 90, rAt(y) - 0.02, y);
    h.rotateZ(Math.atan2(rAt(y - 0.5) - rAt(y + 0.5), 1));
    const cover = chine(MAT.fitting, 'HingeCover', chord + 0.8, 1.0, 0.46, 0.5);
    cover.position.y = -(chord + 0.8) / 2;
    const pivot = new THREE.Group();
    pivot.name = `${name}${side > 0 ? 'A' : 'B'}`;
    pivot.position.x = 0.3;
    pivot.add(flap({ chord, len, tipLow: 0.1, tipHigh: chord * 0.44, root: 0.62, tip: 0.24 }, side, face, back).panel);
    h.add(cover, pivot);
  }
}

/** Four-nozzle thruster pods let into the hull. list: [y, azimuth]. */
export function thrusters(g, mat, rAt, list) {
  const geo = [];
  for (const [y, az] of list) {
    const r = rAt(y);
    const put = (q) => geo.push(q.rotateY(az * D2R));
    put(new THREE.BoxGeometry(1.0, 0.8, 0.3).translate(0, y, r + 0.06));
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = new THREE.CylinderGeometry(0.07, 0.15, 0.26, 16);
      if (dx) n.rotateZ((dx * Math.PI) / 2); else if (dy > 0) n.rotateX(Math.PI);
      put(n.translate(dx * 0.58, y + dy * 0.48, r + 0.1));
    }
  }
  g.add(merge(geo, mat, 'Thrusters'));
}

/** Thin raised edge of a door or panel lying on the hull. */
export function frame(rAt, az, y, w, h, thick = 0.05, out = 0.02) {
  const q = w / 2 / rAt(y);
  const a = az * D2R;
  const list = [];
  const along = (a0, y0, a1, y1) => list.push(bar(pt(rAt(y0) + out, a0, y0), pt(rAt(y1) + out, a1, y1), thick, thick, 6));
  const n = Math.max(2, Math.round(w / 0.8));
  for (const yy of [y - h / 2, y + h / 2]) for (let i = 0; i < n; i++) along(a - q + (2 * q * i) / n, yy, a - q + (2 * q * (i + 1)) / n, yy);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) along(a + s * q, y - h / 2 + (h * i) / 4, a + s * q, y - h / 2 + (h * (i + 1)) / 4);
  return list;
}

/** Cable and pipe cover up the hull. */
export const raceway = (g, mat, az, r, y0, y1, w = 0.6) => mount(g, az, r, y0, chine(mat, 'Raceway', y1 - y0, w, 0.24, 1.0));

/** Lettering painted on the hull, reading up it. */
export function lettering(g, text, { rAt, az, y, size = 2, color = '#15181d' }) {
  const c = document.createElement('canvas');
  const x = c.getContext('2d');
  const f = 'bold 180px "Barlow", "Arial Narrow", Arial, sans-serif';
  x.font = f;
  c.width = Math.ceil(x.measureText(text).width + 40);
  c.height = 220;
  x.font = f; x.fillStyle = color; x.textBaseline = 'middle';
  x.fillText(text, 20, 116);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const [long, tall] = [(size * c.width) / 180, (size * 220) / 180];
  const m = new THREE.Mesh(sheet((u, v) => {
    const yy = y + (u - 0.5) * long;
    return pt(rAt(yy) + 0.03, az * D2R - ((v - 0.5) * tall) / rAt(yy), yy);
  }, 24, 10), new THREE.MeshStandardMaterial({ name: 'Lettering', map, transparent: true, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide, depthWrite: false }));
  m.name = 'Lettering';
  m.receiveShadow = true;
  g.add(m);
}

/** Legs that fold up flat against the hull: a tapered shell hinged low down and a
 *  telescopic strut. Returns set(down 0..1). */
export function foldingLegs(g, shellMat, steelMat, { n = 4, az = 45, r, hinge, foot, splay, wide = 1.5 }) {
  const drop = hinge + foot;
  const L = Math.hypot(splay, drop);
  const open = Math.PI / 2 + Math.atan2(drop, splay); // from straight up to its standing place
  const up = new THREE.Vector3(0, 1, 0);
  const set = [];
  for (let k = 0; k < n; k++) {
    const h = mount(g, az + (k * 360) / n, r, hinge);
    const leg = new THREE.Group();
    leg.name = `Leg${k + 1}`;
    h.add(leg);
    const s = new THREE.Shape([[-wide / 2, 0], [wide / 2, 0], [wide * 0.42, L * 0.55], [wide * 0.17, L - 0.25], [-wide * 0.17, L - 0.25], [-wide * 0.42, L * 0.55]].map(([x, y]) => new THREE.Vector2(x, y)));
    leg.add(merge([new THREE.ExtrudeGeometry(s, { depth: 0.26, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.07, bevelSegments: 3 }).rotateY(Math.PI / 2).translate(0.05, 0, 0)], shellMat, 'LegShell'));
    leg.add(merge([
      new THREE.CylinderGeometry(0.16, 0.16, wide + 0.3, 20).rotateX(Math.PI / 2).translate(0.16, 0, 0),
      new THREE.BoxGeometry(0.34, 0.3, wide * 0.9).translate(0.2, L - 0.15, 0),
      ...[-1, 1].map((q) => bar(new THREE.Vector3(0.28, 0.4, q * wide * 0.3), new THREE.Vector3(0.28, L - 0.6, q * wide * 0.12), 0.05)),
    ], steelMat, 'LegSteel'));
    const [outer, inner] = [0.19, 0.13].map((q) => { const m = mark(new THREE.Mesh(new THREE.CylinderGeometry(q, q, 1, 18).translate(0, 0.5, 0), steelMat)); h.add(m); return m; });
    const top = new THREE.Vector3(0.05, L * 0.52, 0);
    const way = new THREE.Vector3();
    set.push((down) => {
      const a = open * down;
      leg.rotation.z = -a;
      way.set(Math.sin(a) * L * 0.93, Math.cos(a) * L * 0.93, 0).sub(top);
      const far = way.length();
      way.normalize();
      outer.visible = inner.visible = down > 0.15;
      for (const m of [outer, inner]) { m.position.copy(top); m.quaternion.setFromUnitVectors(up, way); }
      outer.scale.y = Math.min(far * 0.55, L * 0.5);
      inner.scale.y = far;
    });
  }
  return (down) => set.forEach((f) => f(down));
}

/** Lattice fins near the top of a stage that comes down tail first. */
export function gridFins(g, mat, r, y, { az = 45, n = 4, size = 0.6 } = {}) {
  for (let k = 0; k < n; k++) {
    const f = gridFin(mat);
    f.scale.setScalar(size);
    mount(g, az + (k * 360) / n, r, y, f);
  }
}
