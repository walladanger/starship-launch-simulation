/* Cold vapour before the launch. Liquid oxygen and methane chill the hull and
 * the tank farm; the air around them turns to fog that is heavier than air, so
 * it pours down, spreads and rolls outward along the ground.
 *
 * `mistAt` is a pure function of show time; MIST_GLSL is the same mist as a
 * density field, marched together with flame and smoke (shaders.js), which
 * gives it their depth, light and sorting. How far and how high it reaches is
 * judged from photos of loaded stacks, not measured.
 */
const clamp01 = (x) => Math.min(Math.max(x, 0), 1);
const ss = (a, b, x) => { const u = clamp01((x - a) / (b - a)); return u * u * (3 - 2 * u); };

export const MIST_FROM = -22; // loading starts once the ship stands on the booster
export const MIST_END = 9;
const LAP = 13; // seconds one layer of billows lives
const ROLL = 2.4; // m/s outward

/** { ground, radius, height, hull, farm } strengths 0..1 and metres, and the two
 *  overlapping billow layers: [metres travelled, weight, noise offset x2]. */
export function mistAt(t) {
  const load = ss(MIST_FROM, -14, t);
  const layers = [0, 0.5].map((o) => {
    const x = t / LAP + o;
    const k = Math.floor(x);
    const f = x - k;
    const s = Math.sin((k + o) * 12.9898 + 4.1) * 43758.5453;
    return [(f - 0.5) * LAP * ROLL, 1 - Math.abs(2 * f - 1), s - Math.floor(s), (s * 7.31) - Math.floor(s * 7.31)];
  });
  return {
    ground: load * (1 - ss(0, 5, t)),
    radius: 24 + 104 * (1 - Math.exp(-Math.max(t - MIST_FROM, 0) / 7)),
    height: 6 + 18 * load,
    hull: load * (1 - ss(-2, 1.5, t)), // vents shut and the engines blow it away
    farm: load * (1 - ss(2, MIST_END, t)),
    layers,
  };
}

export const MIST_GLSL = /* glsl */ `
/* --------------------------------------------------------------- cold mist */
uniform vec4 uMist;     // ground strength, radius, height, tank farm strength
uniform vec4 uMistB;    // hull strength, booster base xyz
uniform vec4 uMistL[2]; // billow layers: metres travelled, weight, noise offset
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
    n += uMistL[i].y * (billow(q * vec3(3.0, 3.8, 3.0) + uMistL[i].z * 230.0 + vec3(0.0, uMistL[i].w * 97.0, 0.0), fine, 0.0) - 0.515);
  }
  n /= length(vec2(uMistL[0].y, uMistL[1].y));
  float d = (1.0 - p.y / top) * 0.75 + n * 3.0;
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
  vec2 off = dir * (3.6 + 0.10 * fall + 0.0016 * fall * fall);
  float d = length(q.xz - off) / (2.0 + 0.17 * fall);
  return (1.0 - smoothstep(0.25, 1.35, d)) * smoothstep(-3.0, 3.0, s) * exp(-fall / len);
}

float mistHull(vec3 p) {
  vec3 q = p - uMistB.yzw;
  float r = length(q.xz);
  if (r > 34.0 || q.y > 112.0) return 0.0;
  // falling folds, finer close to the hull
  vec3 w = vec3(q.x, q.y + uTime * 4.5, q.z);
  w += 1.8 * sin(w.zxy * 0.21 + vec3(0.4, 2.1, 4.4) + uTime * 0.35);
  float n = texture(uNoise, w / 62.0).r * 0.62 + texture(uNoise, w / 27.0 + 0.4).g * 0.26 + texture(uNoise, w / 11.0 + 0.7).g * 0.12;
  float fold = smoothstep(0.40, 0.62, n);
  float tanks = smoothstep(2.0, 9.0, q.y) * (1.0 - smoothstep(60.0, 67.0, q.y)) + smoothstep(73.0, 78.0, q.y) * (1.0 - smoothstep(97.0, 104.0, q.y));
  float skin = exp(-max(r - 4.55, 0.0) / (0.35 + 0.9 * n)) * tanks * fold * 0.42;
  float v = ventFog(q, 70.0, vec2(-0.955, 0.297), 46.0) * 1.7  // at the quick-disconnect arm
          + ventFog(q, 101.0, LEE, 13.0) * 0.8
          + ventFog(q, 38.0, vec2(-0.35, -0.937), 24.0) * 1.1;
  return uMistB.x * (skin + v * smoothstep(0.02, 0.45, v + fold * 1.1 - 0.62));
}

float mistDensity(vec3 p, bool fine) {
  float top, d = 0.0;
  if (p.y < 32.0 && uMist.x + uMist.w > 0.001) d = mistGround(p, fine, top);
  if (uMistB.x > 0.001) d += mistHull(p);
  return d;
}
`;
