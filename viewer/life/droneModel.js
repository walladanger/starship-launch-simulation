/* Small drones, modelled part by part in metres, life size.  Generic designs in
 * the proportions of the real classes; no maker's name or logo.
 *
 * Frame: +Z forward, +Y up, +X the drone's left.  Each drone is a Group whose
 * moving parts are separate named pieces, so Blender can animate them too:
 *   <Name>_Rotor1..n     propeller (spins about its own Y)
 *   <Name>_GimbalYaw / <Name>_GimbalPitch     camera mount
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/* ------------------------------------------------------------ materials */
function canvasTex(size, draw, repeat = true) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let LIB = null;
function library(rng) {
  if (LIB) return LIB;
  // 2x2 twill carbon fibre: bundles step one across on each row
  const weave = canvasTex(128, (g, n) => {
    const s = n / 8;
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const over = ((x + y) >> 1) % 2 === 0;
      const gr = over ? g.createLinearGradient(x * s, 0, x * s + s, 0) : g.createLinearGradient(0, y * s, 0, y * s + s);
      const [a, b] = over ? ['#24262a', '#3a3d42'] : ['#101114', '#1d1f23'];
      gr.addColorStop(0, a); gr.addColorStop(0.5, b); gr.addColorStop(1, a);
      g.fillStyle = gr;
      g.fillRect(x * s, y * s, s, s);
    }
  });
  const grain = canvasTex(256, (g, n) => { // moulded plastic: a fine even grain
    const d = g.createImageData(n, n);
    for (let i = 0; i < d.data.length; i += 4) { const v = 118 + rng() * 20; d.data.set([v, v, v, 255], i); }
    g.putImageData(d, 0, 0);
  });
  grain.colorSpace = THREE.NoColorSpace;
  const pcb = canvasTex(256, (g, n) => {
    g.fillStyle = '#10211a'; g.fillRect(0, 0, n, n);
    g.strokeStyle = '#1d3d2e'; g.lineWidth = 2;
    for (let i = 0; i < 40; i++) { g.beginPath(); const x = rng() * n; const y = rng() * n; g.moveTo(x, y); g.lineTo(x + 30, y); g.lineTo(x + 50, y + 20); g.stroke(); }
    for (let i = 0; i < 26; i++) { g.fillStyle = rng() < 0.6 ? '#0b0b0c' : '#b9bcbe'; g.fillRect(rng() * n, rng() * n, 8 + rng() * 34, 8 + rng() * 26); }
  });
  const std = (color, roughness, metalness, more) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...more });
  const phys = (color, roughness, metalness, more) => new THREE.MeshPhysicalMaterial({ color, roughness, metalness, ...more });
  const grained = { bumpMap: grain, bumpScale: 0.25 };
  LIB = {
    carbon: phys(0xffffff, 0.42, 0.1, { map: weave, clearcoat: 0.8, clearcoatRoughness: 0.12 }),
    grey: std(0x5d6266, 0.52, 0.05, grained),
    pale: std(0xb9bdbe, 0.5, 0.03, grained),
    foam: std(0xe6e5df, 0.78, 0, grained),
    orange: std(0xd9480f, 0.55, 0, grained),
    black: std(0x111214, 0.6, 0.02, grained),
    rubber: std(0x08080a, 0.9, 0),
    alloy: std(0x9b9fa4, 0.32, 0.95),
    dark: std(0x2a2c30, 0.35, 0.9),
    copper: std(0xb8703a, 0.4, 0.9),
    gold: std(0xc9a24b, 0.35, 0.9),
    red: std(0xb01717, 0.4, 0.6),
    strap: std(0x18191c, 0.95, 0),
    pack: std(0x1c2a55, 0.45, 0.05),
    pcb: std(0xffffff, 0.6, 0.1, { map: pcb }),
    glass: phys(0x05070c, 0.03, 0.2, { clearcoat: 1, clearcoatRoughness: 0.02, iridescence: 0.7, iridescenceIOR: 1.6, envMapIntensity: 1.6 }),
    prop: phys(0x17181a, 0.38, 0, { clearcoat: 0.4, side: THREE.DoubleSide }),
    propTip: std(0xd96a1a, 0.45, 0, { side: THREE.DoubleSide }),
  };
  for (const [k, m] of Object.entries(LIB)) m.name = `Drone_${k}`;
  return LIB;
}

/* ------------------------------------------------------------- shape kit */
/** Collects geometry per material, then becomes a few merged meshes. */
class Kit {
  constructor(name) { this.name = name; this.parts = {}; }
  add(mat, geo, pos = [0, 0, 0], rot = [0, 0, 0]) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g = g.applyMatrix4(new THREE.Matrix4().compose(V(...pos), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ')), V(1, 1, 1)));
    (this.parts[mat] ||= []).push(g);
    return this;
  }
  box(mat, w, h, d, pos, rot, r = 0.12) { return this.add(mat, new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * r), pos, rot); }
  cyl(mat, r0, r1, h, pos, rot, seg = 28) { return this.add(mat, new THREE.CylinderGeometry(r0, r1, h, seg), pos, rot); }
  ring(mat, r, tube, pos, rot, seg = 36) { return this.add(mat, new THREE.TorusGeometry(r, tube, 10, seg), pos, rot); }
  lathe(mat, pts, pos, rot, seg = 36) { return this.add(mat, new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), seg), pos, rot); }
  /** round tube between two points */
  rod(mat, a, b, r, seg = 16, uv = 0) {
    const A = V(...a); const D = V(...b).sub(A); const L = D.length();
    const g = new THREE.CylinderGeometry(r, r, L, seg, 1);
    if (uv) { const t = g.attributes.uv; for (let i = 0; i < t.count; i++) t.setXY(i, t.getX(i) * r * 6.28 / uv, t.getY(i) * L / uv); }
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), D.normalize()));
    return this.add(mat, g, A.addScaledVector(D, L / 2).toArray());
  }
  wire(mat, pts, r) { return this.add(mat, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), 28, r, 8)); }
  /** socket-head screw, axis +Y */
  screw(pos, r = 0.0025, rot) {
    return this.lathe('dark', [[0, r * 0.2], [r * 0.5, r * 0.2], [r * 0.5, r], [r * 0.85, r], [r, r * 0.75], [r, 0]], pos, rot, 12);
  }
  /** flat plate cut from an outline of [x, z] points, optional holes */
  plate(mat, pts, h, pos, holes = [], uv = 0.02, bevel = 0.0004) {
    const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
    for (const [x, z, r] of holes) { const q = new THREE.Path(); q.absarc(x, z, r, 0, 6.2832, true); s.holes.push(q); }
    const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, curveSegments: 18 });
    const t = g.attributes.uv; const p = g.attributes.position;
    for (let i = 0; i < t.count; i++) t.setXY(i, (p.getX(i) + p.getZ(i)) / uv, (p.getY(i) + p.getZ(i)) / uv);
    g.rotateX(Math.PI / 2); // shape y -> +z, thickness downwards
    return this.add(mat, g, [pos[0], pos[1] + h, pos[2]]);
  }
  /** smooth shell from cross-sections [z, y, half width, half height, squareness] */
  shell(mat, st, pos = [0, 0, 0], seg = 40, rings = 44) {
    const p = []; const uv = []; const idx = [];
    const at = (f, k) => {
      const x = f * (st.length - 1); const i = Math.min(Math.floor(x), st.length - 2); const u = x - i;
      const [a, b, c, d] = [st[Math.max(i - 1, 0)][k], st[i][k], st[i + 1][k], st[Math.min(i + 2, st.length - 1)][k]];
      return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)));
    };
    for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) {
      const f = j / rings; const th = (i / seg) * Math.PI * 2;
      const e = 2 / at(f, 4); const c = Math.cos(th); const s = Math.sin(th);
      const cap = j === 0 || j === rings ? 0 : 1;
      p.push(Math.sign(c) * Math.abs(c) ** e * Math.max(at(f, 2), 0.0005) * cap, at(f, 1) + Math.sign(s) * Math.abs(s) ** e * Math.max(at(f, 3), 0.0005) * cap, at(f, 0));
      uv.push(i / seg * 4, f * 8);
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i; idx.push(a, a + 1, a + seg + 1, a + 1, a + seg + 2, a + seg + 1); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return this.add(mat, g, pos);
  }
  build(M) {
    const g = new THREE.Group();
    g.name = this.name;
    for (const [k, list] of Object.entries(this.parts)) {
      const m = new THREE.Mesh(mergeGeometries(list, false), M[k]);
      m.name = `${this.name}_${k}`;
      m.castShadow = m.receiveShadow = true;
      g.add(m);
    }
    return g;
  }
}

