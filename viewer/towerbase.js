/* Lower 70 m of the launch tower: concrete column bases, the two open bays the
 * tower model lacks, black blast cladding, risers, stairs, and the plant
 * building at the foot of tower 1.
 *
 * Frame: the tower's own (see tower.js), +Z to the mount, columns on the axes.
 * Floor pitch, column spacing and the building's outline and roof come from the
 * USGS 2023 laser scan; the cladding layout follows SpaceX's July 2023 photo of
 * the deluge test.  Doors, louvres and small pipes are typical fittings.
 */
import * as THREE from 'three';
import { Kit } from './kit.js';
import { groundY } from './terrain.js';

const COL = 7.45; // column centres, from the tower axis
const FLOORS = [9.46, 14.77, 20.08]; // the model's own floors carry on from here
const Q = Math.PI / 4;

/** Run fn on each of the four faces: X along the face, +Z outwards. */
const face = (k, i, fn) => {
  const a = Q + i * 2 * Q; // 0: +X+Z, 1: +X-Z, 2: -X-Z, 3: -X+Z
  const d = COL * Math.SQRT1_2;
  k.at(Math.sin(a) * d, 0, Math.cos(a) * d, a, fn);
};
const HALF = COL * Math.SQRT1_2; // half the column spacing along a face

function columns(k) {
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    k.at(Math.sin(a) * COL, 0, Math.cos(a) * COL, a + Q, () => {
      k.box('concrete', 3.4, 2.0, 3.4, 0, -0.55, 0);
      k.box('concrete', 2.3, 9.4, 2.3, 0, 5.1, 0);
      // chamfered cap and base plate
      const g = new THREE.CylinderGeometry(1.12 * Math.SQRT2 * 0.72, 1.15 * Math.SQRT2, 0.9, 4, 1).rotateY(Q);
      k.put('concrete', g.toNonIndexed().translate(0, 10.25, 0));
      k.box('steelCol', 1.45, 6.9, 1.45, 0, 13.92, 0); // the model's columns start here
      k.box('frame', 1.75, 0.08, 1.75, 0, 10.74, 0);
      for (const y of [11.2, 14.77]) k.box('steelCol', 1.53, 0.35, 1.53, 0, y, 0);
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          k.box('frame', 0.12, 9.3, 0.12, sx * 1.1, 5.1, sz * 1.1); // steel corner guards
          k.bar('dark', [sx * 0.78, 10.7, sz * 0.78], [sx * 0.78, 10.95, sz * 0.78], 0.035, 6);
        }
      }
    });
  }
}

function bays(k) {
  for (let i = 0; i < 4; i++) {
    face(k, i, () => {
      FLOORS.forEach((y, f) => {
        if (f === 2) return;
        k.beam('steelCol', [-HALF + 0.7, y, 0], [HALF - 0.7, y, 0], 0.55);
        const top = FLOORS[f + 1];
        // chevron, as in the scan
        for (const s of [-1, 1]) k.beam('steelCol', [0, y + 0.25, 0], [s * (HALF - 0.8), top - 0.3, 0], 0.38);
        k.box('frame', 1.3, 0.75, 0.06, 0, y + 0.45, 0);
      });
    });
  }
  // floors: grating on joists, open where the stairs climb
  for (const y of FLOORS.slice(0, 2)) {
    k.at(0, 0, 0, Q, () => {
      const L = HALF * 2 - 0.4;
      k.box('grating', L, 0.05, L * 0.56, 0, y + 0.29, L * 0.22);
      k.box('grating', L * 0.3, 0.05, L * 0.44, -L * 0.35, y + 0.29, -L * 0.28);
      for (let j = -3; j <= 3; j++) k.beam('frame', [(j * L) / 7, y + 0.1, -L / 2], [(j * L) / 7, y + 0.1, L / 2], 0.3);
      k.rail('yellow', [[-L * 0.2, y + 0.32, -L / 2], [-L * 0.2, y + 0.32, -L * 0.06], [L / 2, y + 0.32, -L * 0.06]]);
    });
  }
}

