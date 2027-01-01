/* Cold vapour before the launch. Liquid oxygen and methane chill the hull and
 * the tank farm; the air around them turns to fog that is heavier than air, so
 * it pours down, spreads and rolls outward along the ground.
 *
 * `mistAt` is a pure function of show time; MIST_GLSL is the same mist as a
 * density field, marched together with flame and smoke (shaders.js), which
 * gives it their depth, light and sorting. How far and how high it reaches is
 * judged from photos of loaded stacks, not measured.
 *
 * Once the engines light, their exhaust drags the air beside it along. Air has
 * to come in from above and from the sides, so the vapour on the rocket is
 * sucked down and in. A NASA flow model of a Shuttle liftoff gives 17 to 35 m/s
 * near the base (TFAWS06-1011).
 */
import { T_IGNITION } from './launchState.js';

/** The deluge's main jets: where they leave the deflector (s along the trench, y),
 *  outward and upward speeds towards the flats and towards the tanks, and the
 *  height of the deck. Drops (water.js) and spray (below) share them. */
export const JET = { s: 13, y: -7.5, vs: [21, 10.5], vy: [31.5, 26.5], deck: 16.9 };
const J = JET;

const clamp01 = (x) => Math.min(Math.max(x, 0), 1);
const ss = (a, b, x) => { const u = clamp01((x - a) / (b - a)); return u * u * (3 - 2 * u); };

export const MIST_FROM = -22; // loading starts once the ship stands on the booster
export const MIST_END = 9;
const LAP = 13; // seconds one layer of billows lives
const ROLL = 2.4; // m/s outward

/** { ground, radius, height, hull, farm } strengths 0..1 and metres, and the two
 *  overlapping billow layers: [metres travelled, weight, noise offset x2]. */
export function mistAt(t, from = MIST_FROM) {
  const load = ss(from, from + 8, t);
  const layers = [0, 0.5].map((o) => {
    const x = t / LAP + o;
    const k = Math.floor(x);
    const f = x - k;
    const s = Math.sin((k + o) * 12.9898 + 4.1) * 43758.5453;
    return [(f - 0.5) * LAP * ROLL, 1 - Math.abs(2 * f - 1), s - Math.floor(s), (s * 7.31) - Math.floor(s * 7.31)];
  });
  return {
    ground: load * (1 - ss(0, 5, t)),
    radius: 24 + 104 * (1 - Math.exp(-Math.max(t - from, 0) / 7)),
    height: (5 + 8 * load) * (1 - 0.45 * ss(0, 2.5, t - T_IGNITION)),
    hull: load * (1 - ss(-0.4, 0.9, t)), // vents shut, and the last of it is sucked away
    ...pullAt(t),
    farm: load * (1 - ss(2, MIST_END, t)),
    layers,
  };
}

/** The engines' pull on the vapour along the rocket. top: height above the
 *  booster's base that it has been dragged down to; run: extra metres it has
 *  fallen; draw: 0..1, how far it is drawn in against the hull. */
export function pullAt(t) {
  const a = Math.max(t - T_IGNITION, 0);
  return { top: Math.max(118 - 11.5 * Math.pow(a, 2.05), 0), run: 6 * a * a, draw: ss(0, 1.8, a) };
}

/** The boxes mist and spray can reach, [low corner, high corner] each: blanket,
 *  hull and deluge. Same as M[] in the march (shaders.js). */
export function mistBoxes({ uMist, uMistB, uSpray }) {
  const g = uMist.value;
  const h = uMistB.value;
  const s = uSpray.value;
  const out = [];
  if (g.x + g.w > 0.001) {
    const e = g.y * 1.75;
    out.push([[Math.min(-e, -208), -2, Math.min(-e, -150)], [e, g.z * 2.6 + 1, e]]); // FARM - FARMH - 36
  }
  if (h.x > 0.001) out.push([[h.y - 30, h.z - 18, h.w - 27], [h.y + 27, h.z + 105, h.w + 24]]);
  if (s.x * s.y > 0.001) {
    const e = 30 + 100 * s.w;
    out.push([[-e, -9, -e], [e, 24 + 26 * s.z, e]]);
  }
  return out;
}