/* ------------------------------------------------------------ propellers */
/** A real blade: twisted, tapered, thin aerofoil, swept tip. */
function bladeGeo(R, chord, pitch) {
  const nr = 22; const nc = 10;
  const p = []; const uv = []; const idx = [];
  for (let j = 0; j <= nr; j++) {
    const r = R * (0.10 + 0.90 * (j / nr));
    const q = r / R;
    const c = chord * (0.45 + 1.5 * Math.sin(Math.min(q * 1.75, 1.57))) * 0.52 * (q > 0.9 ? Math.sqrt(Math.max(1 - ((q - 0.9) / 0.101) ** 2, 0.02)) : 1);
    const tw = Math.atan(pitch / (2 * Math.PI * Math.max(r, R * 0.18)));
    for (let i = 0; i <= nc; i++) for (const s of [1, -1]) {
      const u = i / nc;
      const th = 0.055 * c * Math.sin(Math.PI * u ** 0.6) * s + 0.05 * c * Math.sin(Math.PI * u);
      const x = (0.32 - u) * c;
      p.push(r, x * Math.sin(tw) + th * Math.cos(tw) + 0.012 * R * q * q, -(x * Math.cos(tw) - th * Math.sin(tw)) + 0.05 * chord * q * q);
      uv.push(q, u);
    }
  }
  const w = (nc + 1) * 2;
  for (let j = 0; j < nr; j++) for (let i = 0; i < nc; i++) for (const s of [0, 1]) {
    const a = j * w + i * 2 + s; const b = a + 2; const c = a + w; const d = c + 2;
    if (s) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/* What a camera sees of a turning propeller: each blade smeared round the arc
 * it sweeps while the shutter is open. */
const blurMaterial = (blades) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true,
  uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uBlades: { value: blades }, uSmear: { value: 0.9 }, uTurn: { value: 0 }, uAlpha: { value: 0.5 }, uCol: { value: new THREE.Color(0x15171a) }, uTip: { value: new THREE.Color(0x15171a) }, uSun: { value: V(0, 1, 0) } }]),
  vertexShader: `#include <common>\n#include <fog_pars_vertex>\n#include <logdepthbuf_pars_vertex>\nvarying vec2 vP; varying vec3 vView; varying vec3 vN;
    void main() { vP = position.xz; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); vView = -mvPosition.xyz; vN = normalMatrix * vec3(0.0, 1.0, 0.0); gl_Position = projectionMatrix * mvPosition;\n#include <logdepthbuf_vertex>\n#include <fog_vertex>\n}`,
  fragmentShader: `#include <common>\n#include <fog_pars_fragment>\n#include <logdepthbuf_pars_fragment>\nuniform float uBlades, uSmear, uTurn, uAlpha; uniform vec3 uCol, uTip; varying vec2 vP; varying vec3 vView; varying vec3 vN;
    void main() {\n#include <logdepthbuf_fragment>
      float r = length(vP); if (r > 1.0 || r < 0.08) discard;
      float a = atan(vP.y, vP.x) + uTurn;
      float seg = 6.28318 / uBlades;
      float d = abs(mod(a, seg) - seg * 0.5);
      float chord = (0.16 + 0.10 * sin(min(r * 1.75, 1.57))) / max(r, 0.12) * 0.5;      // blade width as an angle
      float s = 1.0 - smoothstep(uSmear * 0.5, uSmear * 0.5 + chord, d);
      float cover = chord * 2.0 / max(uSmear, chord * 2.0);                             // share of the time it is there
      float alpha = clamp(s * cover * 2.0, 0.0, 1.0) * uAlpha * (1.0 - smoothstep(0.97, 1.0, r)) * smoothstep(0.08, 0.16, r);
      float glance = pow(1.0 - abs(dot(normalize(vView), normalize(vN))), 3.0);
      vec3 col = mix(uCol, uTip, smoothstep(0.90, 0.92, r)) + vec3(0.35, 0.38, 0.42) * glance * 0.6;
      gl_FragColor = vec4(col, alpha);\n#include <fog_fragment>\n}`,
});

function rotor(M, name, { R, blades, chord, pitch, cw, hub = 0.012, tip = false }) {
  const k = new Kit(name);
  const g = bladeGeo(R, chord, pitch);
  if (cw) g.scale(1, 1, -1).index.array.reverse();
  for (let i = 0; i < blades; i++) k.add('prop', g, [0, 0, 0], [0, (i / blades) * Math.PI * 2, 0]);
  k.lathe('prop', [[0, hub * 0.6], [hub * 0.75, hub * 0.6], [hub, hub * 0.35], [hub, -hub * 0.35], [0, -hub * 0.35]], [0, 0, 0]);
  k.lathe('alloy', [[0, hub * 1.3], [hub * 0.34, hub * 1.25], [hub * 0.42, hub * 0.9], [hub * 0.42, hub * 0.5]], [0, 0, 0], [0, 0, 0], 6);
  const out = k.build(M);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2), blurMaterial(blades));
  disc.scale.setScalar(R);
  if (tip) disc.material.uniforms.uTip.value.set(0xc4550f);
  disc.name = `${name}_blur`;
  disc.renderOrder = 3;
  out.add(disc);
  out.userData.rotor = { cw, disc, solid: out.children.filter((c) => c !== disc) };
  return out;
}

