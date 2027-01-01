/* Orbital launch mount and flame trench, in the style of the rebuilt pads.
 *
 * A flat table on four legs stands over a concrete trench.  Under the rocket a
 * water-cooled steel ridge splits the flame and turns it out of both ends.  The
 * trench outline is the mapped one (trench.js).  The table, its two hoods, the
 * 20 clamps, the holes for cooling water and the big pipes follow photos of Pad 2
 * from 2026; sizes are scaled from those by eye.  The deck is about 3 m higher
 * than the real one, so the rocket keeps the height the rest of the game uses.
 *
 * Moving parts: OLM1_Clamp01..20 (rotation 0 = holding), OLM1_BQDArm1 and 2,
 * one in each hood (they slide out along local +X).
 */
import * as THREE from 'three';
import { Kit, TAU } from './kit.js';
import { mulberry32, paint } from './materials.js';
import { TRENCH, fromTrench, trenchFloor } from './trench.js';
import { APRON, surveyY } from './terrain.js';
import { WALL_DIR } from './fx/launchState.js';

export const DECK = 16.9; // top plate; the booster stands on the clamps at 18.0
const UNDER = 14.2; // bottom of the table
const HALF_S = 10.5; // table, along the trench
const HALF_Q = 13; // and across it
const HOLE = 5.35; // the opening the engines fire through
const CLAMP_R = 5.25;

const clamp01 = (x) => Math.min(Math.max(x, 0), 1);
const ss = (a, b, x) => { const u = clamp01((x - a) / (b - a)); return u * u * (3 - 2 * u); };

/* ------------------------------------------------------------- materials */

/** Water-cooled plate: rows of small outlets, weld seams, colours left by heat
 *  and trails of rust and lime under the holes.  One tile is 3.5 m. */
function coolingPlate(rng, base) {
  const m = paint(rng, base, { scorch: 0.6, metalness: 0.55, roughness: 0.5, bump: 0.6 });
  const c = m.map.image, g = c.getContext('2d'), N = c.width;
  for (let i = 0; i < 90; i++) { // straw, brown and blue where the steel got hot
    const x = rng() * N, y = rng() * N, r = 60 + rng() * 190;
    const k = ['120,70,30', '70,45,60', '40,58,86', '30,24,20'][Math.floor(rng() * 4)];
    for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) {
      const gr = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
      gr.addColorStop(0, `rgba(${k},0.13)`);
      gr.addColorStop(1, `rgba(${k},0)`);
      g.fillStyle = gr;
      g.fillRect(x + dx - r, y + dy - r, 2 * r, 2 * r);
    }
  }
  const P = N / 12;
  for (let i = 0; i < 12; i++) {
    for (let j = 0; j < 12; j++) {
      const x = (i + (j % 2 ? 0.75 : 0.25)) * P, y = (j + 0.5) * P;
      const l = 14 + rng() * 60, gr = g.createLinearGradient(0, y, 0, y + l);
      gr.addColorStop(0, rng() < 0.3 ? 'rgba(126,72,34,0.40)' : 'rgba(190,184,170,0.22)');
      gr.addColorStop(1, 'rgba(120,90,60,0)');
      g.fillStyle = gr;
      g.fillRect(x - 3, y, 6, l);
      g.fillStyle = 'rgba(205,200,190,0.5)';
      g.beginPath(); g.arc(x, y, 7.5, 0, TAU); g.fill();
      g.fillStyle = '#0b0a09';
      g.beginPath(); g.arc(x, y, 5.5, 0, TAU); g.fill();
    }
  }
  for (const [x, y, w, h] of [[0, 0, N, 7], [0, 0, 7, N], [0, N / 2, N, 4]]) {
    g.fillStyle = 'rgba(16,13,11,0.75)';
    g.fillRect(x, y, w, h);
    g.fillStyle = 'rgba(214,206,192,0.28)';
    g.fillRect(x, y + (h < N ? h : 0), w > h ? w : 3, w > h ? 3 : h);
  }
  for (const t of [m.map, m.bumpMap]) t.repeat.set(2, 2);
  m.bumpMap.image = c;
  m.vertexColors = true;
  m.name = 'CoolingPlate';
  return m;
}

