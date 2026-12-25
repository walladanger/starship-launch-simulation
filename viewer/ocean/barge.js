/* The landing barge: a 100 x 52 m ocean-going deck barge with raked ends,
 * blast walls, power units, four steerable thrusters and a marked landing
 * zone. Real scale, metres. The group's origin is the middle of the deck.
 * All of it is drawn here from code, so there is no outside model or licence.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BARGE, LEG } from './seastate.js';
import { SEA_GLSL } from './waves.js';
import { HULL_GLSL, TANK_GLSL, NOISE } from './hullwash.js';

export const NAME = 'JUST ADD WATER';
const L = BARGE.halfL;
const B = BARGE.halfB;
const KEEL = -(BARGE.freeboard + BARGE.draft);
const TAU = Math.PI * 2;

const canvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
};
const texture = (c, srgb) => {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 16;
  return t;
};

/* ------------------------------------------------------------ paintwork */

/** Deck plating: colour and roughness. Canvas x = barge x, canvas y = barge z. */
function deckMaps(rng) {
  const W = 4096;
  const H = Math.round((W * B) / L);
  const S = W / (2 * L); // pixels per metre
  const [c, g] = canvas(W, H);
  const [r, q] = canvas(W / 2, H / 2);
  g.fillStyle = '#4b4f52';
  g.fillRect(0, 0, W, H);
  q.fillStyle = 'rgb(200,200,200)';
  q.fillRect(0, 0, W / 2, H / 2);
  q.scale(0.5, 0.5);
  // plates of slightly different age
  for (let x = 0; x < W; x += 9 * S) {
    for (let y = 0; y < H; y += 2.6 * S) {
      const v = rng();
      g.fillStyle = v < 0.5 ? `rgba(20,22,24,${0.16 * rng()})` : `rgba(150,146,138,${0.12 * rng()})`;
      g.fillRect(x, y, 9 * S, 2.6 * S);
    }
  }
  // grime, salt and rust blooms
  for (let i = 0; i < 900; i++) {
    const x = rng() * W;
    const y = rng() * H;
    const a = (0.3 + rng() ** 3 * 5) * S;
    const k = rng();
    const col = k < 0.45 ? '96,58,34' : k < 0.75 ? '18,18,19' : '178,176,168';
    const gr = g.createRadialGradient(x, y, 0, x, y, a);
    gr.addColorStop(0, `rgba(${col},${0.05 + 0.13 * rng()})`);
    gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr;
    g.fillRect(x - a, y - a, 2 * a, 2 * a);
  }
  // welds
  g.lineCap = 'butt';
  for (let y = 0; y <= H; y += 2.6 * S) {
    g.fillStyle = 'rgba(16,16,17,.55)';
    g.fillRect(0, y - 1.5, W, 3);
    g.fillStyle = 'rgba(160,150,140,.20)';
    g.fillRect(0, y + 1.5, W, 1.5);
  }
  for (let x = 0; x <= W; x += 9 * S) {
    for (let y = 0, k = 0; y < H; y += 2.6 * S, k++) {
      const o = (k % 2) * 4.5 * S;
      g.fillStyle = 'rgba(16,16,17,.55)';
      g.fillRect(x + o - 1.5, y, 3, 2.6 * S);
      if (rng() < 0.35) {
        g.fillStyle = `rgba(112,62,32,${0.15 + rng() * 0.3})`;
        g.fillRect(x + o - 3, y + rng() * S, 6, (0.4 + rng() * 1.6) * S);
      }
    }
  }
  // ---- landing marks
  g.save();
  g.translate(W / 2, H / 2);
  const ring = (rad, wide, col) => {
    g.strokeStyle = col;
    g.lineWidth = wide * S;
    g.beginPath();
    g.arc(0, 0, rad * S, 0, TAU);
    g.stroke();
  };
  ring(21.5, 0.9, 'rgba(226,224,214,.93)');
  ring(12, 0.55, 'rgba(226,190,52,.92)');
  ring(6.2, 0.4, 'rgba(226,224,214,.93)');
  g.fillStyle = 'rgba(226,224,214,.93)';
  for (let i = 0; i < 4; i++) {
    g.save();
    g.rotate((i * TAU) / 4);
    g.fillRect(13.4 * S, -0.35 * S, 7 * S, 0.7 * S);
    g.restore();
  }
  // where each of the six feet should come down
  for (let i = 0; i < 6; i++) {
    g.save();
    g.rotate((i * TAU) / 6 + TAU / 12);
    g.strokeStyle = 'rgba(214,72,40,.9)';
    g.lineWidth = 0.14 * S;
    g.strokeRect(4.3 * S, -0.75 * S, 1.5 * S, 1.5 * S);
    g.restore();
  }
  g.restore();
  // edge stripes
  const stripe = (x, y, w, h, along) => {
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    g.fillStyle = '#c79d1f';
    g.fillRect(x, y, w, h);
    g.fillStyle = '#17181a';
    const n = (along ? w : h) / S / 1.1;
    for (let i = -2; i < n + 2; i++) {
      const p = i * 1.1 * S;
      g.beginPath();
      if (along) { g.moveTo(x + p, y); g.lineTo(x + p + 0.55 * S, y); g.lineTo(x + p + 0.55 * S - h, y + h); g.lineTo(x + p - h, y + h); }
      else { g.moveTo(x, y + p); g.lineTo(x, y + p + 0.55 * S); g.lineTo(x + w, y + p + 0.55 * S - w); g.lineTo(x + w, y + p - w); }
      g.fill();
    }
    g.restore();
  };
  stripe(0, 0, W, 0.55 * S, true);
  stripe(0, H - 0.55 * S, W, 0.55 * S, true);
  stripe(13 * S, 0, 0.45 * S, H, false);
  stripe(W - 13.45 * S, 0, 0.45 * S, H, false);
  // ---- burns left by earlier landings, thrown outward from the middle
  g.save();
  g.translate(W / 2, H / 2);
  g.globalCompositeOperation = 'multiply';
  for (let k = 0; k < 3; k++) {
    const ox = (rng() - 0.5) * 3 * S;
    const oy = (rng() - 0.5) * 3 * S;
    const gr = g.createRadialGradient(ox, oy, 0, ox, oy, 11 * S);
    gr.addColorStop(0, 'rgba(70,62,58,.62)');
    gr.addColorStop(0.45, 'rgba(92,82,76,.40)');
    gr.addColorStop(1, 'rgba(120,110,104,0)');
    g.fillStyle = gr;
    g.fillRect(-16 * S, -16 * S, 32 * S, 32 * S);
  }
  for (let i = 0; i < 420; i++) {
    const a = rng() * TAU;
    const r0 = (1 + rng() * 6) * S;
    const r1 = r0 + (2 + rng() ** 2 * 16) * S;
    const wd = 0.004 + rng() * 0.03;
    const gr = g.createRadialGradient(0, 0, r0, 0, 0, r1);
    gr.addColorStop(0, `rgba(58,52,50,${0.10 + rng() * 0.22})`);
    gr.addColorStop(1, 'rgba(90,82,78,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(r0 * Math.cos(a), r0 * Math.sin(a));
    g.lineTo(r1 * Math.cos(a - wd), r1 * Math.sin(a - wd));
    g.lineTo(r1 * Math.cos(a + wd), r1 * Math.sin(a + wd));
    g.fill();
  }
  g.restore();
  return { map: texture(c, true), rough: texture(r, false) };
}

/** Side plating, one long strip. y = 0 is the deck edge. */
function sideMaps(rng, len, label) {
  const S = 40;
  const W = Math.min(4096, Math.round(len * S));
  const sx = W / len;
  const H = Math.round(-KEEL * S);
  const [c, g] = canvas(W, H);
  const [b, q] = canvas(W, H);
  g.fillStyle = '#23282d';
  g.fillRect(0, 0, W, H);
  const wl = BARGE.freeboard * S;
  g.fillStyle = '#6a2418';
  g.fillRect(0, wl - 0.35 * S, W, H);
  g.fillStyle = '#d8d6cc';
  g.fillRect(0, wl - 0.55 * S, W, 0.2 * S);
  q.fillStyle = '#808080';
  q.fillRect(0, 0, W, H);
  // plating pushed in between the frames by years of sea: shows in the shine
  for (let x = 0; x < len; x += 0.75) {
    const gr = q.createLinearGradient(x * sx, 0, (x + 0.75) * sx, 0);
    const d = 26 + rng() * 34;
    gr.addColorStop(0, 'rgba(255,255,255,.35)');
    gr.addColorStop(0.5, `rgba(0,0,0,${d / 200})`);
    gr.addColorStop(1, 'rgba(255,255,255,.35)');
    q.fillStyle = gr;
    q.fillRect(x * sx, 0, 0.75 * sx + 1, H);
  }
  for (const y of [1.55, 3.4, 5.2]) {
    g.fillStyle = 'rgba(0,0,0,.45)';
    g.fillRect(0, y * S, W, 2);
    q.fillStyle = '#ffffff';
    q.fillRect(0, y * S - 1, W, 4);
  }
  for (let x = 6; x < len; x += 9) {
    g.fillStyle = 'rgba(0,0,0,.4)';
    g.fillRect(x * sx, 0, 2, H);
    q.fillStyle = '#ffffff';
    q.fillRect(x * sx - 1, 0, 4, H);
  }
  if (label) {
    g.fillStyle = '#e4e2da';
    g.font = `700 ${2.0 * S}px "Segoe UI", "Helvetica Neue", Arial, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    try { g.letterSpacing = `${0.42 * S}px`; } catch { /* older browsers: normal spacing */ }
    g.fillText(NAME, W / 2, 2.35 * S);
    try { g.letterSpacing = '0px'; } catch { /* as above */ }
  }
  // draught marks: metres above the keel
  g.fillStyle = '#e4e2da';
  g.textAlign = 'center';
  g.font = `700 ${0.36 * S}px Arial, sans-serif`;
  for (const x of label ? [4, len / 2 - 21, len - 4] : [len / 2]) {
    for (let m = 2; m <= 6; m++) {
      g.fillText(`${m}M`, x * sx, H - m * S);
      g.fillRect(x * sx + 0.45 * S, H - m * S - 1, 0.3 * S, 3);
      g.fillRect(x * sx + 0.45 * S, H - (m + 0.5) * S - 1, 0.18 * S, 3);
    }
  }
  // rust weeping from the deck edge, and scrapes from tugs
  for (let i = 0; i < len * 5; i++) {
    const x = rng() * W;
    const y0 = rng() < 0.6 ? 0 : rng() * wl;
    const h = (0.4 + rng() ** 2 * 4) * S;
    const w = 1 + rng() * 7;
    const gr = g.createLinearGradient(0, y0, 0, y0 + h);
    gr.addColorStop(0, `rgba(126,66,32,${0.18 + rng() * 0.4})`);
    gr.addColorStop(1, 'rgba(110,60,34,0)');
    g.fillStyle = gr;
    g.fillRect(x, y0, w, h);
  }
  for (let i = 0; i < len * 1.6; i++) {
    g.strokeStyle = rng() < 0.5 ? `rgba(150,148,142,${0.1 + rng() * 0.25})` : `rgba(8,8,8,${0.2 + rng() * 0.3})`;
    g.lineWidth = 1 + rng() * 3;
    const x = rng() * W;
    const y = rng() * wl;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rng() - 0.3) * 4 * S, y + (rng() - 0.5) * 0.7 * S);
    g.stroke();
  }
  // weed and slime just under the painted line
  for (let i = 0; i < len * 14; i++) {
    const x = rng() * W;
    g.fillStyle = `rgba(${34 + rng() * 24},${48 + rng() * 22},24,${0.08 + rng() * 0.18})`;
    g.fillRect(x, wl - 0.3 * S + rng() * 0.3 * S, 2 + rng() * 9, (0.15 + rng() * 0.9) * S);
  }
  return { map: texture(c, true), bump: texture(b, false) };
}

/** Everyday scuffed paint for the machinery. */
function wornMap(rng) {
  const [c, g] = canvas(512, 512);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 260; i++) {
    const v = rng();
    g.fillStyle = v < 0.5 ? `rgba(120,70,40,${rng() * 0.22})` : `rgba(30,30,32,${rng() * 0.14})`;
    const w = 1 + rng() * 5;
    g.fillRect(rng() * 512, rng() * 512, w, 10 + rng() * 90);
  }
  for (let i = 0; i < 300; i++) {
    g.fillStyle = `rgba(70,50,40,${rng() * 0.35})`;
    g.fillRect(rng() * 512, rng() * 512, 1 + rng() * 5, 1 + rng() * 3);
  }
  const t = texture(c, true);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/* --------------------------------------------------------- wet, live hull */

/** The sea climbs and drains on this plating: dark and shiny where it has just
 *  been, running water above the line, lit by light bouncing off the waves. */
function wetHull(mat, u) {
  mat.customProgramCacheKey = () => 'bargeHull';
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWet; varying vec3 vOut;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vWet = (modelMatrix * vec4(transformed, 1.0)).xyz; vOut = normalize(mat3(modelMatrix) * normal);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform float uSeaT; uniform vec3 uSunDir; uniform sampler2D uFoamTex;
        ${SEA_GLSL}${HULL_GLSL}${TANK_GLSL}
        varying vec3 vWet; varying vec3 vOut; float gWet; float gRun;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 off = vWet.xz + vOut.xz * 0.7;
        float level = uHull.w + seaHeight(off) + tankAt(off).x;
        float run = dot(vWet.xz - uBarge.xy, vec2(-vOut.z, vOut.x)); // metres along the plating
        float rise = vWet.y - level;
        float n1 = texture2D(uFoamTex, vec2(run * 0.045, uSeaT * 0.021)).b, n2 = texture2D(uFoamTex, vec2(run * 0.21, 0.3 + uSeaT * 0.013)).g;
        float lap = 0.18 + 0.95 * n1 * n1 + 0.3 * n2;                    // how high the last wash reached here
        float held = smoothstep(2.3, 1.1, vWet.y - uHull.w + n1 * 0.6); // splash zone never dries
        gWet = max(smoothstep(lap + 0.35, lap, rise), held * 0.65);
        // sheets of water running back down in streaks
        float fall = texture2D(uFoamTex, vec2(run * 0.33, vWet.y * 0.07 + uSeaT * 0.16)).r * texture2D(uFoamTex, vec2(run * 0.9, vWet.y * 0.11 + uSeaT * 0.27)).b;
        gRun = smoothstep(0.16, 0.42, fall) * smoothstep(lap + 1.5, lap * 0.4, rise) * step(-0.2, rise);
        diffuseColor.rgb *= mix(1.0, 0.42, gWet);
        float cling = texture2D(uFoamTex, vec2(run * 0.17, vWet.y * 0.17 + uSeaT * 0.03)).r;
        float froth = smoothstep(0.42, 0.0, abs(rise - 0.05)) * smoothstep(0.25, 0.6, cling + tankAt(off).z * 0.35);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.85, 0.86), clamp(froth * 0.9 + gRun * 0.24, 0.0, 1.0));`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.16, gWet * (1.0 - froth));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // sunlight thrown up off the waves, sliding over the paint
        vec2 cp = vec2(run, vWet.y * 1.6);
        vec2 ca = texture2D(tSlope[2], cp / 9.0 + uSeaT * 0.011).xy + texture2D(tSlope[2], cp.yx / 13.0 - uSeaT * 0.009).yx;
        float caustic = pow(clamp(1.0 - abs(ca.x + ca.y) * 2.6, 0.0, 1.0), 5.0);
        totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.93, 0.80) * caustic * 1.9 * smoothstep(4.6, 0.6, rise) * step(0.0, rise)
          * clamp(dot(vOut, normalize(vec3(uSunDir.x, 0.0, uSunDir.z))) * 0.8 + 0.25, 0.0, 1.0);`);
  };
}

function deckShader(mat, u) {
  mat.customProgramCacheKey = () => 'bargeDeck';
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vDeck;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvDeck = position.xz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vDeck; uniform sampler2D uFoamTex; uniform vec4 uHot; uniform float uSeaT;\n' + NOISE + 'float fbm(vec2 p) { return vn(p) * 0.5 + vn(p * 2.3 + 7.1) * 0.27 + vn(p * 5.1 + 3.7) * 0.15 + vn(p * 11.0) * 0.08; }')
      .replace('#include <map_fragment>', `#include <map_fragment>
        // grit in the non-slip paint, only worth drawing close up
        float near = exp(-length(vViewPosition) / 45.0);
        float grit = texture2D(uFoamTex, vDeck * 1.7).g * 0.6 + texture2D(uFoamTex, vDeck * 5.3).b * 0.4;
        diffuseColor.rgb *= mix(1.0, 0.62 + 0.8 * grit, near);`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        // spray has soaked the deck near its edges
        float rimd = min(${L.toFixed(1)} - abs(vDeck.x), ${B.toFixed(1)} - abs(vDeck.y));
        float pud = fbm(vDeck * vec2(0.13, 0.21));
        float soak = max(smoothstep(0.63, 0.72, pud), smoothstep(8.0, 0.5, rimd + pud * 9.0 - 2.5) * 0.8);
        float hotdry = uHot.x * smoothstep(20.0, 6.0, length(vDeck));
        roughnessFactor = mix(roughnessFactor, 0.17 + 0.2 * grit * near, soak * 0.85 * (1.0 - hotdry));
        float damp = smoothstep(0.35, 0.70, pud) * (1.0 - hotdry); // drying steel around each puddle
        roughnessFactor *= 1.0 - 0.22 * damp;
        diffuseColor.rgb *= 1.0 - 0.15 * damp - 0.10 * soak * (1.0 - hotdry);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        // steel still glowing under the engines
        float hr = length(vDeck) + texture2D(uFoamTex, vDeck * 0.09).r * 1.6;
        totalEmissiveRadiance += vec3(1.0, 0.24, 0.05) * uHot.y * exp(-hr * hr / 7.0) * (0.6 + 0.8 * grit);`);
  };
}

