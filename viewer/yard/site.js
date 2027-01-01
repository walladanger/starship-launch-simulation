/* Builds the working yards from layout.js and yard.json: machines, stores,
 * offices, the unfinished second pad and the road furniture.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundY } from '../terrain.js';
import { mulberry32 } from '../materials.js';
import { Kit, TAU } from '../kit.js';
import { shed, wallRun } from '../padworks.js';
import { FenceKit, stand } from '../standing.js';
import Y from '../assets/site/yard.json';
import { ZONES, SIGNS, CONES, GEAR } from './layout.js';
import * as M from './machines.js';
import { yardMaterials } from './materials.js';

const RAD = Math.PI / 180;
// these stay when the site is cleared for a launch
export const FIXED = new Set(['breakRoom', 'shed', 'slab', 'roundTank', 'vault', 'vaultBox', 'steelFrame', 'panels', 'block', 'washout', 'pipeYard']);

/** Upright solid with the outline `poly` ([x, z] points) from y0 to y1. */
export function prism(k, mat, poly, y0, y1) {
  const s = new THREE.Shape(poly.map(([x, z]) => new THREE.Vector2(x, -z)));
  k.put(mat, new THREE.ExtrudeGeometry(s, { depth: y1 - y0, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y0, 0));
}

/** Low wall round a closed outline. */
function rim(k, mat, poly, h, t, base = 0) {
  poly.forEach(([ax, az], i) => {
    const [bx, bz] = poly[(i + 1) % poly.length];
    const L = Math.hypot(bx - ax, bz - az);
    k.box(mat, L + t, h, t, (ax + bx) / 2, base + h / 2, (az + bz) / 2, -Math.atan2(bz - az, bx - ax));
  });
}

const centre = (poly) => [0, 1].map((i) => poly.reduce((a, p) => a + p[i], 0) / poly.length);
const about = (poly, [cx, cz]) => poly.map(([x, z]) => [x - cx, z - cz]);

const loads = (rng) => ({
  rebar: (k) => M.bundle(k, rng, { L: 6, W: 1.6, bars: 46 }),
  pipes: (k) => M.pipeStack(k, { n: 5, L: 4.6, r: 0.2 }),
});

/* One entry per model name used in layout.js: (kit, options, rng). */
const PLACE = {
  dumpster: (k) => M.dumpster(k),
  flatbed: (k, o, r) => M.flatbedTruck(k, { ...o, load: loads(r)[o.load] }),
  flatTrailer: (k, o, r) => M.flatTrailer(k, { ...o, load: loads(r)[o.load] }),
  boomLift: (k, o) => M.boomLift(k, o),
  office: (k, o) => M.container(k, { mat: 'boxWhite', H: 2.9, ...o, office: true }),
  container: (k, o) => M.container(k, o),
  beams: (k, { L }) => { for (let i = 0; i < 5; i++) { k.beam(yardMaterials().rust, [-L / 2, 0.34, -1.2 + i * 0.6], [L / 2 - (i % 3) * 0.5, 0.34, -1.2 + i * 0.6], 0.4); } for (const x of [-L / 3, L / 3]) k.box(yardMaterials().wood, 0.15, 0.14, 3.2, x, 0.07, 0); },
  telehandler: (k, o) => M.telehandler(k, o),
  excavator: (k, o) => M.excavator(k, o),
  loader: (k, o) => M.wheelLoader(k, o),
  dozer: (k, o) => M.dozer(k, o),
  roller: (k, o) => M.roller(k, o),
  skidSteer: (k, o) => M.skidSteer(k, o),
  scissorLift: (k, o) => M.scissorLift(k, o),
  crawlerCrane: (k, o) => M.crawlerCrane(k, { ...o, counter: o.mat === 'boxWhite' ? yardMaterials().boomBlack : 'dark' }),
  mobileCrane: (k, o) => M.mobileCrane(k, o),
  mixer: (k) => M.mixerTruck(k),
  generator: (k, o) => M.generator(k, o),
  cart: (k, o) => M.cart(k, o),
  lightTower: (k) => M.lightTower(k),
  semi: (k, o) => M.semiTrailer(k, o),
  tractor: (k, o) => { M.tractorCab(k, 0, o.mat || 'boxWhite'); k.solid(5, 3, 2.5, 0, 1.5, 0); },
  vault: (k) => M.vaultPad(k),
  dumpTruck: (k) => {
    const Q = yardMaterials();
    for (const [x, s] of [[2.2, 1], [-1.3, 1], [-2.6, 1]]) for (const z of [-1, 1]) M.wheel(k, x, 0.72 * s, z * 1.1, 0.72, 0.5, Q.catYellow);
    k.box('dark', 7, 0.4, 1.1, 0, 1.0, 0);
    k.box(Q.catYellow, 1.5, 0.8, 2, 3, 1.5, 0);
    M.cabin(k, 1.7, 1.2, 0, 1.5, 1.8, 1.9, Q.catYellow);
    const s = new THREE.Shape([[-4, 1.7], [0.6, 1.35], [0.8, 2.9], [-3.9, 2.7]].map((p) => new THREE.Vector2(...p)));
    for (const z of [-1.4, 1.32]) k.put(Q.catYellow, new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: false }).translate(0, 0, z));
    k.put(Q.catYellow, new THREE.BoxGeometry(4.6, 0.08, 2.7).rotateZ(-0.075).translate(-1.7, 1.55, 0));
    k.box(Q.catYellow, 0.08, 1.5, 2.7, 0.7, 2.15, 0);
    k.at(-1.6, 1.6, 0, 0, () => M.mound(k, mulberry32(5), { r: 1.5, h: 1.2, sx: 1.4, sz: 0.85 }));
    M.beacon(k, 1.7, 3.05, 0);
    k.solid(7.5, 3, 2.8, 0, 1.5, 0);
  },
  tanker: (k) => { // cryogenic delivery trailer at a truck offload station
    k.put('white', new THREE.CylinderGeometry(1.15, 1.15, 11, 28).rotateZ(Math.PI / 2).translate(0, 2.35, 0));
    for (const s of [-1, 1]) k.put('white', new THREE.SphereGeometry(1.15, 24, 12).scale(0.4, 1, 1).translate(s * 5.5, 2.35, 0));
    for (const x of [-3.5, 0, 3.5]) k.put('frame', new THREE.TorusGeometry(1.16, 0.035, 6, 32).rotateY(Math.PI / 2).translate(x, 2.35, 0));
    k.box('dark', 11, 0.25, 1, 0, 1.12, 0);
    k.box('sheetGrey', 0.9, 1.4, 2, -6.1, 1.8, 0);
    for (const x of [-3.2, -4.4]) for (const z of [-1, 1]) M.wheel(k, x, 0.5, z * 0.98, 0.5, 0.5, 'fin');
    M.tractorCab(k, 6.4, 'boxWhite');
    k.pipe('cable', [[-6.6, 1.2, 0.5], [-7.2, 0.5, 0.8], [-7.6, 0.1, 1.6], [-7.4, 0.08, 3]], 0.06, 0.4, 8);
    k.solid(15, 3.6, 2.5, 1, 1.8, 0);
  },
  boxTruck: (k) => {
    for (const x of [2.6, -2]) for (const z of [-1, 1]) M.wheel(k, x, 0.45, z * 0.95, 0.45, 0.4, 'fin');
    k.box('dark', 7, 0.2, 0.9, 0, 0.75, 0);
    k.box(yardMaterials().boxWhite, 5.2, 2.4, 2.4, -1.3, 2.1, 0);
    M.cabin(k, 2.5, 0.65, 0, 1.7, 1.75, 2.1, yardMaterials().boxWhite);
    k.solid(8, 3.2, 2.4, 0, 1.6, 0);
  },
  foldedBoom: (k, { mat = 'boxWhite' }) => { // concrete pump or lift, boom folded along its back
    const Q = yardMaterials();
    for (const x of [6.4, -5, -6.2]) for (const z of [-1, 1]) M.wheel(k, x, 0.5, z, 0.5, 0.4, 'fin');
    k.box('dark', 15, 0.35, 1.1, 0, 0.95, 0);
    M.cabin(k, 7, 0.8, 0, 1.8, 1.9, 2.3, Q[mat]);
    M.arm(k, Q[mat], [5, 2.6], [-7.4, 2.5], 0.6, 0.42, 0.5);
    M.arm(k, Q.machineGrey, [-7.2, 3.1], [4, 3.15], 0.42, 0.3, 0.4);
    k.box(Q[mat], 2.4, 1.2, 2.2, -5.6, 1.7, 0);
    k.solid(16, 3, 2.5, 0, 1.5, 0);
  },
  hut: (k) => { M.container(k, { mat: 'boxWhite', L: 4.6, W: 2.4, H: 2.6, office: true }); },
  shed: (k, o, r) => shed(k, r, o.w, o.h, o.d, 'white'),
  tent: (k) => {
    const Q = yardMaterials();
    for (const x of [-1.7, 1.7]) for (const z of [-1.7, 1.7]) k.bar('frame', [x, 0, z], [x, 2.3, z], 0.03, 6);
    k.put(Q.boxWhite, new THREE.ConeGeometry(2.6, 1.0, 4).rotateY(Math.PI / 4).translate(0, 2.8, 0));
    k.box(Q.boxWhite, 3.6, 0.3, 3.6, 0, 2.25, 0);
    k.box('sheetGrey', 1.8, 0.05, 0.75, 0, 0.75, 0);
  },
  shopTent: (k, o, r) => { // shade roof over benches beside Starhopper's lot
    k.at(0, 0, 0, 1.3, () => shed(k, r, 13, 4.2, 9.5, 'grey'));
  },
  mound: (k, o, r) => M.mound(k, r, { ...o, mat: o.sand ? yardMaterials().gravel : yardMaterials().dirt }),
  timber: (k, o, r) => { M.timber(k, r, o); k.at(0.3, 0, 1.7, 0.05, () => M.timber(k, r, { ...o, H: 0.5 })); },
  rebar: (k, o, r) => { for (const z of [-1.3, 0, 1.2]) k.at(r() * 0.5, 0, z, (r() - 0.5) * 0.06, () => M.bundle(k, r, { W: 0.8, ...o })); },
  scrap: (k, { r: R }, rng) => {
    const Q = yardMaterials();
    const mats = [Q.wood, Q.rust, Q.wood, 'frame', Q.rebar];
    for (let i = 0; i < 90; i++) {
      const a = rng() * TAU, d = Math.sqrt(rng()) * R, h = Math.max(0.1, (1 - d / R) * 1.2);
      const L = 0.8 + rng() * 2.4;
      k.put(mats[Math.floor(rng() * 5)], new THREE.BoxGeometry(L, 0.04 + rng() * 0.05, 0.06 + rng() * 0.22).rotateZ((rng() - 0.5) * 0.8).rotateY(rng() * TAU).translate(Math.cos(a) * d, h * rng() + 0.08, Math.sin(a) * d));
    }
    k.solid(R * 1.5, 1.2, R * 1.5, 0, 0.6, 0);
  },
  plates: (k, o) => M.plates(k, { ...o, mat: o.sand ? 'sheetTan' : yardMaterials().rust }),
  pipes: (k, o) => M.pipeStack(k, o),
  pallets: (k, { n, w }, rng) => {
    for (let i = 0; i < n; i++) k.at(-w / 2 + ((i + 0.5) * w) / n, 0, (i % 2) * 1.5 - 0.7 + (rng() - 0.5) * 0.3, (rng() - 0.5) * 0.3, () => M.palletLoad(k, rng));
  },
  formwork: (k, { n }, rng) => {
    for (let i = 0; i < n; i++) k.at(0, 0, (i - n / 2) * 0.62, (rng() - 0.5) * 0.04, () => M.formPanel(k, 4.8, 2.4));
    for (const x of [-2.2, 2.2]) k.bar('frame', [x, 0.1, (-n / 2) * 0.62 - 0.6], [x, 2.2, (n / 2) * 0.62], 0.04, 6);
    k.solid(5, 2.4, n * 0.62, 0, 1.2, 0);
  },
  frameRack: (k, { L }) => {
    const G = yardMaterials().frameGreen;
    for (const y of [0.3, 1.2, 2.1]) for (const z of [-1, 1]) k.beam(G, [-L / 2, y, z], [L / 2, y, z], 0.18);
    const n = Math.round(L / 1.6);
    for (let i = 0; i <= n; i++) {
      const x = -L / 2 + (i * L) / n;
      for (const z of [-1, 1]) k.bar(G, [x, 0, z], [x, 2.2, z], 0.06, 4);
      k.bar(G, [x, 0.3, -1], [x, 2.1, 1], 0.03, 5);
      if (i < n) for (const z of [-1, 1]) k.bar(G, [x, 0.3, z], [x + L / n, 2.1, z], 0.03, 5);
    }
    k.solid(L, 2.2, 2.2, 0, 1.1, 0);
  },
  washout: (k) => {
    const Q = yardMaterials();
    rim(k, Q.wood, [[-3, -2.2], [3, -2.2], [3, 2.2], [-3, 2.2]], 0.55, 0.08);
    k.box(Q.gravel, 5.9, 0.24, 4.3, 0, 0.12, 0);
    for (let i = 0; i < 4; i++) k.box(Q.wood, 3.4, 0.05, 0.28, 0.6 + i * 0.3, 0.6, -1.4 + i * 0.7, 0.3 * i);
  },
  panels: (k, { n, w }) => { // precast wall panels racked on edge
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (i * w) / (n - 1);
      k.put('concrete', new THREE.BoxGeometry(0.16, 2.7, 4.4).rotateZ(-0.07).translate(x, 1.45, 0));
    }
    for (const z of [-1.7, 1.7]) { k.box(yardMaterials().wood, w + 1, 0.15, 0.2, 0, 0.07, z); k.beam('frame', [-w / 2 - 0.6, 2.2, z * 1.38], [w / 2 + 0.6, 2.2, z * 1.38], 0.16); }
    for (const x of [-w / 2 - 0.6, 0, w / 2 + 0.6]) for (const z of [-2.4, 2.4]) k.bar('frame', [x, 0, z], [x, 2.3, z], 0.05, 6);
    k.solid(w, 2.8, 4.5, 0, 1.4, 0);
  },
  slab: (k, { w, d, bolts }) => {
    k.box('concrete', w, 1.2, d, 0, -0.4, 0);
    if (!bolts) return;
    for (let i = 0; i < Math.floor(w / 2.4); i++) for (const z of [-d / 2 + 0.7, d / 2 - 0.7]) for (const [a, b] of [[-0.2, -0.2], [0.2, -0.2], [0.2, 0.2], [-0.2, 0.2]]) k.bar('dark', [-w / 2 + 1.2 + i * 2.4 + a, 0.1, z + b], [-w / 2 + 1.2 + i * 2.4 + a, 0.5, z + b], 0.022, 6);
  },
  jersey: (k, { n }) => { for (let i = 0; i < n; i++) k.at((i - n / 2) * 3.05, 0, 0, 0, () => M.jersey(k)); },
  block: (k) => { k.box('concrete', 1.8, 0.9, 0.9, 0, 0.4, 0); k.solid(1.8, 1, 0.9, 0, 0.5, 0); },
  roundTank: (k) => {
    k.put('white', new THREE.CylinderGeometry(1.5, 1.5, 4.6, 36).translate(0, 2.5, 0));
    k.put('white', new THREE.SphereGeometry(1.5, 30, 10, 0, TAU, 0, Math.PI / 2).scale(1, 0.3, 1).translate(0, 4.8, 0));
    k.box('concrete', 3.8, 0.6, 3.8, 0, -0.1, 0);
    for (const y of [1.1, 2.5, 3.9]) k.put('frame', new THREE.TorusGeometry(1.505, 0.025, 6, 40).rotateX(Math.PI / 2).translate(0, y, 0));
    k.ladder('frame', 0, 1.62, 0.2, 4.6);
    k.pipe('pipe', [[1.4, 0.7, 0], [2.1, 0.7, 0], [2.1, 0.25, 0], [3, 0.25, 0]], 0.08, 0.15, 10);
    k.solid(3, 4.8, 3, 0, 2.4, 0);
  },
  signs: (k) => { for (let i = 0; i < 3; i++) k.at(i * 1.6, 0, 0, 0.3 * i, () => M.sign(k, { mat: i === 1 ? yardMaterials().hiVisOrange : 'white', diamond: i === 1 })); },
  cribs: (k) => { for (const x of [-1.5, 1.5]) for (let i = 0; i < 5; i++) for (const s of [-0.8, 0.8]) i % 2 ? k.box(yardMaterials().wood, 0.25, 0.22, 2, x + s * 0.8, 0.12 + i * 0.22, 0) : k.box(yardMaterials().wood, 1.8, 0.22, 0.25, x, 0.12 + i * 0.22, s); },
  steelFrame: (k) => { // open steel deck of the second pad, still going up
    const G = 'steelCol';
    const A = [-19, -6.5], B = [19, -5], C = [15, 7];
    const line = (p, q, y, h) => k.beam(G, [p[0], y, p[1]], [q[0], y, q[1]], h);
    for (const y of [2.6, 6.2]) {
      line(A, B, y, 0.6); line(B, C, y, 0.6); line(A, C, y, 0.6);
      for (let i = 1; i < 8; i++) { const t = i / 8; line([A[0] + 38 * t, A[1] + 1.5 * t], [A[0] + 34 * t, A[1] + 13.5 * t], y, 0.36); }
    }
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      for (const p of [[A[0] + 38 * t, A[1] + 1.5 * t], [A[0] + 34 * t, A[1] + 13.5 * t]]) {
        k.beam(G, [p[0], 0, p[1]], [p[0], 6.6 + (i % 3 ? 0 : 1.6), p[1]], 0.42);
        k.box('concrete', 1.3, 0.5, 1.3, p[0], 0.1, p[1]);
      }
      if (i && i < 8 && i % 2) k.bar(G, [A[0] + 38 * t, 2.7, A[1] + 1.5 * t], [A[0] + 38 * (t + 0.125), 6, A[1] + 1.5 * (t + 0.125)], 0.08, 6);
    }
    k.rail('yellow', [[-12, 6.5, -5.9], [18, 6.5, -4.9]]);
    k.solid(30, 6, 0.6, 0, 3, -5.7);
  },
  vaultBox: (k) => {
    for (const [x, z] of [[-3.4, 1.4], [-0.4, 1.8], [2.6, 1.2], [0.6, -1.8]]) k.at(x, 0, z, 0, () => M.vaultPad(k, 2.4));
    for (let i = 0; i < 4; i++) k.at(-4.5 + i * 3.05, 0, 4, 0, () => M.jersey(k));
    for (let i = 0; i < 3; i++) k.at(-3 + i * 3.05, 0, -4.4, 0, () => M.jersey(k));
  },
  pipeYard: (k, o, rng) => { // rows of pipe and steel on sleepers
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      const mat = ['frame', yardMaterials().rust, 'pipe', yardMaterials().rust][(i + j) % 4];
      k.at(-6 + i * 4, 0, -5 + j * 5, Math.PI / 2, () => (rng() < 0.7 ? M.pipeStack(k, { n: 4 + (i % 3), L: 4.4, r: 0.12 + 0.05 * (j % 3), mat }) : M.bundle(k, rng, { L: 4.4, W: 1.6, bars: 36 })));
    }
  },
  breakRoom: (k, o, rng) => {
    const Q = yardMaterials();
    const { poly, h } = Y.breakRoom;
    const c = centre(poly), p = about(poly, c);
    const g = groundY(...c) + 0.05;
    const grow = (s) => p.map(([x, z]) => [x * s, z * s]);
    k.at(c[0], g, c[1], 0, () => {
      prism(k, 'concrete', grow(1.06), -0.8, 0.12);
      prism(k, 'sheetGrey', grow(0.97), 0.1, h - 0.4);
      prism(k, 'dark', grow(1.03), h - 0.45, h - 0.12);
      prism(k, 'sheetWhite', grow(1.0), h - 0.14, h);
      rim(k, 'frame', grow(1.02), 0.45, 0.16, h - 0.1);
      p.forEach(([ax, az], i) => { // glazed front on the two short sides, panels on the long one
        const [bx, bz] = p[(i + 1) % 3];
        const L = Math.hypot(bx - ax, bz - az), n = Math.floor(L / 1.9);
        const yaw = -Math.atan2(bz - az, bx - ax);
        const m = [(ax + bx) / 2, (az + bz) / 2];
        const out = m[0] * Math.sin(yaw) + m[1] * Math.cos(yaw) > 0 ? 1 : -1;
        k.at(m[0] * 0.972, 0, m[1] * 0.972, yaw, () => {
          for (let j = 0; j < n; j++) {
            const x = -L * 0.44 + ((j + 0.5) * L * 0.88) / n, w = (L * 0.88) / n;
            const door = j === Math.floor(n / 2);
            k.box('frame', w - 0.06, door ? 2.7 : 2.3, 0.08, x, door ? 1.45 : 1.95, out * 0.06);
            k.box('glass', w - 0.22, door ? 2.5 : 2.1, 0.1, x, door ? 1.42 : 1.95, out * 0.07);
            if (door) { k.box('dark', 0.03, 1.2, 0.06, x + 0.2, 1.3, out * 0.15); k.box('grating', w + 0.4, 0.05, 1.4, x, 0.15, out * 0.9); }
          }
          k.box(Q.wood, L * 0.9, 0.5, 0.06, 0, 0.5, out * 0.04);
          for (let j = 0; j < 4; j++) k.box('lamp', 0.5, 0.06, 0.12, -L * 0.36 + j * L * 0.24, 3.5, out * 0.12);
        });
      });
      for (const [x, z] of [[4, -5.5], [8.4, -2], [-3, -6]]) { // roof plant
        k.box('sheetWhite', 2.2, 1.1, 1.6, x, h + 0.75, z);
        k.put('dark', new THREE.CylinderGeometry(0.5, 0.5, 0.1, 20).translate(x - 0.4, h + 1.34, z));
        k.pipe('pipe', [[x + 1.1, h + 0.6, z], [x + 1.8, h + 0.6, z], [x + 1.8, h, z]], 0.06, 0.15, 8);
      }
      k.solid(18, h, 8, 4, h / 2, -3.5);
      k.solid(9, h, 14, 8, h / 2, 2);
    });
    for (const [x, z] of Y.umbrellas) k.at(x, groundY(x, z) + 0.02, z, 0, () => M.umbrella(k, rng));
  },
};

