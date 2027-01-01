/* What the ships of Tomorrow's Rockets share: plated skins, lights, legs and
 * see-through fire. Metres, Y up, +Z the belly side.
 * pose(s) of these ships gets the whole state of flights/tomorrow.js plus t. */
import * as THREE from 'three';
import { mulberry32 } from '../../materials.js';
import { merge } from '../parts.js';
import { SKIN_H } from '../skin.js';
import { mark, TAU, D2R, mount } from '../hull.js';

export const ring = (y, r, tube, seg = 160, side = 14) => new THREE.TorusGeometry(r, tube, side, seg).rotateX(Math.PI / 2).translate(0, y, 0);
export const pt = (r, a, y) => new THREE.Vector3(r * Math.sin(a), y, r * Math.cos(a));

/** Tube through points. */
export const tube = (points, r, seg = 48, side = 8) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), seg, r, side);
/** Straight round bar between two points. */
export function bar(p, q, r, r2 = r, seg = 12) {
  const d = new THREE.Vector3().subVectors(q, p);
  const g = new THREE.CylinderGeometry(r2, r, d.length(), seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  return g.translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
}
/** Line of light or metal running up a turned hull. */
export const rib = (rAt, a, y0, y1, r, out = 0) => tube(Array.from({ length: 33 }, (_, i) => { const y = y0 + ((y1 - y0) * i) / 32; return pt(rAt(y) + out, a, y); }), r, 64, 6);

/* Plates of slightly different tone with seams and fasteners between them. */
function plates(seed, { cols, rows, tone, seam, rough, dots }) {
  const S = 1024;
  const rng = mulberry32(seed);
  const [map, rgh, bmp] = [0, 1, 2].map(() => { const c = document.createElement('canvas'); c.width = c.height = S; return c; });
  const [M, R, B] = [map, rgh, bmp].map((c) => c.getContext('2d'));
  const grey = (v) => { const q = Math.round(255 * Math.min(Math.max(v, 0), 1)); return `rgb(${q},${q},${q})`; };
  M.fillStyle = '#fff'; M.fillRect(0, 0, S, S);
  R.fillStyle = grey(rough); R.fillRect(0, 0, S, S);
  B.fillStyle = '#808080'; B.fillRect(0, 0, S, S);
  const h = S / rows;
  for (let j = 0; j < rows; j++) {
    const shift = Math.floor(rng() * cols) / cols + (j % 2) * 0.5 / cols;
    for (let i = 0; i < cols; i++) {
      const wide = rng() < 0.3 && i < cols - 1 ? 2 : 1;
      const [x, w] = [((i / cols + shift) % 1) * S, (wide * S) / cols];
      for (const dx of [0, -S]) {
        M.fillStyle = grey(1 - tone * rng()); M.fillRect(x + dx, j * h, w, h);
        R.fillStyle = grey(rough * (0.82 + 0.36 * rng())); R.fillRect(x + dx, j * h, w, h);
        M.strokeStyle = `rgba(0,0,0,${seam})`; B.strokeStyle = '#3a3a3a'; R.strokeStyle = grey(0.8);
        for (const g of [M, B, R]) { g.lineWidth = 3; g.strokeRect(x + dx, j * h, w, h); }
        if (dots) for (let k = 0; k < 12; k++) for (const y of [8, h - 8]) { B.fillStyle = '#b0b0b0'; B.fillRect(x + dx + (w * (k + 0.5)) / 12, j * h + y, 3, 3); }
      }
      if (wide === 2) i++;
    }
  }
  return [map, rgh, bmp].map((c, i) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (!i) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  });
}

/** Painted or polished metal in plates. tall: metres one repeat of it covers
 *  (`turned` measures v in units of `unit` metres). */
export function skin(name, color, { seed = 7, cols = 12, rows = 6, tone = 0.10, seam = 0.35, rough = 0.35, metal = 0.4, coat = 0.6, irid = 0, tall = 12, around = 2, env = 1.1, dots = true, unit = SKIN_H, bump = 0.5, side = THREE.FrontSide } = {}) {
  const [map, roughnessMap, bumpMap] = plates(seed, { cols, rows, tone, seam, rough, dots });
  for (const t of [map, roughnessMap, bumpMap]) t.repeat.set(around, unit / tall);
  return new THREE.MeshPhysicalMaterial({
    name, color, map, roughnessMap, bumpMap, bumpScale: bump, roughness: 1, metalness: metal, clearcoat: coat, clearcoatRoughness: 0.12,
    iridescence: irid, iridescenceIOR: 1.5, iridescenceThicknessRange: [160, 480], envMapIntensity: env, side,
  });
}
export const metal = (name, color, rough = 0.25, more = {}) => new THREE.MeshPhysicalMaterial({ name, color, roughness: rough, metalness: 1, envMapIntensity: 1.2, ...more });

/** Something that only shines. Set .color to brighten it; above 1 it blooms. */
export const glow = (name, color = 0xffffff) => new THREE.MeshBasicMaterial({ name, color });
export const shine = (mat, [r, g, b], k) => mat.color.setRGB(r * k, g * k, b * k);