/* ---------------------------------------------------------------- shapes */

function parts() {
  const bag = {};
  const m = new THREE.Matrix4();
  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const add = (key, geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.clearGroups();
    g.applyMatrix4(m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), one));
    (bag[key] ||= []).push(g);
  };
  const box = (key, w, h, d, x, y, z, ...r) => add(key, new THREE.BoxGeometry(w, h, d), x, y, z, ...r);
  const rod = (key, rad, a, b, seg = 10) => { // round bar between two points
    const p = new THREE.Vector3(...a);
    const d = new THREE.Vector3(...b).sub(p);
    const g = new THREE.CylinderGeometry(rad, rad, d.length(), seg);
    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    g.applyQuaternion(quat);
    p.addScaledVector(d, 0.5);
    add(key, g, p.x, p.y, p.z);
  };
  const cyl = (key, r0, r1, h, x, y, z, seg = 20, ...r) => add(key, new THREE.CylinderGeometry(r0, r1, h, seg), x, y, z, ...r);
  return { bag, add, box, rod, cyl };
}

function container(P, key, x, z, y, len = 12.19, turn = 0) {
  const w = 2.44;
  const h = 2.59;
  const s = new THREE.Shape();
  const rib = (ax, ay, bx, by, nx, ny, n) => { // corrugated run from a to b, pushed in along n
    for (let i = 0; i < n; i++) {
      for (const [f, d] of [[0.12, 0], [0.3, 1], [0.7, 1], [0.88, 0]]) {
        const u = (i + f) / n;
        s.lineTo(ax + (bx - ax) * u - nx * d * 0.036, ay + (by - ay) * u - ny * d * 0.036);
      }
    }
    s.lineTo(bx, by);
  };
  const a = len / 2 - 0.08;
  const b = w / 2 - 0.03;
  s.moveTo(-a, -b);
  rib(-a, -b, a, -b, 0, -1, Math.round(len / 0.28));
  rib(a, -b, a, b, 1, 0, 8);
  rib(a, b, -a, b, 0, 1, Math.round(len / 0.28));
  rib(-a, b, -a, -b, -1, 0, 8);
  const g = new THREE.ExtrudeGeometry(s, { depth: h - 0.24, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  const c = Math.cos(turn);
  const t = Math.sin(turn);
  const at = (px, pz) => [x + px * c + pz * t, z - px * t + pz * c];
  P.add(key, g, x, y + 0.12, z, 0, turn, 0);
  for (const yy of [0.08, h - 0.08]) {
    for (const sg of [-1, 1]) {
      let p = at(0, (sg * (w - 0.12)) / 2);
      P.box(key, len, 0.16, 0.12, p[0], y + yy, p[1], 0, turn, 0);
      p = at((sg * (len - 0.12)) / 2, 0);
      P.box(key, 0.12, 0.16, w, p[0], y + yy, p[1], 0, turn, 0);
    }
  }
  for (const i of [-1, 1]) {
    for (const j of [-1, 1]) {
      const p = at((i * (len - 0.16)) / 2, (j * (w - 0.16)) / 2);
      P.box(key, 0.16, h, 0.16, p[0], y + h / 2, p[1], 0, turn, 0);
      for (const yy of [0.06, h - 0.06]) P.box('dark', 0.2, 0.13, 0.2, p[0], y + yy, p[1], 0, turn, 0);
    }
  }
}

function railing(P, x0, z0, x1, z1) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  const n = Math.max(1, Math.round(len / 1.8));
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const z = z0 + ((z1 - z0) * i) / n;
    P.rod('yellow', 0.028, [x, 0, z], [x, 1.1, z], 8);
    P.cyl('dark', 0.06, 0.07, 0.04, x, 0.02, z, 8);
  }
  for (const y of [0.55, 1.08]) P.rod('yellow', 0.022, [x0, y, z0], [x1, y, z1], 8);
}

