/* People and traffic in the yards: parked cars, crews on foot, trucks on the
 * haul roads, cars on the highway, dust behind wheels, flashing beacons. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { groundY } from '../terrain.js';
import { mulberry32 } from '../materials.js';
import { Kit } from '../kit.js';
import Y from '../assets/site/yard.json';
import { CREWS } from './layout.js';
import { createVehicles, standOn, KINDS } from './vehicles.js';
import { track, shuttle, stroll, beacon } from './motion.js';
import { smooth, offset, shadowShape } from './site.js';
import { yardMaterials } from './materials.js';
import * as M from './machines.js';

/* ------------------------------------------------------------------ people */

function figure() {
  const c = new THREE.Color();
  const part = (g, hex) => {
    const q = g.index ? g.toNonIndexed() : g;
    q.deleteAttribute('uv');
    c.set(hex);
    const a = new Float32Array(q.attributes.position.count * 3);
    for (let i = 0; i < a.length; i += 3) a.set([c.r, c.g, c.b], i);
    q.setAttribute('color', new THREE.BufferAttribute(a, 3));
    return q;
  };
  const cap = (r, l, seg = 8) => new THREE.CapsuleGeometry(r, l, 3, seg);
  const skin = 0x9a6a4c;
  const body = mergeGeometries([
    part(new THREE.SphereGeometry(0.105, 10, 8).scale(1, 1.18, 0.92).translate(0.01, 1.6, 0), skin),
    part(cap(0.052, 0.06).translate(0, 1.47, 0), skin),
    part(cap(0.13, 0.12).scale(0.8, 1, 1.15).translate(0, 0.97, 0), 0x2b3340), // hips
    ...[-1, 1].flatMap((s) => [
      part(cap(0.045, 0.24).rotateZ(0.12).translate(-0.01, 1.24, s * 0.235), 0x55606c),
      part(cap(0.036, 0.22).rotateZ(0.75).translate(0.1, 1.0, s * 0.245), skin),
    ]),
  ]);
  const vest = mergeGeometries([
    part(new THREE.CylinderGeometry(0.17, 0.155, 0.46, 12).scale(0.72, 1, 1.12).translate(0, 1.22, 0), 0xffffff),
    part(new THREE.SphereGeometry(0.17, 12, 6, 0, 6.3, 0, 1.57).scale(0.72, 0.42, 1.12).translate(0, 1.45, 0), 0xffffff),
    part(new THREE.CylinderGeometry(0.17, 0.17, 0.045, 12).scale(0.74, 1, 1.14).translate(0, 1.16, 0), 0x9a9a9a),
  ]);
  const hat = mergeGeometries([
    part(new THREE.SphereGeometry(0.135, 12, 6, 0, 6.3, 0, 1.57).scale(1.08, 0.95, 0.95).translate(0, 1.655, 0), 0xffffff),
    part(new THREE.CylinderGeometry(0.155, 0.155, 0.015, 14).scale(1.1, 1, 0.95).translate(0.025, 1.655, 0), 0xffffff),
  ]);
  // the leg turns about the hip at its own origin
  const leg = mergeGeometries([
    part(cap(0.07, 0.72).translate(0, -0.43, 0), 0x2b3340),
    part(new THREE.BoxGeometry(0.27, 0.09, 0.1).translate(0.045, -0.88, 0), 0x3a2a1e),
  ]);
  return { body, vest, hat, leg };
}

const VESTS = [0xb6d13a, 0xb6d13a, 0xe2622b, 0xb6d13a, 0xd8dadb];
const HATS = [0xe8e8e4, 0xe8e8e4, 0xe0b52a, 0x3a6ea8, 0xe8e8e4];