/* -------------------------------------------------------------- geometry */

/** Curved or flat sheet at(u, v) -> [x, y, z], u and v 0..1, with its own soot
 *  (soot(x, y, z) -> 0 clean .. 1 black).  lu, lv: size in metres for the texture. */
function sheet(k, mat, at, nu, nv, lu, lv, soot = () => 0) {
  const pos = [], uv = [], col = [], idx = [];
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const p = at(i / nu, j / nv);
      const c = 1 - 0.88 * clamp01(soot(...p));
      pos.push(...p);
      uv.push(((i / nu) * lu) / 7, ((j / nv) * lv) / 7);
      col.push(c, c * (0.94 + 0.06 * c), c * (0.88 + 0.12 * c));
      if (i && j) {
        const d = j * (nu + 1) + i, a = d - nu - 2;
        idx.push(a, a + 1, d, a, d, d - 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const flat = g.toNonIndexed().applyMatrix4(k.stack[k.stack.length - 1]);
  if (!k.parts.has(mat)) k.parts.set(mat, []);
  k.parts.get(mat).push(flat);
}

/** Solid from an (across, up) outline, `len` long along x. */
function prism(outline, len) {
  const s = new THREE.Shape(outline.map((p) => new THREE.Vector2(...p)));
  return new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-len / 2, 0, 0);
}

/* ---------------------------------------------------------------- trench */

/** Top of the side walls: level with the pad, stepping down to the flats. */
const kerb = (s) => 0.62 + (TRENCH.lip[1] + 0.45 - 0.62) * ss(24, TRENCH.half, s);

let coat; // weathered grey steel of the table, legs and hoods

function trench(k, plate, stone) {
  const T = TRENCH, L = T.half, W = T.width;
  // soot is thickest where the flame turns, streaky and thin by the lips
  const streak = (s, q) => 0.12 * Math.sin(q * 3.1 + Math.sin(s * 0.21) * 2) + 0.08 * Math.sin(q * 7.7 + s * 0.3);
  const soot = (s, y, q) => 0.80 - 0.62 * ss(6, L, Math.abs(s)) + streak(s, q);

  // deflector: both faces of the ridge, then a plated floor and the ramps
  for (const e of [-1, 1]) {
    const run = [[0, T.foot, 28, 18], [T.foot, T.ramp, 6, 8], [T.ramp, L, 22, 23]];
    run.forEach(([a, b, n, len], i) => {
      const s = (u) => e * (a + (b - a) * (i ? u : u * u * 0.35 + u * 0.65));
      sheet(k, i === 1 ? stone : plate, (u, v) => {
        const x = s(u), z = e * W * (1 - 2 * v);
        return [x, trenchFloor(x), z];
      }, n, 14, len, 2 * W, (x, y, z) => soot(x, y, z) * (i ? 1 : 0.55 + 0.45 * ss(1, 9, Math.abs(x))));
    });
    // stiffener joints across the deflector
    for (const s of [2.2, 4.6, 7.4, 10.4, T.foot]) k.box('dark', 0.16, 0.07, 2 * W, e * s, trenchFloor(s) + 0.05, 0);
    // drain grating along the foot of the ramp
    k.box('grating', 0.9, 0.08, 2 * W, e * (T.ramp - 0.6), T.floor + 0.05, 0);
  }
  // pipe along the top of the ridge, with a row of nozzles down each side
  k.put('vessel', new THREE.CylinderGeometry(T.cap, T.cap, 2 * W, 20).rotateX(Math.PI / 2).translate(0, T.ridge - 0.12, 0));
  for (let z = -W + 0.5; z < W; z += 0.8) for (const e of [-1, 1]) k.bar('dark', [e * 0.4, T.ridge + 0.1, z], [e * 0.72, T.ridge + 0.22, z], 0.07, 8);

  // side walls, steel-lined where the flame turns
  const wallFloor = (s) => Math.min(trenchFloor(s), T.ridge) - 0.3;
  for (const e of [-1, 1]) {
    const face = (mat, a, b, off, n) => sheet(k, mat, (u, v) => {
      const s = -e * (a + (b - a) * u), y0 = wallFloor(s), y1 = kerb(s);
      return [s, y0 + (Math.max(y1, y0 + 0.05) - y0) * v, e * (W - off)];
    }, n, 10, b - a, 9.5, (x, y, z) => soot(x, y, y) * (0.35 + 0.65 * ss(1.5, -5, y)) + 0.1);
    face(stone, -L, L, 0.04, 80);
    face(plate, -15.5, 15.5, 0.14, 40);
    for (const s of [-15.5, 15.5]) k.box('dark', 0.2, 9.4, 0.26, s, -4.3, e * (W - 0.1));
    // kerb on top, in 4 m lengths
    for (let s = -L; s < L; s += 4) {
      const m = s + 2;
      k.box('concrete', 3.97, 1.6, T.wall, m, (kerb(s) + kerb(s + 4)) / 2 - 0.78, e * (W + T.wall / 2));
      k.solid(2, 12, 0.6, m - 1, -5 + kerb(m) + 0.2, e * (W + 0.5));
      k.solid(2, 12, 0.6, m + 1, -5 + kerb(m) + 0.2, e * (W + 0.5));
      if (Math.abs(m) > 12) for (const o of [-1.2, 1.2]) k.box('yellow', 1.1, 0.02, 0.28, m + o, kerb(m) + 0.03, e * (W + T.wall - 0.3));
    }
    // pipes that feed the deflector, running down the wall
    for (const s of [-14.4, -13.2, 13.2, 14.4]) {
      k.pipe('vessel', [[s, 0.95, e * (W + 3.2)], [s, 0.95, e * (W - 0.45)], [s, T.floor + 0.6, e * (W - 0.45)]], 0.24, 0.6, 12);
      for (const y of [-1.5, -4.5, -7.3]) k.flange([s, y, e * (W - 0.45)], [0, 1, 0], 0.24);
    }
  }
  k.solid(9, 14, 2 * W, 0, -5, 0); // too steep to walk over
}

/** Concrete round the trench, laid on the surveyed ground, black near the mount. */
function apron(k, stone) {
  const L = TRENCH.half, W = TRENCH.width + TRENCH.wall, E = L + 7, Q = TRENCH.width + APRON;
  const lay = (s0, s1, q0, q1, ns, nq) => sheet(k, stone, (u, v) => {
    const s = s0 + (s1 - s0) * u, q = q0 + (q1 - q0) * v;
    const lip = Math.abs(s) >= L - 0.01 ? trenchFloor(s) : -1e3;
    const y = surveyY(...fromTrench(s, q)) + 0.09;
    return [s, Math.abs(q) < W + 0.1 ? Math.max(y, THREE.MathUtils.lerp(lip, y, ss(L, L + 4, Math.abs(s)))) : y, q];
  }, ns, nq, s1 - s0, q1 - q0, (x, y, z) => {
    const r = Math.hypot(x, z * 1.4), a = Math.atan2(z, x);
    return 0.9 * (1 - ss(12, 46, r)) + 0.45 * (1 - ss(L, L + 7, Math.abs(x))) * ss(L - 6, L, Math.abs(x)) * (1 - ss(6, 11, Math.abs(z)))
      + 0.2 * Math.sin(a * 23 + 2 * Math.sin(a * 7)) * (1 - ss(20, 44, r));
  });
  lay(-E, E, Q, W, 94, 6);
  lay(-E, E, -W, -Q, 94, 6);
  lay(-E, -L, W, -W, 8, 12);
  lay(L, E, W, -W, 8, 12);
}

/* ----------------------------------------------------------------- mount */

function table(k, plate) {
  // top and bottom plates, open under the rocket
  const flat = (y, up, mat, R) => {
    for (let i = 0; i < 4; i++) {
      const a0 = (i / 4) * TAU - Math.PI / 4;
      sheet(k, mat, (u, v) => {
        const a = a0 + (up ? 1 - u : u) * (TAU / 4);
        const c = Math.cos(a), s = Math.sin(a);
        const out = i % 2 ? HALF_Q / Math.abs(s) : HALF_S / Math.abs(c);
        // the corners belong to the longer side
        const o = Math.min(HALF_S / Math.max(Math.abs(c), 1e-6), HALF_Q / Math.max(Math.abs(s), 1e-6), Math.max(out, 0) + 99);
        const r = R + (o - R) * v;
        return [r * c, y, r * s];
      }, 40, 8, 16, 8, (x, yy, z) => {
        const r = Math.hypot(x, z);
        return up ? 0.62 - 0.5 * ss(6, 12, r) + 0.12 * Math.sin(Math.atan2(z, x) * 31) * (1 - ss(6, 11, r)) : 0.85 - 0.3 * ss(5, 13, r);
      });
    }
  };
  flat(DECK, true, plate, HOLE);
  flat(UNDER, false, plate, HOLE + 0.5);
  sheet(k, plate, (u, v) => { // throat, flaring downwards
    const r = HOLE + 0.5 * (1 - v);
    return [r * Math.cos(-u * TAU), UNDER + (DECK - UNDER) * v, r * Math.sin(-u * TAU)];
  }, 72, 3, 35, 2.7, () => 0.7);

  // box girders round the edge, ribs and lifting lugs
  const H = DECK - UNDER, y = (DECK + UNDER) / 2;
  for (const e of [-1, 1]) {
    k.box(coat, 2 * HALF_S, H, 0.3, 0, y, e * (HALF_Q - 0.15));
    k.box(coat, 0.3, H, 2 * HALF_Q, e * (HALF_S - 0.15), y, 0);
    for (let s = -HALF_S + 0.5; s <= HALF_S; s += 1.9) k.box('frame', 0.09, H - 0.1, 0.24, s, y, e * (HALF_Q + 0.1));
    for (let q = -HALF_Q + 0.6; q <= HALF_Q; q += 1.97) k.box('frame', 0.24, H - 0.1, 0.09, e * (HALF_S + 0.1), y, q);
    for (const yy of [UNDER + 0.06, DECK - 0.06]) {
      k.box('frame', 2 * HALF_S + 0.6, 0.12, 0.62, 0, yy, e * HALF_Q);
      k.box('frame', 0.62, 0.12, 2 * HALF_Q, e * HALF_S, yy, 0);
    }
    for (const s of [-8.6, 8.6]) k.box('dark', 0.9, 0.7, 0.14, s, DECK + 0.35, e * (HALF_Q - 0.7));
  }
  // cross girders seen from below
  for (const s of [-7.6, 7.6]) k.beam('dark', [s, UNDER - 0.35, -HALF_Q + 0.6], [s, UNDER - 0.35, HALF_Q - 0.6], 0.8);
}

/** Four legs astride the trench: upright inside, sloping outside, clad in plate. */
function legs(k, plate) {
  const q0 = TRENCH.width + 0.35, qb = 16.4, qt = HALF_Q - 0.1;
  for (const e of [-1, 1]) {
    for (const s of [-7.9, 7.9]) {
      const w = 4.4;
      const slope = (y) => qb + ((qt - qb) * y) / UNDER;
      const side = (q, y) => [e * q, y];
      const g = prism([side(q0, -0.4), side(qb, -0.4), side(qt, UNDER), side(q0, UNDER)], w);
      // ExtrudeGeometry turned about Y puts the outline's first axis on -Z
      k.put(coat, g.scale(1, 1, -1).translate(s, 0, 0).toNonIndexed());
      fixWinding(k, coat);
      // blast plate on the inside and on the trench ends
      sheet(k, plate, (u, v) => [s + e * w * (u - 0.5) * 1.02, -0.3 + (UNDER + 0.3) * v, e * (q0 - 0.06)], 4, 8, w, UNDER, (x, y) => 0.88 - 0.35 * ss(2, 14, y));
      // bands, doors and bolts on the sloping face
      for (const y of [0.4, 3.6, 6.9, 10.2, 13.4]) k.box('frame', w + 0.2, 0.2, 0.2, s, y, e * (slope(y) + 0.05));
      for (const [y, h] of [[2.0, 2.1], [5.25, 1.5], [8.55, 1.5], [11.8, 1.5]]) {
        for (const o of [-1.05, 1.05]) {
          k.at(s + o, y, e * (slope(y) + 0.03), 0, () => {
            const tilt = Math.atan2(qb - qt, UNDER) * -e;
            for (const [mat, ww, hh, d] of [['dark', 1.55, h, 0.08], ['frame', 1.3, h - 0.25, 0.14]]) {
              k.put(mat, new THREE.BoxGeometry(ww, hh, d).rotateX(tilt));
            }
            for (const dx of [-0.55, 0.55]) for (const dy of [-0.4, 0, 0.4]) k.put('dark', new THREE.BoxGeometry(0.07, 0.07, 0.2).translate(dx, dy * h, 0).rotateX(tilt));
          });
        }
      }
      k.box('concrete', w + 1.6, 0.9, qb - q0 + 1.6, s, 0.25, e * (q0 + qb + 0.6) / 2);
      k.solid(w, 24, qb - q0, s, 5, e * (q0 + qb) / 2);
    }
    // brace between the two legs of a side, high enough to leave the flame in view
    k.beam(coat, [-5.7, 12.6, e * 11], [5.7, 12.6, e * 11], 0.9);
    for (const s of [-1, 1]) k.beam(coat, [s * 5.7, 9.4, e * 11], [s * 1.6, 12.4, e * 11], 0.6);
  }
}

/** Reverse the triangles of the last piece added: mirroring turned them inside out. */
function fixWinding(k, mat) {
  const list = k.parts.get(mat), g = list[list.length - 1];
  for (const a of Object.values(g.attributes)) {
    const n = a.itemSize, d = a.array;
    for (let i = 0; i < a.count; i += 3) for (let c = 0; c < n; c++) {
      const t = d[(i + 1) * n + c];
      d[(i + 1) * n + c] = d[(i + 2) * n + c];
      d[(i + 2) * n + c] = t;
    }
  }
  g.computeVertexNormals();
}

/** Cooling and deluge water: two mains up the outside, along the deck, round the ring. */
function pipework(k) {
  for (const e of [-1, 1]) {
    const q = e * (HALF_Q + 1.0);
    for (const s of [-1, 1]) {
      // from the ground, up the leg's slope, then along the edge of the deck
      k.pipe('frame', [[s * 11.4, -0.6, e * 19.5], [s * 11.4, 1.3, e * 19.5], [s * 11.4, 1.3, e * 17.2], [s * 11.4, UNDER + 1.2, q], [s * 1.2, UNDER + 1.2, q]], 0.52, 1.3, 18);
      k.flange([s * 7.5, UNDER + 1.2, q], [1, 0, 0], 0.52);
      k.flange([s * 3.6, UNDER + 1.2, q], [1, 0, 0], 0.52);
      k.valve([s * 11.4, 1.3, e * 18.3], [0, 0, 1], 0.42, 'can');
      for (const o of [2.4, 5.2, 9]) k.pipe('frame', [[s * o, UNDER + 1.2, q], [s * o, DECK + 0.42, q], [s * o, DECK + 0.42, e * (HALF_Q - 1.3)], [s * o, DECK - 0.1, e * (HALF_Q - 1.3)]], 0.2, 0.4, 12);
    }
    k.put('vessel', new THREE.SphereGeometry(0.75, 18, 12).translate(0, UNDER + 1.2, q));
  }
  // ring main under the deck
  k.put('vessel', new THREE.TorusGeometry(7.2, 0.3, 10, 72).rotateX(Math.PI / 2).translate(0, UNDER - 0.45, 0));
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * TAU, c = Math.cos(a), s = Math.sin(a);
    k.bar('vessel', [7.2 * c, UNDER - 0.45, 7.2 * s], [6.1 * c, UNDER - 0.75, 6.1 * s], 0.11, 8);
  }
}