function buildEnd(P, side, rng) {
  const X = (x) => side * x;
  // ---- blast wall: leaning steel panels on props, facing the landing zone
  const wx = 37.6;
  for (let i = -4; i <= 4; i++) {
    const z = i * 4.2;
    P.box('wall', 0.16, 3.7, 4.12, X(wx + 0.42), 1.85, z, 0, 0, side * -0.2);
    for (const o of [-1.7, 0, 1.7]) P.box('dark', 0.24, 3.6, 0.12, X(wx + 0.62), 1.83, z + o, 0, 0, side * -0.2);
    P.rod('dark', 0.09, [X(wx + 0.95), 3.1, z], [X(wx + 2.5), 0.05, z]);
    P.box('dark', 0.5, 0.06, 0.5, X(wx + 2.5), 0.03, z);
  }
  // ---- power and control containers
  container(P, 'white', X(43.2), -9.4, 0.12);
  container(P, 'blue', X(43.2), -9.4, 2.75);
  container(P, side > 0 ? 'grey' : 'white', X(43.2), 5.2, 0.12);
  container(P, 'grey', X(46.4), 5.2, 0.12, 6.06, 0);
  for (const z of [-9.4, 5.2]) for (const o of [-0.95, 0.95]) P.box('dark', 12.4, 0.12, 0.2, X(43.2), 0.06, z + o);
  // air conditioners and doors on the control container
  for (const o of [-3.6, 0.4, 3.8]) {
    P.box('white', 0.95, 0.8, 0.42, X(43.2) + o, 1.8, 6.66);
    P.cyl('dark', 0.3, 0.3, 0.03, X(43.2) + o, 1.8, 6.88, 20, Math.PI / 2);
  }
  // ---- diesel generators
  for (const z of [15.2, 18.6]) {
    P.box('grey', 5.6, 2.1, 2.1, X(44), 1.25, z);
    P.box('dark', 5.9, 0.2, 2.3, X(44), 0.1, z);
    for (let k = 0; k < 9; k++) P.box('dark', 0.06, 1.3, 1.7, X(44) - 1.9 + k * 0.17, 1.35, z + (z > 16 ? 0.24 : -0.24));
    P.cyl('dark', 0.16, 0.16, 1.6, X(46), 3.0, z, 14);
    P.cyl('dark', 0.2, 0.2, 0.1, X(46), 3.85, z, 14, 0.5);
    P.cyl('dark', 0.62, 0.62, 0.06, X(43), 2.33, z, 24);
  }
  // fuel and fire-water tanks
  for (const z of [-17.2, -20.4]) {
    P.add('white', new THREE.CapsuleGeometry(1.1, 4.2, 8, 28), X(43.8), 1.55, z, 0, 0, Math.PI / 2);
    for (const o of [-1.5, 1.5]) P.box('dark', 0.3, 0.9, 1.9, X(43.8) + o, 0.45, z);
    P.cyl('dark', 0.28, 0.28, 0.16, X(43.8), 2.7, z, 16);
  }
  // cable drum, gas bottles, boxes
  P.cyl('dark', 0.95, 0.95, 0.08, X(39.6), 0.97, 12.4, 28, Math.PI / 2);
  P.cyl('dark', 0.95, 0.95, 0.08, X(39.6), 0.97, 13.4, 28, Math.PI / 2);
  P.cyl('rubber', 0.72, 0.72, 0.95, X(39.6), 0.97, 12.9, 28, Math.PI / 2);
  for (let i = 0; i < 6; i++) P.add('orange', new THREE.CapsuleGeometry(0.115, 1.25, 4, 12), X(41.2) + i * 0.27, 0.8, 21.9);
  P.box('dark', 1.9, 0.08, 0.5, X(41.9), 0.55, 21.9);
  for (let i = 0; i < 5; i++) {
    const s = 0.5 + rng() * 0.7;
    P.box(i % 2 ? 'orange' : 'grey', s * 1.4, s, s, X(48.3), s / 2, -14 + i * 1.9 + rng() * 0.4, 0, rng() * 0.3, 0);
  }
  // ---- satellite domes and mast
  for (const [z, r] of [[-11.9, 0.85], [-7.1, 0.55]]) {
    P.cyl('grey', 0.26, 0.34, 0.6, X(41.4), 5.6, z, 16);
    P.add('white', new THREE.SphereGeometry(r, 28, 18), X(41.4), 5.9 + r * 0.8, z);
  }
  const mx = X(47.6);
  const mz = 10.4;
  const top = 13;
  for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) P.rod('grey', 0.05, [mx + i * 0.45, 0, mz + j * 0.45], [mx + i * 0.2, top, mz + j * 0.2], 8);
  for (let k = 0; k < 12; k++) {
    const y0 = (k * top) / 12;
    const y1 = ((k + 1) * top) / 12;
    const a = 0.45 - (0.25 * y0) / top;
    const b = 0.45 - (0.25 * y1) / top;
    const s = k % 2 ? 1 : -1;
    P.rod('grey', 0.022, [mx - a * s, y0, mz - a], [mx + b * s, y1, mz - b], 6);
    P.rod('grey', 0.022, [mx - a * s, y0, mz + a], [mx + b * s, y1, mz + b], 6);
    P.rod('grey', 0.022, [mx - a, y0, mz - a * s], [mx - b, y1, mz + b * s], 6);
    P.rod('grey', 0.022, [mx + a, y0, mz - a * s], [mx + b, y1, mz + b * s], 6);
  }
  P.box('grey', 1.5, 0.06, 1.5, mx, top, mz);
  P.box('white', 2.1, 0.16, 0.24, mx, top + 0.75, mz, 0, 0.6, 0); // radar scanner
  P.cyl('grey', 0.12, 0.16, 0.6, mx, top + 0.35, mz, 14);
  for (const o of [-0.55, 0.55]) P.rod('white', 0.018, [mx + o, top, mz + 0.6], [mx + o, top + 2.6, mz + 0.6], 6);
  P.box('red', 0.16, 0.2, 0.16, mx, top + 1.1, mz + 0.65);
  // floodlights and cameras looking at the landing zone
  for (const z of [-19.6, 19.6, 0]) {
    const h = z ? 7.4 : 5.2;
    P.rod('grey', 0.09, [X(39.4), 0, z], [X(39.4), h, z], 12);
    P.box('grey', 0.12, 0.12, 2.6, X(39.4), h, z);
    for (const o of [-1, 0, 1]) {
      P.box('dark', 0.26, 0.5, 0.62, X(39.2), h + 0.36, z + o * 0.9, 0, 0, side * 0.5);
      P.box('lamp', 0.03, 0.42, 0.54, X(39.05), h + 0.29, z + o * 0.9, 0, 0, side * 0.5);
    }
    P.box('white', 0.42, 0.18, 0.18, X(39.2), h - 0.5, z + 0.5);
  }
  // ---- water cannon at the corners of the landing zone
  for (const z of [-23.4, 23.4]) {
    P.cyl('red', 0.16, 0.2, 1.3, X(35.6), 0.65, z, 16);
    P.cyl('red', 0.3, 0.3, 0.08, X(35.6), 0.04, z, 16);
    P.rod('red', 0.1, [X(35.6), 1.35, z], [X(34.4), 2.0, z * 0.985], 14);
    P.add('dark', new THREE.TorusGeometry(0.2, 0.025, 8, 20), X(35.95), 1.2, z, 0, Math.PI / 2, 0);
  }
  // ---- steerable thrusters on the corners
  for (const z of [-1, 1]) {
    const tz = z * 23.2;
    P.box('grey', 3.4, 2.3, 2.7, X(47.6), 1.2, tz);
    P.box('dark', 3.0, 0.5, 2.3, X(47.6), 2.5, tz);
    P.cyl('dark', 0.2, 0.2, 1.3, X(48.7), 3.3, tz, 14);
    P.box('grey', 2.6, 0.5, 1.9, X(50.1), 0.9, tz);
    P.cyl('dark', 0.62, 0.62, 0.9, X(50.9), 1.35, tz, 24);
    P.cyl('grey', 0.42, 0.42, 9.6, X(50.9), -3.6, tz, 24);
    P.cyl('dark', 0.5, 0.5, 0.12, X(50.9), -0.9, tz, 24);
    for (const o of [-0.7, 0.7]) P.rod('grey', 0.09, [X(50), -1.2, tz + o], [X(50.9), 0.7, tz + o * 0.6]);
    P.box('grey', 0.9, 0.3, 1.6, X(50.35), -1.2, tz);
    P.add('dark', new THREE.TorusGeometry(1.25, 0.28, 12, 32), X(51.1), -8.4, tz, 0, Math.PI / 2, 0);
  }
  // rails, mooring posts, winch
  railing(P, X(49.6), -20.6, X(49.6), 20.6);
  for (const z of [-1, 1]) railing(P, X(36.4), z * 25.5, X(45.4), z * 25.5);
  for (const z of [-12, 0, 12]) {
    for (const o of [-0.45, 0.45]) {
      P.cyl('dark', 0.19, 0.19, 0.75, X(48.9), 0.38, z + o, 18);
      P.cyl('dark', 0.25, 0.25, 0.07, X(48.9), 0.77, z + o, 18);
    }
    P.box('dark', 0.7, 0.06, 1.6, X(48.9), 0.03, z);
  }
  P.cyl('dark', 0.5, 0.5, 1.6, X(47.2), 0.8, -3.6, 24, Math.PI / 2);
  P.cyl('rubber', 0.42, 0.42, 1.3, X(47.2), 0.8, -3.6, 24, Math.PI / 2);
  P.box('grey', 1.3, 0.9, 0.5, X(47.2), 0.45, -2.6);
}

