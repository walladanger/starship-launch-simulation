/* Starbase, laid out from survey data.
 *
 * World frame: origin at the launch mount 1 centre, metres, Y up, y = 0 at the
 * pad concrete.  +X points along compass 103.4 deg (roughly downrange over the
 * Gulf), +Z is 90 deg clockwise from it: the axes of the FAA site plan.
 * tools/site/frame.py converts to and from latitude/longitude.
 *
 * terrain.js   - photo-draped ground
 * buildings.js - tanks, walls, factory, village
 * this file    - towers, pad lights and roadside props
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildGround, buildShrubs, groundY } from './terrain.js';
import { TOWERS, buildFactory, buildLaunchSite } from './buildings.js';

const TAU = Math.PI * 2;

/* --------------------------------------------------------------- helpers */

function mark(m, cast = true, recv = true) {
  m.castShadow = cast;
  m.receiveShadow = recv;
  return m;
}

function box(w, h, d, mat) {
  return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
}

function cyl(rt, rb, h, seg, mat, open = false) {
  return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), mat);
}

/* Merge a list of meshes or pre-transformed geometries into one mesh. */
function merged(items, mat, name) {
  const geos = items.map((m) => {
    let g;
    if (m.isBufferGeometry) {
      g = m;
    } else {
      m.updateMatrix();
      g = m.geometry.clone().applyMatrix4(m.matrix);
    }
    if (g.index) g = g.toNonIndexed(); // extrudes are non-indexed; boxes/cyls are
    g.deleteAttribute('uv'); // box/cyl uvs differ; merged mesh uses flat colour
    return g;
  });
  const out = new THREE.Mesh(mergeGeometries(geos), mat);
  out.name = name;
  return mark(out);
}

function cv(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function tex(canvas, srgb = true, rx = 1, ry = 1) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rx, ry);
  return t;
}

/* ------------------------------------------------------------ materials */

