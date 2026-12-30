/* Surface detail for the vehicle: stainless rings, tank frost and soot.
 *
 * Unlike the shared steel in materials.js, these maps are laid out in real
 * metres: u runs once around the 9 m hull, v covers SKIN_RINGS weld rings.  All
 * of it is plain textures, so the same look exports to Blender and Unity. */
import * as THREE from 'three';

export const RING_H = 1.83; // height of one stainless ring
export const SKIN_RINGS = 8; // rings per texture repeat
export const SKIN_H = RING_H * SKIN_RINGS;
const AROUND = Math.PI * 9;
const SLOPE = 8; // slopes are stored 8x too steep for 8-bit precision

const smooth = (t) => t * t * (3 - 2 * t);
const step01 = (a, b, x) => smooth(Math.min(1, Math.max(0, (x - a) / (b - a))));

/* Tileable value noise on a cols x rows grid, sampled at u, v in 0..1. */
function lattice(rng, cols, rows) {
  const g = new Float32Array(cols * rows);
  for (let i = 0; i < g.length; i++) g[i] = rng();
  return (u, v) => {
    const x = u * cols;
    const y = v * rows;
    const i = Math.floor(x);
    const j = Math.floor(y);
    const fx = smooth(x - i);
    const fy = smooth(y - j);
    const i0 = ((i % cols) + cols) % cols;
    const j0 = (((j % rows) + rows) % rows) * cols;
    const i1 = (i0 + 1) % cols;
    const j1 = (j0 + cols) % (cols * rows);
    const a = g[j0 + i0] + (g[j0 + i1] - g[j0 + i0]) * fx;
    return a + (g[j1 + i0] + (g[j1 + i1] - g[j1 + i0]) * fx - a) * fy;
  };
}

function image(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  return { c, ctx, img: ctx.createImageData(w, h) };
}

function finish({ c, ctx, img }, srgb, wrapV = THREE.RepeatWrapping) {
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = wrapV;
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.anisotropy = 16;
  return t;
}

/* Stainless rings: each its own sheet, slightly buckled, pulled in at the
 * welds, with the spot-weld lines of the stringers behind it. */
function steelMaps(rng, W = 4096, H = 2048) {
  const wave = lattice(rng, 22, 20);
  const dent = lattice(rng, 60, 46);
  const grain = lattice(rng, 90, 1024);
  const cloud = lattice(rng, 9, 7);
  const drip = lattice(rng, 420, 5);
  const rings = Array.from({ length: SKIN_RINGS }, () => ({
    seam: rng(), tone: (rng() - 0.5) * 0.05, rough: (rng() - 0.5) * 0.05, warm: (rng() - 0.5) * 0.012,
  }));
  const STRINGERS = 74;
  const pxV = SKIN_H / H;
  const pxU = AROUND / W;

  const height = new Float32Array(W * H); // metres
  const col = image(W, H);
  const rgh = image(W, H);
  for (let y = 0; y < H; y++) {
    const v = 1 - (y + 0.5) / H; // canvas rows run down, v runs up
    const k = Math.floor(v * SKIN_RINGS);
    const ring = rings[k];
    const f = v * SKIN_RINGS - k;
    const dSeam = Math.min(f, 1 - f) * RING_H; // metres to the nearest ring weld
    const bead = Math.exp(-((dSeam / 0.009) ** 2));
    const pull = Math.exp(-dSeam / 0.07);
    const tintH = Math.exp(-((dSeam / 0.035) ** 2));
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W;
      let dv = Math.abs(u - ring.seam);
      dv = Math.min(dv, 1 - dv) * AROUND; // metres to this ring's vertical weld
      const beadV = Math.exp(-((dv / 0.008) ** 2));
      const tintV = Math.exp(-((dv / 0.03) ** 2));
      const s = u * STRINGERS;
      const ds = Math.abs(s - Math.round(s)) * (AROUND / STRINGERS);
      const line = Math.exp(-((ds / 0.02) ** 2)) * step01(0.05, 0.14, dSeam);
      const dotV = (v * SKIN_H) / 0.075;
      const dot = ds < 0.012 && Math.abs(dotV - Math.round(dotV)) < 0.16 ? step01(0.06, 0.1, dSeam) : 0;
      const w = wave(u, v);
      const c = cloud(u, v);
      const g = grain(u, v);
      const i = y * W + x;
      height[i] = 0.0058 * w + 0.0012 * dent(u, v) - 0.0026 * pull + 0.0011 * bead + 0.0008 * beadV - 0.0007 * line - 0.0006 * dot;

      const tint = Math.max(tintH, tintV);
      const mark = Math.max(bead, beadV);
      const run = Math.max(0, drip(u, v) - 0.66) * 0.16;
      const l = 0.86 + ring.tone + (g - 0.5) * 0.02 + (c - 0.5) * 0.09 - tint * 0.13 + mark * 0.1 - run - dot * 0.16 - line * 0.02;
      const p = i * 4;
      col.img.data[p] = 255 * (l + ring.warm + tint * 0.035 + run * 0.12);
      col.img.data[p + 1] = 255 * (l + 0.004);
      col.img.data[p + 2] = 255 * (l + 0.012 - ring.warm - tint * 0.02 - run * 0.1);
      col.img.data[p + 3] = 255;
      const r = 0.3 + ring.rough + (g - 0.5) * 0.03 + (c - 0.5) * 0.1 + tint * 0.13 + run * 0.9 + dot * 0.12;
      rgh.img.data[p] = 255;
      rgh.img.data[p + 1] = 255 * r;
      rgh.img.data[p + 2] = 255; // glTF packs metalness in blue
      rgh.img.data[p + 3] = 255;
    }
  }
  const nrm = image(W, H);
  for (let y = 0; y < H; y++) {
    const up = ((y + H - 1) % H) * W;
    const dn = ((y + 1) % H) * W;
    for (let x = 0; x < W; x++) {
      const l = height[y * W + ((x + W - 1) % W)];
      const r = height[y * W + ((x + 1) % W)];
      const nx = (-(r - l) / (2 * pxU)) * SLOPE;
      const ny = (-(height[up + x] - height[dn + x]) / (2 * pxV)) * SLOPE;
      const k = 127.5 / Math.sqrt(nx * nx + ny * ny + 1);
      const p = (y * W + x) * 4;
      nrm.img.data[p] = 127.5 + nx * k;
      nrm.img.data[p + 1] = 127.5 + ny * k;
      nrm.img.data[p + 2] = 127.5 + k;
      nrm.img.data[p + 3] = 255;
    }
  }
  const rm = finish(rgh, false);
  return { map: finish(col, true), roughnessMap: rm, metalnessMap: rm, normalMap: finish(nrm, false) };
}