function buildFittings(P) {
  for (const z of [-1, 1]) {
    // low lip with gaps where water drains, round rub rail, tyres on chains
    for (let x = -L + 1; x < L - 1; x += 7) P.box('dark', 6.2, 0.22, 0.05, x + 3.1, 0.11, z * (B - 0.06));
    P.add('rubber', new THREE.CylinderGeometry(0.24, 0.24, 2 * L - 2, 18), 0, -0.42, z * (B + 0.12), 0, 0, Math.PI / 2);
    for (let x = -42; x <= 42; x += 7) {
      if (Math.abs(x) < 15) continue; // keep the name clear
      P.add('rubber', new THREE.TorusGeometry(0.62, 0.26, 12, 26), x, -1.75, z * (B + 0.28));
      for (const o of [-0.35, 0.35]) P.rod('dark', 0.03, [x + o, -0.05, z * (B + 0.06)], [x + o * 0.7, -1.3, z * (B + 0.3)], 6);
    }
    // boarding ladders
    for (const lx of [-31.5, 31.5]) {
      for (const o of [-0.24, 0.24]) P.rod('yellow', 0.03, [lx + o, 0.9, z * (B + 0.34)], [lx + o, -5.4, z * (B + 0.34)], 8);
      for (let y = -5.2; y < 0.8; y += 0.3) P.rod('yellow', 0.018, [lx - 0.24, y, z * (B + 0.34)], [lx + 0.24, y, z * (B + 0.34)], 6);
    }
    for (const x of [-28, -14, 14, 28]) {
      for (const o of [-0.4, 0.4]) {
        P.cyl('dark', 0.17, 0.17, 0.6, x + o, 0.3, z * (B - 0.9), 16);
        P.cyl('dark', 0.23, 0.23, 0.06, x + o, 0.62, z * (B - 0.9), 16);
      }
      P.box('dark', 1.5, 0.05, 0.6, x, 0.025, z * (B - 0.9));
    }
  }
  // tie-down rings let into the deck, and tank hatches
  for (let x = -33; x <= 33; x += 6) {
    for (let z = -21; z <= 21; z += 6) {
      if (Math.hypot(x, z) < 7.5) continue;
      P.cyl('dark', 0.17, 0.17, 0.012, x, 0.007, z, 16);
      P.add('grey', new THREE.TorusGeometry(0.095, 0.018, 6, 16), x, 0.02, z, Math.PI / 2);
    }
  }
  for (const [x, z] of [[-30, -10], [-30, 13], [30, -13], [30, 10], [-18, 22.6], [18, -22.6]]) {
    P.cyl('dark', 0.46, 0.46, 0.09, x, 0.045, z, 26);
    for (let k = 0; k < 10; k++) P.cyl('grey', 0.025, 0.025, 0.05, x + 0.39 * Math.cos((k * TAU) / 10), 0.11, z + 0.39 * Math.sin((k * TAU) / 10), 6);
  }
}