const HEAD = '#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying vec3 vP, vN, vV; varying vec2 vUv;';
/** See-through fire on a closed shape: brightest where you look through most of it. */
export function plasma(name, { power = 2, streak = 0.5, flow = 3, scale = 1 } = {}) {
  return new THREE.ShaderMaterial({
    name, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: true,
    uniforms: { uColor: { value: new THREE.Color(1, 1, 1) }, uCore: { value: new THREE.Color(1, 1, 1) }, uT: { value: 0 } },
    vertexShader: `${HEAD}
      void main() { vP = position; vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv;
      #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>
      varying vec3 vP, vN, vV; varying vec2 vUv; uniform vec3 uColor, uCore; uniform float uT;
      float h(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float n(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main() {
        #include <logdepthbuf_fragment>
        float f = abs(dot(normalize(vN), normalize(vV)));
        vec3 q = vP * ${scale.toFixed(3)};
        float w = n(vec3(q.x * 3.0, q.y * 1.2 - uT * ${flow.toFixed(2)}, q.z * 3.0)) * 0.6 + n(vec3(q.x * 7.0, q.y * 3.0 + uT * ${(flow * 1.7).toFixed(2)}, q.z * 7.0)) * 0.4;
        float k = pow(f, ${power.toFixed(2)}) * (1.0 - ${streak.toFixed(2)} + ${(2 * streak).toFixed(2)} * w);
        gl_FragColor = vec4(mix(uColor, uCore, pow(f, ${(power * 3).toFixed(2)})) * k, 1.0);
      }`,
  });
}

/** Lit portholes in a row round the hull. */
export function windows(rAt, y, { n = 24, from = 0, to = TAU, w = 0.34, h = 0.5 } = {}) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const a = from + ((to - from) * (i + 0.5)) / n;
    const lean = Math.atan2(rAt(y - 0.3) - rAt(y + 0.3), 0.6);
    out.push(new THREE.BoxGeometry(w, h, 0.06).rotateX(-lean).translate(0, y, rAt(y) + 0.01).rotateY(a));
  }
  return out;
}

/** Struts that slide out of the hull: from (r, y) to a pad at (r + splay, -foot).
 *  Returns set(down) with 1 standing and 0 drawn in. */
export function legs(g, mat, padMat, { n = 4, az = 45, r, y, foot, splay = 1.4, thick = 0.32, pad = 0.9 }) {
  const all = [];
  for (let k = 0; k < n; k++) {
    const h = mount(g, az + (k * 360) / n, r, y);
    const slide = new THREE.Group();
    slide.name = `Leg${k + 1}`;
    h.add(slide);
    const foot3 = new THREE.Vector3(splay, -y - foot + 0.3, 0);
    const mid = foot3.clone().multiplyScalar(0.55);
    slide.add(merge([bar(new THREE.Vector3(), mid, thick, thick), bar(mid, foot3, thick * 0.72, thick * 0.72), new THREE.SphereGeometry(thick * 0.95, 16, 10).translate(foot3.x, foot3.y, 0)], mat, 'Leg'));
    const p = mark(new THREE.Mesh(new THREE.CylinderGeometry(pad * 0.72, pad, 0.3, 32), padMat));
    p.position.set(foot3.x, foot3.y - 0.15, 0);
    slide.add(p);
    const way = foot3.clone().negate();
    all.push((down) => { slide.visible = down > 0.02; slide.position.copy(way).multiplyScalar(1 - down); });
  }
  return (down) => all.forEach((f) => f(down));
}

/** Small cold-gas thrusters, hatches and antennas: what makes a hull look used. */
export function greebles(rAt, seed, y0, y1, n) {
  const rng = mulberry32(seed);
  const out = [];
  for (let i = 0; i < n; i++) {
    const [y, a] = [y0 + (y1 - y0) * rng(), TAU * rng()];
    const kind = rng();
    const s = 0.12 + 0.2 * rng();
    const g = kind < 0.5 ? new THREE.BoxGeometry(s * 3, s * 2, 0.12) : kind < 0.8 ? new THREE.CylinderGeometry(s, s, 0.14, 20).rotateX(Math.PI / 2) : new THREE.BoxGeometry(s * 0.6, s * 9, 0.1);
    out.push(g.translate(0, y, rAt(y) + 0.02).rotateY(a));
  }
  return out;
}

/** Surface between two rows of points, given as f(u, v) -> Vector3. */
export function sheet(f, nu, nv, closed = false) {
  const pos = [];
  const uv = [];
  const ix = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = f(i / nu, j / nv); pos.push(p.x, p.y, p.z); uv.push(i / nu, j / nv); if (i < nu && j < nv) { const k = j * (nu + 1) + i; ix.push(k, k + 1, k + nu + 2, k, k + nu + 2, k + nu + 1); } }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  g.computeVertexNormals();
  if (closed) { // join the normals where the sheet meets itself
    const N = g.attributes.normal;
    for (let j = 0; j <= nv; j++) { const [a, b] = [j * (nu + 1), j * (nu + 1) + nu]; const v = new THREE.Vector3(N.getX(a) + N.getX(b), N.getY(a) + N.getY(b), N.getZ(a) + N.getZ(b)).normalize(); N.setXYZ(a, v.x, v.y, v.z); N.setXYZ(b, v.x, v.y, v.z); }
  }
  return g;
}
export { TAU, D2R, mark, mount, merge };