function people(solids, roads) {
  const rng = mulberry32(6021);
  const free = (x, z, pad) => !roads.some(([a, b, r]) => Math.abs(a - x) < r && Math.abs(b - z) < r) && !solids.some((b) => x > b.min.x - pad && x < b.max.x + pad && z > b.min.z - pad && z < b.max.z + pad && b.max.y - b.min.y > 0.5);
  const crew = [];
  for (const [cx, cz, r, n] of CREWS) {
    for (let i = 0; i < n; i++) {
      const spots = [];
      for (let tries = 0; tries < 60 && spots.length < 3; tries++) {
        const a = rng() * 6.283, d = Math.sqrt(rng()) * r;
        const q = [cx + Math.cos(a) * d, cz + Math.sin(a) * d];
        const last = spots[spots.length - 1] || spots[0];
        const way = last ? [0.25, 0.5, 0.75].every((t) => free(last[0] + (q[0] - last[0]) * t, last[1] + (q[1] - last[1]) * t, 0.3)) : true;
        const home = spots[0] ? [0.25, 0.5, 0.75].every((t) => free(spots[0][0] + (q[0] - spots[0][0]) * t, spots[0][1] + (q[1] - spots[0][1]) * t, 0.3)) : true;
        if (free(...q, 0.45) && way && home) spots.push(q);
      }
      if (!spots.length) continue;
      crew.push({ spots, stay: 9 + rng() * 26, speed: 1.05 + rng() * 0.35, phase: rng(), face: [cx + (rng() - 0.5) * 2, cz + (rng() - 0.5) * 2], size: 0.93 + rng() * 0.13, vest: VESTS[Math.floor(rng() * 5)], hat: HATS[Math.floor(rng() * 5)] });
    }
  }
  const g = figure();
  const mat = new THREE.MeshStandardMaterial({ name: 'Crew', vertexColors: true, roughness: 0.8, metalness: 0 });
  const group = new THREE.Group();
  group.name = 'Yard_Crew';
  const make = (geo, count, name) => {
    const m = new THREE.InstancedMesh(geo, mat, count);
    m.name = `Crew_${name}`;
    m.castShadow = true;
    m.frustumCulled = false;
    group.add(m);
    return m;
  };
  const N = crew.length;
  const [body, vest, hat, leg] = [make(g.body, N, 'body'), make(g.vest, N, 'vest'), make(g.hat, N, 'hat'), make(g.leg, N * 2, 'legs')];
  const c = new THREE.Color();
  crew.forEach((p, i) => { vest.setColorAt(i, c.set(p.vest)); hat.setColorAt(i, c.set(p.hat)); });
  const A = new THREE.Matrix4(), B = new THREE.Matrix4(), up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), pos = new THREE.Vector3(), s = new THREE.Vector3();
  function update(t, share) {
    const n = Math.round(N * share);
    for (let i = 0; i < n; i++) {
      const p = crew[i];
      const w = stroll(t, p);
      const stride = w.gait ? Math.sin((w.gait / 0.75) * Math.PI) : 0;
      const sway = w.gait ? Math.abs(stride) * 0.02 : Math.sin(t * 0.9 + i) * 0.004;
      A.compose(pos.set(w.x, groundY(w.x, w.z) + sway, w.z), q.setFromAxisAngle(up, -w.heading + (w.gait ? 0 : Math.sin(t * 0.21 + i * 2.1) * 0.35)), s.setScalar(p.size));
      body.setMatrixAt(i, A);
      vest.setMatrixAt(i, A);
      hat.setMatrixAt(i, A);
      for (const side of [0, 1]) leg.setMatrixAt(i * 2 + side, B.makeRotationZ((side ? -1 : 1) * stride * 0.48).setPosition(0, 0.93, side ? 0.085 : -0.085).premultiply(A));
    }
    for (const m of [body, vest, hat]) m.count = n;
    leg.count = n * 2;
    for (const m of [body, vest, hat, leg]) m.instanceMatrix.needsUpdate = true;
  }
  return { group, update, crew };
}

/* ----------------------------------------------------------------- traffic */

/** One lap of the highway: out to the beach in one lane, back in the other. */
export function highwayLoop() {
  const line = smooth([...Y.highwayWest, ...Y.road, [320, -158]], 4);
  const lane = 1.85;
  const out = offset(line, lane), back = offset(line, -lane).reverse();
  const turn = [[326, -154], [332, -151], [338, -154], [339, -160], [334, -164], [326, -163]];
  return track([...out, ...turn, ...back], true);
}

/* Vehicles sharing a haul road keep its timetable and drive in convoy, so they
 * never have to pass: `place` 1 follows GAP metres behind the way out. */
