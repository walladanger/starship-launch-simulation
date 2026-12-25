/* Birds built feather by feather, in metres, life size.
 *
 * Frame: +Z is forward, +Y up, +X the bird's left.  The left wing is built
 * stretched straight out and mirrored; birdPose.js bends it at the shoulder,
 * elbow and wrist.  Every flight feather and covert is its own curved blade, so
 * a wing opens and closes like a real one instead of stretching.
 *
 * Sizes: brown pelican 2.0 m span (Animal Diversity Web), laughing gull
 * 0.98-1.10 m span and 36-41 cm long (Wikipedia).  Turkey vulture and
 * sanderling sizes are general field-guide figures, not checked against a page.
 */
import * as THREE from 'three';

export const KIND = { body: 0, soft: 0.75, feather: 1, bare: 2, eye: 3 };

const c = (hex) => new THREE.Color(hex);
const lerp = (a, b, u) => a + (b - a) * u;
const clamp01 = (x) => Math.min(Math.max(x, 0), 1);
const ss = (a, b, x) => { const u = clamp01((x - a) / (b - a)); return u * u * (3 - 2 * u); };

/* body: [z, y, half width, half height] from tail to crown.
 * bill: [z, y, half width, half height].  wing lengths are shares of half span. */
export const SPECIES = {
  pelican: {
    name: 'Brown pelican', span: 2.0, chord: 0.31, tipShape: 'broad', secondaries: 24,
    shoulder: [0.055, 0.045, 0.10],
    body: [[-0.40, 0.03, 0.02, 0.012], [-0.32, 0.02, 0.06, 0.04], [-0.18, 0, 0.105, 0.085], [0, -0.01, 0.125, 0.115], [0.14, -0.01, 0.11, 0.11], [0.24, 0, 0.075, 0.09], [0.31, 0.03, 0.045, 0.062], [0.355, 0.085, 0.035, 0.045], [0.355, 0.135, 0.033, 0.04], [0.385, 0.172, 0.036, 0.036], [0.43, 0.178, 0.037, 0.036], [0.475, 0.168, 0.027, 0.026], [0.495, 0.16, 0.018, 0.018]],
    bill: [[0.47, 0.165, 0.024, 0.014], [0.55, 0.153, 0.017, 0.009], [0.68, 0.128, 0.016, 0.006], [0.77, 0.110, 0.017, 0.005], [0.80, 0.101, 0.012, 0.005], [0.808, 0.088, 0.004, 0.004]],
    pouch: [[0.44, 0.145, 0.020, 0.012], [0.52, 0.128, 0.020, 0.026], [0.62, 0.115, 0.017, 0.022], [0.72, 0.106, 0.013, 0.010], [0.79, 0.095, 0.007, 0.003]],
    eye: [0.447, 0.187, 0.032, 0.0065], eyeCol: '#d8cf9a', tail: [-0.36, 0.03, 0.15, 0.035, 26],
    foot: { z: -0.24, y: -0.07, len: 0.12, r: 0.008, col: '#2b2e2c', web: true },
    colors: {
      body: (z, up) => {
        if (z > 0.40) return c('#e9dfb4').lerp(c('#efe9dc'), ss(0.47, 0.42, z)); // pale yellow crown
        if (z > 0.27) return c('#d9d3c6');
        return c('#3b322b').lerp(c('#857d74'), ss(-0.1, 0.6, up));
      },
      bill: (u) => c('#8d8a80').lerp(c('#b99a77'), ss(0.6, 1, u)), pouch: c('#3a4038'),
      flight: (prim) => (prim ? c('#211d1b') : c('#3a3430')), covert: (r) => [c('#7d766e'), c('#98928b'), c('#8a837b')][r],
      underCovert: c('#77706a'), under: c('#58524d'), tail: c('#6b645e'), fringe: 0.35,
    },
  },
  gull: {
    name: 'Laughing gull (winter plumage)', span: 1.05, chord: 0.135, tipShape: 'pointed', secondaries: 18,
    shoulder: [0.024, 0.018, 0.045],
    body: [[-0.150, 0.008, 0.008, 0.005], [-0.12, 0.005, 0.024, 0.017], [-0.06, 0, 0.040, 0.035], [0.01, -0.002, 0.047, 0.044], [0.07, 0, 0.041, 0.041], [0.11, 0.008, 0.029, 0.031], [0.135, 0.016, 0.0245, 0.026], [0.16, 0.021, 0.0235, 0.024], [0.18, 0.020, 0.018, 0.018], [0.192, 0.017, 0.010, 0.011]],
    bill: [[0.183, 0.017, 0.0075, 0.0075], [0.205, 0.015, 0.0052, 0.0062], [0.222, 0.0125, 0.0035, 0.0052], [0.232, 0.0085, 0.0014, 0.0025]],
    eye: [0.168, 0.027, 0.0195, 0.0036], eyeCol: '#120d0a', ring: '#efece6', tail: [-0.135, 0.007, 0.115, 0.022, 20],
    foot: { z: -0.085, y: -0.026, len: 0.055, r: 0.0024, col: '#2a1a18', web: true },
    colors: {
      body: (z, up) => {
        const back = c('#eeeeec').lerp(c('#6f757c'), ss(0.45, 0.75, up) * ss(-0.12, -0.09, z) * ss(0.115, 0.085, z));
        // winter: hood gone, a grey smudge behind the eye
        return back.lerp(c('#6b6d70'), 0.65 * Math.exp(-(((z - 0.147) / 0.011) ** 2)) * ss(-0.1, 0.6, up));
      },
      bill: () => c('#251713'), pouch: null,
      flight: (prim, i, v) => {
        if (!prim) return c('#6a7077').lerp(c('#f1f1ee'), ss(0.80, 0.86, v)); // white trailing edge
        const black = ss(0.86 - 0.75 * i, 0.98 - 0.75 * i, v + 0.05);
        return c('#6a7077').lerp(c('#15161a'), black).lerp(c('#e8e8e4'), i < 0.75 ? ss(0.965, 0.985, v) : 0);
      },
      covert: () => c('#71777e'), underCovert: c('#d9dbdb'), under: c('#a3a7ab'), tail: c('#f2f2ef'), fringe: 0.16,
    },
  },
  vulture: {
    name: 'Turkey vulture', span: 1.75, chord: 0.33, tipShape: 'fingers', secondaries: 17,
    shoulder: [0.05, 0.035, 0.08],
    body: [[-0.25, 0.01, 0.014, 0.01], [-0.18, 0.005, 0.05, 0.036], [-0.06, 0, 0.082, 0.07], [0.06, 0, 0.088, 0.08], [0.15, 0.002, 0.072, 0.068], [0.205, 0.004, 0.049, 0.047], [0.232, 0.006, 0.030, 0.030], [0.25, 0.007, 0.0235, 0.025], [0.275, 0.009, 0.0215, 0.024], [0.295, 0.007, 0.0165, 0.018], [0.308, 0.004, 0.0105, 0.012]],
    bill: [[0.298, 0.004, 0.0105, 0.0115], [0.32, 0.003, 0.0085, 0.0095], [0.334, -0.001, 0.0068, 0.0085], [0.345, -0.010, 0.004, 0.006], [0.347, -0.019, 0.0014, 0.0025]],
    eye: [0.28, 0.0145, 0.0195, 0.0037], eyeCol: '#2a1c14', bareFrom: 0.236, tail: [-0.21, 0.01, 0.27, 0.05, 17],
    foot: { z: -0.12, y: -0.045, len: 0.10, r: 0.0055, col: '#b7a79a', web: false },
    colors: {
      body: (z, up) => (z > 0.236 ? c('#a3322c').lerp(c('#c0574c'), ss(-0.4, 0.8, up)) : c('#1d1815').lerp(c('#2f251f'), ss(0, 0.9, up))),
      bill: (u) => c('#b0453a').lerp(c('#e6dcc3'), ss(0.25, 0.45, u)), pouch: null,
      flight: () => c('#2a221d'), covert: (r) => [c('#30261f'), c('#3a2e25'), c('#33281f')][r],
      underCovert: c('#1b1613'), under: c('#8d8882'), tail: c('#2b231e'), fringe: 0.3,
    },
  },
  sanderling: {
    name: 'Sanderling', span: 0.38, chord: 0.055, tipShape: 'pointed', secondaries: 14,
    shoulder: [0.012, 0.009, 0.02],
    body: [[-0.075, 0.003, 0.004, 0.003], [-0.055, 0.002, 0.012, 0.010], [-0.02, 0, 0.021, 0.020], [0.015, 0, 0.0225, 0.0225], [0.042, 0.003, 0.0165, 0.0175], [0.058, 0.008, 0.0125, 0.0135], [0.072, 0.011, 0.0125, 0.0125], [0.084, 0.010, 0.0088, 0.0088], [0.090, 0.008, 0.0045, 0.0045]],
    bill: [[0.086, 0.008, 0.0033, 0.0033], [0.10, 0.0065, 0.0021, 0.0022], [0.113, 0.005, 0.0011, 0.0012]],
    eye: [0.076, 0.0135, 0.0103, 0.0021], eyeCol: '#0b0908', tail: [-0.066, 0.003, 0.048, 0.010, 17],
    foot: { z: -0.045, y: -0.013, len: 0.035, r: 0.0011, col: '#151515', web: false },
    colors: {
      body: (z, up) => c('#f3f2ee').lerp(c('#a5a7a8'), ss(0.15, 0.5, up)),
      bill: () => c('#111110'), pouch: null,
      flight: (prim, i, v) => c('#3a3a3b').lerp(c('#f4f3ef'), prim ? ss(0.45, 0.35, v) * 0.8 : ss(0.62, 0.5, v)),
      covert: (r) => [c('#e8e7e3'), c('#8f9193'), c('#6b6c6e')][r],
      underCovert: c('#f3f2ee'), under: c('#c8c8c6'), tail: c('#6d6e70'), fringe: 0.4,
    },
  },
};

