/* Raptor engines: turned bells plus the machinery above the throat, which comes
 * from raptor.blend through tools/vehicle/raptor.py.
 *
 * Engine frame: metres, nozzle exit at y=0, thrust along +Y.  Exit radii match
 * the flame layout in fx/index.js (0.62 sea level, 1.15 vacuum). */
import * as THREE from 'three';
import bin from '../assets/raptor/raptor.bin';

const THROAT = 1.364; // where the source body starts, metres above its exit
const BODY = 0.78; // the source machinery is oversized for its nozzle
// steel, dark casting, pipe, harness, brass
const TONES = [0x9c9b98, 0x55565a, 0xb0aca4, 0x1b1c1f, 0x8d7146].map((c) => new THREE.Color(c));

let shared = null;

function bodies() {
  if (shared) return shared;
  const view = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);
  const hl = view.getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(bin.subarray(4, 4 + hl)));
  const data = bin.slice(4 + hl).buffer;
  shared = {};
  for (const [k, p] of Object.entries(head)) {
    const q = new Uint16Array(data, p.off[0], p.verts * 3);
    const n = new Int8Array(data, p.off[1], p.verts * 3);
    const tone = new Uint8Array(data, p.off[2], p.verts);
    const pos = new Float32Array(q.length);
    const col = new Float32Array(q.length);
    for (let i = 0; i < p.verts; i++) {
      for (let a = 0; a < 3; a++) pos[i * 3 + a] = p.lo[a] + (q[i * 3 + a] / 65535) * (p.hi[a] - p.lo[a]);
      TONES[tone[i]].toArray(col, i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(Float32Array.from(n, (v) => v / 127), 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(data, p.off[3], p.index), 1));
    g.translate(0, -THROAT, 0);
    g.scale(BODY, BODY, BODY);
    shared[k] = g;
  }
  return shared;
}

/* Heat colours of a fired stainless bell: straw by the throat, blue lower. */
const HEAT = [[0, 0x8f8d8b], [0.22, 0x8b8894], [0.45, 0x9a948f], [0.68, 0xa89a84], [0.86, 0x9b8a78], [1, 0x7e7c7c]]
  .map(([t, c]) => [t, new THREE.Color(c)]);

function lathe(profile, seg, tint) {
  const g = new THREE.LatheGeometry(profile, seg);
  const top = profile[profile.length - 1].y;
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    if (tint) {
      const t = Math.min(1, Math.max(0, pos.getY(i) / top));
      let k = 0;
      while (k < HEAT.length - 2 && t > HEAT[k + 1][0]) k++;
      c.copy(HEAT[k][1]).lerp(HEAT[k + 1][1], (t - HEAT[k][0]) / (HEAT[k + 1][0] - HEAT[k][0]));
    } else c.setScalar(1);
    c.toArray(col, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

/** Shared geometry of one engine type. */
function kit(exitR, throatY, bands) {
  const throatR = 0.2;
  const r = (t) => throatR + (exitR - throatR) * (0.3 * (1 - t) + 0.7 * (1 - Math.pow(t, 2.2)));
  const N = 40;
  const outer = [new THREE.Vector2(exitR - 0.022, 0), new THREE.Vector2(exitR, 0), new THREE.Vector2(exitR + 0.004, 0.03)];
  const inner = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const y = 0.03 + t * (throatY - 0.03);
    // hoops: thin raised bands around the bell
    if (i) {
      const band = bands.some((b) => Math.abs(y - b) < throatY / N / 2);
      outer.push(new THREE.Vector2(r(t) + (band ? 0.02 : 0), y));
    }
    inner.push(new THREE.Vector2(r(t) - 0.024, y - 0.03));
  }
  outer.push(new THREE.Vector2(0.33, throatY + 0.06), new THREE.Vector2(0.3, throatY + 0.3));
  // coolant manifold low on the chamber side of the bell
  const my = throatY * 0.7;
  const manifold = new THREE.TorusGeometry(r(0.7) + 0.045, 0.055, 12, 48);
  manifold.rotateX(Math.PI / 2);
  manifold.translate(0, my, 0);
  return { bell: lathe(outer, 72, true), inner: lathe(inner, 56, false), manifold, throatY };
}

/* Fine coolant channels, as a normal map so they catch the light. */
function channelNormals(channels = 32) {
  const W = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = 4;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(W, 4);
  for (let x = 0; x < W; x++) {
    const nx = 0.35 * Math.sin((x / W) * channels * Math.PI * 2);
    for (let y = 0; y < 4; y++) {
      const p = (y * W + x) * 4;
      img.data.set([127.5 + 127.5 * nx, 127.5, 255 * (0.5 + 0.5 * Math.sqrt(1 - nx * nx)), 255], p);
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(8, 1);
  t.anisotropy = 8;
  return t;
}

let mats = null;
let kits = null;

function parts() {
  if (kits) return;
  const normalMap = channelNormals();
  mats = {
    body: new THREE.MeshStandardMaterial({ name: 'RaptorBody', vertexColors: true, metalness: 0.9, roughness: 0.4 }),
    bell: new THREE.MeshStandardMaterial({ name: 'RaptorBell', vertexColors: true, metalness: 1, roughness: 0.36, normalMap, normalScale: new THREE.Vector2(0.35, 0.35) }),
    inner: new THREE.MeshStandardMaterial({ name: 'RaptorBellInner', color: 0x57504a, metalness: 0.75, roughness: 0.5, normalMap, normalScale: new THREE.Vector2(0.22, 0.22), side: THREE.BackSide }),
  };
  kits = { sea: kit(0.62, 1.3, [0.42]), vac: kit(1.15, 2.6, [0.12, 0.5, 0.95, 1.4]) };
}

/** One Raptor.  The group itself stays unturned so steering (fx) tips it in
 *  world directions; `yaw` turns only the hardware inside. */
export function makeRaptor(type, yaw) {
  parts();
  const k = kits[type];
  const g = new THREE.Group();
  g.name = type === 'vac' ? 'RaptorVac' : 'Raptor';
  const hw = new THREE.Group();
  hw.rotation.y = yaw;
  g.add(hw);
  const add = (geo, mat, y = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.y = y;
    m.receiveShadow = true; // no shadow casting: the skirt already shades the bay
    hw.add(m);
    return m;
  };
  add(k.bell, mats.bell);
  add(k.inner, mats.inner);
  add(k.manifold, mats.bell).geometry = tinted(k.manifold);
  const body = add(bodies().far, mats.body, k.throatY);
  body.name = 'RaptorBody';
  return { group: g, body };
}

function tinted(geo) {
  if (!geo.attributes.color) {
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(0.32), 3));
  }
  return geo;
}

/** Swap a vehicle's engines between the full and the light machinery. */
export function setEngineDetail(list, close) {
  const geo = bodies()[close ? 'close' : 'far'];
  if (list.length && list[0].geometry === geo) return;
  for (const b of list) b.geometry = geo;
}