/** Brushless motor: finned bell, copper windings showing through, base screws. */
function motor(k, [x, y, z], r, h, col = 'dark') {
  k.cyl('black', r * 0.92, r * 0.98, h * 0.18, [x, y + h * 0.09, z]);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    k.box('copper', r * 0.24, h * 0.42, r * 0.34, [x + Math.cos(a) * r * 0.62, y + h * 0.42, z + Math.sin(a) * r * 0.62], [0, -a, 0], 0.3);
  }
  k.lathe(col, [[r * 0.90, h * 0.34], [r, h * 0.34], [r, h * 0.80], [r * 0.90, h * 0.92], [r * 0.30, h * 0.96], [r * 0.30, h * 1.02], [0, h * 1.02]], [x, y, z]);
  for (let i = 0; i < 9; i++) { // spokes of the bell, dark gaps between
    const a = (i / 9) * Math.PI * 2;
    k.box('black', r * 0.42, h * 0.03, r * 0.16, [x + Math.cos(a) * r * 0.62, y + h * 0.95, z + Math.sin(a) * r * 0.62], [0, -a, 0], 0.3);
  }
  k.ring('alloy', r * 1.0, r * 0.03, [x, y + h * 0.78, z], [Math.PI / 2, 0, 0]);
  k.cyl('alloy', r * 0.12, r * 0.12, h * 0.35, [x, y + h * 1.12, z], undefined, 12);
  return y + h * 1.2; // where the propeller sits
}

/** Lens barrel looking along +Z with visible glass elements and a grip ring. */
function lens(k, [x, y, z], r, L, ring = 'dark') {
  const rot = [Math.PI / 2, 0, 0];
  k.lathe('black', [[0, 0], [r * 0.9, 0], [r, L * 0.06], [r, L * 0.94], [r * 0.95, L], [r * 0.82, L], [r * 0.74, L * 0.86], [r * 0.60, L * 0.80]], [x, y, z], rot);
  for (let i = 0; i < 30; i++) { const a = (i / 30) * 6.2832; k.box('rubber', r * 0.08, r * 0.07, L * 0.34, [x + Math.cos(a) * r, y + Math.sin(a) * r, z + L * 0.42], [0, 0, a], 0.2); }
  k.ring(ring, r * 0.99, r * 0.035, [x, y, z + L * 0.88]);
  k.add('glass', new THREE.SphereGeometry(r * 1.05, 32, 12, 0, 6.2832, 0, 0.72), [x, y, z + L * 0.86 - r * 0.78], rot);
}

function gimballed(M, name, k, yawPos, pitchPos, armKit) {
  const yaw = armKit.build(M);
  yaw.name = `${name}_GimbalYaw`;
  yaw.position.set(...yawPos);
  const pitch = k.build(M);
  pitch.name = `${name}_GimbalPitch`;
  pitch.position.set(...pitchPos);
  yaw.add(pitch);
  return { yaw, pitch };
}

function light(name, color, r, pos, blink) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), new THREE.MeshStandardMaterial({ color: 0x222222, emissive: color, emissiveIntensity: 3, roughness: 0.3 }));
  m.name = name;
  m.position.set(...pos);
  m.userData.blink = blink; // [seconds between flashes, flash length, offset] or null
  return m;
}
const RED = 0xff1a10; const GREEN = 0x12ff4a; const WHITE = 0xffffff;

function finish(M, name, body, { rotors, gimbal, lights, span, spec }) {
  const root = body.build(M);
  root.name = name;
  rotors.forEach((r, i) => {
    const m = rotor(M, `${name}_Rotor${i + 1}`, r);
    m.position.set(...r.at);
    if (r.rot) m.rotation.set(...r.rot);
    root.add(m);
  });
  if (gimbal) root.add(gimbal.yaw);
  lights.forEach((l) => root.add(l));
  // a plain stand-in for when it is only a few dozen pixels wide
  const far = new Kit(`${name}_far`);
  far.box(spec.plane ? 'foam' : 'black', span * 0.1, span * 0.09, span * 0.36, [0, 0, 0]);
  if (spec.plane) far.box('foam', span, 0.02, 0.2, [0, 0.06, 0.03]);
  for (const r of rotors) far.rod('black', [0, 0.02, 0], r.at, span * 0.013, 5);
  const plain = far.build(M);
  plain.visible = false;
  const detail = root.children.filter((c) => !c.userData.rotor);
  root.add(plain);
  root.userData.drone = { plain, detail, span, gimbal, lights, rotors: root.children.filter((c) => c.userData.rotor), ...spec };
  return root;
}

/* ================================================================ drones */