/* detail: [feather cells across, along], covert rows, body rings/sides */
const LODS = [
  { fu: 4, fv: 12, tu: 2, tv: 4, rows: 3, under: 2, thin: 1, rings: 60, sides: 32, eye: 16, sleeve: [28, 14] },
  { fu: 1, fv: 4, tu: 1, tv: 2, rows: 1, under: 0, thin: 2, rings: 18, sides: 10, eye: 5, sleeve: [10, 6] },
  { fu: 1, fv: 2, tu: 1, tv: 1, rows: 0, under: 0, thin: 4, rings: 6, sides: 5, eye: 0, sleeve: [4, 4] },
];
export const LOD_COUNT = LODS.length;

/** Joint positions of the stretched left wing. */
export function wingBones(sp) {
  const H = sp.span / 2;
  const [x, y, z] = sp.shoulder;
  const k = (H - x) / H;
  return {
    S: [x, y, z],
    E: [x + 0.235 * H * k, y + 0.01 * H, z - 0.035 * H],
    W: [x + 0.505 * H * k, y + 0.012 * H, z + 0.045 * H],
    T: [x + 0.65 * H * k, y + 0.008 * H, z + 0.015 * H],
  };
}

class Builder {
  constructor() { this.p = []; this.col = []; this.uv = []; this.a = []; this.b = []; this.i = []; }
  get n() { return this.p.length / 3; }
  /** a = [kind, elbow weight, wrist weight, flex metres]; b = [wing side, length, width, under] */
  vert(p, col, uv, a, b) { this.p.push(...p); this.col.push(col.r, col.g, col.b); this.uv.push(...uv); this.a.push(...a); this.b.push(...b); }
  grid(nu, nv, at) { // at(u 0..1, v 0..1) pushes one vertex; front face = du x dv
    const s = this.n;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) at(i / nu, j / nv);
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const q = s + j * (nu + 1) + i;
      this.i.push(q, q + 1, q + nu + 1, q + 1, q + nu + 2, q + nu + 1);
    }
  }
  mirrorWing(from, iFrom) {
    const s = this.n;
    const m = s - from;
    for (let k = from; k < s; k++) {
      this.p.push(-this.p[k * 3], this.p[k * 3 + 1], this.p[k * 3 + 2]);
      this.col.push(...this.col.slice(k * 3, k * 3 + 3));
      this.uv.push(...this.uv.slice(k * 2, k * 2 + 2));
      this.a.push(...this.a.slice(k * 4, k * 4 + 4));
      this.b.push(-this.b[k * 4], ...this.b.slice(k * 4 + 1, k * 4 + 4));
    }
    const e = this.i.length;
    for (let k = iFrom; k < e; k += 3) this.i.push(this.i[k] + m, this.i[k + 2] + m, this.i[k + 1] + m);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('aRig', new THREE.Float32BufferAttribute(this.a, 4));
    g.setAttribute('aVane', new THREE.Float32BufferAttribute(this.b, 4));
    g.setIndex(this.i);
    g.computeVertexNormals();
    return g;
  }
}