function makeSiteMaterials(MAT, rng) {
  const M = { ...MAT };

  const asphaltC = cv(256, 256);
  {
    const g = asphaltC.getContext('2d');
    g.fillStyle = '#3a3b3e';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const v = 52 + Math.floor(rng() * 26);
      g.fillStyle = `rgba(${v},${v},${v + 2},0.5)`;
      g.fillRect(rng() * 256, rng() * 256, 1.6, 1.6);
    }
    for (let i = 0; i < 8; i++) {
      g.fillStyle = 'rgba(90,88,84,0.12)';
      g.beginPath();
      g.ellipse(rng() * 256, rng() * 256, 30 + rng() * 60, 20 + rng() * 40, rng() * 3, 0, TAU);
      g.fill();
    }
  }
  M.asphalt = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex(asphaltC, true, 40, 1), roughness: 0.94, metalness: 0 });

  // light crushed-rock / concrete surfaces (pads, lots) — the dark asphalt
  // canvas multiplied to near-black at distance last time
  const gravelC = cv(256, 256);
  {
    const g = gravelC.getContext('2d');
    g.fillStyle = '#bcb1a0';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2400; i++) {
      const v = 150 + Math.floor(rng() * 70);
      g.fillStyle = `rgba(${v},${v - 8},${v - 22},0.55)`;
      g.fillRect(rng() * 256, rng() * 256, 2.2, 2.2);
    }
  }
  M.gravel = new THREE.MeshStandardMaterial({ color: 0xffffff, map: tex(gravelC, true, 24, 24), roughness: 0.97, metalness: 0 });
  M.padSurface = new THREE.MeshStandardMaterial({ color: 0xd8d4cc, map: tex(gravelC, true, 14, 14), roughness: 0.92, metalness: 0 });

  const terrainC = cv(256, 256);
  {
    const g = terrainC.getContext('2d');
    g.fillStyle = '#8f8a7d';
    g.fillRect(0, 0, 256, 256);
    // keep this whisper-subtle: at 36 m/tile in Cycles any strong blotch tiles
    // visibly across the flats (the ellipse-stamp artefact from the first pass)
    for (let i = 0; i < 2600; i++) {
      const v = 128 + Math.floor(rng() * 34);
      g.fillStyle = `rgba(${v},${v - 5},${v - 15},0.09)`;
      g.fillRect(rng() * 256, rng() * 256, 1.5 + rng() * 3, 1.5 + rng() * 3);
    }
  }
  M.terrain = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex(terrainC, true, 110, 110),
    roughness: 0.97,
    metalness: 0,
    vertexColors: true,
  });

  M.water = new THREE.MeshStandardMaterial({ color: 0x2e666d, roughness: 0.16, metalness: 0.08, envMapIntensity: 1.2 });
  M.earth = new THREE.MeshStandardMaterial({ color: 0x7d6b51, roughness: 0.96, metalness: 0 });
  const tankPaintC = cv(256, 256);
  {
    const g = tankPaintC.getContext('2d');
    g.fillStyle = '#e6e4df';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 500; i++) {
      const v = 222 + Math.floor(rng() * 20);
      g.fillStyle = `rgba(${v},${v},${v - 4},0.10)`;
      g.fillRect(rng() * 256, rng() * 256, 2.5, 2.5);
    }
    for (let y = 0; y < 256; y += 32) {
      g.fillStyle = 'rgba(110,108,102,0.30)';
      g.fillRect(0, y, 256, 1.3);
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillRect(0, y + 1.3, 256, 0.8);
    }
    for (let i = 0; i < 8; i++) {
      const x = rng() * 256;
      const y = 32 + Math.floor(rng() * 7) * 32;
      g.strokeStyle = `rgba(140,88,48,${0.10 + rng() * 0.12})`;
      g.lineWidth = 1.5 + rng() * 1.8;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (rng() - 0.5) * 6, y + 12 + rng() * 20);
      g.stroke();
    }
  }
  M.whitePaint = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.58,
    metalness: 0.06,
    map: tex(tankPaintC, true, 2, 6), // weld rings + rust drips on the tanks
  });

  const corrugC = cv(128, 128);
  {
    const g = corrugC.getContext('2d');
    g.fillStyle = '#23262b';
    g.fillRect(0, 0, 128, 128);
    for (let x = 0; x < 128; x += 8) {
      const gr = g.createLinearGradient(x, 0, x + 8, 0);
      gr.addColorStop(0, 'rgba(255,255,255,0.09)');
      gr.addColorStop(0.5, 'rgba(255,255,255,0.02)');
      gr.addColorStop(1, 'rgba(0,0,0,0.16)');
      g.fillStyle = gr;
      g.fillRect(x, 0, 8, 128);
    }
  }
  M.primer = new THREE.MeshStandardMaterial({ color: 0x9a978f, roughness: 0.72, metalness: 0.35 });
  M.alu = new THREE.MeshStandardMaterial({ color: 0xb6bcc2, roughness: 0.45, metalness: 0.7 });
  M.rust = new THREE.MeshStandardMaterial({ color: 0x8a5f43, roughness: 0.9, metalness: 0.3 });
  M.bronze = new THREE.MeshStandardMaterial({ color: 0x6e4f33, roughness: 0.42, metalness: 0.88, envMapIntensity: 1.1 });
  M.scarf = new THREE.MeshStandardMaterial({ color: 0x157f8c, roughness: 0.92, metalness: 0 });
  M.bandaid = new THREE.MeshStandardMaterial({ color: 0xe490b5, roughness: 0.85, metalness: 0 });
  M.eye = new THREE.MeshStandardMaterial({ color: 0x241a12, roughness: 0.5, metalness: 0.2 });
  M.stucco = new THREE.MeshStandardMaterial({ color: 0xe8e4dc, roughness: 0.9, metalness: 0 });
  M.darkBuilding = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.6,
    metalness: 0.2,
    map: tex(corrugC, true, 30, 8), // corrugated siding on the sheds
  });
  M.yellow = new THREE.MeshStandardMaterial({ color: 0xd8a418, roughness: 0.6, metalness: 0.35 });
  M.red = new THREE.MeshStandardMaterial({ color: 0xb03028, roughness: 0.6, metalness: 0.3 });
  M.fence = new THREE.MeshStandardMaterial({ color: 0x9aa0a4, roughness: 0.6, metalness: 0.6, transparent: true, opacity: 0.38, side: THREE.DoubleSide });
  M.palmTrunk = new THREE.MeshStandardMaterial({ color: 0x8a7455, roughness: 0.95, metalness: 0 });
  M.palmFrond = new THREE.MeshStandardMaterial({ color: 0x4d7a38, roughness: 0.9, metalness: 0 });

  const scorchC = cv(512, 512);
  {
    const g = scorchC.getContext('2d');
    const rad = g.createRadialGradient(256, 256, 10, 256, 256, 250);
    rad.addColorStop(0, 'rgba(16,14,12,0.9)');
    rad.addColorStop(0.45, 'rgba(30,26,22,0.55)');
    rad.addColorStop(1, 'rgba(30,26,22,0)');
    g.fillStyle = rad;
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 7; i++) {
      const a = (0.6 + i * 0.42) % TAU;
      g.strokeStyle = 'rgba(20,17,14,0.35)';
      g.lineWidth = 14 + rng() * 26;
      g.beginPath();
      g.moveTo(256, 256);
      g.lineTo(256 + Math.cos(a) * 250, 256 + Math.sin(a) * 250);
      g.stroke();
    }
  }
  M.scorch = new THREE.MeshBasicMaterial({ map: tex(scorchC), transparent: true, depthWrite: false });

  // Mega Bay front: dark panels + big white X + SPACEX
  const mbC = cv(1024, 512);
  {
    const g = mbC.getContext('2d');
    g.fillStyle = '#151719';
    g.fillRect(0, 0, 1024, 512);
    g.strokeStyle = '#1e2124';
    g.lineWidth = 3;
    for (let x = 0; x <= 1024; x += 42) {
      g.beginPath();
      g.moveTo(x, 0);
      g.lineTo(x, 512);
      g.stroke();
    }
    g.strokeStyle = '#e8e8e8';
    g.lineWidth = 34;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(430, 60);
    g.lineTo(650, 300);
    g.moveTo(650, 60);
    g.lineTo(430, 300);
    g.stroke();
    g.fillStyle = '#e8e8e8';
    g.font = 'bold 52px Arial';
    g.textAlign = 'center';
    g.fillText('S P A C E X', 540, 400);
  }
  M.megaBayFace = new THREE.MeshStandardMaterial({ map: tex(mbC), roughness: 0.5, metalness: 0.3 });

  return M;
}