export const MIST_GLSL = /* glsl */ `
/* --------------------------------------------------------------- cold mist */
uniform vec4 uMist;     // ground strength, radius, height, tank farm strength
uniform vec4 uMistB;    // hull strength, booster base xyz
uniform vec4 uMistL[2]; // billow layers: metres travelled, weight, noise offset
uniform vec4 uPull;     // the engines' pull: top of the vapour, extra metres fallen, drawn in
uniform vec4 uSpray;    // deluge: pressure, thickness, height and reach scales
const vec2 LEE = vec2(0.853, -0.522);           // downwind, as the launch cloud drifts
const vec2 FARM = vec2(-98.0, -90.0), FARMH = vec2(74.0, 24.0); // the main tanks

// height of the blanket at a place, how thick it is there and where it flows
float mistTop(vec2 q, out float dens, out vec2 flow) {
  vec2 c = q - LEE * uMist.y * 0.20;
  float r = length(c);
  vec2 u = c / max(r, 0.5);
  float rag = texture(uNoise, vec3(u * 0.27 + 0.2, 0.61)).b * 0.6 + texture(uNoise, vec3(u * 0.85, 0.13)).b * 0.4;
  float rr = r / (uMist.y * (1.0 + 1.5 * (rag - 0.5)));
  float pad = sqrt(sat(1.0 - rr)) * (1.0 - 0.45 * sat(rr)) * uMist.z * step(0.001, uMist.x);
  // thin round the mount, and beaten down by the water once it runs
  float gust = texture(uNoise, vec3(q / 88.0, 0.47 + uTime * 0.006)).b;
  pad *= mix(0.24, 1.0, smoothstep(0.0, 1.0, (length(q) * (0.45 + 1.1 * gust) - 20.0) / mix(62.0, 34.0, uSpray.x))) * (1.0 - 0.28 * uSpray.x);
  float away = length(max(abs(q - FARM) - FARMH, 0.0));
  // tongues of fog instead of the straight edge of the tank rows
  float tongue = texture(uNoise, vec3(q / 120.0, 0.83 + uTime * 0.003)).b * 0.6 + texture(uNoise, vec3(q / 47.0, 0.29)).b * 0.4;
  float farm = smoothstep(0.0, 0.8, 1.0 - away / 34.0 - 2.6 * max(0.56 - tongue, 0.0)) * 8.0 * uMist.w;
  // banks and hollows
  float bank = texture(uNoise, vec3((q - u * uTime * 1.1) / 150.0, 0.37 + uTime * 0.004)).b;
  float k = smoothstep(-3.0, 3.0, pad - farm);
  dens = mix(uMist.w * 0.62, uMist.x * (1.0 - 0.15 * uSpray.x), k);
  flow = normalize(mix(LEE, u, k) + 1e-4);
  return max(pad, farm) * (0.50 + 1.05 * smoothstep(0.32, 0.66, bank));
}

float mistGround(vec3 p, bool fine, out float top) {
  float dens; vec2 flow;
  top = mistTop(p.xz, dens, flow);
  if (top < 0.3 || p.y > top * 1.6 + 1.0) return 0.0;
  float h = sat(p.y / top), n = 0.0;
  for (int i = 0; i < 2; i++) {
    vec3 q = p;
    // the top runs ahead of the foot, so the billows roll over
    float go = uMistL[i].x * (0.45 + 0.9 * h);
    q.xz -= flow * go;
    q.y += go * 0.30;
    q += 1.6 * sin(q.zxy * 0.16 + vec3(0.4, 2.1, 4.4) + uTime * 0.21);
    n += uMistL[i].y * (billow(q * vec3(3.0, 3.8, 3.0) * uTuneC.x + uMistL[i].z * 230.0 + vec3(0.0, uMistL[i].w * 97.0, 0.0), fine, 0.0) - 0.515);
  }
  n /= length(vec2(uMistL[0].y, uMistL[1].y));
  float d = (1.0 - p.y / top) * 0.75 + n * 3.0 * uTuneC.y;
  d = smoothstep(0.0, 0.32, d) * dens;
  // the engines' blast sweeps it away
  if (uCloudB.x > 0.0) d *= mix(1.0, smoothstep(0.7, 1.2, length(p.xz) / uCloud.x), sat(uCloudB.x * 1.5));
  return d;
}

// one vent: vapour leaves the hull at height y0, sinks and spreads towards dir
float ventFog(vec3 q, float y0, vec2 dir, float len) {
  float s = y0 - q.y;
  if (s < -3.0 || s > len * 2.6) return 0.0;
  float fall = max(s, 0.0);
  vec2 off = dir * mix(3.6 + 0.10 * fall + 0.0016 * fall * fall, 3.9, uPull.z);
  float d = length(q.xz - off) / (2.0 + 0.17 * fall * (1.0 - 0.75 * uPull.z));
  return (1.0 - smoothstep(0.25, 1.35, d)) * smoothstep(-3.0, 3.0, s) * exp(-fall / len);
}

float mistHull(vec3 p) {
  vec3 q = p - uMistB.yzw;
  float r = length(q.xz);
  if (r > 34.0 || q.y > min(112.0, uPull.x + 9.0)) return 0.0;
  // falling folds, finer close to the hull
  vec3 w = vec3(q.x, q.y + uTime * 4.5 * uTuneB.z + uPull.y, q.z);
  w += 1.8 * sin(w.zxy * 0.21 + vec3(0.4, 2.1, 4.4) + uTime * 0.35);
  float n = texture(uNoise, w / 62.0).r * 0.62 + texture(uNoise, w / 27.0 + 0.4).g * 0.26 + texture(uNoise, w / 11.0 + 0.7).g * 0.12;
  float fold = smoothstep(0.40, 0.62, n);
  float tanks = smoothstep(2.0, 9.0, q.y) * (1.0 - smoothstep(60.0, 67.0, q.y)) + smoothstep(73.0, 78.0, q.y) * (1.0 - smoothstep(97.0, 104.0, q.y));
  float skin = exp(-max(r - 4.55, 0.0) / (0.35 + 0.9 * n)) * tanks * fold * 0.42;
  float v = ventFog(q, 70.0, vec2(-0.955, 0.297), 46.0) * 1.7  // at the quick-disconnect arm
          + ventFog(q, 101.0, LEE, 13.0) * 0.8
          + ventFog(q, 38.0, vec2(-0.35, -0.937), 24.0) * 1.1;
  v *= uTuneB.y;
  float under = 1.0 - smoothstep(uPull.x - 16.0, uPull.x + 3.0, q.y + (n - 0.5) * 34.0);
  return uMistB.x * under * (skin + v * smoothstep(0.02, 0.45, v + fold * 1.1 - 0.62));
}

/* The deluge. Water leaves the foot of the steel deflector at high pressure, runs
 * out through both trench ends and stands up in two tall fans; below them a sheet
 * of white water rushes up the ramps and spills over the lips. A few seconds later
 * the deck fills: a crown of spray round the rocket and curtains over the edges.
 * Sizes from the April 2026 Pad 2 test, scaled from the 72 m booster: right fan
 * over 100 m out and 43 m high, left one 60 m and 31 m. water.js draws single
 * drops on the same arcs: JET in water.js holds the same numbers. */
const vec4 JET = vec4(${J.vs[1].toFixed(2)}, ${J.vs[0].toFixed(2)}, ${J.vy[1].toFixed(2)}, ${J.vy[0].toFixed(2)}); // outward and upward m/s, short then long side
// where a place is in the fans, before any raggedness. S: distance out along
// them, side (0 or 1), depth below the arc, distance across in half widths.
// ring: depth below the crown's arc. Returns metres to the nearest water, roughly.
float sprayAt(vec3 p, out vec4 S, out float ring) {
  vec2 u = vec2(cos(uWallDir), sin(uWallDir));
  float along = dot(p.xz, u), s = abs(along), r = length(p.xz), side = step(0.0, along);
  float v = sqrt(uSpray.x), up = sqrt(uSpray.z), wide = 7.0 + 0.36 * max(s - 24.0, 0.0);
  float a = max(s - ${J.s.toFixed(1)}, 0.0) / max(mix(JET.x, JET.y, side) * v * uSpray.w, 0.5);
  S = vec4(s, side, ${J.y.toFixed(1)} + mix(JET.z, JET.w, side) * v * up * a - 4.905 * a * a - p.y, abs(dot(p.xz, vec2(-u.y, u.x))) / wide);
  float b = max(r - 5.6, 0.0) / 6.0, top = smoothstep(0.62, 1.0, uSpray.x);
  ring = r > 4.6 && p.y > 14.0 ? ${J.deck.toFixed(1)} + 21.0 * top * up * b - 4.905 * b * b - p.y : -1e3;
  float sheet = max(p.y - 8.0, max(s - 80.0, (S.w - 1.4) * wide)), deck = max(r - 19.0, p.y - ${J.deck.toFixed(1)});
  return min(min(max((S.w - 1.4) * wide, -S.z - 0.35 * (5.0 + 0.36 * s)), -ring - 5.3), min(sheet, deck));
}
float sprayDensity(vec3 p, bool fine) {
  if (uSpray.x < 0.01 || p.y > 24.0 + 26.0 * uSpray.z) return 0.0;
  vec4 S; float ring, s, n = 0.5, rope = 0.5, rain = 0.5, foam = 0.5;
  if (sprayAt(p, S, ring) > 0.0) return 0.0;
  s = S.x;
  vec2 u = vec2(cos(uWallDir), sin(uWallDir));
  float along = dot(p.xz, u), across = dot(p.xz, vec2(-u.y, u.x)), v = sqrt(uSpray.x);
  if (fine) {
    float q = across + 60.0 * S.y, run = s - uTime * 24.0;
    vec3 c = vec3(run, p.y - uTime * 6.0, q);
    n = texture(uNoise, c / vec3(96.0, 66.0, 40.0)).b * 0.55 + texture(uNoise, c / vec3(43.0, 31.0, 17.0) + 0.4).b * 0.45;
    S.z += (n - 0.5) * (5.0 + 0.40 * s);
    // ropes of water along the stream; what falls out of it drifts on, so it leans
    rope = texture(uNoise, vec3(run / 80.0, S.z / 19.0, q / 12.0)).b * 0.65 + texture(uNoise, vec3(run / 33.0, S.z / 7.0, q / 5.0) + 0.7).b * 0.35;
    float lean = s - 1.9 * sqrt(max(S.z, 0.0)) + 5.0 * n;
    rain = texture(uNoise, vec3(lean / 31.0, (p.y + uTime * 14.0) / 44.0, q / 27.0)).b * 0.6 + texture(uNoise, vec3(lean / 11.0, (p.y + uTime * 17.0) / 23.0, q / 11.0) + 0.3).b * 0.4;
    foam = texture(uNoise, vec3((s - uTime * 19.0) / 26.0, p.y / 9.0 - uTime * 0.5, across / 11.0)).b * 0.6 + texture(uNoise, vec3((s - uTime * 21.0) / 9.0, p.y / 4.0, across / 4.5)).g * 0.4;
  }
  float skin = smoothstep(0.0, 1.0 + 0.05 * s, S.z), deep = smoothstep(0.8, 6.0 + 0.10 * s, S.z);
  float fan = skin * mix(smoothstep(0.30, 0.58, rope) * 1.7, smoothstep(0.43, 0.63, rain) * 0.82 * exp(-max(S.z - 12.0, 0.0) / 30.0), deep)
            * (1.0 - smoothstep(0.40, 1.0, S.w + (n - 0.5) * 1.2)) * smoothstep(12.0, 16.0, s) / (1.0 + max(s - 30.0, 0.0) / 55.0);
  // white water up the ramps and over the lips
  float past = max(s - TRENCH_L, 0.0), b = past / 13.0;
  float bed = trenchFloor(clamp(along, -TRENCH_L, TRENCH_L)), base = max(bed + 8.0 * v * b - 4.905 * b * b, bed - 0.3);
  float deepest = (1.5 + 0.045 * s) * smoothstep(1.0, 9.0, s) * v, front = smoothstep(0.0, 9.0, 78.0 * uSpray.x - s + 14.0 * (foam - 0.5));
  float over = (p.y - base) / max(deepest, 0.1) + (foam - 0.5) * 2.2;
  float side = TRENCH_W + 0.32 * past;
  float sheet = (1.0 - smoothstep(0.55, 1.25, over)) * step(base - 1.2, p.y) * (1.0 - smoothstep(side - 1.0 - 0.25 * past, side + 0.2, abs(across) + (foam - 0.5) * past * 0.4)) * front * exp(-past / 24.0);
  // the deck: crown round the rocket, curtains over the four edges
  float top = smoothstep(0.62, 1.0, uSpray.x), crown = 0.0, fall = 0.0;
  if (top > 0.0) {
    // separate jets, tall and short, not one dome
    vec2 n2 = p.xz / max(length(p.xz), 0.1);
    float jet = fine ? texture(uNoise, vec3(n2 * 0.42 + 0.3, uTime * 0.030)).b * 0.5 + texture(uNoise, vec3(n2 * 1.30 + 0.1, 0.4 + uTime * 0.045)).b * 0.5 : 0.5;
    jet = smoothstep(0.38, 0.62, jet);
    ring += (n - 0.5) * 11.0 - 13.0 * (1.0 - jet);
    crown = smoothstep(0.0, 2.0, ring) * (0.15 + 0.85 * exp(-max(ring, 0.0) / 8.0)) * smoothstep(4.6, 6.4, length(p.xz)) * smoothstep(0.34, 0.60, rope) * (0.25 + 0.75 * jet);
    float d = max(abs(along) - 10.8, abs(across) - 13.3), h = ${J.deck.toFixed(1)} - p.y;
    if (h > 0.0 && p.y > 0.0) {
      float out1 = 0.4 + 0.75 * sqrt(h), thick = 0.35 + 0.10 * h;
      vec2 e = vec2(abs(along) - 10.8 > abs(across) - 13.3 ? across : along + 40.0, p.y);
      float tear = fine ? texture(uNoise, vec3(e.x / 9.0, (e.y + uTime * 11.0) / 60.0, 0.37)).b * 0.6 + texture(uNoise, vec3(e.x / 3.4, (e.y + uTime * 12.0) / 24.0, 0.71)).b * 0.4 : 0.5;
      fall = exp(-pow((d - out1) / thick, 2.0)) * smoothstep(0.40 + 0.010 * h, 0.62, tear) * (1.0 - 0.03 * h);
    }
  }
  return uSpray.y * (1.45 * fan + 2.6 * sheet + top * (0.62 * crown + 1.3 * fall));
}

float mistDensity(vec3 p, bool fine) {
  float top, d = sprayDensity(p, fine);
  if (p.y < max(32.0, uMist.z * 2.6 + 1.0) && uMist.x + uMist.w > 0.001) d += mistGround(p, fine, top);
  if (uMistB.x > 0.001) d += mistHull(p);
  return d;
}
`;