/* One feather blade.  dir points to its tip, `up` is the upper face. */
function feather(B, o) {
  const { base, dir, up, L, W, nu, nv, tilt = 0, camber = 0.12, droop = 0.06, shaft = 0.5, tip = 0.72, notch = 0, color, w2 = 0, w3 = 0, flex = 0, wing = 1, under = 1, kind = KIND.feather } = o;
  const side = new THREE.Vector3().crossVectors(dir, up).normalize();
  B.grid(nu, nv, (q, gv) => {
    const v = 1 - (1 - gv) ** 2.2; // most cells near the tip, to round it off
    let w = W * Math.min(1, 0.8 + v * 2);
    if (v > tip) w *= Math.max(1 - ((v - tip) / (1 - tip)) ** 2.4, 0.0004) ** 0.5;
    if (notch) w *= 1 - notch * ss(0.38, 0.55, v); // vulture's slotted fingertips
    const u = q - shaft;
    const h = u * W * tilt - camber * W * (u * 2) ** 2 * 0.5 - droop * L * v * v;
    const p = [0, 1, 2].map((k) => base[k] + dir.getComponent(k) * v * L + side.getComponent(k) * u * w + up.getComponent(k) * h);
    B.vert(p, color(v, q), [q * 2 - 1, v], [kind, w2, w3, flex * v * v * L], [wing, L, W, under]);
  });
}