/* Film-crew quad: magnesium-look shell, arms lifted clear of the camera. */
function cinemaQuad(M) {
  const n = 'CinemaQuad';
  const k = new Kit(n);
  k.shell('grey', [[-0.185, 0.012, 0.02, 0.012, 3], [-0.17, 0.012, 0.044, 0.032, 5], [-0.06, 0.012, 0.052, 0.042, 6], [0.05, 0.010, 0.050, 0.042, 6], [0.13, 0.004, 0.043, 0.034, 5], [0.180, -0.002, 0.034, 0.023, 4], [0.190, -0.003, 0.020, 0.012, 4]]);
  k.shell('black', [[0.120, 0.005, 0.0452, 0.013, 6], [0.150, 0.003, 0.0418, 0.0125, 6], [0.183, 0.001, 0.0345, 0.0115, 5], [0.1925, 0.000, 0.020, 0.007, 4]]); // dark visor holds the sensors
  for (const z of [-0.105, 0.085]) k.shell('black', [[z, 0.0115, 0.0520, 0.0415, 6], [z + 0.0012, 0.0115, 0.0520, 0.0415, 6]], [0, z > 0 ? -0.001 : 0.0005, 0], 40, 2); // panel seams
  k.shell('black', [[-0.150, 0.045, 0.012, 0.004, 3], [-0.13, 0.050, 0.034, 0.012, 4], [0.02, 0.054, 0.036, 0.013, 4], [0.055, 0.050, 0.016, 0.006, 3]]);
  // two batteries slide in at the back
  for (const s of [1, -1]) {
    k.box('grey', 0.038, 0.052, 0.12, [s * 0.021, 0.012, -0.150], undefined, 0.16);
    k.box('black', 0.026, 0.030, 0.004, [s * 0.021, 0.012, -0.2115]);
    for (let i = 0; i < 4; i++) k.cyl('alloy', 0.0016, 0.0016, 0.002, [s * 0.021 - 0.0075 + i * 0.005, 0.034, -0.2125], [Math.PI / 2, 0, 0], 10);
  }
  for (let i = 0; i < 9; i++) for (const s of [1, -1]) k.box('black', 0.003, 0.018, 0.0035, [s * 0.0535, 0.012, -0.075 + i * 0.008], undefined, 0.3); // cooling slots
  // front eyes: stereo sensors
  for (const s of [1, -1]) { k.cyl('black', 0.0085, 0.0085, 0.008, [s * 0.021, 0.001, 0.1845], [Math.PI / 2, 0, 0]); k.add('glass', new THREE.SphereGeometry(0.0050, 18, 10), [s * 0.021, 0.001, 0.1865]); }
  k.box('glass', 0.014, 0.006, 0.004, [0, 0.0265, 0.172], [-0.5, 0, 0]); // pilot's camera window
  const rotors = [];
  const lights = [];
  const arm = [0.245, 0.085];
  for (const s of [1, -1]) {
    // transverse spar rises to a fore-and-aft boom each side
    k.rod('carbon', [s * 0.035, 0.012, 0.0], [s * arm[0], arm[1], 0.0], 0.0125, 24, 0.02);
    k.lathe('dark', [[0.0128, 0], [0.018, 0.004], [0.018, 0.026], [0.0128, 0.030]], [s * 0.048, 0.017, 0], [0, 0, -s * 1.22]);
    k.rod('carbon', [s * arm[0], arm[1], -0.255], [s * arm[0], arm[1], 0.255], 0.0110, 24, 0.02);
    k.box('dark', 0.036, 0.034, 0.044, [s * arm[0], arm[1], 0], undefined, 0.2);
    for (const z of [0.255, -0.255]) {
      k.cyl('grey', 0.024, 0.021, 0.020, [s * arm[0], arm[1] + 0.004, z]);
      const y = motor(k, [s * arm[0], arm[1] + 0.012, z], 0.0225, 0.028);
      rotors.push({ at: [s * arm[0], y, z], R: 0.196, blades: 2, chord: 0.036, pitch: 0.14, cw: s * z > 0, hub: 0.011, tip: true });
      k.shell('grey', [[z - Math.sign(z) * 0.09, arm[1], 0.008, 0.009, 2], [z - Math.sign(z) * 0.05, arm[1], 0.013, 0.013, 2.4], [z, arm[1], 0.017, 0.014, 2.6]].sort((a, b) => a[0] - b[0]), [s * arm[0], 0, 0], 20, 12);
      // folded landing foot under each motor
      k.rod('black', [s * arm[0], arm[1] - 0.010, z], [s * arm[0], arm[1] - 0.115, z * 1.04], 0.0052, 12);
      k.add('rubber', new THREE.SphereGeometry(0.009, 14, 10), [s * arm[0], arm[1] - 0.118, z * 1.04]);
      lights.push(light(`${n}_Light${lights.length + 1}`, z > 0 ? (s > 0 ? RED : GREEN) : WHITE, 0.0042, [s * arm[0], arm[1] - 0.010, z + Math.sign(z) * 0.024], z > 0 ? null : [1.1, 0.08, 0]));
    }
    k.wire('rubber', [[s * 0.05, 0.028, 0.012], [s * 0.12, 0.054, 0.016], [s * 0.2, 0.080, 0.014], [s * arm[0], 0.098, 0.03]], 0.0022);
  }
  for (const [x, z] of [[0.036, 0.09], [-0.036, 0.09], [0.04, -0.05], [-0.04, -0.05], [0.036, 0.03], [-0.036, 0.03]]) k.screw([x, 0.047, z], 0.0022);
  for (const s of [1, -1]) k.wire('black', [[s * 0.03, 0.05, -0.12], [s * 0.034, 0.075, -0.128], [s * 0.036, 0.10, -0.135]], 0.0024); // aerials
  // stabilised camera under the nose
  const arms = new Kit(`${n}_g`);
  arms.cyl('dark', 0.022, 0.022, 0.016, [0, 0, 0]).cyl('black', 0.026, 0.026, 0.006, [0, 0.011, 0]);
  arms.shell('grey', [[-0.012, 0, 0.004, 0.004, 3], [-0.008, 0, 0.012, 0.009, 3], [0.008, 0, 0.012, 0.009, 3], [0.012, 0, 0.004, 0.004, 3]], [0, -0.010, 0], 20, 8);
  arms.wire('grey', [[0, -0.010, 0], [0.028, -0.014, -0.012], [0.051, -0.030, -0.010], [0.053, -0.056, 0]], 0.0070);
  arms.cyl('dark', 0.017, 0.017, 0.013, [0.049, -0.060, 0], [0, 0, Math.PI / 2]);
  const cam = new Kit(`${n}_c`);
  cam.box('black', 0.066, 0.056, 0.060, [0, 0, -0.008], undefined, 0.14);
  cam.box('dark', 0.040, 0.006, 0.040, [0, 0.030, -0.008]);
  for (let i = 0; i < 6; i++) cam.box('dark', 0.050, 0.0022, 0.004, [0, -0.018 + i * 0.007, -0.039]);
  lens(cam, [0, 0, 0.020], 0.0245, 0.050, 'red');
  const g = gimballed(M, n, cam, [0, -0.052, 0.105], [0.005, -0.060, 0], arms);
  return finish(M, n, k, { rotors, gimbal: g, lights, span: 0.95, spec: { spin: 95 } });
}