/** Armoured housings of the clamps, and the ring they stand on. */
function clampRing(k, plate) {
  sheet(k, plate, (u, v) => {
    const a = -u * TAU, r = [HOLE, 7.1, 7.35][Math.round(v * 2)], y = [DECK + 0.32, DECK + 0.32, DECK][Math.round(v * 2)];
    return [r * Math.cos(a), y, r * Math.sin(a)];
  }, 80, 2, 40, 2, () => 0.6);
  for (let i = 0; i < 20; i++) {
    k.at(0, 0, 0, -((i * 18 + 4) * Math.PI) / 180, () => {
      const box = prism([[6.95, DECK + 0.3], [6.95, DECK + 0.75], [6.45, DECK + 1.45], [5.75, DECK + 1.45], [5.6, DECK + 0.3]], 0.12);
      for (const z of [-0.5, 0.5]) k.put('dark', box.clone().rotateY(-Math.PI / 2).rotateY(Math.PI).scale(-1, 1, 1).translate(0, 0, z));
      k.box('frame', 0.12, 0.8, 1.12, 6.86, DECK + 0.6, 0);
      k.bar('vessel', [6.55, DECK + 0.75, 0], [5.55, DECK + 0.95, 0], 0.13, 10);
      k.box('dark', 0.5, 0.36, 1.0, 5.85, DECK + 0.45, 0);
    });
  }
}