/** Smooth [z, y, half width, half height] along a list of stations, f 0..1. */
function along(st) {
  return (f) => { // Catmull-Rom through the stations, so no kinks
    const x = f * (st.length - 1);
    const i = Math.min(Math.floor(x), st.length - 2);
    const u = x - i;
    const g = (k) => {
      const [a, b, d, e] = [st[Math.max(i - 1, 0)][k], st[i][k], st[i + 1][k], st[Math.min(i + 2, st.length - 1)][k]];
      return b + 0.5 * u * (d - a + u * (2 * a - 5 * b + 4 * d - e + u * (3 * (b - d) + e - a)));
    };
    return [g(0), g(1), Math.max(g(2), 0.0004), Math.max(g(3), 0.0004)];
  };
}

/** Point on the skin at angle th and station f, with the backward direction. */
function skin(at, th, f) {
  const [z, y, rx, ry] = at(f);
  const p = at(Math.min(f + 0.01, 1));
  const m = at(Math.max(f - 0.01, 0));
  const tl = Math.hypot(p[0] - m[0], p[1] - m[1]) || 1;
  const tz = (p[0] - m[0]) / tl;
  const ty = (p[1] - m[1]) / tl;
  const s = Math.sin(th);
  return new THREE.Vector3(Math.cos(th) * rx, y + s * ry * tz, z - s * ry * ty);
}

/* The small feathers that cover the body, each its own soft blade, laid from
 * tail to head so that every row overlaps the one behind it. */