/* ----------------------------------------------------------- launch core */

function buildTower(M0, name, x, z, H, yaw) {
  // galvanised launch tower: lattice column, chopstick arms, QD arm
  const M = { ...M0, structure: M0.tower };
  const g = new THREE.Group();
  const S = 7.4;
  const colW = 1.25;
  const bay = 7.4;

  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    const c = mark(box(colW, H, colW, M.structure));
    c.position.set(sx * S, H / 2, sz * S);
    g.add(c);
  }

  const nBays = Math.floor(H / bay);
  for (let b = 0; b <= nBays; b++) {
    const y = b * bay;
    for (const [ax, az] of [[1, 0], [0, 1]]) {
      const bx = mark(box(ax ? S * 2 : 0.55, 0.55, ax ? 0.55 : S * 2, M.structure));
      bx.position.set(0, y, az ? S : 0);
      g.add(bx.clone());
      bx.position.set(0, y, az ? -S : 0);
      g.add(bx.clone());
      if (az) {
        bx.position.set(S, y, 0);
        g.add(bx.clone());
        bx.position.set(-S, y, 0);
        g.add(bx);
      }
    }
    if (b === nBays) break;
    for (const face of [0, 1, 2, 3]) {
      const y0 = y;
      const y1 = y + bay;
      for (const dir of [1, -1]) {
        const p0 = new THREE.Vector3();
        const p1 = new THREE.Vector3();
        if (face === 0) {
          p0.set(-S * dir, y0, S);
          p1.set(S * dir, y1, S);
        } else if (face === 1) {
          p0.set(S, y0, S * dir);
          p1.set(S, y1, -S * dir);
        } else if (face === 2) {
          p0.set(S * dir, y0, -S);
          p1.set(-S * dir, y1, -S);
        } else {
          p0.set(-S, y0, -S * dir);
          p1.set(-S, y1, S * dir);
        }
        const mid = p0.clone().add(p1).multiplyScalar(0.5);
        const d = p1.clone().sub(p0);
        const br = mark(box(0.32, 0.32, d.length(), M.structure));
        br.position.copy(mid);
        br.lookAt(p1);
        g.add(br);
      }
    }
  }

  const shaft = mark(box(1.9, H * 0.9, 1.9, M.greySteel));
  shaft.position.set(0, H * 0.45, -S + 1.7);
  g.add(shaft);
  for (const yy of [29.6, 59.2, 88.8, 118.4]) {
    const plat = mark(box(S * 2 + 0.5, 0.28, S * 2 + 0.5, M.greySteel));
    plat.position.y = yy;
    g.add(plat);
  }

  // Carriage + chopstick arms.  Each arm is its own named group, hinged at the
  // tower corner: rotation.y = 0 is closed, setTowerArms() swings them open.
  const moving = [];
  const carY = 96;
  for (const s of [-1, 1]) {
    const a = mark(box(S * 2 + 1.3, 1.5, 1.3, M.structure));
    a.position.set(0, carY, s * (S + 0.6));
    g.add(a);
    const b2 = mark(box(1.3, 1.5, S * 2 + 1.3, M.structure));
    b2.position.set(s * (S + 0.6), carY, 0);
    g.add(b2);

    const L = 35;
    const parts = [];
    for (const dy of [0, 3.2]) for (const dx of [-0.9, 0.9]) {
      const chord = box(0.42, 0.42, L);
      chord.position.set(dx, dy, L / 2);
      parts.push(chord);
    }
    for (let k = 0; k < 14; k++) {
      for (const dx of [-0.9, 0.9]) {
        const web = box(0.22, 0.22, Math.hypot(L / 14, 3.2));
        web.position.set(dx, 1.6, ((k + 0.5) * L) / 14);
        web.rotation.x = (k % 2 ? 1 : -1) * Math.atan2(3.2, L / 14);
        parts.push(web);
      }
      const tie = box(1.8, 0.2, 0.2);
      tie.position.set(0, k % 2 ? 0 : 3.2, ((k + 0.5) * L) / 14);
      parts.push(tie);
    }
    const arm = new THREE.Group();
    arm.name = `${name}_Arm${s < 0 ? 'Left' : 'Right'}`;
    arm.add(merged(parts, M.structure, `${arm.name}_truss`));
    const rail = mark(box(0.7, 0.5, 17, M.darkSteel)); // catch rail the lift points land on
    rail.position.set(-s * 0.95, 3.6, L - 11);
    arm.add(rail);
    // closed arms run just clear of the 4.5 m radius hull
    arm.position.set(s * 6.1, carY - 3.9, S);
    moving.push(arm);
  }

  // quick-disconnect arm on the pad-facing (+local Z) face
  {
    const truss = mark(box(1.6, 1.6, 15, M.structure));
    truss.position.set(0, 62, S + 7.5);
    g.add(truss);
    const qd = mark(cyl(1.7, 2.1, 13, 12, M.whitePaint));
    qd.position.set(0, 66, S + 17);
    g.add(qd);
    const plate = mark(box(4.4, 5.2, 0.8, M.alu));
    plate.position.set(0, 63.5, S + 12.5);
    g.add(plate);
  }

  const crane = mark(box(3.0, 2.2, 8.0, M.structure));
  crane.position.set(0, H + 1.0, 2.0);
  g.add(crane);
  const mast = mark(cyl(0.28, 0.42, 14, 10, M.structure));
  mast.position.set(0, H + 7, 0);
  g.add(mast);

  for (const yy of [58, 118]) {
    for (const s of [-1, 1]) {
      const rig = mark(box(0.7, 3.2, 4.6, M.darkSteel));
      rig.position.set(s * (S + 0.7), yy, 0);
      g.add(rig);
      for (let i = 0; i < 4; i++) {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.5, 0.5), M.light);
        lamp.position.set(s * (S + 1.06), yy - 1.1 + i * 0.72, 0);
        g.add(lamp);
      }
    }
  }

  // hundreds of fixed beams -> one mesh per material
  const byMat = new Map();
  for (const m of [...g.children]) {
    if (!byMat.has(m.material)) byMat.set(m.material, []);
    byMat.get(m.material).push(m);
    g.remove(m);
  }
  let n = 0;
  for (const [mat, list] of byMat) g.add(merged(list, mat, `${name}_fixed${n++}`));
  g.add(...moving);

  g.position.set(x, 0, z);
  g.rotation.y = yaw;
  g.name = name;
  setTowerArms(g, 0.3);
  // walk mode: the column is solid, the space under the arms is not
  g.userData.solids = [new THREE.Box3(new THREE.Vector3(x - 8, -1, z - 8), new THREE.Vector3(x + 8, H, z + 8))];
  return g;
}