/** The hood over each quick-disconnect: a curved armoured shell, open to the rocket. */
function hood(k, plate) {
  // outline in (distance from the rocket, height)
  const arc = [];
  for (let i = 0; i <= 14; i++) {
    const a = (i / 14) * (Math.PI / 2);
    arc.push([7.1 + 4.3 * Math.sin(a + 0), DECK + 2.6 + 3.3 * Math.cos(a)]);
  }
  const line = [[6.2, DECK + 5.75], ...arc, [11.4, DECK]];
  const w = 2.5;
  let len = 0;
  const at = [0];
  for (let i = 1; i < line.length; i++) at.push((len += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])));
  const on = (u) => {
    const d = u * len;
    let i = 1;
    while (i < at.length - 1 && at[i] < d) i++;
    const f = (d - at[i - 1]) / (at[i] - at[i - 1]);
    return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * f, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * f];
  };
  for (const [off, flip] of [[0, 1], [-0.22, -1]]) {
    sheet(k, plate, (u, v) => {
      const [r, y] = on(u);
      return [r + off, y + off * 0.8 * (y > DECK + 1 ? 1 : 0), flip * w * (2 * v - 1) * -1];
    }, 30, 4, len, 2 * w, (x) => 0.62 - 0.4 * ss(6, 11, x));
  }
  const cheek = [[6.2, DECK + 5.75], ...arc, [11.4, DECK], [7.6, DECK], [7.6, DECK + 2.2], [6.2, DECK + 4.2]];
  for (const z of [-w, w]) {
    const s = new THREE.Shape(cheek.map((p) => new THREE.Vector2(...p)));
    k.put(coat, new THREE.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false }).translate(0, 0, z - 0.08));
    for (const u of [0.12, 0.3, 0.48, 0.66, 0.84]) { const [r, y] = on(u); k.box('frame', 0.16, 0.16, 0.4, r, y, z); }
  }
  for (const u of [0.14, 0.36, 0.58, 0.8]) { const [r, y] = on(u); k.bar('frame', [r + 0.05, y + 0.05, -w], [r + 0.05, y + 0.05, w], 0.09, 6); }
  k.box('dark', 3.4, 0.4, 3.6, 9.4, DECK + 0.2, 0);
  k.pipe('vessel', [[9.8, DECK + 0.2, -1.2], [9.8, DECK + 3.3, -1.2], [8.4, DECK + 3.3, -1.2]], 0.28, 0.7, 12);
  k.pipe('vessel', [[9.8, DECK + 0.2, 1.2], [9.8, DECK + 3.3, 1.2], [8.4, DECK + 3.3, 1.2]], 0.28, 0.7, 12);
  k.box(coat, 1.0, 5.2, 1.4, 12.1, DECK - 0.2, 0); // service box on the back
}