const GAP = 19;
const TIMES = { pad2: { speed: 4, wait: 34, phase: 0.2 }, yard: { speed: 3.8, wait: 38, phase: 0.42 }, pad1: { speed: 4.6, wait: 44, phase: 0.12 }, carpark: { speed: 3.4, wait: 55, phase: 0.3 } };
const TRUCKS = [
  { route: 'pad2', place: 0, draw: (k) => M.flatbedTruck(k, { mat: 'boxWhite', deck: 5 }), wheel: 5 },
  { route: 'yard', place: 0, draw: (k) => waterTruck(k), wheel: 5 },
  { route: 'pad2', place: 1, draw: (k) => M.telehandler(k, { mat: 'orange' }), wheel: 3 },
  { route: 'pad1', place: 0, draw: (k) => M.flatbedTruck(k, { mat: 'boxBlue', deck: 6, load: (q) => M.pipeStack(q, { n: 4, L: 5, r: 0.2 }) }), wheel: 5 },
];

function waterTruck(k) { // keeps the haul roads damp
  M.tractorCab(k, 2.6, 'boxWhite');
  k.box('dark', 6, 0.28, 0.9, -0.8, 0.95, 0);
  for (const x of [-1.6, -2.9]) for (const s of [-1, 1]) M.wheel(k, x, 0.5, s, 0.5, 0.5, 'fin');
  k.put(yardMaterials().boxWhite, new THREE.CylinderGeometry(1.1, 1.1, 5, 24).rotateZ(Math.PI / 2).scale(1, 0.85, 1.05).translate(-1.4, 2.1, 0));
  k.bar('frame', [-4.0, 0.9, -1.1], [-4.0, 0.9, 1.1], 0.05, 8);
}