/* Black steel panels on the two faces towards the mount, 1 m to 64 m up. */
function cladding(k) {
  const W = HALF * 2 - 1.5;
  const rows = 24, cols = 4;
  const y0 = 1.0, H = 63 / rows, w = W / cols;
  for (const i of [0, 3]) {
    face(k, i, () => {
      const z = 0.52;
      for (let r = 0; r < rows; r++) {
        const y = y0 + (r + 0.5) * H;
        for (let c = 0; c < cols; c++) {
          const x = -W / 2 + (c + 0.5) * w;
          k.box('clad', w - 0.05, H - 0.05, 0.06, x, y, z);
          for (const sx of [-1, 1]) {
            for (const sy of [-0.36, 0, 0.36]) k.box('dark', 0.07, 0.07, 0.03, x + sx * (w / 2 - 0.13), y + sy * H, z + 0.04);
          }
          if (r % 6 === 3 && c === 1 + (i ? 1 : 0)) {
            k.box('frame', 0.9, 1.3, 0.04, x, y, z + 0.05); // access hatch
            k.box('dark', 0.78, 1.18, 0.05, x, y, z + 0.055);
          }
        }
        if (r % 2 === 0) k.beam('dark', [-W / 2, y - H / 2, z - 0.2], [W / 2, y - H / 2, z - 0.2], 0.24);
      }
      for (let c = 1; c < cols; c++) k.box('dark', 0.04, H * rows, 0.02, -W / 2 + c * w, y0 + 31.5, z - 0.01);
      for (const s of [-1, 1]) k.box('steelCol', 0.14, H * rows, 0.3, s * (W / 2 + 0.03), y0 + 31.5, z - 0.05);
      k.box('steelCol', W + 0.2, 0.2, 0.4, 0, y0 + H * rows + 0.08, z - 0.05);
    });
  }
}

/* Propellant, water and power risers up a back face to the ship arm. */
function risers(k) {
  face(k, 2, () => {
    const lines = [[-3.4, 0.28, 'pipeWhite'], [-2.65, 0.28, 'pipeWhite'], [-2.0, 0.17, 'pipe'], [-1.55, 0.1, 'pipe'], [-1.3, 0.06, 'frame']];
    lines.forEach(([x, r, mat], j) => {
      k.pipe(mat, [[x, 0.7, 5.5], [x, 0.7, 0.75], [x, 71, 0.75], [x + 0.2, 71.6, -2]], r, r * 3, 12);
      if (r < 0.09) return;
      for (let y = 6 + j * 0.8; y < 70; y += 12) k.flange([x, y, 0.75], [0, 1, 0], r);
      k.valve([x, 0.7, 3 + (j % 2) * 1.1], [0, 0, 1], r, j < 2 ? 'can' : 'red');
      k.box('concrete', 0.7, 0.7, 0.5, x, 0.1, 4.7);
    });
    for (let y = 4; y < 71; y += 2.655) {
      k.box('frame', 2.7, 0.12, 0.1, -2.35, y, 0.38);
      for (const [x, r] of lines) k.box('frame', r * 2.3, 0.08, 0.36, x, y, 0.55);
    }
    // cable ladder beside them
    for (const x of [1.4, 2.2]) k.box('frame', 0.05, 70, 0.12, x, 36, 0.6);
    for (let y = 1; y < 71; y += 0.6) k.box('frame', 0.8, 0.04, 0.04, 1.8, y, 0.58);
    for (let c = 0; c < 8; c++) k.bar('cable', [1.48 + c * 0.09, 1, 0.66], [1.48 + c * 0.09, 71, 0.66], 0.032, 5);
    k.box('sheetGrey', 1.6, 2.1, 0.6, 3.6, 1.25, 1.0);
    k.box('dark', 0.02, 2.0, 0.02, 3.6, 1.25, 1.31);
  });
}

/* Switchback stairs from the pad to the third floor. */
function stairs(k) {
  k.at(0, 0, 0, Q, () => {
    let y = 0.3;
    const levels = [3.35, 6.4, 9.75, 12.4, 15.06, 17.7, 20.35];
    const x0 = -0.3;
    levels.forEach((t, i) => {
      const dir = i % 2;
      const z = -2.6 - dir * 1.15;
      const run = 3.7;
      k.at(dir ? x0 + run : x0, 0, z, dir ? Math.PI : 0, () => k.stairs('yellow', 0, y, 0, t, 0.95, (t - y) / run));
      const lx = dir ? x0 - 0.6 : x0 + run + 0.6;
      k.box('grating', 1.25, 0.05, 2.3, lx, t - 0.02, -3.17);
      k.rail('yellow', [[lx - (dir ? 0.6 : -0.6), t, -4.3], [lx - (dir ? 0.6 : -0.6), t, -2.05]]);
      y = t;
    });
    for (const x of [x0 - 1.2, x0 + 4.9]) for (const z of [-4.35, -2.0]) k.beam('frame', [x, 0, z], [x, 20.3, z], 0.2, true);
  });
}

let proto = null;

/** Fixed lower part of a tower, in the tower's own frame. */
export function buildTowerBase(name) {
  if (!proto) {
    const k = new Kit('TowerBase');
    k.box('concrete', 15.2, 1.6, 15.2, 0, -0.62, 0, Q);
    columns(k);
    bays(k);
    cladding(k);
    risers(k);
    stairs(k);
    proto = k.done();
    delete proto.userData.solids;
  }
  const g = proto.clone();
  g.name = `${name}_Base`;
  g.children.forEach((m) => (m.name = m.name.replace('TowerBase', g.name)));
  return g;
}