/** Second pad's foundation: rebar mat inside a line of sheet piles. */
function foundation(k, rng) {
  const Q = yardMaterials();
  const poly = Y.deck.poly;
  const c = centre(poly), p = about(poly, c);
  const g = groundY(...c);
  k.at(c[0], g, c[1], 0, () => {
    prism(k, Q.gravel, p, -0.6, 0.1);
    p.forEach(([ax, az], i) => {
      const [bx, bz] = p[(i + 1) % p.length];
      const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 0.7), yaw = -Math.atan2(bz - az, bx - ax);
      k.at((ax + bx) / 2, 0, (az + bz) / 2, yaw, () => {
        for (let j = 0; j < n; j++) {
          k.box(Q.rust, 0.42, 2.2, 0.03, -L / 2 + (j + 0.5) * 0.7 * (L / (n * 0.7)), 0.05, j % 2 ? 0.17 : -0.17);
          k.put(Q.rust, new THREE.BoxGeometry(0.42, 2.2, 0.03).rotateY(j % 2 ? 0.95 : -0.95).translate(-L / 2 + j * (L / n), 0.05, 0));
        }
        k.beam('frame', [-L / 2, 0.85, 0.35], [L / 2, 0.85, 0.35], 0.3);
      });
    });
    // two layers of bars along the deck's own sides, clipped to the outline
    const u = [p[1][0] - p[0][0], p[1][1] - p[0][1]], v = [p[3][0] - p[0][0], p[3][1] - p[0][1]];
    const lu = Math.hypot(...u), lv = Math.hypot(...v);
    const at = (a, b) => [p[0][0] + u[0] * a + v[0] * b, p[0][1] + u[1] * a + v[1] * b];
    for (const y of [0.35, 0.8]) {
      const nu = Math.round(lu / 0.75), nv = Math.round(lv / 0.75);
      for (let i = 1; i < nu; i++) { const [q, r] = [at(i / nu, 0.02), at(i / nu, 0.98)]; k.bar(Q.rebar, [q[0], y, q[1]], [r[0], y, r[1]], 0.025, 4); }
      for (let i = 1; i < nv; i++) { const [q, r] = [at(0.01, i / nv), at(0.99, i / nv)]; k.bar(Q.rebar, [q[0], y + 0.05, q[1]], [r[0], y + 0.05, r[1]], 0.025, 4); }
    }
    for (let i = 0; i < 26; i++) for (let j = 0; j < 9; j++) { // starter bars for the columns
      if ((i + j) % 3 === 0) continue;
      const [x, z] = at((i + 0.7) / 26.5, (j + 0.7) / 9.5);
      k.bar(Q.rebar, [x, 0.3, z], [x + (rng() - 0.5) * 0.08, 1.9 + rng() * 0.3, z], 0.02, 4);
    }
    for (let i = 0; i < 7; i++) {
      const [x, z] = at(0.12 + i * 0.125, 0.12 + (i % 3) * 0.33);
      k.at(x, 0.9, z, 0.32 + i, () => (i % 3 === 0 ? M.bundle(k, rng, { L: 6, W: 1, bars: 24 }) : i % 3 === 1 ? M.timber(k, rng, { L: 3 }) : k.box(i % 2 ? Q.hiVis : Q.hiVisOrange, 3.2, 0.12, 2.2, 0, 0.3, 0)));
    }
  });
}