export function buildOLM(MAT, seed = 20230728) {
  const rng = mulberry32(seed);
  const plate = coolingPlate(rng, '#6d655c');
  plate.side = THREE.DoubleSide;
  const stone = paint(rng, '#a39c8e', { scorch: 0.5, metalness: 0, roughness: 0.92 });
  stone.vertexColors = true;
  stone.name = 'TrenchConcrete';

  coat = paint(rng, '#85827c', { scorch: 0.55, metalness: 0.35, roughness: 0.6, bump: 0.5 });
  coat.name = 'MountSteel';

  const g = new THREE.Group();
  g.name = 'OLM1';
  const yaw = -WALL_DIR; // local x runs along the trench, z across it
  const pit = new Kit('FlameTrench');
  pit.at(0, 0, 0, yaw, () => { trench(pit, plate, stone); apron(pit, stone); });
  const top = new Kit('OLM1');
  top.at(0, 0, 0, yaw, () => {
    table(top, plate);
    legs(top, plate);
    pipework(top);
    for (const a of [Math.PI / 2, -Math.PI / 2]) top.at(0, 0, 0, a, () => hood(top, plate));
  });
  clampRing(top, plate);
  g.add(pit.done(), top.done());

  // ---- 20 hold-down clamps, each hinged at its own origin
  const D2R = Math.PI / 180;
  const claw = new Kit('claw');
  const jaw = new THREE.Shape([[-0.1, -0.75], [0.32, -0.75], [0.42, 0.35], [0.12, 0.8], [-0.62, 0.8], [-0.62, 0.46], [-0.16, 0.38]].map((p) => new THREE.Vector2(...p)));
  claw.put('dark', new THREE.ExtrudeGeometry(jaw, { depth: 0.44, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1 }).translate(0, 0, -0.22));
  claw.bar('vessel', [0.1, -0.55, -0.42], [0.1, -0.55, 0.42], 0.13, 14);
  claw.box('frame', 0.06, 0.8, 0.3, 0.42, -0.1, 0);
  const proto = claw.done();
  for (let i = 0; i < 20; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.y = -(i * 18 + 4) * D2R;
    const c = new THREE.Group();
    c.name = `OLM1_Clamp${String(i + 1).padStart(2, '0')}`;
    c.position.set(CLAMP_R, 18.3, 0);
    proto.children.forEach((m) => { const n = new THREE.Mesh(m.geometry, m.material); n.castShadow = true; n.name = `${c.name}_${m.name}`; c.add(n); });
    pivot.add(c);
    g.add(pivot);
  }

  // ---- the plates that feed the booster, sliding back into the hoods
  for (const [i, turn] of [[1, 90], [2, -90]]) {
    const arm = new Kit(`OLM1_BQDArm${i}`);
    arm.box('dark', 1.5, 1.3, 1.5, 5.75, DECK + 2.6, 0);
    arm.box('frame', 0.35, 1.9, 1.9, 4.85, DECK + 2.6, 0);
    for (const z of [-0.55, 0, 0.55]) arm.bar('pipe', [6.4, DECK + 2.9, z], [8.0, DECK + 3.1, z], 0.16, 12);
    const mount = new THREE.Group();
    mount.rotation.y = -WALL_DIR - turn * D2R;
    mount.add(arm.done());
    g.add(mount);
  }
  return g;
}

/** Let go of the booster: 0 = clamped and connected, 1 = clear of the hull. */
export function setOLMRelease(olm, u) {
  for (let i = 1; i <= 20; i++) olm.getObjectByName(`OLM1_Clamp${String(i).padStart(2, '0')}`).rotation.z = -0.9 * u;
  for (const i of [1, 2]) olm.getObjectByName(`OLM1_BQDArm${i}`).position.x = 2.2 * u;
}