/* First-person racer: bare carbon frame, battery strapped on top. */
function fpvQuad(M) {
  const n = 'FpvQuad';
  const k = new Kit(n);
  const rotors = [];
  const lights = [];
  const m = 0.079;
  // four arms and two plates, cut from carbon sheet
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    const dx = sx * m; const dz = sz * m;
    const px = -dz / Math.hypot(dx, dz); const pz = dx / Math.hypot(dx, dz);
    const out = [];
    for (const [t, w] of [[0.10, 0.009], [0.55, 0.0065], [0.84, 0.0070], [0.95, 0.0125], [1.06, 0.0125], [1.14, 0.007]]) out.push([dx * t + px * w, dz * t + pz * w]);
    for (const [t, w] of [[1.14, 0.007], [1.06, 0.0125], [0.95, 0.0125], [0.84, 0.0070], [0.55, 0.0065], [0.10, 0.009]]) out.push([dx * t - px * w, dz * t - pz * w]);
    k.plate('carbon', out, 0.005, [0, 0, 0], [[dx * 0.35, dz * 0.35, 0.0016]], 0.014);
    const y = motor(k, [dx, 0.005, dz], 0.0138, 0.0185, sx * sz > 0 ? 'red' : 'dark');
    rotors.push({ at: [dx, y, dz], R: 0.0645, blades: 3, chord: 0.0175, pitch: 0.11, cw: sx * sz > 0, hub: 0.0062 });
    for (const off of [-1, 0, 1]) k.wire(off ? 'rubber' : 'black', [[dx * 0.28 + px * off * 0.0025, 0.012, dz * 0.28 + pz * off * 0.0025], [dx * 0.5 + px * off * 0.0025, 0.0066, dz * 0.5 + pz * off * 0.0025], [dx * 0.85 + px * off * 0.0025, 0.0068, dz * 0.85 + pz * off * 0.0025]], 0.0009);
    k.box('strap', 0.0145, 0.0012, 0.006, [dx * 0.62, 0.0058, dz * 0.62], [0, Math.atan2(dx, dz), 0]);
    lights.push(light(`${n}_Light${lights.length + 1}`, sz > 0 ? 0xffffff : 0xff3010, 0.0022, [dx * 1.13, 0.0005, dz * 1.13], null));
  }
  const slab = (w, z0, z1, nose) => [[-w, z0], [-w * 0.7, z0 - 0.006], [w * 0.7, z0 - 0.006], [w, z0], [w, z1 - 0.018], [w * nose, z1], [-w * nose, z1], [-w, z1 - 0.018]];
  k.plate('carbon', slab(0.018, -0.072, 0.080, 0.75), 0.0025, [0, 0.005, 0], [[0, 0.03, 0.005], [0, -0.03, 0.005]], 0.014);
  k.plate('carbon', slab(0.017, -0.074, 0.066, 0.6), 0.002, [0, 0.0335, 0], [[0, 0.036, 0.0045], [0, -0.046, 0.0045]], 0.014);
  for (const x of [0.0145, -0.0145]) for (const z of [-0.066, -0.020, 0.022, 0.058]) { k.cyl('red', 0.0025, 0.0025, 0.026, [x, 0.0205, z], undefined, 12); k.screw([x, 0.0357, z], 0.0021); }
  // electronics between the plates
  for (const [y, w] of [[0.0125, 0.031], [0.0205, 0.030]]) k.box('pcb', w, 0.0016, w, [0, y, 0], undefined, 0.02);
  for (let i = 0; i < 9; i++) k.box(i % 3 ? 'black' : 'alloy', 0.005, 0.002, 0.004 + (i % 2) * 0.003, [-0.010 + (i % 3) * 0.010, 0.0225, -0.010 + Math.floor(i / 3) * 0.010]);
  k.box('dark', 0.028, 0.009, 0.026, [0, 0.019, -0.046]); // video transmitter
  for (let i = 0; i < 6; i++) k.box('black', 0.028, 0.0015, 0.0012, [0, 0.0242, -0.056 + i * 0.004]);
  k.cyl('black', 0.0048, 0.0048, 0.014, [0.010, 0.017, -0.026], undefined, 16); // capacitor
  // pilot's camera, tipped up, in side cheeks
  const tilt = -0.52;
  for (const s of [1, -1]) k.plate('carbon', [[0, -0.011], [0.017, -0.009], [0.020, 0.004], [0.008, 0.012], [-0.006, 0.010], [-0.008, -0.008]], 0.0018, [0, 0, 0]).parts.carbon.at(-1).rotateX(-Math.PI / 2).rotateY(-Math.PI / 2).translate(s * 0.0118 + 0.001, 0.0215, 0.062);
  k.box('black', 0.019, 0.019, 0.018, [0, 0.0215, 0.066], [tilt, 0, 0]);
  const L = new Kit('l'); lens(L, [0, 0, 0], 0.0065, 0.012, 'dark');
  for (const [mat, list] of Object.entries(L.parts)) for (const g of list) k.add(mat, g, [0, 0.0262, 0.074], [tilt, 0, 0]);
  // battery, strap and leads
  k.box('pack', 0.037, 0.034, 0.078, [0, 0.0545, -0.012], undefined, 0.10);
  k.box('black', 0.0375, 0.0345, 0.006, [0, 0.0545, -0.049], undefined, 0.1);
  for (const z of [-0.028, 0.006]) { k.box('strap', 0.0395, 0.0375, 0.015, [0, 0.0548, z], undefined, 0.12); k.box('alloy', 0.002, 0.012, 0.018, [0.0205, 0.0548, z]); }
  k.wire('red', [[0.007, 0.060, -0.050], [0.010, 0.066, -0.064], [0.009, 0.050, -0.079], [0.006, 0.028, -0.077], [0.005, 0.016, -0.060]], 0.0021);
  k.wire('rubber', [[-0.003, 0.060, -0.050], [0.001, 0.063, -0.066], [0.001, 0.046, -0.081], [0.000, 0.026, -0.078], [0.000, 0.015, -0.060]], 0.0021);
  k.box('gold', 0.010, 0.007, 0.015, [0.0065, 0.037, -0.0785], [0.3, 0, 0]);
  // action camera on a printed wedge
  k.box('orange', 0.034, 0.016, 0.034, [0, 0.042, 0.046], [tilt * 0.55, 0, 0], 0.2);
  k.box('grey', 0.064, 0.042, 0.030, [0, 0.066, 0.052], [tilt * 0.75, 0, 0], 0.14);
  k.box('black', 0.028, 0.028, 0.006, [0.012, 0.0745, 0.0655], [tilt * 0.75, 0, 0], 0.2);
  k.add('glass', new THREE.SphereGeometry(0.0115, 22, 12, 0, 6.2832, 0, 0.9), [0.012, 0.0712, 0.0600], [Math.PI / 2 + tilt * 0.75, 0, 0]);
  k.box('glass', 0.018, 0.018, 0.001, [-0.018, 0.0736, 0.0650], [tilt * 0.75, 0, 0]);
  // aerials at the tail
  k.rod('black', [0, 0.030, -0.076], [0, 0.066, -0.104], 0.0016, 10);
  k.lathe('red', [[0, 0.012], [0.006, 0.0115], [0.0085, 0.008], [0.0085, 0.002], [0.006, 0], [0, 0]], [0, 0.066, -0.104], [-0.66, 0, 0]);
  for (const s of [1, -1]) k.rod('orange', [s * 0.012, 0.012, -0.076], [s * 0.040, 0.034, -0.112], 0.0012, 10);
  return finish(M, n, k, { rotors, gimbal: null, lights, span: 0.29, spec: { spin: 320, uptilt: 0.52 } });
}