function works(k, rng) {
  const Q = yardMaterials();
  foundation(k, rng);
  // Power Bay 2: slab and column bases
  const b = Y.powerBay2;
  k.at(b.x, groundY(b.x, b.z), b.z, 0, () => {
    k.box('concrete', b.w, 0.9, b.d, 0, -0.25, 0);
    for (const z of [4.2, -1.3]) for (let i = 0; i < 8; i++) {
      const x = -17 + i * 4.3;
      if (z < 0 && i < 2) continue;
      k.box('concrete', 1.2, 0.5, 1.2, x, 0.42, z);
      for (const [s, t] of [[-0.35, -0.35], [0.35, -0.35], [0.35, 0.35], [-0.35, 0.35]]) k.bar(Q.rebar, [x + s, 0.6, z + t], [x + s, 1.35, z + t], 0.02, 4);
    }
    for (let i = 0; i < 5; i++) k.at(-15 + i * 7, 0.2, -4.9, 0, () => M.formPanel(k, 6, 1.0));
  });
  for (const t of Y.trenches) k.at(t.x, groundY(t.x, t.z), t.z, -t.deg * RAD, () => { // commodity trench vaults
    const o = [[-t.w / 2, -t.d / 2], [t.w / 2, -t.d / 2], [t.w / 2, t.d / 2], [-t.w / 2, t.d / 2]];
    rim(k, 'concrete', o, 1.5, 0.35, -0.6);
    k.box('dark', t.w - 0.4, 0.06, t.d - 0.4, 0, 0.05, 0);
    for (let i = 0; i < 4; i++) k.pipe(i % 2 ? 'pipe' : 'pipeWhite', [[-t.w / 2 + 0.3, 0.35, -t.d * 0.3 + i * t.d * 0.18], [t.w * 0.2, 0.35, -t.d * 0.3 + i * t.d * 0.18], [t.w * 0.2, 0.35, t.d / 2 - 0.3]], 0.13, 0.4, 10);
    k.rail('yellow', [...o, o[0]].map(([x, z]) => [x, 0.9, z]));
    k.solid(t.w, 1.6, t.d, 0, 0.8, 0);
  });
  // deluge water basin: wall of a 6 inch slab on an earth berm (Texas permit)
  for (const poly of Y.basins.polys) {
    const c = centre(poly), p = about(poly, c);
    k.at(c[0], groundY(...c), c[1], 0, () => {
      prism(k, Q.water, p, -0.4, 0.35);
      rim(k, 'concrete', p, Y.basins.h * 0.6, 0.3, -0.1);
    });
  }
}