/* Frost over one propellant tank, ragged at the liquid level and the dome. */
function frostMap(rng, W = 2048, H = 2048) {
  const big = lattice(rng, 11, 9);
  const mid = lattice(rng, 60, 26);
  const fine = lattice(rng, 420, 300);
  const run = lattice(rng, 260, 6);
  const out = image(W, H);
  for (let y = 0; y < H; y++) {
    const v = 1 - (y + 0.5) / H;
    const ring = Math.abs(((v * 18) % 1) - 0.5) * 2; // 1 at the welds, about 18 rings a tank
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W;
      const n = big(u, v) * 0.44 + mid(u, v) * 0.18 + run(u, v) * 0.22 + fine(u, v) * 0.16;
      const edge = Math.min(step01(0, 0.05, v + (run(u, 0.3) - 0.6) * 0.05), step01(0, 0.09, 1 - v + (mid(u, 0.5) - 0.6) * 0.07));
      const s = Math.abs(((u * 74) % 1) - 0.5) * 2; // thinner over the warm stringers
      const a = step01(0.16, 0.72, n + 0.05 - 0.08 * step01(0.95, 1, ring) - 0.04 * step01(0.86, 1, s)) * edge;
      const p = (y * W + x) * 4;
      const l = 226 + 26 * fine(u, v);
      out.img.data[p] = l - 5;
      out.img.data[p + 1] = l - 1;
      out.img.data[p + 2] = l + 3;
      out.img.data[p + 3] = 222 * a;
    }
  }
  return finish(out, true, THREE.ClampToEdgeWrapping);
}

/* Exhaust soot: heavy at the engine end, streaking up the hull. */
function sootMap(rng, W = 1024, H = 1024) {
  const big = lattice(rng, 9, 5);
  const run = lattice(rng, 170, 4);
  const fine = lattice(rng, 300, 200);
  const out = image(W, H);
  for (let y = 0; y < H; y++) {
    const v = 1 - (y + 0.5) / H;
    for (let x = 0; x < W; x++) {
      const u = (x + 0.5) / W;
      const reach = 0.3 + 0.7 * (big(u, v) * 0.5 + run(u, v) * 0.5);
      const a = (1 - step01(0.12, reach, v)) * (0.72 + 0.28 * fine(u, v));
      const p = (y * W + x) * 4;
      out.img.data[p] = 40;
      out.img.data[p + 1] = 35;
      out.img.data[p + 2] = 31;
      out.img.data[p + 3] = 215 * a;
    }
  }
  return finish(out, true, THREE.ClampToEdgeWrapping);
}