/* Security and inspection quad: weatherproof body, folding arms, zoom + heat camera. */
function inspectionQuad(M) {
  const n = 'InspectionQuad';
  const k = new Kit(n);
  k.shell('grey', [[-0.165, 0.012, 0.010, 0.012, 3], [-0.155, 0.012, 0.050, 0.038, 4.5], [0.03, 0.012, 0.056, 0.044, 4.5], [0.12, 0.008, 0.050, 0.038, 4], [0.165, 0.000, 0.040, 0.024, 3.4], [0.178, -0.002, 0.014, 0.008, 3]]);
  k.shell('black', [[0.115, 0.010, 0.0530, 0.0135, 5], [0.145, 0.006, 0.0470, 0.0130, 5], [0.168, 0.003, 0.0400, 0.0120, 4], [0.1795, 0.001, 0.0220, 0.0070, 4]]); // dark visor
  for (const s of [1, -1]) {
    k.box('black', 0.045, 0.050, 0.110, [s * 0.0235, 0.058, -0.055], undefined, 0.14); // twin batteries on top
    k.box('grey', 0.020, 0.004, 0.030, [s * 0.0235, 0.084, -0.03]);
    for (let i = 0; i < 4; i++) k.cyl('alloy', 0.0015, 0.0015, 0.002, [s * 0.0235 - 0.0075 + i * 0.005, 0.0835, -0.085], undefined, 10);
    for (let i = 0; i < 7; i++) k.box('black', 0.004, 0.020, 0.004, [s * 0.0555, 0.016, -0.02 + i * 0.009], undefined, 0.3);
    // forward sensors
    k.cyl('black', 0.009, 0.009, 0.010, [s * 0.024, 0.003, 0.170], [Math.PI / 2, 0, 0]);
    k.add('glass', new THREE.SphereGeometry(0.0052, 18, 10), [s * 0.024, 0.003, 0.1725]);
    // skid legs
    k.rod('black', [s * 0.045, -0.02, 0.06], [s * 0.115, -0.165, 0.07], 0.0062, 14).rod('black', [s * 0.045, -0.02, -0.08], [s * 0.115, -0.165, -0.09], 0.0062, 14);
    k.rod('carbon', [s * 0.115, -0.165, 0.125], [s * 0.115, -0.165, -0.145], 0.0065, 16, 0.02);
    for (const z of [0.115, -0.135]) k.rod('rubber', [s * 0.115, -0.165, z], [s * 0.115, -0.165, z - 0.03], 0.0092, 16);
    // satellite aerials on stalks
    k.rod('black', [s * 0.040, 0.05, -0.135], [s * 0.052, 0.112, -0.150], 0.004, 12);
    k.lathe('pale', [[0, 0.012], [0.012, 0.011], [0.0185, 0.006], [0.0185, 0], [0, 0]], [s * 0.052, 0.112, -0.150]);
  }
  const rotors = [];
  const lights = [];
  for (const sx of [1, -1]) for (const sz of [1, -1]) {
    const hinge = [sx * 0.056, 0.030, sz * 0.095];
    const end = [sx * 0.232, 0.052, sz * 0.236];
    k.cyl('dark', 0.017, 0.017, 0.040, hinge);
    k.screw([hinge[0], hinge[1] + 0.020, hinge[2]], 0.005);
    k.rod('carbon', hinge, end, 0.0115, 22, 0.02);
    k.lathe('dark', [[0.0118, 0], [0.0155, 0.002], [0.0155, 0.022], [0.0118, 0.024]], [hinge[0] + (end[0] - hinge[0]) * 0.13, hinge[1] + 0.003, hinge[2] + (end[2] - hinge[2]) * 0.13], [Math.PI / 2 - 0.09, Math.atan2(end[0] - hinge[0], end[2] - hinge[2]), 0]);
    k.cyl('grey', 0.026, 0.020, 0.030, [end[0], end[1], end[2]]);
    const y = motor(k, [end[0], end[1] + 0.012, end[2]], 0.0235, 0.026);
    rotors.push({ at: [end[0], y, end[2]], R: 0.205, blades: 2, chord: 0.038, pitch: 0.15, cw: sx * sz > 0, hub: 0.011 });
    lights.push(light(`${n}_Light${lights.length + 1}`, sz > 0 ? (sx > 0 ? RED : GREEN) : WHITE, 0.0045, [end[0], end[1] - 0.018, end[2]], sz > 0 ? null : [1.3, 0.09, 0.4]));
  }
  lights.push(light(`${n}_Beacon`, RED, 0.0075, [0, 0.092, 0.02], [1.3, 0.12, 0]));
  k.cyl('black', 0.010, 0.012, 0.016, [0, 0.076, 0.02]);
  k.box('black', 0.05, 0.03, 0.05, [0, 0.055, 0.03], undefined, 0.2);
  const arms = new Kit(`${n}_g`);
  arms.cyl('dark', 0.026, 0.026, 0.018, [0, 0, 0]).cyl('black', 0.030, 0.030, 0.006, [0, 0.012, 0]);
  for (const s of [1, -1]) { arms.wire('grey', [[0, -0.008, 0], [s * 0.034, -0.012, 0], [s * 0.059, -0.030, 0], [s * 0.060, -0.062, 0]], 0.0066); arms.cyl('dark', 0.015, 0.015, 0.010, [s * 0.057, -0.066, 0], [0, 0, Math.PI / 2]); }
  const cam = new Kit(`${n}_c`);
  cam.box('black', 0.098, 0.074, 0.066, [0, 0, 0], undefined, 0.16).box('dark', 0.086, 0.062, 0.006, [0, 0, 0.032], undefined, 0.2);
  lens(cam, [-0.021, 0.012, 0.030], 0.0185, 0.026);
  lens(cam, [0.026, 0.014, 0.032], 0.0120, 0.014);
  lens(cam, [0.026, -0.018, 0.032], 0.0105, 0.012, 'gold');
  cam.cyl('red', 0.0045, 0.0045, 0.004, [-0.004, -0.021, 0.036], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 7; i++) cam.box('dark', 0.074, 0.0022, 0.004, [0, -0.024 + i * 0.008, -0.034]);
  const g = gimballed(M, n, cam, [0, -0.050, 0.092], [0, -0.066, 0], arms);
  return finish(M, n, k, { rotors, gimbal: g, lights, span: 0.93, spec: { spin: 88 } });
}