function contour(B, sp, color) {
  const at = along(sp.body);
  const n = sp.body.length - 1;
  const last = sp.bareFrom ? 0.93 * sp.body.findIndex((b) => b[0] > sp.bareFrom) / n : 0.90;
  const girth = Math.max(...sp.body.map((b) => b[2]));
  let f = 0.10;
  for (let row = 0; f < last && row < 60; row++) {
    const [z, , rx, ry] = at(f);
    const g = (rx + ry) / 2;
    const count = Math.round(12 + 16 * Math.sqrt(g / girth));
    const len = girth * (0.10 + 0.46 * (g / girth) ** 1.3);
    for (let i = 0; i < count; i++) {
      const j = (((i * 7919 + row * 104729 + 13) % 101) / 101) - 0.5;
      const k = (((i * 6151 + row * 3571 + 7) % 89) / 89) - 0.5;
      const th = ((i + (row % 2) * 0.5 + j * 0.5) / count) * Math.PI * 2;
      const p = skin(at, th, f);
      const b = skin(at, th, Math.max(f - 0.03, 0));
      const a = skin(at, th + 0.05, f).sub(p);
      const dir = b.sub(p).normalize();
      const up = new THREE.Vector3().crossVectors(dir, a).normalize();
      if (up.dot(new THREE.Vector3(Math.cos(th), Math.sin(th), 0)) < 0) up.negate();
      dir.addScaledVector(up, 0.05 + 0.05 * k).addScaledVector(a.normalize(), j * 0.22).normalize();
      up.addScaledVector(dir, -up.dot(dir)).normalize();
      const col = color(z - len * 0.5, Math.sin(th)).clone().multiplyScalar(1 + k * 0.10);
      feather(B, { base: p.addScaledVector(up, -0.004 * girth).toArray(), dir, up, L: len * (1 + j * 0.25), W: (Math.PI * 2 * g / count) * 2.0, nu: 2, nv: 3, camber: 0.10, droop: 0.03, tip: 0.35, color: () => col, wing: 0, under: 0, kind: KIND.soft });
    }
    f += (len * 0.36) / (Math.abs(at(Math.min(f + 0.02, 1))[0] - at(f)[0]) + Math.abs(at(Math.min(f + 0.02, 1))[1] - at(f)[1]) + 1e-5) * 0.02;
  }
}

function loft(B, st, rings, sides, kind, color, wing = 0) {
  const pts = st.map((s) => new THREE.Vector3(0, s[1], s[0]));
  const at = along(st);
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += pts[i].distanceTo(pts[i - 1]);
  B.grid(sides, rings, (a, f) => {
    const [z, y, rx] = at(f);
    const th = a * Math.PI * 2 - Math.PI / 2; // seam underneath
    const p = f === 0 || f === 1 ? [0, y, z] : skin(at, th, f).toArray(); // close the ends
    B.vert(p, color(z, Math.sin(th), f), [a, f], [kind, 0, 0, 0], [wing, len, rx * 6.28, 0]);
  });
}

function ball(B, x, y, z, r, seg, col, kind) {
  B.grid(seg, Math.max(3, seg >> 1), (a, v) => {
    const th = a * Math.PI * 2;
    const ph = v * Math.PI - Math.PI / 2;
    B.vert([x + r * Math.cos(ph) * Math.cos(th), y + r * Math.sin(ph), z - r * Math.cos(ph) * Math.sin(th)], col, [a, v], [kind, 0, 0, 0], [0, r, r, 0]);
  });
}

