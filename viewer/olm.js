/* Orbital launch mount, Pad 1.
 *
 * Measured from the 2023 USGS laser scan (frame: tools/site/frame.py): deck
 * height and radius, the lower walkway, leg positions and lean, the boxed-in
 * legs at 45 and 105 degrees, the hood.  Panel layout, seams, colours and the
 * pipework under the deck follow SpaceX's July 2023 deluge test photo; the
 * scan could not see the -Z side, so that side comes from the photo alone.
 * Clamps, their ring and the steel plate are estimated.
 *
 * Angles are degrees from +X towards +Z.  Moving parts: OLM1_Clamp01..20
 * (rotation 0 = holding) and OLM1_BQDArm (slides out along local +X).
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from './materials.js';

const TAU = Math.PI * 2;
const D2R = Math.PI / 180;
const SIDES = 16;
const DECK = 21.2; // deck plate
const RIM = 20.75; // where the sloped edge meets the skirt
const SKIRT = 18.9; // bottom of the skirt panels
const R_FLAT = 8.5;
const R_RIM = 9.2;
const R_IN = 5.15; // throat
const WALK = 18.1; // lower walkway
const LEGS = [45, 105, 165, 225, 285, 345];
const HOOD = 167; // faces the tower

/* ------------------------------------------------------------- materials */

/** Weathered painted steel: mottling, rain streaks, scorch, a few rust runs. */
function paintCanvas(rng, base, scorch) {
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, S, S);
  const wrap = (x, w, draw) => {
    draw(x);
    if (x + w > S) draw(x - S);
  };
  for (let i = 0; i < 500; i++) {
    const r = 15 + rng() * 90;
    const x = rng() * S;
    const y = rng() * S;
    const k = rng() < scorch ? '20,17,14' : rng() < 0.5 ? '255,248,235' : '70,60,50';
    for (const dx of [0, -S]) {
      for (const dy of [0, -S]) {
        const X = x + r + dx;
        const Y = y + r + dy;
        const gr = g.createRadialGradient(X, Y, 0, X, Y, r);
        gr.addColorStop(0, `rgba(${k},${0.02 + rng() * 0.05})`);
        gr.addColorStop(1, `rgba(${k},0)`);
        g.fillStyle = gr;
        g.fillRect(X - r, Y - r, 2 * r, 2 * r);
      }
    }
  }
  for (let i = 0; i < 260; i++) {
    const w = 1 + rng() * 5;
    const h = 60 + rng() * 420;
    const y = rng() * S;
    const rust = rng() < 0.16;
    const col = rust ? '112,62,30' : rng() < 0.6 ? '40,35,30' : '235,228,215';
    wrap(rng() * S, w, (x) => {
      const gr = g.createLinearGradient(0, y, 0, y + h);
      gr.addColorStop(0, `rgba(${col},${rust ? 0.22 : 0.12})`);
      gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr;
      g.fillRect(x, y, w, h);
    });
  }
  for (let i = 0; i < 5000; i++) {
    g.fillStyle = rng() < 0.5 ? 'rgba(20,16,12,0.10)' : 'rgba(255,250,240,0.08)';
    g.fillRect(rng() * S, rng() * S, 1 + rng() * 2, 1 + rng() * 2);
  }
  return c;
}

export function paint(rng, base, { scorch = 0.25, metalness = 0.15, roughness = 0.72, bump = 0.35 } = {}) {
  const map = new THREE.CanvasTexture(paintCanvas(rng, base, scorch));
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  const bumpMap = map.clone();
  bumpMap.colorSpace = THREE.NoColorSpace;
  return new THREE.MeshStandardMaterial({ map, bumpMap, bumpScale: bump, metalness, roughness, envMapIntensity: 0.7 });
}

/* -------------------------------------------------------------- geometry */

/** Project UVs along each face's main axis, one texture tile every 7 m. */
export function metreUV(g) {
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i));
    const ay = Math.abs(n.getY(i));
    const az = Math.abs(n.getZ(i));
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    if (ay > ax && ay > az) uv.set([x / 7, z / 7], i * 2);
    else uv.set([(ax > az ? z : x) / 7, y / 7], i * 2);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/** Collects geometry per material, in the frame of a leg / panel angle. */