/** Swing a tower's chopsticks: 0 = closed around the vehicle, radians outward. */
export function setTowerArms(tower, open) {
  tower.getObjectByName(`${tower.name}_ArmLeft`).rotation.y = -open;
  tower.getObjectByName(`${tower.name}_ArmRight`).rotation.y = open;
}

/* Launch-pad extras that are not in the survey data: scorch and floodlights. */
function buildLaunchCore(M) {
  const g = new THREE.Group();
  g.name = 'LaunchCore';

  const scorch = new THREE.Mesh(new THREE.CircleGeometry(34, 40), M.scorch);
  scorch.rotation.x = -Math.PI / 2;
  scorch.position.set(0, 0.09, 0);
  g.add(scorch);

  // floodlight masts around the pad and tank farm
  const mastLight = (x, z, h = 26) => {
    const m = new THREE.Group();
    const pole = mark(cyl(0.42, 0.6, h, 8, M.structure));
    pole.position.y = h / 2;
    m.add(pole);
    const head = mark(box(4.4, 1.3, 0.9, M.darkSteel));
    head.position.y = h + 0.4;
    m.add(head);
    for (let k = -1; k <= 1; k++) {
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.9, 0.14), M.light);
      lamp.position.set(k * 1.4, h + 0.4, 0.5);
      m.add(lamp);
    }
    m.position.set(x, groundY(x, z), z);
    return m;
  };
  for (const [x, z] of [[-60, -58], [34, -68], [-132, -58], [-58, 44], [118, -62], [-230, -70]]) {
    g.add(mastLight(x, z));
  }

  return g;
}