/** detail: 1 for the launch site, less where the ship is only looked at on a page. */
export function makeSkin(rng, detail = 1) {
  const steel = steelMaps(rng, 4096 * detail, 2048 * detail);
  const MAT = {};
  MAT.hull = new THREE.MeshStandardMaterial({
    name: 'HullSteel', color: 0xc3c6ca, metalness: 1, roughness: 1, ...steel,
    normalScale: new THREE.Vector2(1 / SLOPE, 1 / SLOPE), envMapIntensity: 1.25,
  });
  // fins, covers and rails: same steel without the ring welds
  MAT.fitting = new THREE.MeshStandardMaterial({ name: 'FittingSteel', color: 0x9b9ea2, metalness: 0.95, roughness: 0.4, envMapIntensity: 1.1 });
  MAT.finSteel = new THREE.MeshStandardMaterial({ name: 'GridFinSteel', color: 0x77787a, metalness: 0.9, roughness: 0.52 });
  MAT.bayWall = new THREE.MeshStandardMaterial({ name: 'EngineBay', color: 0x4d4d4e, metalness: 0.6, roughness: 0.62, side: THREE.DoubleSide });
  // glazed black ceramic; colour comes per tile
  MAT.tile = new THREE.MeshStandardMaterial({ name: 'Tile', color: 0xffffff, roughness: 0.5, metalness: 0, envMapIntensity: 0.6 });
  MAT.tileFar = new THREE.MeshStandardMaterial({ name: 'TileFar', color: 0x252526, roughness: 0.52, metalness: 0, envMapIntensity: 0.6 });
  MAT.tileBacking = new THREE.MeshStandardMaterial({ name: 'TileBacking', color: 0x1d1c1b, roughness: 0.95, metalness: 0 });
  // the carbon fibre designs, and the dark skirt round V3's engines
  MAT.carbon = new THREE.MeshPhysicalMaterial({ name: 'Carbon', color: 0x17181b, roughness: 0.42, metalness: 0.1, clearcoat: 0.6, clearcoatRoughness: 0.25 });
  MAT.pale = new THREE.MeshPhysicalMaterial({ name: 'PalePaint', color: 0xc9ccd0, roughness: 0.38, metalness: 0.15, clearcoat: 0.5, clearcoatRoughness: 0.3 });
  MAT.skirt = new THREE.MeshStandardMaterial({ name: 'DarkSkirt', color: 0x2a2b2d, roughness: 0.6, metalness: 0.55 });
  MAT.glass = new THREE.MeshPhysicalMaterial({ name: 'Glass', color: 0x0a1016, roughness: 0.06, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.6 });
  const film = (name, map, roughness) => new THREE.MeshStandardMaterial({
    name, map, roughness, metalness: 0, transparent: true, depthWrite: false, envMapIntensity: 0.8,
  });
  const frost = frostMap(rng, 2048 * detail, 2048 * detail);
  const soot = sootMap(rng, 1024 * detail, 1024 * detail);
  // boosters and ships ice over and foul separately, so each gets its own film
  MAT.boosterFrost = film('BoosterFrost', frost, 0.85);
  MAT.shipFrost = film('ShipFrost', frost, 0.85);
  MAT.boosterSoot = film('BoosterSoot', soot, 0.9);
  MAT.shipSoot = film('ShipSoot', soot, 0.9);
  return MAT;
}

/* Hull section between two heights, its texture locked to real ring welds. */
export function hullBarrel(y0, y1, r, mat, thetaStart = 0, thetaLen = Math.PI * 2, seg = 128) {
  const g = new THREE.CylinderGeometry(r, r, y1 - y0, seg, 1, true, thetaStart, thetaLen);
  g.translate(0, (y0 + y1) / 2, 0);
  const { uv, position } = g.attributes;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (thetaStart + uv.getX(i) * thetaLen) / (Math.PI * 2), position.getY(i) / SKIN_H);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/* Thin film (frost, soot) wrapped over the hull; texture spans it once. */
export function film(name, y0, y1, r, mat, thetaStart = 0, thetaLen = Math.PI * 2) {
  const g = new THREE.CylinderGeometry(r, r, y1 - y0, 128, 1, true, thetaStart, thetaLen);
  g.translate(0, (y0 + y1) / 2, 0);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setX(i, (thetaStart + uv.getX(i) * thetaLen) / (Math.PI * 2));
  const m = new THREE.Mesh(g, mat);
  m.name = name;
  m.receiveShadow = true;
  m.renderOrder = 1;
  return m;
}