class Bucket {
  constructor() {
    this.geos = [];
  }
  put(geo, deg = 0) {
    let g = geo.index ? geo.toNonIndexed() : geo;
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g = metreUV(g); // before turning, so textures sit square on every panel
    if (deg) g.rotateY(-deg * D2R);
    this.geos.push(g);
  }
  /** Box centred at (x, y, z), optionally tilted about the tangent axis. */
  box(w, h, d, x, y, z, deg = 0, tilt = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (tilt) g.rotateZ(tilt);
    this.put(g.translate(x, y, z), deg);
  }
  /** Round or square bar between two points. */
  bar(a, b, r, deg = 0, seg = 10) {
    const A = new THREE.Vector3(...a);
    const B = new THREE.Vector3(...b);
    const g = new THREE.CylinderGeometry(r, r, A.distanceTo(B), seg);
    if (seg === 4) g.rotateY(Math.PI / 4);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
    g.applyQuaternion(q);
    const m = A.add(B).multiplyScalar(0.5);
    this.put(g.translate(m.x, m.y, m.z), deg);
  }
  ring(r, y, tube, a0 = 0, a1 = 360, seg = 96) {
    const g = new THREE.TorusGeometry(r, tube, 8, Math.max(6, Math.round((seg * (a1 - a0)) / 360)), (a1 - a0) * D2R);
    this.put(g.rotateX(Math.PI / 2).translate(0, y, 0), a0);
  }
  /** Solid from an (r, y) outline, `w` wide, thinned by taper(r). */
  slab(pts, w, deg, taper) {
    const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    let g = new THREE.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2);
    if (taper) {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) * taper(p.getX(i)));
      g.computeVertexNormals();
    }
    this.put(g, deg);
  }
  mesh(mat, name) {
    const m = new THREE.Mesh(mergeGeometries(this.geos), mat);
    m.name = name;
    m.castShadow = m.receiveShadow = true;
    return m;
  }
}

/** Flat 16-sided (or round) annulus with thickness. */
function annulus(rOut, sides, rIn, y, t) {
  const pt = (r, n, i) => {
    const a = ((i + (n < 64 ? 0.5 : 0)) / n) * TAU;
    return [r * Math.cos(a), r * Math.sin(a)];
  };
  const s = new THREE.Shape();
  for (let i = 0; i < sides; i++) s[i ? 'lineTo' : 'moveTo'](...pt(rOut, sides, i));
  const h = new THREE.Path();
  for (let i = 0; i < 64; i++) h[i ? 'lineTo' : 'moveTo'](...pt(rIn, 64, i));
  s.holes.push(h);
  return new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, y, 0);
}

/* ----------------------------------------------------------------- mount */