function wing(B, sp, q) {
  const { S, E, W, T } = wingBones(sp);
  const J = [S, E, W, T].map((v) => new THREE.Vector3(...v));
  const arm = new THREE.CatmullRomCurve3(J, false, 'centripetal');
  const at = (s) => arm.getPoint(s / 3); // a smooth line, so the leading edge has no corners
  // blended round each joint so the skin bends instead of creasing
  const w2 = (s) => ss(0.8, 1.2, s);
  const w3 = (s) => ss(1.8, 2.15, s);
  const H = sp.span / 2;
  const chord = (s) => sp.chord * (s < 2 ? lerp(1, 0.93, s / 2) : lerp(0.93, 0.62, s - 2));
  const C = sp.colors;
  const Y = new THREE.Vector3(0, 1, 0);
  const DOWN = new THREE.Vector3(0, -1, 0);
  const back = (deg) => new THREE.Vector3(Math.sin(deg * Math.PI / 180), 0, -Math.cos(deg * Math.PI / 180));
  const f = Math.sqrt(q.thin);

  // the arm itself: a thin aerofoil from the leading edge back
  B.grid(q.sleeve[1], q.sleeve[0], (a, v) => {
    const s = v * 2.96;
    const p = at(s);
    const ch = chord(s) * (q.rows ? 0.42 : 0.6) * (s > 2 ? lerp(1, 0.25, s - 2) : 1);
    const root = 1 + 1.1 * ss(0.7, 0, s); // muscle where the wing meets the body
    const th = -a * Math.PI * 2 + Math.PI; // seam at the back, front faces out
    const x = Math.cos(th);
    const front = (s > 2 ? lerp(0.10, 0.02, s - 2) : 0.10) * chord(s);
    const thick = (0.14 * ch * (s > 2 ? lerp(1, 0.45, s - 2) : 1)) * Math.sin(th) * (0.62 + 0.38 * x) * root;
    const upper = Math.sin(th) > 0;
    B.vert([p.x, p.y + thick + (upper ? 0.02 : 0.004) * ch, p.z + front - ch * 0.5 + x * ch * 0.5], upper ? C.covert(2) : C.underCovert, [a, v], [KIND.body, w2(s), w3(s), 0], [1, H, ch * 2, 0]);
  });

  // secondaries, then ten primaries fanning out from the hand
  const nS = Math.max(4, Math.round(sp.secondaries / q.thin));
  for (let i = 0; i < nS; i++) {
    const s = lerp(0.12, 2.0, (i + 0.5) / nS);
    const p = at(s);
    const L = chord(s) * lerp(0.80, 0.86, i / nS);
    const gap = (E[0] - S[0] + W[0] - E[0]) / nS;
    feather(B, {
      base: [p.x, p.y - 0.02 * L + i * 0.00006, p.z - 0.07 * chord(s)], dir: back(lerp(-6, 9, i / nS)), up: Y, L, W: gap * 2.1, nu: q.fu, nv: q.fv,
      tilt: 0.10, camber: 0.05, droop: 0.07, shaft: 0.56, tip: 0.86, color: (v) => C.flight(false, i / nS, v), w2: w2(s), w3: w3(s), flex: 0.15,
    });
  }
  const nP = q.thin === 1 ? 10 : q.thin === 2 ? 7 : 4;
  for (let i = 0; i < nP; i++) {
    const u = i / (nP - 1);
    const p = at(2.02 + 0.96 * u);
    const fingers = sp.tipShape === 'fingers';
    const ang = lerp(12, fingers ? 74 : sp.tipShape === 'broad' ? 74 : 80, u ** 0.9);
    const reach = H - p.x;
    const L = lerp(chord(2) * 0.90, Math.min(reach / Math.sin(ang * Math.PI / 180), H * 0.42), sp.tipShape === 'pointed' ? u ** 1.15 : u ** 0.75)
      * (fingers ? 1 + 0.10 * Math.sin(u * Math.PI) - 0.10 * ss(0.85, 1, u) : 1);
    feather(B, {
      base: [p.x, p.y - 0.004 * H + 0.0012 * H * (1 - u), p.z - 0.02 * H], dir: back(ang), up: Y, L, W: sp.chord * (fingers ? 0.20 : 0.175) * f, nu: q.fu, nv: q.fv,
      tilt: 0.12, camber: 0.06, droop: fingers ? -0.06 : 0.03, shaft: lerp(0.45, 0.7, u), tip: fingers ? 0.8 : 0.68, notch: fingers ? 0.48 * ss(0.3, 0.55, u) : 0,
      color: (v) => C.flight(true, u, v), w2: 1, w3: 1, flex: fingers ? 0.42 : 0.26,
    });
  }

  // coverts: overlapping rows, shorter and higher towards the leading edge
  const covert = (r, under) => {
    const n = Math.round((sp.secondaries + 8) * [1, 1.3, 1.6][r]);
    for (let i = 0; i < n; i++) {
      const s = lerp(0.08, 2.88, (i + 0.5) / n);
      const p = at(s);
      const ch = chord(s);
      const taper = s > 2 ? lerp(1, 0.55, s - 2) : 1;
      const L = ch * [0.40, 0.27, 0.19][r] * taper;
      const z0 = p.z + ch * [-0.10, 0.0, 0.055][r] * taper;
      const lift = ch * [0.022, 0.036, 0.046][r] * taper;
      const j = ((i * 7919 + r * 104729) % 97) / 97 - 0.5; // small, fixed irregularity
      const tone = 1 + j * 0.16;
      const col = (under ? C.underCovert : C.covert(r)).clone().multiplyScalar(tone);
      feather(B, {
        base: [p.x, p.y + (under ? -lift * 0.7 : lift), z0], dir: back((s > 2 ? lerp(10, 50, s - 2) : lerp(-4, 9, s / 2)) + j * 5), up: under ? DOWN : Y,
        L, W: (T[0] - S[0]) / n * 2.3, nu: q.tu, nv: q.tv, tilt: under ? -0.06 : 0.06, camber: 0.12, droop: 0.02, tip: 0.55,
        color: () => col, w2: w2(s), w3: w3(s), under: 0,
      });
    }
  };
  for (let r = 0; r < q.rows; r++) covert(r, false);
  for (let r = 0; r < q.under; r++) covert(r, true);

  // the thumb feathers, flat against the leading edge at the wrist
  if (q.rows === 3) for (let i = 0; i < 3; i++) {
    const p = at(2.0);
    const ch = chord(2);
    feather(B, {
      base: [p.x - ch * 0.05, p.y + ch * (0.040 + i * 0.006), p.z + ch * (0.045 - i * 0.03)], dir: back(77 - i * 5), up: Y, L: ch * (0.40 - i * 0.07), W: ch * 0.10,
      nu: q.fu, nv: q.fv, tilt: 0.1, camber: 0.1, droop: 0.05, tip: 0.6, color: (v) => C.flight(false, 0, v * 0.6), w2: 1, w3: 0.9, under: 0,
    });
  }
}