/* --------------------------------------------------------- entrance props */

/* "ELON aka Memelord" bronze bust (user-supplied Getty reference angles):
 * chest + shoulders + neck + sculpted head with swept hair, band-aid on the
 * right cheek, teal scarf, on a concrete pedestal with an engraved plaque. */
function buildBust(M) {
  const g = new THREE.Group();
  g.name = 'ElonBust';

  const ped = mark(box(2.3, 1.2, 1.7, M.concrete));
  ped.position.y = 0.6;
  g.add(ped);
  const slab = mark(box(2.7, 0.16, 2.1, M.concrete));
  slab.position.y = 1.28;
  g.add(slab);

  const plaqueC = cv(256, 192);
  {
    const c = plaqueC.getContext('2d');
    c.fillStyle = '#3d3327';
    c.fillRect(0, 0, 256, 192);
    c.strokeStyle = '#5a4d3a';
    c.lineWidth = 6;
    c.strokeRect(8, 8, 240, 176);
    c.fillStyle = '#d8cfbe';
    c.textAlign = 'center';
    c.font = 'bold 56px Arial';
    c.fillText('ELON', 128, 70);
    c.font = '26px Arial';
    c.fillText('aka Memelord', 128, 112);
    c.font = '18px Arial';
    c.fillText('By ElonMWA on BASE', 128, 148);
  }
  const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.72, 0.54), new THREE.MeshStandardMaterial({ map: tex(plaqueC), roughness: 0.5, metalness: 0.6 }));
  plaque.position.set(0, 0.86, 0.86);
  g.add(plaque);

  const B = M.bronze;
  const chest = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), B);
  chest.scale.set(1.0, 0.78, 0.62);
  chest.position.y = 1.95;
  chest.castShadow = true;
  g.add(chest);
  for (const s of [-1, 1]) {
    const sh = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), B);
    sh.position.set(s * 0.72, 2.2, 0);
    sh.castShadow = true;
    g.add(sh);
  }
  const neck = mark(cyl(0.3, 0.36, 0.55, 14, B));
  neck.position.set(0, 2.62, 0.05);
  neck.rotation.x = -0.08;
  g.add(neck);

  const head = new THREE.Group();
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.5, 24, 18), B);
  skull.scale.set(0.95, 1.12, 1.0);
  skull.castShadow = true;
  head.add(skull);
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 12), B);
  jaw.scale.set(0.82, 0.72, 0.92);
  jaw.position.set(0, -0.22, 0.14);
  head.add(jaw);
  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8), B);
  chin.position.set(0, -0.38, 0.32);
  head.add(chin);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.34, 10), B);
  nose.rotation.x = Math.PI / 2 + 0.15;
  nose.position.set(0, -0.02, 0.52);
  head.add(nose);
  const brow = mark(box(0.38, 0.07, 0.12, B));
  brow.position.set(0, 0.18, 0.47);
  head.add(brow);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), M.eye);
    eye.position.set(s * 0.16, 0.1, 0.47);
    head.add(eye);
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), B);
    ear.scale.set(0.5, 1, 0.8);
    ear.position.set(s * 0.46, -0.03, 0.02);
    head.add(ear);
  }
  const lipTop = mark(box(0.2, 0.05, 0.07, B));
  lipTop.position.set(0, -0.13, 0.45);
  head.add(lipTop);
  const lipBot = mark(box(0.18, 0.045, 0.06, B));
  lipBot.position.set(0, -0.19, 0.44);
  head.add(lipBot);
  // swept-back hair: skullcap + ridges
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.53, 22, 14, 0, TAU, 0, 1.65), B);
  cap.position.set(0, 0.03, -0.05);
  head.add(cap);
  for (let i = 0; i < 4; i++) {
    const ridge = mark(box(0.07, 0.06, 0.54, B));
    ridge.position.set(-0.19 + i * 0.13, 0.45 - i * 0.015, -0.11 - i * 0.05);
    ridge.rotation.x = -0.5;
    head.add(ridge);
  }
  // pink band-aid, right cheek
  const pad = mark(box(0.26, 0.085, 0.03, M.bandaid));
  pad.position.set(-0.21, 0.03, 0.44);
  pad.rotation.z = 0.55;
  head.add(pad);
  const rip = mark(box(0.14, 0.11, 0.03, M.eye));
  rip.position.set(0.13, -0.3, 0.41);
  head.add(rip);
  head.position.set(0, 3.16, 0.02);
  head.rotation.y = -0.55;
  head.rotation.x = 0.08;
  g.add(head);

  // teal scarf
  const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.13, 10, 24), M.scarf);
  wrap.rotation.x = Math.PI / 2 - 0.12;
  wrap.scale.set(1, 1, 0.72);
  wrap.position.set(0, 2.6, 0.02);
  wrap.castShadow = true;
  g.add(wrap);
  const tail1 = mark(box(0.42, 0.75, 0.06, M.scarf));
  tail1.position.set(-0.3, 2.1, 0.28);
  tail1.rotation.z = 0.35;
  tail1.rotation.x = -0.15;
  g.add(tail1);
  const tail2 = mark(box(0.34, 0.55, 0.06, M.scarf));
  tail2.position.set(0.24, 2.2, 0.3);
  tail2.rotation.z = -0.3;
  g.add(tail2);

  return g;
}