export function buildBargeModel(rng, u) {
  const group = new THREE.Group();
  group.name = 'LandingBarge';
  group.rotation.order = 'YZX';
  const worn = wornMap(rng);
  const std = (color, roughness, metalness = 0.1, map = worn) => new THREE.MeshStandardMaterial({ color, roughness, metalness, map });
  const M = {
    white: std(0xc9ccca, 0.5), grey: std(0x73797d, 0.55), blue: std(0x24466b, 0.5), dark: std(0x2b2e31, 0.6, 0.4),
    yellow: std(0xc99a16, 0.5), orange: std(0xb5481a, 0.55), red: std(0x9c1d14, 0.45), rubber: std(0x16171a, 0.9, 0, null),
    wall: std(0x5c5f60, 0.6, 0.5),
    lamp: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d8, emissiveIntensity: 2.4, roughness: 0.3 }),
  };
  const P = parts();
  buildEnd(P, 1, rng);
  buildEnd(P, -1, rng);
  buildFittings(P);
  for (const [k, list] of Object.entries(P.bag)) {
    const m = new THREE.Mesh(mergeGeometries(list, false), M[k]);
    m.name = `Barge_${k}`;
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  }

  // ---- hull
  const deck = deckMaps(rng);
  const deckMat = new THREE.MeshStandardMaterial({ map: deck.map, roughnessMap: deck.rough, roughness: 1, metalness: 0.15, envMapIntensity: 0.9 });
  deckShader(deckMat, u);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(2 * L, 2 * B, 1, 1).rotateX(-Math.PI / 2), deckMat);
  top.name = 'Barge_deck';
  top.receiveShadow = true;
  group.add(top);

  const strip = (corners) => { // quads from the top edge down: [x, y, z] pairs, v follows depth
    const g = new THREE.BufferGeometry();
    const pos = [];
    const uv = [];
    for (let k = 0; k < corners.length - 1; k++) {
      const [p, q] = [corners[k], corners[k + 1]];
      const quad = [[p[0], 0], [q[0], 0], [q[1], 1], [p[0], 0], [q[1], 1], [p[1], 1]];
      for (const [v, s] of quad) { pos.push(...v); uv.push(s, 1 - v[1] / KEEL); }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  };
  const RAKE = 7;
  const HEAD = -1.6;
  const longSide = sideMaps(rng, 2 * L, true);
  const endSide = sideMaps(rng, 2 * B, false);
  const hullMat = (m) => {
    const mat = new THREE.MeshStandardMaterial({ map: m.map, bumpMap: m.bump, bumpScale: 3, roughness: 0.52, metalness: 0.25, envMapIntensity: 0.9 });
    wetHull(mat, u);
    return mat;
  };
  const hull = (geo, mat, name) => {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  };
  const sideMat = hullMat(longSide);
  const endMat = hullMat(endSide);
  for (const s of [-1, 1]) {
    // long side, cut to the raked outline
    const sh = new THREE.Shape();
    sh.moveTo(-L, 0);
    sh.lineTo(-L, HEAD);
    sh.lineTo(-L + RAKE, KEEL);
    sh.lineTo(L - RAKE, KEEL);
    sh.lineTo(L, HEAD);
    sh.lineTo(L, 0);
    const g = new THREE.ShapeGeometry(sh);
    const p = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (2 * L) + 0.5, 1 - p.getY(i) / KEEL);
    if (s < 0) g.rotateY(Math.PI);
    g.translate(0, 0, s * B);
    hull(g, sideMat, `Barge_side${s}`);
    const e = strip([[[s * L, 0, s * B], [s * L, 0, -s * B]], [[s * L, HEAD, s * B], [s * L, HEAD, -s * B]], [[s * (L - RAKE), KEEL, s * B], [s * (L - RAKE), KEEL, -s * B]]]);
    hull(e, endMat, `Barge_end${s}`);
  }
  return { group };
}

