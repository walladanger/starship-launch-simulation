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
    out.push([[-e, 0, -e], [e, 24 + 26 * s.z, e]]);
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
  float away = length(max(abs(q - FARM) - FARMH, 0.0));
  // tongues of fog instead of the straight edge of the tank rows
  float tongue = texture(uNoise, vec3(q / 120.0, 0.83 + uTime * 0.003)).b * 0.6 + texture(uNoise, vec3(q / 47.0, 0.29)).b * 0.4;
  float farm = smoothstep(0.0, 0.8, 1.0 - away / 34.0 - 2.6 * max(0.56 - tongue, 0.0)) * 8.0 * uMist.w;
  // banks and hollows
  float bank = texture(uNoise, vec3((q - u * uTime * 1.1) / 150.0, 0.37 + uTime * 0.004)).b;
  float k = smoothstep(-3.0, 3.0, pad - farm);
  dens = mix(uMist.w * 0.62, uMist.x, k);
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

/* Water thrown off the top deck: one big fan to each side and a ring of spray
 * round the rocket. Sizes scaled from the 72 m booster in the April 2026 Pad 2
 * test: right fan over 100 m out and 43 m high, left one 60 m and 31 m, spray in
 * the middle 45 m. Each is the arc of a thrown stream with a curtain falling
 * from it. */
// where a place is in the fans, before any raggedness. S: distance out along
// them, side (0 or 1), depth below the arc, distance across in half widths.
// ring: depth below the ring's arc. Returns metres to the nearest water, roughly.
float sprayAt(vec3 p, out vec4 S, out float ring) {
  vec2 u = vec2(cos(uWallDir), sin(uWallDir));
  float along = dot(p.xz, u), s = abs(along), r = length(p.xz), side = step(0.0, along);
  float v = sqrt(uSpray.x), up = sqrt(uSpray.z), wide = 7.0 + 0.36 * s;
  float a = max(s - 8.0, 0.0) / max(mix(15.5, 21.0, side) * v * uSpray.w, 0.5);
  S = vec4(s, side, 21.5 + mix(13.7, 20.6, side) * v * up * a - 4.905 * a * a - p.y, abs(dot(p.xz, vec2(-u.y, u.x))) / wide);
  float b = max(r - 7.0, 0.0) / 5.6;
  ring = r > 5.0 && p.y > 9.0 ? 21.5 + 21.0 * v * up * b - 4.905 * b * b - p.y : -1e3;
  return min(max((S.w - 1.4) * wide, -S.z - 0.35 * (6.0 + 0.42 * s)), -ring - 5.3);
}
float sprayDensity(vec3 p, bool fine) {
  if (uSpray.x < 0.01 || p.y > 24.0 + 26.0 * uSpray.z) return 0.0;
  vec4 S; float ring, s, n = 0.5, rope = 0.5, rain = 0.5;
  if (sprayAt(p, S, ring) > 0.0) return 0.0;
  s = S.x;
  if (fine) {
    float q = dot(p.xz, vec2(-sin(uWallDir), cos(uWallDir))) + 60.0 * S.y, run = s - uTime * 23.0;
    vec3 c = vec3(run, p.y + uTime * 5.0, q);
    n = texture(uNoise, c / vec3(120.0, 62.0, 44.0)).b * 0.6 + texture(uNoise, c / vec3(52.0, 30.0, 17.0) + 0.4).b * 0.4;
    S.z += (n - 0.5) * (6.0 + 0.42 * s);
    // ropes of water along the stream, rain falling out of it
    rope = texture(uNoise, vec3(run / 95.0, S.z / 15.0, q / 13.0)).b + (texture(uNoise, vec3(run / 40.0, S.z / 5.0, q / 5.0) + 0.7).b - 0.5) * 0.5;
    rain = texture(uNoise, vec3((s - uTime * 4.0) / 17.0, (p.y + uTime * 15.0) / 85.0, q / 15.0)).b;
  }
  float fan = smoothstep(0.0, 1.0 + 0.05 * s, S.z) * mix(smoothstep(0.30, 0.62, rope) * 1.5, smoothstep(0.42, 0.70, rain) * 0.34, smoothstep(1.0, 11.0, S.z))
            * (1.0 - smoothstep(0.35, 1.0, S.w + (n - 0.5) * 1.3)) * smoothstep(6.0, 11.0, s) / (1.0 + s / 60.0);
  ring += (n - 0.5) * 15.0;
  ring = smoothstep(0.0, 3.0, ring) * (0.15 + 0.85 * exp(-max(ring, 0.0) / 6.0)) * smoothstep(5.0, 8.0, length(p.xz));
  return uSpray.y * (1.25 * fan + 0.42 * ring * smoothstep(0.30, 0.60, n) * smoothstep(0.34, 0.60, rope));
}

float mistDensity(vec3 p, bool fine) {
  float top, d = sprayDensity(p, fine);
  if (p.y < max(32.0, uMist.z * 2.6 + 1.0) && uMist.x + uMist.w > 0.001) d += mistGround(p, fine, top);
  if (uMistB.x > 0.001) d += mistHull(p);
  return d;
}
`;