export function buildOLM(MAT, seed = 20230728) {
  const rng = mulberry32(seed);
  const skirtMat = paint(rng, '#8f8a81', { scorch: 0.2 });
  const boxMat = paint(rng, '#53524e', { scorch: 0.3 });
  const legMat = paint(rng, '#6f6c66', { scorch: 0.45, roughness: 0.85 });
  const sootMat = paint(rng, '#38342f', { scorch: 0.6, metalness: 0.4 });
  const hoodMat = paint(rng, '#232833', { scorch: 0.3, metalness: 0.3, roughness: 0.6 });
  const pipeMat = paint(rng, '#8e8a83', { scorch: 0.35, metalness: 0.45, roughness: 0.5 });
  const plateMat = paint(rng, '#7d6b5a', { scorch: 0.35, metalness: 0.7, roughness: 0.45 });

  const skirt = new Bucket();
  const boxed = new Bucket();
  const legs = new Bucket();
  const soot = new Bucket();
  const hood = new Bucket();
  const pipe = new Bucket();
  const rail = new Bucket();
  const doors = new Bucket();
  const plate = new Bucket();

  const corner = 1 / Math.cos(Math.PI / SIDES); // flat radius -> corner radius
  const chord = (r) => 2 * r * Math.tan(Math.PI / SIDES);

  // ---- deck: plates, sloped edge, skirt panels with seam battens
  skirt.put(annulus(R_FLAT * corner, SIDES, R_IN + 0.35, DECK, 0.1));
  for (let i = 0; i < SIDES; i++) {
    const deg = (i / SIDES) * 360;
    const seam = deg + 180 / SIDES;
    const len = Math.hypot(R_RIM - R_FLAT, DECK - RIM);
    const tilt = -Math.atan2(DECK - RIM, R_RIM - R_FLAT);
    // sloped edge: a trapezoid, so neighbouring panels meet at the corners
    const g = new THREE.BoxGeometry(len, 0.06, 1).rotateZ(tilt).translate((R_FLAT + R_RIM) / 2, (DECK + RIM) / 2 - 0.03, 0);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) p.setZ(k, p.getZ(k) * chord(p.getX(k)));
    skirt.put(g, deg);
    skirt.box(0.07, RIM - SKIRT, chord(R_RIM) - 0.05, R_RIM - 0.035, (RIM + SKIRT) / 2, 0, deg);
    skirt.box(0.16, RIM - SKIRT + 0.04, 0.09, R_RIM * corner - 0.05, (RIM + SKIRT) / 2, 0, seam);
    skirt.box(0.14, 0.12, chord(R_RIM), R_RIM - 0.08, SKIRT + 0.05, 0, deg);
    // deck plate laps and a few hatches
    skirt.box(R_FLAT - R_IN - 0.5, 0.025, 0.12, (R_FLAT + R_IN) / 2 + 0.2, DECK + 0.01, 0, seam);
    if (i % 3 === 0) skirt.box(0.9, 0.05, 0.7, 7.3, DECK + 0.02, 0.4, deg);
    // brackets carrying the skirt
    soot.bar([R_RIM - 0.15, SKIRT + 0.1, 0], [7.4, 19.6, 0], 0.07, seam, 4);
    soot.bar([R_RIM - 0.15, RIM - 0.2, 0], [7.4, 19.6, 0], 0.06, seam, 4);
  }

  // ---- ring girder under the deck, radial webs, clamp ring
  soot.put(annulus(7.5, 64, R_IN + 0.3, DECK - 0.12, 0.08));
  soot.put(annulus(7.7, 64, R_IN, 19.3, 0.12));
  soot.put(new THREE.CylinderGeometry(7.5, 7.5, 1.75, 64, 1, true).translate(0, 20.2, 0));
  const inner = new THREE.CylinderGeometry(R_IN + 0.05, R_IN + 0.05, 1.75, 64, 1, true).scale(-1, 1, 1);
  inner.computeVertexNormals();
  soot.put(inner.translate(0, 20.2, 0));
  soot.put(annulus(5.95, 64, 4.62, 17.95, 0.35)); // the clamp ring the booster rests in
  for (let i = 0; i < 40; i++) {
    const deg = (i / 40) * 360;
    soot.box(0.05, 1.6, 0.35, 7.68, 20.15, 0, deg); // girder stiffeners
    if (i % 2) soot.slab([[4.9, 17.6], [5.9, 17.6], [7.4, 19.2], [5.3, 19.2]], 0.07, deg);
  }
  // splash flaps closing the gap around the hull
  for (let i = 0; i < 20; i++) soot.box(0.75, 0.05, 1.5, 5.3, DECK - 0.02, 0, i * 18, 0.18);

  // ---- lower walkway
  soot.put(annulus(9.05, 64, 7.95, WALK, 0.07));
  for (let i = 0; i < 32; i++) {
    const deg = i * 11.25;
    soot.bar([8.5, WALK, 0], [8.35, 19.3, 0], 0.035, deg, 6);
    soot.box(1.2, 0.12, 0.08, 8.5, WALK - 0.12, 0, deg);
  }

  // ---- pipework: ring mains, risers, valves, cable trays, junction boxes
  pipe.ring(8.72, 18.72, 0.13);
  pipe.ring(8.35, 18.45, 0.17);
  pipe.ring(8.05, 18.85, 0.11);
  pipe.ring(7.9, 18.4, 0.07);
  soot.ring(8.85, 19.4, 0.06);
  soot.ring(7.0, 18.95, 0.2);
  for (let i = 0; i < 48; i++) {
    const deg = i * 7.5 + (rng() - 0.5) * 3;
    const r = [8.72, 8.35, 8.05][i % 3];
    const y = [18.72, 18.45, 18.85][i % 3];
    const s = [0.19, 0.24, 0.17][i % 3];
    const flange = new THREE.CylinderGeometry(s, s, 0.09, 14).rotateX(Math.PI / 2).translate(r, y, 0);
    pipe.put(flange, deg);
    if (i % 4 === 0) soot.box(0.42, 0.5, 0.6, 8.2, 19.05, 0, deg);
    if (i % 4 === 2) boxed.box(0.35, 0.65, 0.5, 8.9, 18.5, 0, deg);
    if (i % 2) pipe.bar([r, y, 0], [7.6, 19.6 + rng() * 0.8, (rng() - 0.5) * 0.6], 0.05, deg, 8);
  }
  for (let i = 0; i < 20; i++) pipe.bar([7.0, 18.95, 0], [5.7, 18.35, 0], 0.06, i * 18 + 9, 8);

  // ---- legs: round columns leaning inwards, weld bands, flared feet, caps
  const legR = (y) => 8.4 - 0.066 * y; // centreline
  for (const deg of LEGS) {
    const L = Math.hypot(19.2, legR(0) - legR(19.2));
    const lean = Math.atan2(legR(0) - legR(19.2), 19.2);
    const seat = (g, y) => legs.put(g.rotateZ(lean).translate(legR(y), y, 0), deg);
    seat(new THREE.CylinderGeometry(1, 1, L, 40), 9.6);
    for (const y of [3, 6, 9, 12, 14.6]) seat(new THREE.CylinderGeometry(1.03, 1.03, 0.1, 40), y);
    seat(new THREE.CylinderGeometry(1.12, 1.12, 0.5, 40), 14.9);
    legs.put(new THREE.CylinderGeometry(1.35, 1.75, 0.9, 40).translate(legR(0), 0.45, 0), deg);
    soot.box(2.6, 0.35, 2.6, legR(19), 19.05, 0, deg);
    for (const z of [-0.8, 0, 0.8]) soot.slab([[8.0, 17.0], [8.7, 18.9], [7.2, 18.9], [7.2, 17.0]], 0.08, deg + z * 7);
  }

  // ---- boxed legs with service doors (scan: 105 deg, photo: 285 deg)
  for (const deg of [105, 285]) {
    const out = (y) => 12.0 - 0.112 * y; // outer face
    const wall = (y0, y1, w, extra = 0) =>
      boxed.slab([[7.6, y0], [out(y0) + extra, y0], [out(y1) + extra, y1], [7.6, y1]], w, deg);
    wall(0, 2.95, 3.2, 0.18);
    wall(2.95, 17.9, 2.7);
    const lean = Math.atan2(0.112, 1);
    const face = (b, y, z, w, h, t) => {
      const e = y < 2.95 ? 0.18 : 0;
      b.box(t, h, w, out(y) + e + t / 2 - 0.01, y, z, deg, lean);
    };
    for (const y of [2.95, 5.9, 8.65, 11.4, 14.2, 17.0]) face(boxed, y, 0, 2.86, 0.14, 0.2);
    for (const [k, y] of [4.45, 7.3, 10.05, 12.8, 15.6].entries()) {
      const z = 0.66;
      if (k > 2) face(soot, y, z, 0.95, 0.75, 0.03); // open louvres near the top
      else {
        face(doors, y, z, 1.05, 0.95, 0.05);
        for (const dz of [-0.45, 0, 0.45]) for (const dy of [-0.4, 0.4]) face(pipe, y + dy, z + dz, 0.05, 0.05, 0.09);
      }
      // blank panel beside it: a raised frame
      for (const s of [-1, 1]) {
        face(boxed, y + s * 0.5, -0.66, 1.1, 0.06, 0.07);
        face(boxed, y, -0.66 + s * 0.55, 0.06, 1.0, 0.07);
      }
    }
    for (const z of [-0.78, 0.78]) {
      face(doors, 1.75, z, 0.95, 1.05, 0.05);
      for (const dz of [-0.4, 0.4]) for (const dy of [-0.45, 0, 0.45]) face(pipe, 1.75 + dy, z + dz, 0.05, 0.05, 0.09);
    }
    face(soot, 1.5, 0, 0.04, 2.6, 0.03);
    // ladder-like seams down both flanks
    for (const y of [2.95, 5.9, 8.65, 11.4, 14.2, 17.0]) boxed.box(out(y) - 7.7, 0.08, 2.8, (out(y) + 7.6) / 2, y, 0, deg);
    // open frame between the box and the skirt
    const top = out(17.9) - 0.15;
    for (const z of [-1.2, 1.2]) {
      boxed.bar([top, 17.9, z], [9.0, 19.6, z], 0.1, deg, 4);
      boxed.bar([top, 17.9, z], [9.0, 19.6, z * 0.25], 0.08, deg, 4);
    }
    boxed.bar([9.0, 19.5, -1.3], [9.0, 19.5, 1.3], 0.1, deg, 4);
  }

  // ---- plain blast box on the 45 degree leg
  boxed.slab([[6.9, 0], [10.85, 0], [9.05, 15.75], [6.9, 15.75]], 4.0, 45);
  for (const y of [3.2, 6.3, 9.4, 12.5, 15.7]) boxed.box(0.1, 0.1, 4.06, 10.87 - 0.114 * y, y, 0, 45);
  for (const z of [-1.0, 1.0]) boxed.box(0.06, 15.8, 0.1, 9.97, 7.85, z, 45, Math.atan2(1.8, 15.75));

  // ---- pitched covers over the lines entering at the feet
  for (const [deg, r0, r1, w] of [[45, 10.7, 14.4, 3.3], [225, 9.8, 13.4, 2.4], [285, 12.0, 13.6, 3.0], [165, 9.8, 12.6, 2.2]]) {
    const roof = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [w / 2, 0.75], [0, 1.5], [-w / 2, 0.75]].map((p) => new THREE.Vector2(...p)));
    legs.put(new THREE.ExtrudeGeometry(roof, { depth: r1 - r0, bevelEnabled: false }).rotateY(Math.PI / 2).translate(r0, 0, 0), deg);
  }

  // ---- booster quick-disconnect hood
  const thin = (r) => (r < 9.4 ? 1 : 1 - (0.36 * (r - 9.4)) / 3);
  hood.slab(
    [[9.35, 18.2], [11.2, 18.5], [12.4, 21.1], [10.9, 25.9], [7.7, 25.9], [7.45, 25.25], [5.95, 24.75], [5.55, 24.1], [5.55, DECK], [9.35, DECK]],
    3.9, HOOD, thin,
  );
  hood.box(2.9, 0.1, 0.1, 9.3, 25.95, 0, HOOD);
  for (const [r, y, h] of [[7.7, 23.4, 4.8], [9.4, 22.0, 7.4], [10.9, 22.2, 7.0]]) hood.box(0.1, h, 3.9 * thin(r) + 0.1, r, y, 0, HOOD);
  for (const z of [-1.2, 0, 1.2]) hood.bar([11.2, 18.5, z * 0.8], [12.42, 21.1, z * 0.65], 0.05, HOOD, 4);
  for (const z of [-1.2, 0, 1.2]) hood.bar([12.42, 21.1, z * 0.65], [10.93, 25.9, z * 0.8], 0.05, HOOD, 4);

  // ---- handrails, open at the hood
  const railR = R_FLAT - 0.1;
  const gap = 13;
  for (const y of [21.75, 22.3]) rail.ring(railR, y, 0.028, HOOD + gap, HOOD - gap + 360, 128);
  for (let d = HOOD + gap; d <= HOOD - gap + 360.1; d += (360 - 2 * gap) / 40) rail.bar([railR, DECK, 0], [railR, 22.3, 0], 0.028, d, 6);
  rail.ring(9.0, WALK + 1.0, 0.025, 0, 360, 128);
  // light masts on the rail
  for (const d of [20, 80, 140, 250, 320]) {
    rail.bar([railR, DECK, 0], [railR, 23.6, 0], 0.04, d, 6);
    rail.box(0.12, 0.18, 0.32, railR - 0.08, 23.6, 0, d);
  }

  // ---- water-cooled steel plate and its feed manifolds
  plate.put(annulus(6.9 / Math.cos(Math.PI / 6), 6, 0.02, 0.8, 0.7), 75);
  for (let i = 0; i < 6; i++) {
    const deg = i * 60 + 45 + 30;
    plate.box(0.8, 1.0, 7.4, 7.2, 0.5, 0, deg); // water manifold along each edge
    for (const z of [-3, -1.8, -0.6, 0.6, 1.8, 3]) plate.box(1.0, 1.05, 0.1, 7.2, 0.53, z, deg);
    plate.bar([0.3, 0.8, 0], [6.8, 0.8, 0], 0.05, deg - 30, 6);
  }
  const holes = [];
  for (let r = 0.6; r < 6.4; r += 0.55) {
    const n = Math.round((TAU * r) / 0.55);
    for (let i = 0; i < n; i++) holes.push([r * Math.cos((i / n) * TAU), r * Math.sin((i / n) * TAU)]);
  }
  for (const [x, z] of holes) soot.put(new THREE.CircleGeometry(0.06, 8).rotateX(-Math.PI / 2).translate(x, 0.808, z));

  const g = new THREE.Group();
  g.name = 'OLM1';
  for (const [b, mat, name] of [
    [skirt, skirtMat, 'Deck'], [boxed, boxMat, 'BoxedLegs'], [legs, legMat, 'Legs'], [soot, sootMat, 'Girder'],
    [hood, hoodMat, 'Hood'], [pipe, pipeMat, 'Pipes'], [rail, MAT.greySteel, 'Rails'], [doors, plateMat, 'Doors'],
    [plate, plateMat, 'SteelPlate'],
  ]) {
    mat.side = THREE.DoubleSide; // the ring girder and inner wall are single sheets
    g.add(b.mesh(mat, `OLM1_${name}`));
  }

  // ---- 20 hold-down clamps, each hinged at its own origin
  const claw = new Bucket();
  claw.slab([[-0.1, -0.35], [0.35, -0.35], [0.4, 0.5], [0.1, 0.95], [-0.62, 0.95], [-0.62, 0.62], [-0.15, 0.55]], 0.42, 0);
  claw.bar([0.12, 0, -0.32], [0.12, 0, 0.32], 0.13, 0, 14);
  const clawGeo = mergeGeometries(claw.geos);
  for (let i = 0; i < 20; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.y = -(i * 18 + 4) * D2R;
    const m = new THREE.Mesh(clawGeo, sootMat);
    m.name = `OLM1_Clamp${String(i + 1).padStart(2, '0')}`;
    m.position.set(5.25, 18.3, 0);
    m.castShadow = true;
    pivot.add(m);
    g.add(pivot);
  }

  // ---- the plate that feeds the booster, sliding back into the hood
  const arm = new Bucket();
  arm.box(1.5, 1.3, 1.5, 5.75, 22.9, 0);
  arm.box(0.35, 1.9, 1.9, 4.85, 22.9, 0);
  for (const z of [-0.55, 0, 0.55]) arm.bar([6.4, 23.2, z], [8.6, 23.5, z], 0.16, 0, 12);
  const mount = new THREE.Group();
  mount.rotation.y = -HOOD * D2R;
  mount.add(arm.mesh(sootMat, 'OLM1_BQDArm'));
  g.add(mount);

  // walk mode: legs and boxes are solid, the space between them is open
  g.userData.solids = LEGS.map((deg) => {
    const wide = deg === 105 || deg === 285 ? 10.2 : 8.6;
    const c = new THREE.Vector3(wide * Math.cos(deg * D2R), 9, wide * Math.sin(deg * D2R));
    return new THREE.Box3().setFromCenterAndSize(c, new THREE.Vector3(3.6, 20, 3.6));
  });
  return g;
}

/** Let go of the booster: 0 = clamped and connected, 1 = clear of the hull. */
export function setOLMRelease(olm, u) {
  for (let i = 1; i <= 20; i++) olm.getObjectByName(`OLM1_Clamp${String(i).padStart(2, '0')}`).rotation.z = -0.9 * u;
  olm.getObjectByName('OLM1_BQDArm').position.x = 2.2 * u;
}