/* ------------------------------------------------------------- ship's legs */

/** Six short legs that swing out of the ship's skirt before touchdown. Add the
 *  group to the ship; its engine plane is y = 0. set(0) folded, set(1) down. */
export function buildLegs() {
  const steel = new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.38, metalness: 0.9 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x34373b, roughness: 0.5, metalness: 0.8 });
  const group = new THREE.Group();
  group.name = 'ShipLegs';
  const arms = [];
  const mesh = (g, m, parent, x, y, z) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    parent.add(o);
    return o;
  };
  const SPLAY = 0.2;
  const len = (LEG - 0.12) / Math.cos(SPLAY);
  for (let i = 0; i < 6; i++) {
    const a = new THREE.Group();
    a.rotation.y = (i * TAU) / 6 + TAU / 12;
    const hinge = new THREE.Group();
    hinge.position.set(4.22, 0.05, 0);
    a.add(hinge);
    mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.1, 14).rotateX(Math.PI / 2), dark, hinge, 0, 0, 0);
    for (const s of [-1, 1]) { // twin beams with lightening holes read as a box truss
      mesh(new THREE.BoxGeometry(0.2, len, 0.07), steel, hinge, 0, -len / 2, s * 0.36).rotation.x = s * 0.08;
    }
    for (const f of [0.3, 0.62]) mesh(new THREE.BoxGeometry(0.12, 0.1, 0.72), steel, hinge, 0, -len * f, 0);
    mesh(new THREE.CylinderGeometry(0.075, 0.075, len * 0.82, 12), dark, hinge, 0, -len * 0.46, 0);
    const foot = new THREE.Group();
    foot.position.set(0, -len, 0);
    hinge.add(foot);
    mesh(new THREE.SphereGeometry(0.15, 16, 10), dark, foot, 0, 0.02, 0);
    mesh(new THREE.CylinderGeometry(0.36, 0.46, 0.13, 26), steel, foot, 0, -0.06, 0);
    group.add(a);
    arms.push({ hinge, foot });
  }
  const set = (u) => {
    group.visible = u > 0.001;
    for (const { hinge, foot } of arms) {
      const ang = -(1 - u) * Math.PI * 0.97 + u * SPLAY; // folded straight up inside the skirt
      hinge.rotation.z = ang;
      foot.rotation.z = -ang * u;
    }
  };
  set(0);
  return { group, set };
}