/* ------------------------------------------------------------- the highway */

/** Catmull-Rom curve through [x, z] points; returns points about `step` apart. */
export function smooth(pts, step = 2) {
  const p = [pts[0], ...pts, pts[pts.length - 1]];
  const out = [];
  for (let i = 1; i < p.length - 2; i++) {
    const [a, b, c, d] = [p[i - 1], p[i], p[i + 1], p[i + 2]];
    const n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let j = 0; j < n; j++) {
      const t = j / n;
      out.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

export const offset = (line, d) => line.map(([x, z], i) => {
  const a = line[Math.max(i - 1, 0)], b = line[Math.min(i + 1, line.length - 1)];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  return [x - ((b[1] - a[1]) / l) * d, z + ((b[0] - a[0]) / l) * d];
});

/** Painted line laid on the ground: `on` metres drawn, `off` left out. */
function stripe(k, mat, line, w, on = Infinity, off = 0) {
  const L = offset(line, w / 2), R = offset(line, -w / 2);
  const pos = [];
  let run = 0;
  const P = ([x, z]) => [x, groundY(x, z) + 0.045, z];
  for (let i = 1; i < line.length; i++) {
    if (off === 0 || run % (on + off) < on) pos.push(...P(L[i - 1]), ...P(L[i]), ...P(R[i]), ...P(L[i - 1]), ...P(R[i]), ...P(R[i - 1]));
    run += Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  if (g.attributes.normal.getY(0) < 0) {
    const p = g.attributes.position.array;
    for (let t = 0; t < p.length; t += 9) for (let c = 0; c < 3; c++) [p[t + 3 + c], p[t + 6 + c]] = [p[t + 6 + c], p[t + 3 + c]];
    g.computeVertexNormals();
  }
  k.put(mat, g);
}

function highway(k, rng) {
  const Q = yardMaterials();
  const line = smooth(Y.road, 1.5);
  for (const d of [-0.12, 0.12]) stripe(k, Q.markingYellow, offset(line, d), 0.11, ...(d > 0 ? [3, 9] : [Infinity, 0]));
  for (const d of [-3.65, 3.65]) stripe(k, Q.marking, offset(line, d), 0.12);
  for (const [x, z, deg, kind] of SIGNS) {
    k.at(x, groundY(x, z), z, -deg * RAD, () => {
      if (kind === 'warn') M.sign(k, { mat: Q.hiVisOrange, diamond: true, w: 0.85, h: 0.85, y: 2 });
      else if (kind === 'gate') { M.sign(k, { w: 1.3, h: 0.9, mat: 'white', y: 1.7 }); k.box('red', 0.02, 0.22, 1.2, 0.06, 2.0, 0); }
      else M.sign(k, { w: 0.6, h: 0.75, mat: 'white', y: 2 });
    });
  }
  const posts = offset(line, 5.6); // reflector posts on the seaward verge
  for (let i = 0; i < posts.length; i += 20) {
    const [x, z] = posts[i];
    if (x > -500 && x < 74) continue; // the site fence stands here
    k.at(x, groundY(x, z), z, 0, () => { k.box(Q.boxWhite, 0.09, 1.0, 0.05, 0, 0.45, 0); k.box(Q.amber, 0.1, 0.12, 0.06, 0, 0.85, 0); });
  }
}

/** Dry grass along the verges: short crossed blades, drawn as instances. */
function grass(rng) {
  const g = new THREE.BufferGeometry();
  const pos = [], col = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + i, r = 0.12 + (i % 3) * 0.05, h = 0.32 + (i % 4) * 0.09;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    const tri = [[x - 0.022, 0, z + 0.012], [x + 0.022, 0, z - 0.012], [x * 1.9, h, z * 1.9]];
    for (const o of [[0, 1, 2], [1, 0, 2]]) for (const v of o) { // both faces, so neither turns dark
      pos.push(...tri[v]);
      col.push(...(v === 2 ? [1.25, 1.2, 1.05] : [0.7, 0.7, 0.7]));
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); // lit like the ground
  const line = smooth(Y.road, 2);
  const cars = Object.values(Y.vehicles).flat();
  const at = [];
  for (let i = 0; i < 26000 && at.length < 12000; i++) {
    const j = 1 + Math.floor(rng() * (line.length - 2));
    const [x0, z0] = line[j], [x1, z1] = line[j + 1];
    const l = Math.hypot(x1 - x0, z1 - z0) || 1;
    const landward = rng() < 0.72;
    const d = landward ? -(6 + rng() ** 1.6 * 24) : 6 + rng() ** 2 * 7;
    const x = x0 - ((z1 - z0) / l) * d + (rng() - 0.5) * 2, z = z0 + ((x1 - x0) / l) * d + (rng() - 0.5) * 2;
    if (!landward && x > -505 && x < 90) continue; // paved yards
    if (x > -396 && x < -338 && z < -160) continue; // Starhopper's lot and its drive
    if (Math.sin(x * 0.09 + 1.3) * Math.sin(z * 0.17 + x * 0.031) < -0.25) continue; // bare patches
    if (cars.some(([a, b]) => Math.abs(a - x) < 2.6 && Math.abs(b - z) < 2.6)) continue;
    at.push([x, z]);
  }
  const m = new THREE.InstancedMesh(g, new THREE.MeshStandardMaterial({ name: 'DryGrass', vertexColors: true, roughness: 1 }), at.length);
  m.name = 'Yard_Grass';
  const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), c = new THREE.Color();
  at.forEach(([x, z], i) => {
    const s = 0.45 + rng() * 0.8;
    M4.compose(new THREE.Vector3(x, groundY(x, z) - 0.02, z), q.setFromAxisAngle(up, rng() * TAU), new THREE.Vector3(s, s * (0.7 + rng() * 0.6), s));
    m.setMatrixAt(i, M4);
    const k = 0.7 + rng() * 0.6;
    m.setColorAt(i, rng() < 0.25 ? c.setRGB(0.12 * k, 0.15 * k, 0.05 * k) : c.setRGB(0.36 * k, 0.28 * k, 0.15 * k));
  });
  m.receiveShadow = true;
  m.frustumCulled = false;
  return m;
}

const NO_SHADOW = /(glass|lamp|cable|AmberBeacon|RoadMarking|RoadMarkingYellow|StandingWater|fin)$/;
const unseen = new THREE.MeshBasicMaterial({ name: 'ShadowOnly', colorWrite: false, depthWrite: false });

/** One shape per zone for the sun's shadow map in place of one per material:
 *  the picture is the same and the shadow pass needs a tenth of the draws.
 *  Outside that pass the shape draws nothing. */
export function shadowShape(group) {
  const geos = [];
  for (const m of group.children) {
    if (!m.castShadow) continue;
    m.castShadow = false;
    if (NO_SHADOW.test(m.name)) continue;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', m.geometry.attributes.position);
    g.setIndex(m.geometry.index);
    geos.push(g);
  }
  if (!geos.length) return;
  const mesh = new THREE.Mesh(mergeGeometries(geos), unseen);
  mesh.name = `${group.name}_ShadowOnly`;
  mesh.castShadow = true;
  mesh.geometry.computeBoundingSphere();
  mesh.geometry.setDrawRange(0, 0);
  mesh.onBeforeShadow = () => mesh.geometry.setDrawRange(0, Infinity);
  mesh.onAfterShadow = () => mesh.geometry.setDrawRange(0, 0);
  group.add(mesh);
}

/** Loose things, which the launch blast can tip over: drawn by standing.js. */
function looseThings() {
  const out = [];
  const put = (kind, x, z, yaw, fixed = false) => out.push({ kind, x, y: groundY(x, z), z, yaw, fixed });
  const rng = mulberry32(8807);
  for (const [x, z] of Y.barrels) put('barrel', x, z, rng() * 6, true);
  for (const [x, z, dx, dz, n] of CONES) for (let i = 0; i < n; i++) put('cone', x + dx * i, z + dz * i, 0, true);
  for (const [kind, x, z, deg = 0, n = 1, gap = 1.5] of GEAR) {
    const a = -deg * RAD;
    for (let i = 0; i < n; i++) { const d = (i - (n - 1) / 2) * gap; put(kind, x + d * Math.sin(a), z + d * Math.cos(a), a + (n > 1 && kind !== 'toilet' ? rng() * 0.5 : 0)); }
  }
  return out;
}

/** Everything that stands still.  Children named Yard_*_Fixed stay for launches. */
export function buildYardSite() {
  const root = new THREE.Group();
  root.name = 'Yard';
  let seed = 9001;
  const zone = (name, fn) => {
    const k = new Kit(name);
    fn(k, mulberry32(seed++));
    const g = k.done();
    shadowShape(g);
    root.add(g);
  };
  for (const [name, rows] of Object.entries(ZONES)) {
    for (const fixed of [false, true]) {
      const mine = rows.filter(([kind]) => FIXED.has(kind) === fixed);
      if (!mine.length) continue;
      zone(`Yard_${name}${fixed ? '_Fixed' : ''}`, (k, rng) => {
        for (const [kind, x, z, deg = 0, o = {}] of mine) k.at(x, x || z ? groundY(x, z) : 0, z, -deg * RAD, () => PLACE[kind](k, o, rng));
      });
    }
  }
  zone('Yard_Works_Fixed', works);
  zone('Yard_Road_Fixed', highway);
  const fences = new FenceKit('Yard_Fence');
  zone('Yard_Fence_Fixed', (k) => { for (const f of Y.fences) wallRun(k, f, fences); });
  stand('yard', { fences, loose: looseThings() });
  root.add(grass(mulberry32(8111)));
  return root;
}

export const MODELS = Object.keys(PLACE);
