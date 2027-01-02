/* GLSL for the volumetric launch effects. FIELD_GLSL holds the flame and cloud
 * themselves; the on-screen ray marcher and the Blender bake both include it,
 * so the two can never drift apart. */

import { MIST_GLSL } from './mist.js';
import { GRID_GLSL } from './gasShaders.js';
import { TRENCH_GLSL } from '../trench.js';

export const NOISE_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 o;
uniform float uZ;
vec3 h3(vec3 p, float per) {
  p = mod(p, per);
  uvec3 q = uvec3(ivec3(p)) * uvec3(1597334673u, 3812015801u, 2798796415u);
  uint n = (q.x ^ q.y ^ q.z) * 1597334673u;
  uvec3 r = n * uvec3(1597334673u, 3812015801u, 2798796415u);
  return vec3(r >> 8) / float(0xffffffu >> 0);
}
// puffy cells: 1 at a cell centre, falling to 0 between cells
float worley(vec3 p, float per) {
  p *= per;
  vec3 i = floor(p), f = fract(p);
  float d = 1.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 c = vec3(x, y, z);
    vec3 v = c + h3(i + c, per) - f;
    d = min(d, dot(v, v));
  }
  return 1.0 - sqrt(d);
}
float vnoise(vec3 p, float per) {
  p *= per;
  vec3 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  #define H(a) h3(i + a, per).x
  return mix(
    mix(mix(H(vec3(0,0,0)), H(vec3(1,0,0)), f.x), mix(H(vec3(0,1,0)), H(vec3(1,1,0)), f.x), f.y),
    mix(mix(H(vec3(0,0,1)), H(vec3(1,0,1)), f.x), mix(H(vec3(0,1,1)), H(vec3(1,1,1)), f.x), f.y), f.z);
}
void main() {
  vec3 p = vec3(vUv, uZ);
  float w1 = worley(p, 4.0), w2 = worley(p + 0.31, 8.0), w3 = worley(p + 0.57, 16.0), w4 = worley(p + 0.13, 32.0);
  float v = vnoise(p, 6.0) * 0.5 + vnoise(p + 0.4, 12.0) * 0.27 + vnoise(p + 0.7, 24.0) * 0.15 + vnoise(p + 0.2, 48.0) * 0.08;
  o = vec4(w1 * 0.62 + w2 * 0.27 + w3 * 0.11, w2 * 0.6 + w3 * 0.28 + w4 * 0.12, v, w1);
}`;

// pressure waves: used inside the smoke, which they move, and in the last pass
const WAVE_GLSL = /* glsl */ `
uniform vec4 uWave;  // strength, time, mist behind the crests, thump at ignition
uniform vec4 uWaveB; // time the engines lit, waves per second, speed, strength on smoke and ground
uniform vec3 uWaveC; // where they come from
float hash(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
float nwave(float x) { return x < 0.0 || x > 1.0 ? 0.0 : (1.0 - 2.0 * x) * smoothstep(0.0, 0.10, x) * smoothstep(1.0, 0.75, x); }
// air pressure r metres out in direction n: sharp crests, each followed by a
// dip. They come in short bursts with quiet between, no two alike, and run out
// sideways: what goes up is left out
float wave(float r, vec3 n) {
  float tau = uWave.y - r / uWaveB.z - uWaveB.x; // when this air was pushed
  float level = smoothstep(0.68, 0.38, abs(n.y));
  if (tau < 0.0 || level == 0.0) return 0.0;
  float k = tau * uWaveB.y, id = floor(k), h = hash(id), g = hash(id + 71.0);
  float burst = smoothstep(0.25, 0.60, hash(floor(id / uWaveB.y * 2.6) + 13.0)) * step(0.30, h);
  if (burst == 0.0 && tau > 1.1) return 0.0;
  float patchy = smoothstep(-0.5, 0.9, sin(dot(n, vec3(3.1, 4.3, 2.7)) + h * 40.0) + 0.6 * sin(dot(n, vec3(-6.3, 5.1, 7.7)) + g * 40.0));
  float p = nwave((k - id - 0.70 * g) / 0.30) * (0.25 + 0.95 * h * h) * patchy * burst;
  if (tau < 1.1) for (int i = 0; i < 3; i++) p += uWave.w * 1.5 * nwave((tau - float(i) * 0.45) * 13.0);
  return p * level / (1.0 + r / 170.0);
}
`;

/* The simulated smoke (gas.js) in place of the formula below: how much there is
 * comes from the grid, and the folds too small for it from a pattern that the gas
 * has carried along. */
const GAS_GLSL = /* glsl */ `
uniform sampler2D tGas, tGasA, tGasB, tGasRoom, tGasShade;
uniform vec4 uGN, uGFew, uGHalf;
uniform vec3 uGLo, uGSpan;
uniform vec4 uGLay[2], uGW, uGLook, uGTint;
vec4 gasHere; // smoke, dust share, degrees, fuel at the place last looked at
${GRID_GLSL}
// thin gas lies far from the surface, thick gas far inside it
float gasShape(float s) { return clamp(0.62 * log2(max(s, 1e-4) / (0.20 * uGLook.w)), -1.6, 2.6); }
`;
const GAS_DENSITY_GLSL = /* glsl */ `
float gasFold(vec3 q, bool fine) {
  float n = texture(uNoise, q / 230.0).r * 0.60 + texture(uNoise, q / 97.0 + 0.37).r * 0.28;
  if (fine) n += ((texture(uNoise, q / 41.0 + 0.71).g - 0.447) * 0.19 + (texture(uNoise, q / 15.0).g - 0.45) * 0.10) * uGLook.y;
  return n + 0.085;
}
float gasDensity(vec3 p, bool fine, float sh) {
  if (sh <= -1.55 || p.y < 0.0 || uCloud.z <= 0.001) return 0.0;
  float squeeze = 0.0;
  if (fine) gSqueeze = 0.0;
  if (fine && uWave.x > 0.001) {
    vec3 v = p - uWaveC;
    float r = length(v);
    if (r < 320.0) {
      v /= max(r, 1.0);
      squeeze = uWave.x * wave(r + 3.5 * (sin(p.y * 0.11 + p.x * 0.047) + sin(p.z * 0.13 - p.y * 0.071)), v);
      sh += 0.09 * squeeze;
      gSqueeze = squeeze * uWaveB.w;
    }
  }
  vec3 g = (p - uGLo) / uGSpan;
  float n = 0.0;
  if (uGW.x > 0.004) n += uGW.x * (gasFold((p + gridAt(tGasA, uGN, g).xyz) / (uGLay[0].w * uGTint.w) + uGLay[0].xyz, fine) - 0.515);
  if (uGW.y > 0.004) n += uGW.y * (gasFold((p + gridAt(tGasB, uGN, g).xyz) / (uGLay[1].w * uGTint.w) + uGLay[1].xyz, fine) - 0.515);
  n /= length(uGW.xy);
  float d = sh + n * mix(9.6, 6.8, smoothstep(12.0, 26.0, uGW.z)) * uTuneA.z; // rougher while it is driven hard
  float thick = smoothstep(0.0, 0.5, gasHere.r);
  d = smoothstep(0.0, mix(1.3, 0.22, thick) * uGLook.z, d) * mix(0.30, 1.0, thick) * uCloud.z * uGLook.x;
  return d * clamp(1.0 + 0.30 * squeeze, 0.5, 1.8);
}
`;

export const FIELD_GLSL = /* glsl */ `
${TRENCH_GLSL}
#define TAU 6.28318530718
uniform vec4 uTuneD; // brightness of the fire on the pad
uniform vec4 uTuneA; // flame flow speed, flame raggedness, smoke billow depth, 1 / billow size
uniform vec4 uTuneB; // cloud shadow, vents, fall speed on the hull, re-entry brightness
uniform vec3 uTuneC; // fog 1 / billow size, fog billow depth, smoke shading
uniform sampler3D uNoise;
uniform float uTime;

/* ------------------------------------------------------------ ground cloud */
uniform vec4 uCloud;   // radius, height, density, dust
uniform vec4 uCloudB;  // age, outward speed, lift speed, central dome
uniform vec4 uCloudC;  // centre xz, wind drift xz

float sat(float x) { return clamp(x, 0.0, 1.0); }

// smooth envelope: > 0 inside. The rim is a rolling head, the middle a dome.
uniform float uSplash; // 0: the trench takes all the exhaust, 1: it spreads over the pad
uniform vec4 uBlast;    // fire spreading at the pad: strength, radius, x, z
uniform float uWallDir; // ground angle of the two smoke walls
#ifdef GAS
${GAS_GLSL}
#endif
float wayOff; // how far p is from anything the cloud can reach, in the march's units
#if defined(GAS)
float cloudShape(vec3 p, out float rr) {
  rr = 0.5;
  vec3 g = (p - uGLo) / uGSpan;
  if (any(lessThan(g, vec3(0.0))) || any(greaterThan(g, vec3(1.0)))) return -10.2;
  gasHere = gridAt(tGas, uGN, g);
  if (gasHere.r > 0.006) { rr = gasHere.g; return gasShape(gasHere.r); }
  // clear air: as far as the nearest coarse cell with smoke in it allows
  ivec3 c = ivec3(g * uGFew.xyz); int w = int(uGFew.w);
  float n = texelFetch(tGasRoom, ivec2(c.x + (c.y % w) * int(uGFew.x), c.z + (c.y / w) * int(uGFew.z)), 0).r;
  vec3 h = uGSpan / uGFew.xyz;
  return -10.0 - max((n - 1.0) * min(h.x, h.y), 0.35 * uGSpan.x / uGN.x) / 16.0;
}
#elif defined(FAST)
// looked up on the grid smokeVolume.js fills: outline, wayOff, rr
uniform sampler3D uVol;
uniform vec3 uVLo, uVSpan;
float cloudShape(vec3 p, out float rr) {
  vec3 v = (p - uVLo) / uVSpan;
  if (any(lessThan(v, vec3(0.0))) || any(greaterThan(v, vec3(1.0)))) { rr = 2.0; return -10.2; }
  vec4 s = texture(uVol, v.xzy);
  rr = s.b;
  return s.g > 0.5 ? -10.0 - s.g : s.r;
}
#else
float cloudShape(vec3 p, out float rr) {
  vec2 q = p.xz - uCloudC.xy - uCloudC.zw * sat(p.y / 60.0);
  float r = length(q), a = atan(q.y, q.x);
  // six mount legs split the blast into lobes, and the edge runs ahead or
  // falls behind unevenly
  vec2 u = vec2(cos(a), sin(a));
  float rag = texture(uNoise, vec3(u * 0.31, 0.43)).b * 0.65 + texture(uNoise, vec3(u * 0.92, 0.77)).b * 0.35;
  float lobe = 1.0 + 0.07 * cos(6.0 * a + 0.5) + 0.05 * sin(2.0 * a + 1.3) + 1.15 * (rag - 0.5);
  // The mount lets the blast out mainly two ways, so the smoke stands as two
  // walls with an open gap between them until the vehicle has gone.
  float bowl = sat(-uCloudB.w);
  float way = mix(1.0, smoothstep(0.30, 0.80, abs(cos(a - uWallDir) + 0.30 * (rag - 0.5))), bowl);
  float R = uCloud.x * lobe * mix(0.36, 1.0, way) * (1.0 - 0.13 * bowl * cos(a - uWallDir));
  rr = r / R;
  // While the jet fires at the pad it sweeps the middle low and piles the smoke
  // into walls further out (dome < 0). Once it has gone, the middle fills in.
  float out1 = sat(rr / 0.78) * mix(0.30, 1.0, way);
  float prof = mix(1.0 - 0.45 * rr * rr, 0.12 + 0.98 * out1 * sqrt(out1), bowl);
  float tprof = mix((1.0 - 0.55 * rr) * smoothstep(0.02, 0.24, rr), 0.60 * out1 * out1, bowl);
  float mid = max(uCloudB.w, 0.0) * exp(-rr * rr * 9.0);
  // At the flame diverter the jet keeps the smoke down on the deck, so the fire
  // running out both ways stays in sight between the walls. In metres, because
  // the opening belongs to the pad and does not grow with the cloud.
  float reach = clamp(uCloud.x * 0.40, 48.0, 95.0);
  float keep = mix(1.0, 0.05 + 0.95 * smoothstep(0.22, 1.0, r / reach) * mix(0.22, 1.0, way), bowl);
  // open air above anything the cloud can reach here: skip the costly part.
  // The offset of 10 marks this answer as a safe distance for the march.
  float Hm = uCloud.y * keep * (0.88 * prof + 1.15 * tprof + 1.2 * mid + 0.20);
  float over = max((p.y - Hm) / 26.0, (rr - 1.15) * R / 34.0);
  wayOff = over;
  if (over > 0.5) return -10.0 - over;
  // smoke towers: some patches boil up far higher than their neighbours
  // Looked up in the cloud's own coordinates, so towers ride outward with it.
  vec2 tq = q * 260.0 / uCloud.x;
  float ty = p.y * min(260.0 / uCloud.x, 1.4);
  // pushing the lookup around with height keeps towers from being straight walls
  vec3 wp = vec3(tq.x, ty, tq.y) / 320.0 + vec3(0.0, -uTime * 0.008, 0.3);
  vec2 wob = vec2(texture(uNoise, wp).b, texture(uNoise, wp + vec3(0.47, 0.13, 0.29)).b) - 0.5;
  tq += wob * (30.0 + 0.7 * min(p.y, 130.0));
  float boil = texture(uNoise, vec3(tq / 470.0, 0.21 + uTime * 0.004)).b * 0.8
             + texture(uNoise, vec3(tq / 210.0, 0.63 + uTime * 0.007)).b * 0.2;
  float tower = smoothstep(0.44, 0.74, boil);
  float H = uCloud.y * keep * ((0.46 + 0.42 * boil) * prof + 1.15 * tower * tprof + mid * (0.80 + 0.4 * boil)
          + 0.20 * exp(-pow((rr - 0.76) / 0.16, 2.0)));
  float side = (1.0 - rr) * min(R, 150.0) / 34.0;
  float top = (1.0 - p.y / H) * H / 26.0;
  return min(side, top);
}
#endif

// 0..1 share of dirt: thick at the skirt, dragged up in streaks, clean on top
float cloudDirt(vec3 p, float rr) {
#ifdef GAS
  return sat(rr * uGTint.x);
#endif
  vec2 q = (p.xz - uCloudC.xy - uCloudC.zw * sat(p.y / 60.0)) * 300.0 / uCloud.x;
  float n = texture(uNoise, vec3(q.x / 190.0, p.y * 130.0 / uCloud.y / 170.0 - uTime * 0.006, q.y / 190.0) + 0.17).b;
  float m = smoothstep(0.38, 0.66, n);
  float low = exp(-p.y / (9.0 + 40.0 * m));
  float edge = smoothstep(0.45, 1.0, rr) * exp(-p.y / 48.0);
  // grey-brown pockets well up the walls, between clean white billows
  float pocket = smoothstep(0.50, 0.70, n) * exp(-p.y / 170.0);
  return min(uCloud.w * sat(0.55 * low + 0.45 * edge * (0.35 + m) + 0.62 * pocket), 1.0);
}

/* Where the gas now at p sat at a billow layer's own moment. Undo the cloud's
 * growth, then unwind the eddies: sine shears keep volume, and composed they
 * curl the billows over instead of rocking them back and forth. */
uniform vec4 uLayA[2]; // scale xz, scale y, stirring time, weight
uniform vec4 uLayB[2]; // noise offset, how far billows have grown
vec3 carried(vec3 p, float rr, vec4 A) {
  vec3 q = p;
  q.xz -= uCloudC.xy + uCloudC.zw * sat(p.y / 60.0);
  float size = min(uCloud.x / 260.0, 1.0), turn = A.z * size;
  // the head of the cloud rolls: up its outer face, back over the top
  float yy = sat(p.y / max(uCloud.y, 1.0));
  float face = exp(-pow((rr - 0.80) / 0.30, 2.0));
  vec2 dir = q.xz / max(length(q.xz), 1.0);
  q.y -= turn * (4.5 + 6.5 * face * (1.0 - 0.6 * yy));
  q.xz += dir * turn * 2.5 * face * (yy - 0.35);
  q *= A.xyx;
  float k = 1.0 / max(size, 0.12);
  float a = turn * 0.5;
  for (int i = 0; i < 2; i++) {
    q += a * 8.5 * sin(q.yzx * 0.031 * k + vec3(0.4, 2.1, 4.4) + float(i) * 1.9);
    q += a * 3.0 * sin(q.zxy * 0.083 * k + vec3(3.7, 0.9, 5.2) + float(i) * 2.7);
  }
  return q;
}

float billow(vec3 q, bool fine, float grown) {
  q /= 1.0 + 0.9 * grown;                 // billows swell as the cloud ages
  float detail = 1.0 - 0.45 * grown;      // and their fine crumble mixes away
  float n = texture(uNoise, q / 230.0).r * (0.60 + 0.12 * grown) + texture(uNoise, q / 97.0 + 0.37).r * (0.28 - 0.12 * grown);
  if (fine) n += 0.085 + ((texture(uNoise, q / 41.0 + 0.71).g - 0.447) * 0.19 + (texture(uNoise, q / 15.0).g - 0.45) * 0.10) * detail;
  else n += 0.085;
  return n;
}

// 0..1: how deep inside one of the two tongues of fire a place is. The ridge
// turns the exhaust level, the ramps throw it up and out of both trench ends.
float fireTongue(vec3 p) {
  vec2 q = p.xz - uBlast.zw, u = vec2(cos(uWallDir), sin(uWallDir));
  float a = dot(q, u), s = abs(a), l = dot(q, vec2(-u.y, u.x)), past = max(s - TRENCH_L, 0.0);
  float w = 6.4 + 0.20 * past;
  float mid = mix(trenchFloor(clamp(a, -TRENCH_L, TRENCH_L)) + 3.4, 2.0 + 0.50 * past - 0.0011 * past * past, smoothstep(TRENCH_L - 9.0, TRENCH_L + 5.0, s));
  float h = (p.y - mid) / (4.2 + 0.13 * past);
  return exp(-l * l / (w * w) * 1.4 - h * h) * (1.0 - smoothstep(0.35, 1.0, s / (uBlast.y * 2.6 * clamp(uCloudB.x / 2.4, 0.2, 1.0))));
}

${WAVE_GLSL}
float gSqueeze = 0.0; // how hard a wave squeezes the smoke last looked at
#ifdef GAS
${GAS_DENSITY_GLSL}
#endif
// 0..1 density. fine=false drops detail for the light march.
float cloudDensity(vec3 p, bool fine, float sh, float rr) {
#ifdef GAS
  return gasDensity(p, fine, sh);
#endif
  if (sh <= -0.35 || p.y < 0.0 || uCloud.z <= 0.001) return 0.0;
  // a passing pressure wave shoves the smoke outward and squeezes it, then lets
  // it spring back; the smoke in turn wrinkles the wave
  float squeeze = 0.0;
  if (fine) gSqueeze = 0.0;
  if (fine && uWave.x > 0.001) {
    vec3 v = p - uWaveC;
    float r = length(v);
    if (r < 320.0) {
      v /= max(r, 1.0);
      squeeze = uWave.x * wave(r + 3.5 * (sin(p.y * 0.11 + p.x * 0.047) + sin(p.z * 0.13 - p.y * 0.071)), v);
      p -= v * squeeze * 3.6;
      sh += 0.09 * squeeze;
      gSqueeze = squeeze * uWaveB.w;
    }
  }
  float n = 0.0;
  for (int i = 0; i < 2; i++) if (uLayA[i].w > 0.004)
    n += uLayA[i].w * (billow(carried(p, rr, uLayA[i]) * uTuneA.w + uLayB[i].xyz, fine, uLayB[i].w) - 0.515);
  // averaging two layers flattens them, which would show as a slow pulse
  n = 0.515 + n / length(vec2(uLayA[0].w, uLayA[1].w));
  float d = sh * 0.8 + (n - 0.515) * uTuneA.z * mix(1.5, 4.6, sat(uCloud.y / 45.0)) * (1.0 - 0.25 * sat((uCloudB.x - 11.0) / 14.0));
  d -= 0.6 * smoothstep(-0.10, -0.34, sh); // no scraps floating free of the cloud
  // crisp while it is being driven outward, wispy as it ages and mixes
  float old = sat((uCloudB.x - 9.0) / 32.0);
  d = smoothstep(0.0, mix(0.20, 1.5, old), d) * uCloud.z * mix(1.0, 0.7, old);
  d *= clamp(1.0 + 0.30 * squeeze, 0.5, 1.8);
  // the burning gas itself is close to clear, so the fire shows from outside
  if (uBlast.x > 0.0) {
    vec2 b = p.xz - uBlast.zw;
    d *= 1.0 - 0.80 * sat(uBlast.x) * exp(-dot(b, b) / (uBlast.y * uBlast.y * 1.7)) * exp(-p.y / 26.0);
    if (p.y < 50.0) d *= 1.0 - 0.85 * sat(uBlast.x) * sat(fireTongue(p) * 1.6);
  }
  return d;
}
float cloudDensity(vec3 p, bool fine, out float rr) {
  float sh = cloudShape(p, rr);
  return cloudDensity(p, fine, sh, rr);
}

// exhaust burning as it leaves the pad: a sheet close in, and a long tongue of
// fire out of each side of the mount. 0 = none
float blastFire(vec3 p, out float heat) {
  heat = 0.0;
  vec2 q = p.xz - uBlast.zw;
  float br = length(q);
  if (uBlast.x <= 0.0 || br > uBlast.y * 2.7 || p.y > 60.0) return 0.0;
  // the pad itself only burns once the rocket has climbed clear of the trench
  heat = p.y < 0.0 ? 0.0 : mix(0.30, 1.0, uSplash) * exp(-pow(br / uBlast.y, 2.0) * mix(3.2, 1.8, uSplash)) * exp(-p.y / 13.0);
  float fl = texture(uNoise, vec3(p.xz / 34.0, p.y / 20.0 - uTime * 1.3)).b;
  float f = heat * smoothstep(0.30, 0.66, fl);
  float core = fireTongue(p);
  if (core > 0.01) {
    float s = br - uTime * 95.0;
    vec2 u = q / max(br, 1.0);
    float n = texture(uNoise, vec3(s / 74.0, p.y / 24.0, dot(q, vec2(-u.y, u.x)) + atan(q.y, q.x) * 1.6)).b * 0.6
            + texture(uNoise, vec3(s / 31.0 + 0.3, p.y / 10.0, atan(q.y, q.x) * 3.1)).b * 0.4;
    float lick = smoothstep(0.62 - 0.55 * core, 0.80 - 0.45 * core, n);
    heat = max(heat, core * (0.45 + 0.8 * n));
    f = max(f, 2.1 * core * lick);
  }
  return f * uBlast.x;
}

/* ------------------------------------------------------------------ plumes */
struct Plume {
  mat4 inv;     // world -> vehicle, engine plane at y = 0, exhaust toward -y
  vec4 a;       // length, throttle, expansion Dj/De, air (1 sea level .. 0 vacuum)
  vec4 b;       // cell spacing one engine (m), cluster radius, merged cell spacing, bounding radius
  vec4 ring[3]; // engine count, ring radius, start angle, exit radius
  vec4 lit;     // lit fraction per ring, w = merged-jet strength
  vec4 gim;     // inner tan x/z, whole-plume tan x/z
  vec4 eng[3];  // middle engines one by one: tan x/z, 1 when burning
  vec4 c;       // few: 1 when only a handful of engines burn, 0 for a full cluster; y; z = jet held by magnets; w = its core length
};
uniform Plume uP[2];
uniform vec3 uNozzle, uCore, uAfter, uEdge, uHigh, uGlow;
uniform vec4 uTint; // colour of the whole flame, and how much of it
uniform vec4 uProp; // soot, afterburn, diamonds, brightness

/* A jet held in by magnets. The gas leaves at more pressure than there is round
 * it: it swells, the edge turns it back, and the shocks from the edge cross on
 * the axis, over and over. It is hottest just behind each crossing: a diamond.
 * Nothing burns, so there is no fire round it, only a thin skin where it rubs
 * against the air. */
vec3 heldJet(Plume P, vec3 p) {
  float s = -p.y, air = P.a.w, x = s / P.b.x, core = P.c.w;
  vec2 q = p.xz - P.gim.zw * s;
  float keep = exp(-s / core * 0.85);                     // the shocks wear out as air mixes in
  float worn = sat(s / core - 0.55);
  float n = texture(uNoise, vec3(q.x / 7.0, (s - uTime * 260.0 * uTuneA.x) / 31.0, q.y / 7.0)).b - 0.5;
  float R = P.b.y * (1.0 - 0.12 * cos(TAU * x) * keep) * (1.0 + 0.25 * worn);
  float d = length(q) / R * (1.0 + n * 0.55 * worn * uTuneA.y);
  if (d > 4.0) return vec3(0.0);
  float at = fract(x), k = at - 0.64;
  float shock = k < 0.0 ? -k / 0.64 : k / 0.36;           // how far out the crossing shocks are
  float gem = smoothstep(0.0, 0.16, 1.0 - abs(k - 0.02) / (k < 0.02 ? 0.20 : 0.30) - d / 0.88);
  float heart = smoothstep(0.0, 0.50, 1.0 - abs(k - 0.02) / 0.15 - d / 0.50);
  float line = exp(-pow((d - shock) / 0.07, 2.0)) * (1.0 - smoothstep(0.85, 1.0, d));
  float warm = 0.22 + 0.78 * smoothstep(-0.05, 0.10, k) + 0.6 * exp(-at * 9.0); // cools as it swells
  float body = 1.0 - smoothstep(0.80, 1.0, d);
  float skin = exp(-pow((d - 0.94) / 0.07, 2.0)) * mix(0.25, 1.0, air);
  float halo = exp(-d * 1.5) * (0.35 + 0.65 * exp(-pow(k / 0.22, 2.0))) * smoothstep(4.0, 2.5, d); // the light a lens spreads round it
  float end = 1.0 - smoothstep(0.45, 1.0, s / P.a.x);
  // a pure colour, so that it stays one against a bright sky
  vec3 tint = max(uTint.rgb * 1.35 - 0.35 * max(uTint.r, max(uTint.g, uTint.b)) * 0.4, vec3(0.0)), pale = mix(tint, vec3(1.0), 0.72);
  float gems = keep * uProp.z;
  vec3 em = tint * (body * 1.3 * mix(1.0, warm, keep) + skin * 1.2 + halo * 1.6)
    + tint * line * 7.0 * gems
    + mix(tint, pale, 0.30) * gem * 34.0 * gems + pale * heart * 90.0 * gems;
  return em * end * mix(0.45, 1.0, P.a.y) * uProp.w / (P.b.y * 0.55);
}

vec3 plumeField(Plume P, vec3 p, out float sigma) {
  sigma = 0.0;
  float s = -p.y, len = P.a.x;
  if (s < 0.0 || s > len * 1.15) return vec3(0.0);
  if (P.c.z > 0.5) return heldJet(P, p);
  float ex = P.a.z, air = P.a.w, thr = P.a.y;
  vec3 em = vec3(0.0);

  // fast streaks, stretched along the flow
  vec2 mq = p.xz - P.gim.zw * s;
  float flow = s - uTime * 210.0 * uTuneA.x;
  float n1 = texture(uNoise, vec3(mq.x / 26.0, flow / 105.0, mq.y / 26.0)).b;
  float n2 = texture(uNoise, vec3(mq.x / 9.0, flow / 44.0 + 0.3, mq.y / 9.0)).b;
  float n3 = texture(uNoise, vec3(mq.x / 3.6, (s - uTime * 260.0 * uTuneA.x) / 23.0 + 0.6, mq.y / 3.6)).b;
  float n = n1 * 0.50 + n2 * 0.32 + n3 * 0.18;
  float few = P.c.x;
  float press = smoothstep(0.004, 0.20, air);            // no air pressure, no shock cells

  // ---- one jet per engine, with its own small shock diamonds
  // with few engines nothing merges: the jets stay separate to the end
  float reach = mix(min(P.b.x * 2.4, P.b.y * 5.0), P.b.x * 3.6, few * press);
  float solo = exp(-s / reach) * (1.0 - smoothstep(0.50, 1.02, s / len + (n - 0.5) * 0.9 * few));
  // they snake a little as they go
  vec2 sway = few * min(s * 0.030, 1.1) * (vec2(texture(uNoise, vec3(flow / 60.0, 0.2, 0.7)).b, texture(uNoise, vec3(flow / 60.0, 0.6, 0.1)).b) - 0.5) * 3.0;
  if (solo > 0.02) {
    for (int k = 0; k < 3; k++) {
      if (P.lit[k] < 0.01 || P.ring[k].x < 0.5) continue;
      float d = 1e3, power = P.lit[k];
      if (k == 0 && P.ring[0].x > 2.5 && P.ring[0].x < 3.5) {
        // the middle engines steer separately: the nearest jet counts
        for (int i = 0; i < 3; i++) {
          float at = P.ring[0].z + TAU / 3.0 * float(i);
          float di = length(p.xz - P.ring[0].y * vec2(sin(at), cos(at)) - P.eng[i].xy * s - sway);
          if (P.eng[i].z > 0.01 && di < d) { d = di; power = P.eng[i].z; }
        }
      } else {
        vec2 q = p.xz - (k == 0 || (k == 1 && P.c.y > 0.5) ? P.gim.xy : P.gim.zw * 0.4) * s - sway;
        float sec = TAU / P.ring[k].x;
        float turn = atan(q.x, q.y) - P.ring[k].z + 0.5 * sec;
        float a = mod(turn, sec) - 0.5 * sec;
        // with a share of the ring burning, those engines are spread evenly round it
        float i = floor(mod(turn, TAU) / sec + 0.001), some = P.lit[k];
        if (some < 0.99) power = floor((i + 1.0) * some + 0.01) > floor(i * some + 0.01) ? 1.0 : 0.0;
        if (power < 0.01) continue;
        float r = length(q);
        d = length(vec2(r * cos(a) - P.ring[k].y, r * sin(a)));
      }
      float re = P.ring[k].w;
      float c = s / P.b.x + float(k) * 0.21, pc = fract(c), nc = floor(c);
      float rj = re * mix(1.0, ex, sat(s / (re * 5.0 * ex))) * (1.0 - 0.17 * cos(TAU * c) * exp(-c * 0.4)) + 0.02 * s;
      rj *= 1.0 + few * 0.9 * (n3 - 0.5) * sat(s / (re * 14.0));
      float body = exp(-pow(d / rj, 2.0) * 2.2) * mix(1.0, smoothstep(0.30, 0.55, n + 0.42 - 0.20 * s / reach), few);
      float dia = smoothstep(0.0, 0.45, 1.0 - abs(pc - 0.60) / 0.36 - d / (rj * 0.80)) * exp(-nc * mix(0.42, 0.10, few)) * press;
      float tail = few * sat(s / (reach * 0.9) - 0.45) * air;   // burns orange once it has mixed with air
      vec3 jet = mix(mix(uNozzle, vec3(1.0, 0.66, 0.90), 0.62 * few * press), uAfter * 1.25, sat(tail));
      em += power * solo * (jet * body * mix(6.0, 24.0 * (1.0 - 0.35 * sat(tail)), few * press) * mix(0.35, 1.0, air)
          + mix(uNozzle, vec3(1.0, 0.93, 0.86), 0.75) * dia * 60.0 * uProp.z * mix(0.30, 1.0, air));
    }
  }

  // ---- the merged plume: every engine acting as one large jet
  float Lc = P.b.z, c = s / Lc;
  float grow = mix(1.0, ex, sat(s / (P.b.y * 3.0 * ex)));
  float R = P.b.y * grow * (1.0 + 0.10 * cos(TAU * (c + 0.45)) * exp(-c * 0.55)) + mix(0.10, 0.082, air) * s;
  float d = length(mq);
  float turb = uTuneA.y * mix(0.25, 1.25, sat(s / (len * 0.55)));
  float lick = n + (n3 - 0.5) * 0.35;                    // fine torn licks on the skin
  float dd = d / R + (lick - 0.5) * turb;
  float ax = s / len + (n - 0.5) * 0.55 * uTuneA.y;                 // ragged tail
  float fade = 1.0 - smoothstep(0.52, 1.0, ax);
  // with next to no air there is nothing to burn in
  float on = P.lit.w * fade * smoothstep(0.0, 0.003, air) * mix(0.10, 1.0, smoothstep(P.b.y * 0.6, P.b.y * 5.5, s)) * smoothstep(0.0, 2.0, s);
  float core = exp(-dd * dd * 2.5);
  float body = 1.0 - smoothstep(0.55, 1.02, dd);
  float burn = uProp.y * pow(air, 0.35);                 // afterburning needs air
  float heat = core * (1.0 - 0.62 * sat(ax));
  vec3 fire = mix(uEdge, uAfter, smoothstep(0.02, 0.38, heat));
  fire = mix(fire, uCore, smoothstep(0.34, 0.85, heat));
  // a violet-white column down the middle, giving way to fire as air mixes in
  float inner = exp(-pow(d / (R * 0.50), 2.0) * 2.0) * exp(-s / (Lc * 2.6)) * press;
  // the gas brightens through each shock and cools between them
  float beat = 1.0 + 0.55 * cos(TAU * (c - 0.58)) * exp(-c * 0.30) * press;
  em += fire * on * burn * (body * 1.3 + 6.5 * heat * heat + 2.6 * heat) * beat * pow(0.22 + 1.56 * lick, 3.0);
  em += vec3(0.92, 0.72, 1.0) * inner * on * beat * 5.0 * uProp.z * air * (1.0 - few);

  // cluster-scale diamonds down the middle
  float pc = fract(c), nc = floor(c);
  float big = smoothstep(0.0, 0.6, 1.0 - abs(pc - 0.58) / 0.34 - d / (R * 0.55)) * exp(-nc * 0.34) * press * (1.0 - 0.8 * few);
  em += mix(uCore, vec3(1.0, 0.95, 0.88), 0.6) * big * on * 46.0 * uProp.z * mix(0.12, 1.0, air);

  // thin air: nothing holds the exhaust in. It thins with the square of the
  // distance, so it glares at the bells and is only a pale haze further out,
  // with no edge anywhere. Brighter sheets stand where neighbouring jets meet.
  float thin = pow(1.0 - air, 6.0);
  if (thin > 0.01) {
    float src = P.b.y * 1.1, q = s / src;
    vec2 way = mq / (s + src * 0.9);                     // direction from the engines
    float ang = length(way);
    float wisp = texture(uNoise, vec3(way * 0.85 + 0.5, log(1.0 + q) * 0.42 - uTime * 0.55)).b * 0.65
               + texture(uNoise, vec3(way * 2.3 + 0.2, log(1.0 + q) * 0.90 - uTime * 0.90)).b * 0.35;
    float haze = exp(-ang * ang * 3.4) * 0.45 + exp(-ang * ang * 20.0) * 0.55;
    float lobe = 0.5 - 0.5 * cos(3.0 * (atan(mq.x, mq.y) - P.ring[0].z));
    haze += 0.5 * pow(lobe, 5.0) * exp(-pow((ang - 0.27) / 0.15, 2.0)) * smoothstep(0.2, 1.6, q) * exp(-q * 0.16);
    float spread = 1.0 / pow(1.0 + 0.42 * q, 2.0);
    float end = 1.0 - smoothstep(0.30, 1.0, s / len + ang * 0.30);
    vec3 tint = mix(mix(uHigh, vec3(0.62, 0.74, 1.0), 0.72), vec3(0.86, 0.90, 1.0), 0.75 * exp(-q * 0.35));
    em += tint * haze * spread * end * end * (0.30 + 1.4 * wisp * wisp * 1.6)
        * thin * sat(0.35 + P.lit.w) * 0.80 * max(ex, 1.0);
  }

  sigma = on * body * (uProp.x + 0.02) * 0.5 * air / max(ex, 1.0);
  em = mix(em, dot(em, vec3(0.30, 0.55, 0.15)) * uTint.rgb * 1.5, uTint.a);
  return em * thr * uProp.w / (P.b.y * grow * 0.55);
}
`;

export const PLASMA_GLSL = /* glsl */ `
/* ---------------------------------------------------------- re-entry plasma
 * Ship frame: +Y nose, +Z heat shield, flaps along X. The air is squeezed into
 * a hot layer standing off everything that faces it, spills over the edges of
 * hull and flaps, and streams away behind as torn glowing sheets. All of it is
 * measured from the hull's own outline, so it can only ever wrap the ship. */
uniform mat3 uQRot;  // world -> ship
uniform vec3 uQCam;  // camera in the ship frame
uniform vec3 uQDir;  // where the air is going, ship frame
uniform vec4 uQ;     // heat, seconds, wake length, flow speed
uniform vec3 uHull;  // radius, height where the nose begins, height of the tip
uniform vec4 uFlapA, uFlapF; // flaps aft and forward: middle x, y, half width, half height

float hullR(float y) { float k = max(y - uHull.y, 0.0) / (uHull.z - uHull.y); return uHull.x * sqrt(max(1.0 - pow(k, 1.75), 0.0)); }
float box2(vec2 p, vec2 b) { vec2 d = abs(p) - b; return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
// outline of the ship as the oncoming air sees it
float outline(vec2 q) {
  float x = abs(q.x);
  float h = max(x - hullR(q.y), max(-q.y, q.y - uHull.z));
  float f = min(box2(vec2(x, q.y) - uFlapA.xy, uFlapA.zw), box2(vec2(x, q.y) - uFlapF.xy, uFlapF.zw));
  return smin(h, f, 1.2);
}
// distance to the hull and flaps themselves
float shipDist(vec3 p) {
  float y = clamp(p.y, 0.0, uHull.z - 0.1);
  float h = length(vec2(max(length(p.xz) - hullR(y), 0.0), p.y - y));
  vec3 a = vec3(abs(p.x), p.y, p.z);
  vec3 f1 = max(abs(a - vec3(uFlapA.xy, 0.0)) - vec3(uFlapA.zw, 0.15), 0.0);
  vec3 f2 = max(abs(a - vec3(uFlapF.xy, 0.0)) - vec3(uFlapF.zw, 0.15), 0.0);
  return smin(h, min(length(f1), length(f2)), 1.0);
}
vec3 hotColor(float k) { // 1 = just shocked, 0 = nearly gone
  vec3 c = mix(vec3(0.24, 0.12, 0.58), vec3(0.92, 0.22, 0.33), smoothstep(0.04, 0.34, k));
  c = mix(c, vec3(1.0, 0.36, 0.13), smoothstep(0.30, 0.62, k));
  return mix(c, vec3(1.0, 0.80, 0.60), smoothstep(0.62, 1.0, k));
}
uniform vec4 uShock; // how far off the magnets hold the shock (0: no magnets), metres; ends of the hull
/* The same air, but a magnet field in the ship keeps it away. The gas is
 * conducting, so it piles up in a curved front where its pressure and the
 * field's are equal, and glows in curtains along the field lines, as an aurora
 * does: green where it is thickest, violet and red where it thins. */
float shockDist(vec3 p) {
  vec3 up = -uQDir;
  float along = dot(p - vec3(0.0, clamp(p.y, uShock.y, uShock.z), 0.0), up); // metres upstream of the axis
  vec3 c = p - up * dot(p, up);
  float y = c.y - (uShock.y + uShock.z) * 0.5 * (1.0 - up.y * up.y);
  float off = length(vec2(c.x, max(abs(y) - (uShock.z - uShock.y) * 0.42, 0.0)));
  float D = uShock.x;
  return (along - D + off * off / (2.3 * D)) / sqrt(1.0 + pow(off / (1.15 * D), 2.0));
}
vec3 auroraField(vec3 p) {
  float D = uShock.x, sec = uQ.y, heat = uQ.x;
  float f = shockDist(p);
  vec3 up = -uQDir;
  float s = -dot(p, up);                          // metres downstream
  float sp = max(s + D, 0.0);
  // field lines run from the nose round to the tail: curtains across them
  float a = atan(p.x, dot(p, normalize(up - vec3(0.0, up.y, 0.0) + 1e-4)));
  float n1 = texture(uNoise, vec3(a * 1.1 + 0.5, p.y / 190.0, sec * 0.10)).b;
  float n2 = texture(uNoise, vec3(a * 3.4, p.y / 120.0 + sec * 0.05, sp / 150.0 - sec * 0.7)).b;
  float n3 = texture(uNoise, vec3(a * 9.0, p.y / 90.0, sp / 260.0 - sec * 1.2)).b;
  float rays = smoothstep(0.34, 0.74, 0.55 * n2 + 0.45 * n3);
  float fold = (n1 - 0.5) * (3.0 + 0.16 * sp);
  float thick = 0.8 + 0.035 * sp;
  float front = exp(-sp / (D * 1.1));
  float sheet = exp(-pow((f + fold) / thick, 2.0));
  float veil = exp(-pow((f + fold + thick * 2.6) / (thick * 2.6), 2.0)); // just inside, dimmer
  float fade = exp(-sp / (uQ.z * 0.9));
  vec3 green = vec3(0.10, 1.0, 0.52), violet = vec3(0.52, 0.20, 1.0), rose = vec3(1.0, 0.18, 0.55);
  vec3 col = mix(violet, green, clamp(front * 1.25 + 0.55 * (n1 - 0.4) + 0.20, 0.0, 1.0));
  vec3 em = col * sheet * (0.10 + 2.6 * rays * rays) * fade * (0.7 + 0.9 * front);
  em += mix(rose, violet, 0.35 + 0.5 * n2) * veil * (0.12 + 0.75 * rays) * fade * 0.42;
  em += vec3(0.80, 1.0, 0.95) * sheet * pow(front, 4.0) * rays * rays * 0.5;
  return em * heat * 0.17;
}
vec3 plasmaField(vec3 p) {
  float back = max(-uQDir.z, 0.35);
  float s = -p.z / back;                         // metres downstream of the ship's middle
  vec2 q = p.xy + uQDir.xy * -s;                 // where this gas crossed the ship
  float heat = uQ.x, sec = uQ.y, V = uQ.w;
  float d = shipDist(p);
  vec3 em = vec3(0.0);

  // squeezed layer on everything facing the wind, thinnest at the middle
  float y = clamp(p.y, 0.0, uHull.z - 0.3);
  float face = smoothstep(-0.30, 0.75, p.z / max(length(vec2(p.xz)), 0.5));
  float thick = 0.55 + 0.9 * (1.0 - face);
  float curl = texture(uNoise, vec3(q / 11.0, sec * 0.9)).b;
  float lay = exp(-pow(d / thick, 2.0) * 1.6) * face * step(0.0, p.y + 1.5);
  em += hotColor(0.44 + 0.26 * face * heat + 0.30 * (curl - 0.4)) * lay * (0.35 + 1.3 * curl) * 3.4;

  if (s > -5.0) {
    float sp = max(s, 0.0);
    // sheets flap like cloth, more the further they trail
    vec3 wp = vec3(q / 46.0, (s - sec * V * 0.55) / 120.0);
    vec2 wav = vec2(texture(uNoise, wp).b, texture(uNoise, wp + vec3(0.37, 0.61, 0.13)).b) - 0.5;
    vec2 u = q + wav * min(sp * 0.42, 17.0);
    float o = outline(u);
    // the flow closes in behind the ship, then slowly widens
    float mid = 0.55 - 3.6 * smoothstep(3.0, 40.0, sp) + 0.012 * sp;
    float wide = 0.42 + 0.075 * sp;
    float sheet = exp(-pow((o - mid) / wide, 2.0));
    // fine threads drawn out along the stream
    float th = texture(uNoise, vec3(u / 6.5, (s - sec * V) / 75.0)).b * 0.6
             + texture(uNoise, vec3(u / 2.6, (s - sec * V * 1.25) / 48.0) + 0.41).b * 0.4;
    float gust = texture(uNoise, vec3(q / 70.0 + 0.2, (s - sec * V * 0.8) / 210.0)).b;
    float torn = pow(smoothstep(0.34, 0.70, th), 1.5 + sp * 0.014) * smoothstep(0.30, 0.62, gust + 0.16 * exp(-sp / 25.0));
    float fade = exp(-sp / uQ.z) * smoothstep(-5.0, 0.0, s);
    float edge = exp(-sp / 9.0);                 // white-hot where it leaves the edge
    em += hotColor((0.20 + 0.50 * edge + 0.44 * exp(-sp / 48.0)) * (0.55 + 0.45 * heat) * (0.80 + 0.35 * th)) * sheet * torn * fade * (0.40 + 2.0 * edge);
    // thin glow filling the wake
    float inside = smoothstep(4.0 + 0.10 * sp, -3.0, o);
    em += hotColor(0.10 + 0.20 * exp(-sp / 45.0)) * inside * exp(-sp / (uQ.z * 0.8)) * smoothstep(0.0, 9.0, s) * (0.25 + 1.2 * gust) * 0.055;
  }
  // faint outer halo: ultraviolet-looking air just outside the shock
  em += vec3(0.50, 0.20, 0.75) * exp(-d / 2.6) * smoothstep(-0.7, 0.6, face - 0.3) * 0.035;
  return em * heat * heat;
}
`;

export const MARCH_FRAG = /* glsl */ `
precision highp float;
precision highp sampler3D;
in vec2 vUv;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outDist; // how far away the smoke or flame seen here is
uniform sampler2D tDepth;
uniform float uFrame; // live frames only: shifts the dither so it averages away
uniform vec3 uCam, uCx, uCy, uCz; // camera basis scaled by tan(half fov)
uniform float uLogFar;
uniform vec3 uSun, uSunCol, uSkyCol, uGndCol, uFog;
uniform vec2 uFogR;
uniform vec4 uJet[2];   // engine-plane centre xyz, glow strength
uniform vec4 uJetB[2];  // unit exhaust direction xyz, lit length
uniform float uSteps;
uniform vec4 uHide; // part of the picture another one covers: low corner, high corner
${FIELD_GLSL}
${MIST_GLSL}
${PLASMA_GLSL}

vec2 boxHit(vec3 o, vec3 inv, vec3 lo, vec3 hi) {
  vec3 a = (lo - o) * inv, b = (hi - o) * inv;
  vec3 m = min(a, b), M = max(a, b);
  return vec2(max(max(m.x, m.y), max(m.z, 0.0)), min(M.x, min(M.y, M.z)));
}

// off: 0..1, a different start per pixel, so the few samples never line up
// into visible bands across the shaded side
#ifdef GAS
float gasSky; // smoke straight above
#endif
float sunThrough(vec3 p, float off) {
#ifdef GAS
  vec3 g0 = (p - uGLo) / uGSpan;
  return all(greaterThan(g0, vec3(0.0))) && all(lessThan(g0, vec3(1.0))) ? gridAt(tGasShade, uGHalf, g0).r * uCloud.z * uGLook.x : 0.0;
#endif
  float tau = 0.0, st = 5.0, d = 5.0 * off + 0.5, rr;
  for (int i = 0; i < 6; i++) {
    tau += cloudDensity(p + uSun * d, false, rr) * st;
    d += st * (0.55 + 0.75 * (1.0 - off)) + st * 1.75 * 0.75 * off; st *= 1.75;
  }
  return tau;
}

float mistSun(vec3 p, float off) {
  float tau = 0.0, d = 1.2 + 1.6 * off, st = 3.0;
  for (int i = 0; i < 4; i++) { tau += mistDensity(p + uSun * d, false) * st; d += st; st *= 1.8; }
  return tau;
}

// the same, with everything past the first three steps read from the grid
#if defined(GAS)
float sunQuick(vec3 p, float off) {
  float rr, tau = cloudDensity(p + uSun * (5.0 * off + 0.5), false, rr) * 5.0;
  tau += cloudDensity(p + uSun * (5.0 + 8.75 * off), false, rr) * 8.75;
  vec2 far2 = gridAt(tGasShade, uGHalf, (p + uSun * 13.75 - uGLo) / uGSpan).rg;
  gasSky = gridAt(tGasShade, uGHalf, (p + vec3(0.0, 3.0, 0.0) - uGLo) / uGSpan).g;
  return tau + far2.r * uCloud.z * uGLook.x;
}
#elif defined(FAST)
uniform sampler3D uShade;
float sunQuick(vec3 p, float off) {
  float rr, tau = cloudDensity(p + uSun * (5.0 * off + 0.5), false, rr) * 5.0;
  tau += cloudDensity(p + uSun * (5.0 + 8.75 * off), false, rr) * 8.75;
  tau += cloudDensity(p + uSun * (13.75 + 15.3 * off), false, rr) * 15.3;
  vec3 v = (p + uSun * 29.05 - uVLo) / uVSpan;
  return all(greaterThan(v, vec3(0.0))) && all(lessThan(v, vec3(1.0))) ? tau + texture(uShade, v.xzy).r : tau;
}
#else
#define sunQuick sunThrough
#endif

float hg(float c, float g) { return (1.0 - g * g) / (12.566 * pow(1.0 + g * g - 2.0 * g * c, 1.5)); }

// light thrown on the cloud by the whole length of a flame
float jetLight(int i, vec3 p) {
  if (uJet[i].w <= 0.0) return 0.0;
  float L = min(uJetB[i].w, uJetB[i].y < -0.05 ? uJet[i].y / -uJetB[i].y : uJetB[i].w);
  float s = clamp(dot(p - uJet[i].xyz, uJetB[i].xyz), 0.0, max(L, 0.0));
  float d = length(p - uJet[i].xyz - uJetB[i].xyz * s);
  return uJet[i].w * exp(-d * 0.016) / (1.0 + d * d / 420.0);
}

void main() {
  if (all(greaterThan(vUv, uHide.xy)) && all(lessThan(vUv, uHide.zw))) {
    outColor = vec4(0.0, 0.0, 0.0, 1.0); outDist = vec4(1e5, 0.0, 0.0, 1.0);
    return;
  }
  vec2 nd = vUv * 2.0 - 1.0;
  vec3 rd = uCz + uCx * nd.x + uCy * nd.y;
  float rl = length(rd); rd /= rl;
  float z = texture(tDepth, vUv).r;
  float tScene = z >= 0.999999 ? 1e9 : (exp2(z / uLogFar) - 1.0) * rl;
  vec3 inv = 1.0 / (rd + vec3(1e-7));

  float R = uCloud.x * 1.75 + 30.0;
  vec3 cc = vec3(uCloudC.x, 0.0, uCloudC.y);
  vec3 bLo = cc + vec3(min(uCloudC.z, 0.0) - R, 0.0, min(uCloudC.w, 0.0) - R);
  vec3 bHi = cc + vec3(max(uCloudC.z, 0.0) + R, uCloud.y * 3.2 + 25.0, max(uCloudC.w, 0.0) + R);
#if defined(GAS)
  bLo = uGLo; bHi = uGLo + uGSpan;
#elif defined(FAST)
  bLo = uVLo; bHi = uVLo + uVSpan;
#endif
  vec2 C = uCloud.z > 0.001 // down into the trench while fire runs through it
    ? boxHit(uCam, inv, bLo - vec3(0.0, uBlast.x > 0.0 ? 9.5 : 0.0, 0.0), bHi)
    : vec2(1.0, 0.0);
  C.y = min(C.y, tScene);

  vec3 lo[2], ld[2]; vec2 I[2];
  for (int i = 0; i < 2; i++) {
    I[i] = vec2(1.0, 0.0);
    if (uP[i].a.y > 0.01) {
      lo[i] = (uP[i].inv * vec4(uCam, 1.0)).xyz;
      ld[i] = mat3(uP[i].inv) * rd;
      float B = uP[i].b.w;
      I[i] = boxHit(lo[i], 1.0 / (ld[i] + vec3(1e-7)), vec3(-B, -uP[i].a.x * 1.15, -B), vec3(B, 0.0, B));
      I[i].y = min(I[i].y, tScene);
    }
  }

  // cold mist: a slab over pad and tank farm, and a column round the rocket
  vec2 M[3]; M[0] = M[1] = M[2] = vec2(1.0, 0.0);
  if (uMist.x + uMist.w > 0.001) {
    float e = uMist.y * 1.75;
    M[0] = boxHit(uCam, inv, vec3(min(-e, FARM.x - FARMH.x - 36.0), -2.0, min(-e, FARM.y - FARMH.y - 36.0)), vec3(e, uMist.z * 2.6 + 1.0, e));
    M[0].y = min(M[0].y, tScene);
  }
  if (uMistB.x > 0.001) {
    M[1] = boxHit(uCam, inv, uMistB.yzw + vec3(-30.0, -18.0, -27.0), uMistB.yzw + vec3(27.0, 105.0, 24.0));
    M[1].y = min(M[1].y, tScene);
  }
  if (uSpray.x * uSpray.y > 0.001) { // the deluge's fans
    float e = 30.0 + 100.0 * uSpray.w;
    M[2] = boxHit(uCam, inv, vec3(-e, -9.0, -e), vec3(e, 24.0 + 26.0 * uSpray.z, e));
    M[2].y = min(M[2].y, tScene);
  }

  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  jit = fract(jit + uFrame * 0.61803399);
  if (uQ.x > 0.002) {
    // re-entry: nothing else is burning, so the plasma gets the pass to itself
    vec3 pd = uQRot * rd, g = vec3(0.0);
    bool held = uShock.x > 0.0;
    float wide = 3.6 * uShock.x + 24.0;
    vec2 B = held ? boxHit(uQCam, 1.0 / (pd + vec3(1e-7)), vec3(-wide, -wide * 1.6, -uQ.z * 3.0), vec3(wide, uShock.z + wide, uShock.x + 10.0))
      : boxHit(uQCam, 1.0 / (pd + vec3(1e-7)), vec3(-30.0, -48.0, -uQ.z * 3.2), vec3(30.0, 64.0, 9.0));
    B.y = min(B.y, tScene);
    float s = B.x, far = 0.0, w = 1e-5, grain = 1.0 + 0.0012 * B.x;
    for (int i = 0; i < 220 && s < B.y; i++) {
      vec3 p = uQCam + pd * s;
      float dn = max(-p.z, 0.0);
      // fine beside the hull, coarser down the wake and in empty air
      float dt = min(held ? grain * clamp(0.35 * abs(shockDist(p)) - 0.06 * dn, 0.55 + 0.012 * dn, 4.5)
        : grain * clamp(0.30 * shipDist(p), 0.14, 0.45 + 0.030 * dn), B.y - s + 1e-3);
      if (i == 0) dt *= jit;
      vec3 e = held ? auroraField(p + pd * dt * (jit - 0.5)) : plasmaField(p + pd * dt * (jit - 0.5));
      g += e * dt; float k = (held ? e.g + e.b : e.r) * dt; far += s * k; w += k;
      s += dt;
    }
    outColor = vec4(g * 0.26 * uTuneB.w, 1.0);
    outDist = vec4(w > 2e-5 ? far / w : min(tScene, 1e5), 0.0, 0.0, 1.0);
    return;
  }
  vec3 L = vec3(0.0);
  float T = 1.0, t = 1e9, end = 0.0, seen = 0.0, seenW = 1e-5;
  if (C.y > C.x) { t = C.x; end = C.y; }
  for (int i = 0; i < 2; i++) if (I[i].y > I[i].x) { t = min(t, I[i].x); end = max(end, I[i].y); }
  for (int i = 0; i < 3; i++) if (M[i].y > M[i].x) { t = min(t, M[i].x); end = max(end, M[i].y); }
  float mistTau = 0.0, mistNext = 0.0;

  float mu = dot(rd, uSun);
  float phase = (mix(hg(mu, 0.55), hg(mu, -0.18), 0.55)) * 12.566;
  bool first = true;
  float gap = 0.0, tauSun = 0.0, tNext = 0.0;
  // the flame needs finer steps than the smoke around it: hold the smoke between its own
  float tHeld = 0.0, sigHeld = 0.0; vec3 srcHeld = vec3(0.0);
  vec2 along = vec2(cos(uWallDir), sin(uWallDir));
  for (int n = 0; n < 300; n++) {
    if (t >= end || T < 0.012) break;
    bool inC = C.y > C.x && t >= C.x && t < C.y;
    float dt = 1e9;
    bool any = inC;
    for (int i = 0; i < 2; i++) if (I[i].y > I[i].x) {
      if (t < I[i].x) dt = min(dt, I[i].x - t + 1e-3 * max(1.0, t * 1e-4));
      else if (t < I[i].y) { dt = min(dt, max((I[i].y - I[i].x) / uSteps, 0.05)); any = true; }
    }
    float rr = 0.0, dens = 0.0, sh = -1.0;
    vec3 p = uCam + rd * t;
    bool held = false;
    float cs = 0.0; // the smoke's own step
#ifdef FAST
    held = inC && t < tHeld;
#endif
    if (held) dt = min(dt, tHeld - t + 1e-3);
    else if (inC) {
      sh = cloudShape(p, rr);
      float st = 1.0 + 0.0032 * t * clamp(length(uCy) * 2.6, 0.35, 1.0); // finer when zoomed in
#ifdef FAST
      st *= 1.0 + 0.8 * sat(1.0 - T * 2.5); // deep inside, where little still shows through
#endif
      cs = sh < -10.0 ? min((-10.0 - sh) * 16.0, 60.0) : sh < -0.4 ? max(st, min(-sh * 5.0, 14.0)) : st;
      if (uBlast.x > 0.0) cs = min(cs, max(3.0 + 0.006 * t, max(p.y - 50.0, length(p.xz - uBlast.zw) - uBlast.y * 2.5)));
      dt = min(dt, cs);
    } else if (C.y > C.x && t < C.x) dt = min(dt, C.x - t + 1e-3);
    bool mist = false;
    for (int i = 0; i < 3; i++) if (M[i].y > M[i].x) {
      if (t < M[i].x) dt = min(dt, M[i].x - t + 1e-3 * max(1.0, t * 1e-4));
      else if (t < M[i].y) {
        any = mist = true;
        float st = (i == 1 ? 0.75 : 0.9) + 0.0028 * t;
        if (i == 0) {
          // clear air above the blanket: stride down to it
          float dn; vec2 fl;
          float up = p.y - 1.6 * mistTop(p.xz, dn, fl) - 1.0;
          st = max(st, min(up * 0.9, 12.0));
        } else if (i == 2) {
          vec4 S; float ring;
          st = max(st * 1.2, min(sprayAt(p, S, ring) * 0.5, 12.0));
        }
        dt = min(dt, st);
      }
    }
    if (!any) { t += max(dt, 1e-3); continue; }
    if (first) { t += dt * jit; first = false; p = uCam + rd * t; if (inC) sh = cloudShape(p, rr); }

    vec3 em = vec3(0.0); float sig = 0.0, ts = dot(p.xz, along);
    // flame reaches the ground, or the steel where the trench is open
    float low = abs(ts) < TRENCH_L && abs(dot(p.xz, vec2(-along.y, along.x))) < TRENCH_W ? trenchFloor(ts) : 0.4;
    for (int i = 0; i < 2; i++) if (t >= I[i].x && t < I[i].y && p.y > low) {
      float sg; em += plumeField(uP[i], lo[i] + ld[i] * t, sg); sig += sg;
    }
    vec3 src = em; float sigFlame = sig;
    if (held) { src += srcHeld; sig += sigHeld; }
    else if (inC) {
      dens = cloudDensity(p, true, sh, rr);
#ifdef GAS
      vec4 gas = sh > -10.0 ? gasHere : vec4(0.0);
#endif
      if (dens > 0.003 && gap > 0.0 && sig < 1e-4) {
        // stepped in from clear air: back up to the true surface, otherwise
        // the step size shows as contour rings on the smoke
        float a0 = t - gap, a1 = t, r2;
        for (int k = 0; k < 5; k++) {
          float m = 0.5 * (a0 + a1);
          if (cloudDensity(uCam + rd * m, true, r2) > 0.003) a1 = m; else a0 = m;
        }
        t = a1; p = uCam + rd * t;
        tNext = 0.0; // a new billow: never reuse the last one's shade
        dens = cloudDensity(p, true, rr);
      }
#ifdef FAST
      dt = min(dt, cs);
      tHeld = t + cs; srcHeld = vec3(0.0); sigHeld = 0.0;
#else
      cs = dt;
#endif
      gap = dens > 0.003 ? 0.0 : cs;
      if (dens > 0.003) {
        float hgt = sat(p.y / max(uCloud.y, 1.0));
        // dirt at the skirt and leading edge, clean steam above
        float dirt = cloudDirt(p, rr);
        vec3 alb = mix(vec3(0.95, 0.955, 0.96), mix(vec3(0.50, 0.375, 0.255), vec3(0.47, 0.41, 0.36), sat(p.y / 60.0)), dirt);
        alb = mix(vec3(0.66, 0.84, 0.93), alb, sat(uCloudB.x / 1.2)); // cool water mist until the engines light
        // shade varies slowly: deeper in, reuse it for a few steps
        if (t > tNext) { tauSun = sunQuick(p, jit) * 0.20 * uTuneC.z; tNext = t + cs * (T > 0.8 ? 0.5 : T > 0.35 ? 1.5 : 3.5); }
        float tau = tauSun;
        // single scatter plus two softer octaves standing in for multiple scatter
        float sun = exp(-tau) * (0.35 + 0.30 * phase) + exp(-tau * 0.25) * 0.20 + exp(-tau * 0.06) * 0.05;
        float powder = 1.0 - 0.45 * exp(-dens * 5.0);
        vec3 amb = mix(uGndCol, uSkyCol, 0.35 + 0.65 * hgt) * (0.42 + 0.58 * exp(-tau * 0.10));
#ifdef GAS
        amb *= mix(1.0, 0.25 + 0.90 * exp(-gasSky * 0.035), uGTint.z); // less sky reaches the hollows
#endif
        vec3 lit = uSunCol * sun * powder + amb;
        lit += uGlow * (jetLight(0, p) + jetLight(1, p));
        lit = mix(lit, uFog, smoothstep(uFogR.x, uFogR.y, t) * 0.8);
        lit *= clamp(1.0 + 0.32 * gSqueeze, 0.55, 1.8); // squeezed smoke shines more, thinned smoke less
        float sc = dens * 0.20;
        src += alb * lit * sc;
        sig += sc;
      }
      // exhaust driven outward from the pad, burning through the steam
      float heat, f = blastFire(p, heat);
      if (f > 0.0) {
        // dense enough to hide what is behind it, so its folds stay visible
        src += mix(mix(uEdge, uAfter, sat(heat * 1.5)), uCore, sat(heat * 1.3 - 0.62)) * f * 0.34 * uTuneD.x;
        sig += f * 0.07;
      }
#ifdef GAS
      // left-over fuel burning as it mixes with air
      float burn = gas.a * smoothstep(320.0, 800.0, gas.b) * uGTint.y;
      if (burn > 0.01) {
        float fl = texture(uNoise, vec3(p.xz / 29.0, p.y / 23.0 - uTime * 0.8)).b;
        burn *= smoothstep(0.30, 0.62, fl);
        src += mix(uEdge, uAfter, sat(gas.b / 900.0)) * burn * 0.30 * uTuneD.x;
        sig += burn * 0.05;
      }
#endif
      srcHeld = src - em; sigHeld = sig - sigFlame;
    }
    if (mist) {
      float md = mistDensity(p, true);
      if (md > 0.004) {
        if (t > mistNext) { mistTau = mistSun(p, jit) * 0.17; mistNext = t + dt * (T > 0.6 ? 0.5 : 2.5); }
        // white where the sun gets in, sky blue where it does not
        float sun = exp(-mistTau) * (0.36 + 0.27 * phase) + exp(-mistTau * 0.25) * 0.24 + exp(-mistTau * 0.06) * 0.06;
        vec3 amb = mix(uGndCol, uSkyCol, 0.62 + 0.38 * sat(p.y / 14.0)) * (0.62 + 0.55 * exp(-mistTau * 0.12));
        vec3 lit = uSunCol * sun * (1.0 - 0.30 * exp(-md * 5.0)) + amb + uGlow * (jetLight(0, p) + jetLight(1, p));
        lit = mix(lit, uFog, smoothstep(uFogR.x, uFogR.y, t) * 0.8);
        float sc = md * 0.17;
        src += vec3(0.95, 0.97, 0.99) * lit * sc;
        sig += sc;
      }
    }
    float a = exp(-sig * dt);
    float wt = T * (1.0 - a) + 1e-4 * min(dot(em, vec3(1.0)), 1.0);
    seen += t * wt; seenW += wt;
    L += T * src * (sig > 1e-4 ? (1.0 - a) / sig : dt);
    T *= a;
    t += dt;
  }

  // the cloud's shadow on whatever solid surface sits behind it
  vec3 g = uCam + rd * tScene + vec3(0.0, 0.5, 0.0);
  vec2 S = boxHit(g, 1.0 / (uSun + vec3(1e-7)), bLo, bHi);
  if (uCloud.z > 0.05 && tScene < 6000.0 && T > 0.02 && S.y > S.x && S.x < 190.0) {
    float tau = sunThrough(g, jit) * 0.20;
    T *= mix(1.0, exp(-tau), min(0.62 * uTuneB.x, 1.0));
  }
  outColor = vec4(L, T);
  outDist = vec4(seenW > 2e-5 ? seen / seenW : min(tScene, 1e5), 0.0, 0.0, 1.0);
}`;

/* Live view only: blend each frame with the last few, moved to where the camera
 * now sees them. Smooths out the dither and the steps between frames. */
export const STEADY_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tNow, tDist, tPast;
uniform vec2 uTexel;
uniform vec3 uCam, uCx, uCy, uCz, uPCam, uPCx, uPCy, uPCz;
uniform float uKeep;
bool bad(vec4 v) { return any(isnan(v)) || any(isinf(v)); }
void main() {
  vec4 c = texture(tNow, vUv);
  if (bad(c)) c = vec4(0.0, 0.0, 0.0, 1.0);
  vec4 m1 = vec4(0.0), m2 = vec4(0.0);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    vec4 s = texture(tNow, vUv + vec2(x, y) * uTexel);
    if (bad(s)) s = c;
    m1 += s; m2 += s * s;
  }
  m1 /= 9.0;
  vec4 sd = sqrt(max(m2 / 9.0 - m1 * m1, 0.0));
  vec2 nd = vUv * 2.0 - 1.0;
  vec3 w = uCam + normalize(uCz + uCx * nd.x + uCy * nd.y) * texture(tDist, vUv).r - uPCam;
  float z = dot(w, uPCz);
  vec2 q = vec2(dot(w, uPCx) / dot(uPCx, uPCx), dot(w, uPCy) / dot(uPCy, uPCy)) / max(z, 1e-3);
  vec2 uv = q * 0.5 + 0.5;
  float keep = z > 0.0 && all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0))) ? uKeep : 0.0;
  vec4 h = texture(tPast, uv);
  if (bad(h)) keep = 0.0;
  // a past colour unlike anything here now is out of date, not detail
  h = clamp(h, m1 - 1.25 * sd, m1 + 1.25 * sd);
  outColor = keep > 0.0 ? mix(c, h, keep) : c;
}`;

/* Recorded frames: running average of several marches of the same instant, each
 * with its dither shifted, so the dither's dot pattern evens out. */
export const MEAN_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tNow, tPast;
uniform float uKeep;
bool bad(vec4 v) { return any(isnan(v)) || any(isinf(v)); }
void main() {
  vec4 c = texture(tNow, vUv), h = texture(tPast, vUv);
  if (bad(c)) c = vec4(0.0, 0.0, 0.0, 1.0);
  outColor = uKeep > 0.0 ? mix(c, h, uKeep) : c;
}`;

export const COMPOSITE_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D tScene, tFx, tDepth;
uniform vec2 uTexel;
uniform float uLogFar;
uniform sampler2D tDist;
uniform vec3 uCam, uCx, uCy, uCz;
${WAVE_GLSL}
float dist(vec2 uv) { return exp2(texture(tDepth, uv).r / uLogFar); }
bool bad(vec4 v) { return any(isnan(v)) || any(isinf(v)); }
void main() {
  // depth-aware upsample: never blend smoke across the edge of the tower
  float z0 = dist(vUv);
  vec4 sum = vec4(0.0); float w = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    vec2 uv = vUv + vec2(x, y) * uTexel * 0.75;
    float k = (x == 0 ? 1.0 : 0.5) * (y == 0 ? 1.0 : 0.5) / (1e-3 + abs(dist(uv) - z0) / z0);
    vec4 f = texture(tFx, uv);
    if (bad(f)) continue; // one broken sample would black out the frame in the bloom blur
    sum += f * k; w += k;
  }
  sum = w > 0.0 ? sum / w : vec4(0.0, 0.0, 0.0, 1.0);
  vec2 uv = vUv;
  float limb = 0.0, mist = 0.0;
  if (uWave.x > 0.001) {
    vec2 nd = vUv * 2.0 - 1.0;
    vec3 rd = uCz + uCx * nd.x + uCy * nd.y;
    float rl = length(rd), far = (z0 - 1.0) * rl;
    rd /= rl;
    float near = min(texture(tDist, vUv).r, far);
    // shells of squeezed air are seen edge on, where the view just grazes them
    float a = dot(uWaveC - uCam, rd);
    vec3 v = uCam + rd * a - uWaveC;
    float b = length(v);
    float puff = smoothstep(0.35, 0.90, 1.0 - sum.a); // only where there is smoke or dust to show them
    if (a > 0.0 && a < far + 150.0 && puff > 0.0) {
      limb = wave(b, v / max(b, 1.0)) * uWave.x * puff * smoothstep(220.0, 90.0, abs(near - a));
      vec2 out2 = vec2(dot(v, uCx) / dot(uCx, uCx), dot(v, uCy) / dot(uCy, uCy)) / a;
      uv += normalize(out2 + 1e-6) * limb * 0.0042 * min(260.0 / a, 1.5) / vec2(length(uCx) / length(uCy), 1.0);
      mist = max(-limb, 0.0) * exp(-b / 120.0) * uWave.z;
    }
  }
  vec4 s = texture(tScene, uv);
  if (bad(s)) s = vec4(0.0, 0.0, 0.0, 1.0);
  outColor = vec4(s.rgb * sum.a + sum.rgb, s.a);
  if (uWave.x > 0.001) {
    outColor.rgb *= 1.0 + clamp(0.09 * limb, -0.3, 0.3);
    outColor.rgb = mix(outColor.rgb, vec3(0.92, 0.95, 1.0), min(0.26 * mist, 0.3));
  }
}`;

/* One horizontal slice of the live view's smoke grid (smokeVolume.js). First the
 * outline; then, with FAST, how much smoke the sun crosses beyond the first steps. */
export const VOLUME_FRAG = /* glsl */ `
precision highp float;
precision highp sampler3D;
in vec2 vUv;
out vec4 outColor;
uniform float uY;
uniform vec3 uSun;
${FIELD_GLSL}
#ifndef FAST
uniform vec3 uVLo, uVSpan;
#endif
void main() {
  vec3 p = uVLo + uVSpan * vec3(vUv.x, uY, vUv.y);
#ifndef FAST
  float rr, sh = cloudShape(p, rr);
  outColor = vec4(sh < -10.0 ? -wayOff : max(sh, -9.0), clamp(wayOff, -9.0, 60.0), rr, 1.0);
#else
  float tau = 0.0, d = 0.0, st = 6.0, rr;
  for (int i = 0; i < 7; i++) {
    tau += cloudDensity(p + uSun * (d + st * 0.5), false, rr) * st;
    d += st; st *= 1.36;
  }
  outColor = vec4(tau);
#endif
}`;

/* One horizontal slice of the same fields, for baking to a voxel grid.
 * uMode 0: ground cloud (density, dirt, fire). uMode 1: plume uWhich (rgb, soot). */
export const SLICE_FRAG = /* glsl */ `
precision highp float;
precision highp sampler3D;
in vec2 vUv;
out vec4 outColor;
uniform vec3 uLo, uHi;
uniform float uY;
uniform int uMode, uWhich;
${FIELD_GLSL}
void main() {
  vec3 p = mix(uLo, uHi, vec3(vUv.x, uY, vUv.y));
  if (uMode == 0) {
    float rr;
    float d = cloudDensity(p, true, rr);
    float dirt = cloudDirt(p, rr);
    float heat;
    float f = blastFire(p, heat);
    outColor = vec4(d, d * dirt, min(f, 1.0) * step(0.003, d), 1.0); // the range and place the Blender material was set up for
  } else {
    float s;
    vec3 e = uWhich == 0 ? plumeField(uP[0], p, s) : plumeField(uP[1], p, s);
    outColor = vec4(e, s);
  }
}`;