/* Heavy-lift hexacopter with a full cinema camera. */
function heavyHex(M) {
  const n = 'HeavyHex';
  const k = new Kit(n);
  const hexa = (r, c = 0.35) => { const o = []; for (let i = 0; i < 6; i++) for (const s of [-c, c]) { const a = ((i + 0.5) * Math.PI) / 3 + s * 0.6; o.push([Math.sin(a) * r, Math.cos(a) * r]); } return o; };
  k.plate('carbon', hexa(0.155), 0.003, [0, 0.030, 0], [[0, 0, 0.018]], 0.02);
  k.plate('carbon', hexa(0.150), 0.003, [0, -0.012, 0], [[0, 0, 0.018]], 0.02);
  const rotors = [];
  const lights = [];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3 + Math.PI / 6; // two arms forward, none across the camera's view
    const d = [Math.sin(a), Math.cos(a)];
    const R = 0.565;
    k.rod('carbon', [d[0] * 0.07, 0.010, d[1] * 0.07], [d[0] * R, 0.030, d[1] * R], 0.0150, 26, 0.02);
    for (const r of [0.095, 0.135]) k.box('dark', 0.040, 0.044, 0.016, [d[0] * r, 0.011, d[1] * r], [0, a, 0], 0.2);
    for (const r of [0.095, 0.135]) for (const s of [1, -1]) k.screw([d[0] * r + d[1] * s * 0.014, 0.034, d[1] * r - d[0] * s * 0.014], 0.0028);
    k.lathe('orange', [[0.0152, 0], [0.0165, 0.001], [0.0165, 0.028], [0.0152, 0.029]], [d[0] * 0.30, 0.0185, d[1] * 0.30], [Math.PI / 2 - 0.04, a, 0]); // folding collar
    k.cyl('grey', 0.030, 0.026, 0.036, [d[0] * R, 0.032, d[1] * R]);
    const y = motor(k, [d[0] * R, 0.048, d[1] * R], 0.0310, 0.030);
    rotors.push({ at: [d[0] * R, y, d[1] * R], R: 0.267, blades: 2, chord: 0.044, pitch: 0.17, cw: i % 2 === 0, hub: 0.014, tip: true });
    k.box('black', 0.024, 0.018, 0.052, [d[0] * 0.47, 0.010, d[1] * 0.47], [0, a, 0], 0.2); // speed controller
    for (let j = 0; j < 6; j++) k.box('alloy', 0.022, 0.003, 0.0022, [d[0] * (0.452 + j * 0.0075), 0.0005, d[1] * (0.452 + j * 0.0075)], [0, a, 0]);
    k.wire('red', [[d[0] * 0.14, 0.030, d[1] * 0.14], [d[0] * 0.2, 0.0335, d[1] * 0.2], [d[0] * 0.44, 0.0425, d[1] * 0.44]], 0.0018);
    lights.push(light(`${n}_Light${i + 1}`, d[1] > 0.3 ? (d[0] > 0 ? RED : GREEN) : WHITE, 0.0055, [d[0] * (R + 0.032), 0.020, d[1] * (R + 0.032)], d[1] > 0.3 ? null : [1.2, 0.09, 0.2]));
  }
  k.shell('black', [[-0.11, 0.058, 0.012, 0.006, 3], [-0.09, 0.062, 0.060, 0.026, 3.4], [0.02, 0.064, 0.070, 0.032, 3.4], [0.09, 0.060, 0.050, 0.022, 3], [0.11, 0.056, 0.010, 0.005, 3]]);
  for (const s of [1, -1]) {
    k.box('pack', 0.056, 0.060, 0.165, [s * 0.040, -0.046, -0.070], undefined, 0.10);
    for (const z of [-0.115, -0.03]) k.box('strap', 0.058, 0.0625, 0.020, [s * 0.040, -0.046, z], undefined, 0.1);
    k.wire('red', [[s * 0.030, -0.03, -0.152], [s * 0.026, -0.02, -0.175], [s * 0.018, 0.015, -0.165], [s * 0.01, 0.025, -0.12]], 0.0032);
    k.rod('black', [s * 0.03, 0.085, -0.05], [s * 0.036, 0.150, -0.058], 0.0035, 12);
    k.lathe('pale', [[0, 0.014], [0.016, 0.013], [0.024, 0.007], [0.024, 0], [0, 0]], [s * 0.036, 0.150, -0.058]);
    // landing legs swung up out of the shot
    k.rod('carbon', [s * 0.13, -0.006, 0], [s * 0.42, -0.050, 0], 0.011, 18, 0.02);
    k.rod('carbon', [s * 0.42, -0.050, 0.17], [s * 0.42, -0.050, -0.17], 0.009, 18, 0.02);
    for (const z of [0.165, -0.165]) k.rod('rubber', [s * 0.42, -0.050, z], [s * 0.42, -0.050, z - Math.sign(z) * 0.05], 0.0135, 16);
    k.box('dark', 0.034, 0.030, 0.034, [s * 0.13, -0.008, 0], undefined, 0.2);
  }
  // anti-vibration cage and three-axis mount
  for (const x of [0.055, -0.055]) for (const z of [0.05, -0.03]) { k.cyl('rubber', 0.008, 0.008, 0.016, [x, -0.024, z + 0.02], undefined, 14); }
  k.plate('carbon', hexa(0.085), 0.003, [0, -0.036, 0.015], [], 0.02);
  const arms = new Kit(`${n}_g`);
  arms.cyl('dark', 0.032, 0.032, 0.030, [0, 0, 0]).cyl('black', 0.036, 0.036, 0.008, [0, 0.017, 0]);
  arms.rod('carbon', [0, -0.012, 0], [0, -0.012, -0.13], 0.011, 18, 0.02).cyl('dark', 0.026, 0.026, 0.026, [0, -0.020, -0.135]);
  arms.rod('carbon', [0, -0.03, -0.135], [0, -0.120, -0.135], 0.011, 18, 0.02).cyl('dark', 0.026, 0.026, 0.022, [0, -0.125, -0.122], [Math.PI / 2, 0, 0]);
  arms.rod('carbon', [0, -0.125, -0.112], [0.098, -0.125, -0.112], 0.010, 18, 0.02).rod('carbon', [0.098, -0.125, -0.115], [0.098, -0.125, 0.0], 0.010, 18, 0.02);
  arms.cyl('dark', 0.026, 0.026, 0.022, [0.090, -0.125, 0], [0, 0, Math.PI / 2]);
  const cam = new Kit(`${n}_c`);
  cam.box('black', 0.105, 0.098, 0.120, [0, 0, -0.020], undefined, 0.07).box('dark', 0.085, 0.008, 0.100, [0, 0.052, -0.020]);
  for (let i = 0; i < 10; i++) cam.box('dark', 0.002, 0.060, 0.060, [-0.054, 0, -0.055 + i * 0.0075], undefined, 0.2);
  cam.box('pack', 0.062, 0.075, 0.034, [0, -0.002, -0.095], undefined, 0.1);
  cam.cyl('alloy', 0.036, 0.036, 0.006, [0, 0, 0.042], [Math.PI / 2, 0, 0]);
  lens(cam, [0, 0, 0.044], 0.0385, 0.098, 'gold');
  for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.2832; cam.box('dark', 0.0028, 0.004, 0.010, [Math.cos(a) * 0.040, Math.sin(a) * 0.040, 0.066], [0, 0, a], 0.1); } // focus gear
  cam.box('black', 0.100, 0.076, 0.030, [0, 0, 0.155], undefined, 0.06); // matte box
  cam.box('rubber', 0.076, 0.056, 0.0012, [0, 0, 0.1705]);
  cam.add('glass', new THREE.SphereGeometry(0.030, 28, 12, 0, 6.2832, 0, 0.8), [0, 0, 0.1505], [Math.PI / 2, 0, 0]);
  cam.add('black', new THREE.PlaneGeometry(0.110, 0.055).rotateX(-0.9), [0, 0.060, 0.186]).add('black', new THREE.PlaneGeometry(0.110, 0.055).rotateX(Math.PI - 0.9), [0, 0.0604, 0.186]);
  const g = gimballed(M, n, cam, [0, -0.056, 0.015], [0, -0.125, 0], arms);
  return finish(M, n, k, { rotors, gimbal: g, lights, span: 1.66, spec: { spin: 62 } });
}