export function buildYardLife(solids) {
  const rng = mulberry32(5190);
  const group = new THREE.Group();
  group.name = 'YardLife';

  const parked = Object.values(Y.vehicles).flat().map(([x, z, deg, kind, colour]) => ({ kind, colour, matrix: standOn(groundY, x, z, deg, KINDS[kind].axles[0] - KINDS[kind].axles[1]) }));
  const field = createVehicles('Parked', parked);

  const loop = highwayLoop();
  const kinds = ['pickup', 'pickup', 'suv', 'sedan', 'van', 'pickup', 'suv'];
  const paints = ['white', 'white', 'silver', 'black', 'slate', 'red', 'white', 'navy'];
  const MOVING = 26;
  const moving = [];
  for (let i = 0; i < MOVING; i++) moving.push({ kind: kinds[Math.floor(rng() * 7)], colour: paints[Math.floor(rng() * 8)], matrix: new THREE.Matrix4(), s0: ((i + 0.1 + rng() * 0.55) / MOVING) * loop.length, speed: 13 });
  const pickups = [ // site pickups on the haul roads
    { kind: 'pickup', colour: 'white', matrix: new THREE.Matrix4(), run: { route: 'yard', place: 1 } },
    { kind: 'pickup', colour: 'silver', matrix: new THREE.Matrix4(), run: { route: 'pad1', place: 1 } },
    { kind: 'van', colour: 'white', matrix: new THREE.Matrix4(), run: { route: 'carpark', place: 0 } },
  ];
  const cars = createVehicles('Traffic', [...moving, ...pickups]);

  const routes = {};
  for (const [name, pts] of Object.entries(Y.routes)) if (name !== 'note') routes[name] = track(smooth(pts, 1.5));
  const trucks = TRUCKS.map((d, i) => {
    const k = new Kit(`Yard_Truck${i}`);
    d.draw(k);
    const g = k.done();
    shadowShape(g);
    delete g.userData.solids;
    g.matrixAutoUpdate = false;
    return { ...d, g };
  });

  /* dust: soft specks left behind the wheels, spread out and fading with age */
  const PUFFS = 26;
  const carriers = [...trucks.map((d) => ({ run: d, back: 4 })), ...pickups.map((p) => ({ run: p.run, back: 2.6 }))];
  const dust = new THREE.BufferGeometry();
  const total = PUFFS * carriers.length;
  dust.setAttribute('position', new THREE.BufferAttribute(new Float32Array(total * 3), 3));
  dust.setAttribute('color', new THREE.BufferAttribute(new Float32Array(total * 4), 4));
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g2 = cv.getContext('2d');
  const grad = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.4)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g2.fillStyle = grad;
  g2.fillRect(0, 0, 64, 64);
  const dustMat = new THREE.PointsMaterial({ name: 'YardDust', map: new THREE.CanvasTexture(cv), size: 3.4, sizeAttenuation: true, vertexColors: true, transparent: true, depthWrite: false });
  const dustMesh = new THREE.Points(dust, dustMat);
  dustMesh.name = 'Yard_Dust';
  dustMesh.frustumCulled = false;

  const parkedAt = parked.flatMap(({ matrix: { elements: e } }) => [-1.6, 0, 1.6].map((u) => [e[12] + e[0] * u, e[14] + e[2] * u, 1.5]));
  const crew = people(solids, [...parkedAt, ...Object.entries(Y.routes).filter(([n]) => n !== 'note').flatMap(([, p]) => smooth(p, 1.5).map(([x, z]) => [x, z, 2.2])), ...smooth(Y.road, 3).map(([x, z]) => [x, z, 5.2])]);
  const yard = new THREE.Group();
  yard.name = 'Yard_Trucks';
  yard.add(...trucks.map((d) => d.g));
  group.add(field.group, cars.group, yard, crew.group, dustMesh);

  // walk mode: only parked cars are obstacles; the rest would be boxed at the origin
  for (const g of [field.group, cars.group, crew.group, yard, ...trucks.map((d) => d.g)]) g.userData.solids = [];

  const amber = yardMaterials().amber;
  const paint = new THREE.Color();
  const jitter = Array.from({ length: total }, () => [rng() - 0.5, rng(), rng() - 0.5]);

  const leg = (run, t) => {
    const r = routes[run.route];
    const h = shuttle(t, { ...TIMES[run.route], length: r.length - 2 * GAP });
    h.s += run.place ? 0 : GAP;
    return [r, h];
  };
  function place(m, run, t) {
    const [r, h] = leg(run, t);
    const [x, z, dx, dz] = r.at(h.s);
    standOn(groundY, x, z, (Math.atan2(dz * h.dir, dx * h.dir) * 180) / Math.PI + 180 * h.turn, 4, 1.8, m);
  }

  /** t: seconds; set: the site-life settings (see fx/tuning.js). */
  function update(t, { camera, height, set, light = 1 }) {
    const far = camera.position.y > 9000;
    group.visible = !far;
    if (far) return;
    const clock = t * set.speed;
    field.group.visible = set.parked && !set.clear;
    if (field.group.visible) field.update(camera, height);
    cars.group.visible = yard.visible = !set.clear && set.traffic > 0;
    const n = Math.round(MOVING * Math.min(set.traffic, 1));
    if (cars.group.visible) {
      moving.forEach((v, i) => {
        v.show = i * 7 % MOVING < n;
        if (!v.show) return;
        const [x, z, dx, dz] = loop.at(v.s0 + clock * v.speed);
        standOn(groundY, x, z, (Math.atan2(dz, dx) * 180) / Math.PI, 3.4, 1.7, v.matrix);
      });
      for (const v of pickups) place(v.matrix, v.run, clock);
      for (const d of trucks) { place(d.g.matrix, d, clock); d.g.matrixWorldNeedsUpdate = true; }
      cars.update(camera, height, true);
    }
    crew.group.visible = !set.clear && set.people > 0;
    if (crew.group.visible) crew.update(clock, Math.min(set.people, 1));
    amber.emissiveIntensity = set.beacons ? 9 * beacon(t) : 0;

    dustMesh.visible = cars.group.visible && set.dust > 0;
    if (!dustMesh.visible) return;
    const p = dust.attributes.position, c = dust.attributes.color;
    paint.setRGB(0.52, 0.45, 0.36).multiplyScalar(light);
    let i = 0;
    for (const { run, back } of carriers) {
      for (let j = 0; j < PUFFS; j++, i++) {
        // puff j was thrown up a while ago, where the wheels then were
        const every = 0.32, age = (((clock % every) + every) % every) + j * every;
        const [r, h] = leg(run, clock - age);
        const [x, z, dx, dz] = r.at(h.s - h.dir * back);
        const [a, b, e] = jitter[(i * 31 + Math.floor((clock - age) / every + 1e-6) * 7 % total + total) % total];
        const px = x + a * (1 + age) + age * 0.5, pz = z + e * (1 + age) + age * 0.15;
        p.setXYZ(i, px, groundY(px, pz) + 0.3 + b * 0.4 + age * 0.22, pz);
        const life = age / (PUFFS * every);
        c.setXYZW(i, paint.r, paint.g, paint.b, Math.min(set.dust, 3) * 0.2 * Math.min(h.v / TIMES[run.route].speed, 1) * (1 - life) ** 1.6 * Math.min(age * 3, 1));
      }
    }
    p.needsUpdate = c.needsUpdate = true;
  }
  return { group, update, field, cars, routes, trucks, loop, crew, leg };
}