function canvasMaterial(w, h, draw, opts = {}) {
  const c = cv(w, h);
  draw(c.getContext('2d'), w, h);
  return new THREE.MeshStandardMaterial({ map: tex(c), roughness: 0.7, metalness: 0.05, ...opts });
}

function buildEntranceProps(M) {
  const g = new THREE.Group();
  g.name = 'EntranceProps';

  // Elon bust at the roadside pullout, facing the highway bend
  const bust = buildBust(M);
  bust.position.set(-300, groundY(-300, -182), -182);
  bust.rotation.y = 1.92;
  g.add(bust);
  const bustPad = new THREE.Mesh(new THREE.CircleGeometry(4.5, 24), M.gravel);
  bustPad.rotation.x = -Math.PI / 2;
  bustPad.position.set(-300, groundY(-300, -182) + 0.06, -182);
  g.add(bustPad);

  // Ad Astra plywood billboard across the road
  {
    const mat = canvasMaterial(512, 384, (c) => {
      c.fillStyle = '#c9b28a';
      c.fillRect(0, 0, 512, 384);
      c.strokeStyle = '#6a5232';
      c.lineWidth = 8;
      c.strokeRect(10, 10, 492, 364);
      c.fillStyle = '#4a3826';
      c.font = 'bold 54px Georgia';
      c.textAlign = 'center';
      c.fillText('Ad Astra', 256, 70);
      // hand-drawn portrait
      c.strokeStyle = '#4a3826';
      c.lineWidth = 6;
      c.beginPath();
      c.ellipse(256, 220, 78, 100, 0, 0, TAU);
      c.stroke();
      c.beginPath();
      c.moveTo(178, 200);
      c.quadraticCurveTo(200, 120, 300, 118);
      c.quadraticCurveTo(340, 130, 334, 190);
      c.stroke();
      c.beginPath();
      c.arc(228, 215, 7, 0, TAU);
      c.arc(288, 215, 7, 0, TAU);
      c.stroke();
      c.beginPath();
      c.moveTo(230, 270);
      c.quadraticCurveTo(256, 282, 284, 268);
      c.stroke();
    });
    const bb = new THREE.Group();
    for (const s of [-1, 1]) {
      const post = mark(cyl(0.12, 0.12, 2.6, 8, M.palmTrunk));
      post.position.set(s * 1.2, 1.3, 0);
      bb.add(post);
    }
    const board = mark(box(3.6, 2.7, 0.14, M.palmTrunk));
    board.position.y = 2.9;
    bb.add(board);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 2.55), mat);
    face.position.set(0, 2.9, 0.085);
    bb.add(face);
    bb.position.set(-270, groundY(-270, -178), -178);
    bb.rotation.y = 2.7;
    g.add(bb);
  }

  // STARBASE street sign (photo reference: blue blade, white arrow)
  {
    const mat = canvasMaterial(512, 256, (c) => {
      c.fillStyle = '#1c5fb0';
      c.fillRect(0, 0, 512, 256);
      c.strokeStyle = '#ffffff';
      c.lineWidth = 14;
      c.strokeRect(14, 14, 484, 228);
      c.fillStyle = '#ffffff';
      c.textAlign = 'center';
      c.font = 'bold 78px Arial';
      c.fillText('STARBASE', 256, 118);
      c.beginPath();
      c.moveTo(256, 145);
      c.lineTo(296, 195);
      c.lineTo(271, 195);
      c.lineTo(271, 228);
      c.lineTo(241, 228);
      c.lineTo(241, 195);
      c.lineTo(216, 195);
      c.closePath();
      c.fill();
    });
    const post = mark(cyl(0.07, 0.07, 3.4, 8, M.alu));
    post.position.set(-268, 1.7, -152.5);
    g.add(post);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.85, 1.6), M.alu);
    blade.position.set(-268, 3.7, -152.5);
    g.add(blade);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.75), mat);
    face.position.set(-268.05, 3.7, -152.5);
    face.rotation.y = -Math.PI / 2; // faces west, toward eastbound traffic
    g.add(face);
  }

  // GATEWAY TO MARS ground sign
  {
    const mat = canvasMaterial(1024, 160, (c) => {
      c.fillStyle = '#101114';
      c.fillRect(0, 0, 1024, 160);
      c.fillStyle = '#e8e8e8';
      c.textAlign = 'center';
      c.font = 'bold 92px Arial';
      c.fillText('GATEWAY TO MARS', 512, 112);
    });
    const wall = mark(box(12, 1.8, 0.5, M.darkBuilding));
    wall.position.set(-242, 0.9, -157);
    g.add(wall);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(11.6, 1.6), mat);
    face.position.set(-242, 0.95, -157.3);
    face.rotation.y = Math.PI; // faces the highway
    g.add(face);
  }

  // City of Starbase monument wall + seal
  {
    const mat = canvasMaterial(512, 512, (c) => {
      c.fillStyle = '#14151a';
      c.beginPath();
      c.arc(256, 256, 240, 0, TAU);
      c.fill();
      c.strokeStyle = '#e8e8e8';
      c.lineWidth = 8;
      c.beginPath();
      c.arc(256, 256, 224, 0, TAU);
      c.stroke();
      c.beginPath();
      c.arc(256, 256, 190, 0, TAU);
      c.stroke();
      c.fillStyle = '#e8e8e8';
      c.textAlign = 'center';
      c.font = 'bold 44px Arial';
      c.fillText('THE CITY OF', 256, 150);
      c.fillText('STARBASE', 256, 392);
      // rocket silhouette
      c.beginPath();
      c.moveTo(256, 180);
      c.quadraticCurveTo(286, 240, 272, 320);
      c.lineTo(240, 320);
      c.quadraticCurveTo(226, 240, 256, 180);
      c.fill();
      c.beginPath();
      c.moveTo(240, 320);
      c.lineTo(272, 320);
      c.lineTo(256, 350);
      c.closePath();
      c.fill();
    });
    const wall = mark(box(14, 3.2, 0.8, M.stucco));
    wall.position.set(-2700, 1.6, 1432);
    g.add(wall);
    const cap = mark(box(14.6, 0.25, 1.1, M.stucco));
    cap.position.set(-2700, 3.3, 1432);
    g.add(cap);
    const seal = new THREE.Mesh(new THREE.CircleGeometry(1.45, 40), mat);
    seal.position.set(-2700, 1.9, 1431.55);
    seal.rotation.y = Math.PI; // faces the highway, north side
    g.add(seal);
  }

  return g;
}