/* The building wrapped round the foot of tower 1: outline in metres from the
 * tower axis on the world axes, roof falling from the tower to the outside. */
const PLAN = [[3.9, 7.2], [1.2, 13.4], [-10.2, 8.0], [-12.6, 0.4], [-9.0, -1.0], [-7.6, 2.6]];
const ROOF = [11.4, 10.1, 10.1, 10.1, 11.2, 11.5];

export function buildTowerHouse(x, z) {
  const k = new Kit('Tower1_House');
  k.at(x, groundY(x, z), z, 0, () => {
    const n = PLAN.length;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const [ax, az] = PLAN[i], [bx, bz] = PLAN[j];
      const L = Math.hypot(bx - ax, bz - az);
      const yaw = Math.atan2(-(bz - az), bx - ax);
      // plan runs so that the outside is on the right: local +Z after the turn
      k.at(ax, 0, az, yaw, () => {
        const wall = new THREE.Shape([[0, 2.4], [L, 2.4], [L, ROOF[j]], [0, ROOF[i]]].map((p) => new THREE.Vector2(...p)));
        const out = -1; // local -Z faces away from the tower
        k.put('sheetGrey', new THREE.ExtrudeGeometry(wall, { depth: 0.12, bevelEnabled: false }).translate(0, 0, -0.06));
        k.box('concrete', L + 0.3, 3.4, 0.45, L / 2, 0.75, 0);
        k.bar('frame', [0, ROOF[i], out * 0.12], [L, ROOF[j], out * 0.12], 0.12, 4);
        k.box('frame', 0.24, ROOF[i], 0.24, 0, ROOF[i] / 2, 0);
        if (L < 7) return;
        const z0 = out * 0.23;
        const slots = Math.floor(L / 3);
        for (let s = 0; s < slots; s++) {
          const sx = (L * (s + 0.5)) / slots;
          if (s % 3 === 1) {
            k.box('frame', 1.5, 2.5, 0.1, sx, 1.45, z0);
            for (const e of [-0.34, 0.34]) k.box('sheetWhite', 0.64, 2.35, 0.12, sx + e, 1.4, z0);
            k.box('dark', 0.03, 0.3, 0.1, sx - 0.08, 1.35, z0 + out * 0.08);
            k.box('dark', 0.4, 0.2, 0.25, sx, 3.05, z0);
            k.box('lamp', 0.32, 0.03, 0.18, sx, 2.94, z0 + out * 0.02);
          } else {
            k.box('dark', 1.7, 1.2, 0.05, sx, 7.4, out * 0.08);
            for (let q = 0; q < 8; q++) k.put('frame', new THREE.BoxGeometry(1.7, 0.02, 0.14).rotateX(-0.7).translate(sx, 6.9 + q * 0.145, out * 0.13));
            for (const e of [-1, 1]) k.box('frame', 0.08, 1.35, 0.16, sx + e * 0.86, 7.4, out * 0.12);
          }
          k.pipe('frame', [[sx + 1.2, 0.2, out * 0.35], [sx + 1.2, 5.2, out * 0.35], [sx + 1.2, 5.5, 0.1]], 0.05, 0.15, 8);
        }
        // gallery with rail at the level the scan shows (6.3 m)
        k.box('grating', L, 0.05, 1.1, L / 2, 5.9, out * 0.65);
        k.rail('yellow', [[0, 5.93, out * 1.18], [L, 5.93, out * 1.18]]);
        for (let q = 0.5; q < L; q += 2.4) k.bar('frame', [q, 4.9, out * 0.1], [q, 5.85, out * 1.1], 0.05, 4);
        k.solid(L, 11, 0.6, L / 2, 5.5, 0);
      });
    }
    // roof skin
    const pts = PLAN.map((p) => new THREE.Vector2(...p));
    const pos = [];
    for (const t of THREE.ShapeUtils.triangulateShape(pts, [])) {
      const v = t.map((i) => new THREE.Vector3(PLAN[i][0], ROOF[i] + 0.05, PLAN[i][1]));
      const up = v[1].clone().sub(v[0]).cross(v[2].clone().sub(v[0])).y > 0;
      for (const p of up ? v : [v[0], v[2], v[1]]) pos.push(p.x, p.y, p.z);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    k.put('sheetGrey', g);
    // low plinth on the mount side (scan: 1.3 m high, sloped edges)
    k.box('concrete', 6.4, 2.2, 4.6, 5.3, 0.15, -11, 0.35);
  });
  return k.done();
}