/* Mapping aircraft: takes off on four lift rotors, cruises on its wing. */
function surveyWing(M) {
  const n = 'SurveyWing';
  const k = new Kit(n);
  k.shell('foam', [[-0.36, 0.015, 0.020, 0.022, 2.2], [-0.30, 0.012, 0.045, 0.045, 2.3], [-0.10, 0, 0.078, 0.078, 2.6], [0.14, -0.004, 0.080, 0.082, 2.6], [0.34, -0.010, 0.056, 0.058, 2.4], [0.46, -0.018, 0.026, 0.026, 2.1], [0.485, -0.020, 0.006, 0.006, 2]]);
  k.shell('orange', [[0.36, -0.011, 0.0545, 0.0565, 2.35], [0.42, -0.015, 0.041, 0.042, 2.2], [0.465, -0.0185, 0.0255, 0.0255, 2.1], [0.488, -0.020, 0.006, 0.006, 2]], [0, 0, 0.0015], 32, 14);
  k.shell('black', [[-0.06, 0.070, 0.010, 0.004, 3], [-0.03, 0.074, 0.045, 0.010, 4], [0.18, 0.074, 0.045, 0.012, 4], [0.22, 0.068, 0.010, 0.004, 3]]); // hatch
  const foil = (mat, root, tip, chordR, chordT, thick, upv = 0) => {
    const nr = 24; const nc = 26; const p = []; const uv = []; const idx = [];
    for (let j = 0; j <= nr; j++) {
      const f = j / nr;
      const round = f > 0.94 ? Math.sqrt(Math.max(1 - ((f - 0.94) / 0.0601) ** 2, 0.002)) : 1;
      const c = (chordR + (chordT - chordR) * f) * (0.55 + 0.45 * round);
      for (let i = 0; i <= nc; i++) {
        const th = (i / nc) * Math.PI * 2; const x = 0.5 + 0.5 * Math.cos(th);
        const t = thick * 5 * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4) * round;
        const cam = 0.10 * x * (1 - x) * (1 - upv);
        const h = (cam + (Math.sin(th) >= 0 ? t : -t)) * c;
        const a = [0, 1, 2].map((q) => root[q] + (tip[q] - root[q]) * f);
        const nn = upv ? [Math.sign(tip[0]) * -0.72, 0.69] : [0, 1];
        p.push(a[0] + h * nn[0], a[1] + h * nn[1], a[2] + (0.3 - x) * c);
        uv.push(f * 12, x * 3);
      }
    }
    const s = Math.sign(tip[0] - root[0]) || 1;
    for (let j = 0; j < nr; j++) for (let i = 0; i < nc; i++) { const a = j * (nc + 1) + i; const b = a + nc + 1; if (s < 0) idx.push(a, b, a + 1, a + 1, b, b + 1); else idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    k.add(mat, g);
  };
  const rotors = [];
  const lights = [];
  for (const s of [1, -1]) {
    foil('foam', [s * 0.03, 0.045, 0.06], [s * 0.82, 0.068, 0.045], 0.25, 0.185, 0.115);
    foil('orange', [s * 0.82, 0.068, 0.045], [s * 1.05, 0.092, 0.030], 0.185, 0.11, 0.105);
    k.box('rubber', 0.36, 0.0025, 0.003, [s * 0.62, 0.0665, -0.050], [0, s * 0.055, s * 0.03]); // aileron hinge
    k.box('black', 0.012, 0.012, 0.020, [s * 0.60, 0.048, 0.01]).rod('alloy', [s * 0.60, 0.044, 0.0], [s * 0.60, 0.050, -0.062], 0.0009, 8);
    // lift booms carry the rotors and the tail
    k.rod('carbon', [s * 0.30, 0.040, 0.36], [s * 0.30, 0.040, -0.62], 0.0125, 24, 0.02);
    for (const z of [0.06, -0.02]) k.box('black', 0.034, 0.030, 0.030, [s * 0.30, 0.044, z], undefined, 0.25);
    for (const z of [0.33, -0.27]) {
      const y = motor(k, [s * 0.30, 0.050, z], 0.0215, 0.026);
      rotors.push({ at: [s * 0.30, y, z], R: 0.165, blades: 2, chord: 0.030, pitch: 0.12, cw: s * z > 0, hub: 0.010, lift: true });
    }
    foil('foam', [s * 0.30, 0.045, -0.555], [s * 0.012, 0.300, -0.600], 0.150, 0.105, 0.095, 1);
    lights.push(light(`${n}_Light${lights.length + 1}`, s > 0 ? RED : GREEN, 0.006, [s * 1.052, 0.092, 0.045], null));
    k.rod('black', [s * 0.05, -0.066, 0.10], [s * 0.115, -0.165, 0.10], 0.006, 12).add('rubber', new THREE.SphereGeometry(0.010, 14, 10), [s * 0.115, -0.165, 0.10]);
  }
  k.shell('orange', [[-0.66, 0.300, 0.010, 0.008, 2], [-0.60, 0.303, 0.022, 0.014, 2], [-0.54, 0.300, 0.008, 0.007, 2]], undefined, 20, 12);
  lights.push(light(`${n}_Light3`, WHITE, 0.006, [0, 0.315, -0.60], [1.2, 0.08, 0]));
  k.rod('alloy', [0.0, 0.052, 0.36], [0.0, 0.060, 0.52], 0.0022, 12).cyl('black', 0.006, 0.006, 0.02, [0, 0.050, 0.35], [1.4, 0, 0]); // airspeed probe
  k.cyl('grey', 0.024, 0.030, 0.05, [0, 0.015, -0.375], [Math.PI / 2, 0, 0]);
  rotors.push({ at: [0, 0.015, -0.415], rot: [-Math.PI / 2, 0, 0], R: 0.150, blades: 2, chord: 0.030, pitch: 0.18, cw: false, hub: 0.014, push: true });
  k.cyl('black', 0.036, 0.036, 0.010, [0, -0.082, 0.02]); // downward mapping camera
  const L = new Kit('l'); lens(L, [0, 0, 0], 0.024, 0.026);
  for (const [mat, list] of Object.entries(L.parts)) for (const g of list) k.add(mat, g, [0, -0.080, 0.02], [Math.PI / 2, 0, 0]);
  return finish(M, n, k, { rotors, gimbal: null, lights, span: 2.1, spec: { spin: 110, plane: true } });
}

export function buildDrones(rng) {
  const M = library(rng);
  return [cinemaQuad(M), fpvQuad(M), inspectionQuad(M), heavyHex(M), surveyWing(M)];
}