/* Soft contact shadow: a radial-gradient disc that grounds a structure.
 * (Real SSAO is unavailable — it breaks on the instanced hex tiles — so each
 * major structure gets one of these at its base.) */
function contactShadow(M, x, z, r, alpha = 0.34) {
  const c = cv(128, 128);
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, `rgba(10,10,12,${alpha})`);
  gr.addColorStop(0.55, `rgba(10,10,12,${alpha * 0.55})`);
  gr.addColorStop(1, 'rgba(10,10,12,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(r, 32),
    new THREE.MeshBasicMaterial({ map: tex(c, false), transparent: true, depthWrite: false })
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, groundY(x, z) + 0.08, z);
  m.renderOrder = 2;
  m.receiveShadow = false;
  return m;
}

/* ------------------------------------------------------------------ world */

export function buildStarbase(MAT, rng) {
  const root = new THREE.Group();
  root.name = 'Starbase';

  const M = makeSiteMaterials(MAT, rng);

  const ground = buildGround(rng);
  root.add(ground.near, ground.wide);
  root.add(buildLaunchSite(M));
  root.add(buildLaunchCore(M));

  TOWERS.forEach((t, i) => {
    const [fx, fz] = t.faces;
    const tower = buildTower(M, `Tower${i + 1}`, t.x, t.z, t.h, Math.atan2(fx - t.x, fz - t.z));
    tower.position.y = groundY(t.x, t.z);
    root.add(tower);
    root.add(contactShadow(M, t.x, t.z, 17, 0.38));
  });

  root.add(buildFactory(M));
  root.add(buildEntranceProps(M));
  root.add(buildShrubs(rng));
  root.add(contactShadow(M, 0, 0, 24, 0.4)); // launch mount

  return root;
}