export function buildBird(key, lod = 0) {
  const sp = SPECIES[key];
  const q = LODS[lod];
  const B = new Builder();
  const C = sp.colors;
  wing(B, sp, q);
  B.mirrorWing(0, 0);

  loft(B, sp.body, q.rings, q.sides, KIND.body, (z, up) => C.body(z, up));
  if (sp.bareFrom) { // naked head: skin, not feathers
    for (let k = 0; k < B.n; k++) if (B.a[k * 4] === KIND.body && B.b[k * 4] === 0 && B.p[k * 3 + 2] > sp.bareFrom) B.a[k * 4] = KIND.bare;
  }
  const br = Math.max(3, q.rings >> 2);
  const bs = Math.max(4, q.sides >> 1);
  loft(B, sp.bill, br, bs, KIND.bare, (z, up, f) => C.bill(f));
  if (sp.pouch) loft(B, sp.pouch, br, bs, KIND.bare, () => C.pouch);
  if (q.eye) {
    const [z, y, x, r] = sp.eye;
    for (const s of [1, -1]) {
      if (sp.ring) ball(B, s * (x - r * 0.28), y, z, r * 1.22, q.eye, c(sp.ring), KIND.bare);
      ball(B, s * x, y, z, r, q.eye, c(sp.eyeCol), KIND.eye);
      if (sp.eyeCol[1] > '9') ball(B, s * (x + r * 0.55), y, z + r * 0.15, r * 0.6, q.eye, c('#050505'), KIND.eye);
    }
  }
  const [tz, ty, tl, tw, spread] = sp.tail;
  const nt = q.thin === 1 ? 12 : q.thin === 2 ? 6 : 3;
  for (let i = 0; i < nt; i++) {
    const k = (i / (nt - 1)) * 2 - 1;
    const a = k * spread * Math.PI / 180;
    feather(B, {
      base: [k * tw * 0.35, ty - Math.abs(k) * 0.004 * sp.span, tz + 0.02 * sp.span], dir: new THREE.Vector3(Math.sin(a), -0.03, -Math.cos(a)).normalize(), up: new THREE.Vector3(0, 1, 0),
      L: tl * (1 - 0.08 * Math.abs(k)) + 0.02 * sp.span, W: tw * 0.62 * Math.sqrt(q.thin), nu: q.fu, nv: q.fv, tilt: 0.06 * Math.sign(k), camber: 0.05, droop: 0.03, tip: 0.88, color: () => C.tail, wing: 0, under: 0.5,
    });
  }
  if (lod === 0) {
    feet(B, sp);
    contour(B, sp, C.body);
    // shoulder feathers lie back over the join between wing and body
    const [sx, sy, sz] = sp.shoulder;
    for (const s of [1, -1]) for (let r = 0; r < 3; r++) for (let i = 0; i < 7; i++) {
      const u = i / 6;
      const len = sp.chord * lerp(0.42, 0.62, u) * (1 - r * 0.18);
      const col = C.body(sz * 0.5, 0.95).clone().lerp(C.covert(2), 0.5).multiplyScalar(0.94 + 0.12 * ((i * 5 + r * 3) % 7) / 7);
      const dir = new THREE.Vector3(s * lerp(0.18, -0.06, u), -0.10, -1).normalize();
      feather(B, {
        base: [s * sx * lerp(1.25, 0.35, u), sy + sp.chord * (lerp(0.075, 0.125, u) + r * 0.012), sz + sp.chord * (0.10 - 0.20 * r * 0.6)], dir, up: new THREE.Vector3(s * 0.35 * (1 - u), 1, 0).normalize(),
        L: len, W: sp.chord * 0.20, nu: 3, nv: 6, camber: 0.35, droop: 0.12, tip: 0.55, color: () => col, wing: 0, under: 0,
      });
    }
  }
  return B.geometry();
}

/* Legs trailed back under the tail, as these birds fly. */
function feet(B, sp) {
  const { z, y, len, r, col, web } = sp.foot;
  const color = c(col);
  for (const s of [1, -1]) {
    const x = s * sp.body[3][2] * 0.38;
    const stick = (a, b, ra, rb) => {
      const A = new THREE.Vector3(...a);
      const D = new THREE.Vector3(...b).sub(A);
      const n = new THREE.Vector3(0, 1, 0).cross(D).normalize();
      const m = D.clone().cross(n).normalize();
      B.grid(8, 3, (u, v) => {
        const th = u * Math.PI * 2;
        const w = lerp(ra, rb, v);
        const p = A.clone().addScaledVector(D, v).addScaledVector(n, Math.cos(th) * w).addScaledVector(m, Math.sin(th) * w);
        B.vert(p.toArray(), color, [u, v], [KIND.bare, 0, 0, 0], [0, len, r, 0]);
      });
    };
    const heel = [x, y - r, z - len];
    stick([x, y + r * 3, z], heel, r * 1.2, r);
    const toes = [-24, 0, 24].map((d) => { const a = (d + s * 6) * Math.PI / 180; return [heel[0] + Math.sin(a) * len * 0.62, heel[1] - len * 0.06, heel[2] - Math.cos(a) * len * 0.62]; });
    toes.forEach((t) => stick(heel, t, r * 0.75, r * 0.35));
    if (web) for (let i = 0; i < 2; i++) {
      B.grid(4, 4, (u, v) => {
        const p = [0, 1, 2].map((k) => lerp(heel[k], lerp(toes[i][k], toes[i + 1][k], u), v * (1 - 0.32 * u * (1 - u))));
        B.vert(p, color, [u, v], [KIND.bare, 0, 0, 0], [0, len, r, 0]);
      });
    }
  }
}
