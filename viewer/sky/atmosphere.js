/* Physically based air: Rayleigh, aerosol, ozone and a low coastal haze.
 *
 * Method: S. Hillaire, "A Scalable and Production Ready Sky and Atmosphere
 * Rendering Technique" (EGSR 2020): small lookup textures for sunlight through
 * the air, multiple scattering, and the whole sky seen from the camera.
 *
 * Units here are kilometres. Sunlight always travels through real-size air
 * (R 6371 km); the view ray uses uR, which shrinks to the game's 1/10 planet
 * as the camera climbs (see earth.js). There the air is squeezed by uThin, or it
 * would stand ten times too thick over the planet's edge: a wide blur, not a line. */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export const VERT = `out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
export const quadMat = (fragmentShader, uniforms, defines = {}) =>
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader, uniforms, defines,
    depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
  });

const RAY = [5.802e-3, 13.558e-3, 33.1e-3];
const OZO = [0.65e-3, 1.881e-3, 0.085e-3];
const R0 = 6371;
const TOP = 100;

const g3 = (a) => `vec3(${a.map((x) => x.toExponential(6)).join(', ')})`;

/* ------------------------------------------------------------ shared GLSL */

const MEDIUM = /* glsl */ `
#ifndef PI
#define PI 3.14159265359
#endif
const float R0 = ${R0}.0, TOP = ${TOP}.0;
uniform float uThin; // heights in the view's air are this many times real ones
uniform vec2 uHaze;  // low haze: scattering per km at sea level, scale height km
#ifndef sat
#define sat(x) clamp(x, 0.0, 1.0)
#endif
void medium(float h, out vec3 ray, out float mie, out vec3 ext) {
  h = max(h, 0.0);
  ray = ${g3(RAY)} * exp(-h / 8.0);
  float m = 4.0e-3 * exp(-h / 1.2), z = uHaze.x * exp(-h / uHaze.y);
  mie = m + z;
  ext = ray + m * 1.11 + z * 1.04 + ${g3(OZO)} * max(0.0, 1.0 - abs(h - 25.0) / 15.0);
}
// altitude after s km along a ray from altitude h with vertical slope dy;
// written so nothing cancels at planet scale
float altAt(float R, float h, float dy, float s) {
  float a = R + h + s * dy, q = s * s * (1.0 - dy * dy);
  return h + s * dy + q / (a + sqrt(a * a + q));
}
// near and far distance to the shell at altitude a; x > y means a miss
vec2 shell(float R, float h, float dy, float a) {
  float b = (R + h) * dy, c = (h - a) * (2.0 * R + h + a), d = b * b - c;
  if (d < 0.0) return vec2(1.0, -1.0);
  float q = b > 0.0 ? -b - sqrt(d) : -b + sqrt(d);
  float s0 = q, s1 = abs(q) > 1e-9 ? c / q : 0.0;
  return vec2(min(s0, s1), max(s0, s1));
}`;

const T_LOOKUP = /* glsl */ `
uniform sampler2D tTrans, tMulti;
vec3 sunT(float h, float mu) {
  h = clamp(h, 0.0, TOP);
  float r = R0 + h, H = sqrt((2.0 * R0 + TOP) * TOP), rho = sqrt(h * (2.0 * R0 + h));
  float d = max(0.0, -r * mu + sqrt(max(r * r * (mu * mu - 1.0) + (R0 + TOP) * (R0 + TOP), 0.0)));
  float dmin = TOP - h, dmax = rho + H;
  float muH = -rho / r;
  vec3 T = texture(tTrans, vec2((d - dmin) / max(dmax - dmin, 1e-4), rho / H)).rgb;
  return T * smoothstep(-0.0047, 0.0047, mu - muH);
}
vec3 multi(float h, float mu) { return texture(tMulti, vec2(mu * 0.5 + 0.5, sat(h / TOP))).rgb; }`;

/** Sky colour lookup and distance haze. Include after `uniform`-free code;
 *  every uniform it needs is in sky.uniforms. */
export const SKY_GLSL = /* glsl */ `
precision highp float;
${MEDIUM}
${T_LOOKUP}
uniform sampler2D tSkyView;
uniform vec3 uSunDir, uSunE; // direction to the sun, sunlight above the air
uniform float uR, uCamH;     // planet radius and camera altitude, km

float horizonDy() { float h = max(uCamH, 0.001); return -sqrt(h * (2.0 * uR + h)) / (uR + h); }

vec3 skyIn(vec3 d) {
  float el = asin(clamp(d.y, -1.0, 1.0)), hz = asin(horizonDy());
  float v = el > hz ? 0.5 + 0.5 * sqrt((el - hz) / (0.5 * PI - hz)) : 0.5 - 0.5 * sqrt((hz - el) / (0.5 * PI + hz));
  vec2 a = d.xz, b = uSunDir.xz;
  float c = dot(a, b) / max(length(a) * length(b), 1e-5);
  float u = acos(clamp(c, -1.0, 1.0)) / PI;
  vec2 sz = vec2(textureSize(tSkyView, 0));
  // stay on one side of the horizon seam
  v = el > hz ? max(v, 0.5 + 0.75 / sz.y) : min(v, 0.5 - 0.75 / sz.y);
  return texture(tSkyView, vec2(mix(0.5 / sz.x, 1.0 - 0.5 / sz.x, u), clamp(v, 0.5 / sz.y, 1.0 - 0.5 / sz.y))).rgb;
}
// clear sky without the sun disc, for anything that reflects it
vec3 skyRadiance(vec3 d) { return skyIn(normalize(vec3(d.x, max(d.y, 0.0), d.z))); }

// air passed through in each layer (H 8, H 1.2, low haze), in sea-level km.
// Pieces get shorter towards the far end, where a grazing ray lies low.
vec3 passed(float dy, float s) {
  vec3 H = vec3(8.0, 1.2, uHaze.y) / uThin, sum = vec3(0.0);
  float a = 0.0, ha = max(uCamH, 0.0); vec3 ea = exp(-ha / H);
  for (int i = 0; i < 4; i++) {
    float b = i == 0 ? 0.5 : i == 1 ? 0.78 : i == 2 ? 0.92 : 1.0;
    float hb = max(altAt(uR, uCamH, dy, s * b), 0.0); vec3 eb = exp(-hb / H);
    float dh = hb - ha;
    vec3 flat1 = 0.5 * (ea + eb), slope = H * (ea - eb) / (abs(dh) < 1e-4 ? 1e-4 : dh);
    sum += s * (b - a) * mix(flat1, slope, step(0.02 * H, vec3(abs(dh))));
    a = b; ha = hb; ea = eb;
  }
  return sum * uThin;
}
float inf(float H, float dy) { H /= uThin; return uThin * exp(-uCamH / H) / (max(dy, 0.0) / H + sqrt(2.0 / (PI * uR * H))); }
vec3 airDepth(vec3 l) { return ${g3(RAY)} * l.x + 4.44e-3 * l.y + uHaze.x * 1.04 * l.z; }
// light lost and gained between the camera and a point s km away
void haze(vec3 d, float s, out vec3 T, out vec3 S) {
  vec2 g = shell(uR, uCamH, d.y, 0.0);
  bool down = g.y >= g.x && g.x > 0.0;
  if (down) s = min(s, g.x);
  vec3 tau = airDepth(passed(d.y, s));
  vec3 full = airDepth(down ? passed(d.y, g.x) : vec3(inf(8.0, d.y), inf(1.2, d.y), inf(uHaze.y, d.y)));
  T = exp(-tau);
  S = skyIn(d) * min((1.0 - T) / max(1.0 - exp(-full), 1e-5), 1.0);
}`;

/* ---------------------------------------------------------- lookup passes */

const TRANS_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv; out vec4 o;
${MEDIUM}
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5) / vec2(255.0, 63.0);
  float H = sqrt((2.0 * R0 + TOP) * TOP), rho = H * uv.y;
  float h = rho * rho / (R0 + sqrt(rho * rho + R0 * R0)), r = R0 + h;
  float dmin = TOP - h, dmax = rho + H, d = dmin + uv.x * (dmax - dmin);
  float mu = d < 1e-4 ? 1.0 : clamp((H * H - rho * rho - d * d) / (2.0 * r * d), -1.0, 1.0);
  vec3 tau = vec3(0.0), ray, ext; float mie, last = 0.0;
  const int N = 64;
  for (int i = 0; i < N; i++) {
    float a = (float(i) + 0.5) / float(N), s = d * a * a, e = d * pow(float(i + 1) / float(N), 2.0);
    medium(altAt(R0, h, mu, s), ray, mie, ext);
    tau += ext * (e - last); last = e;
  }
  o = vec4(exp(-tau), 1.0);
}`;

const MULTI_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv; out vec4 o;
${MEDIUM}
${T_LOOKUP}
void main() {
  vec2 uv = (gl_FragCoord.xy - 0.5) / 31.0;
  float muS = uv.x * 2.0 - 1.0, h = clamp(uv.y * TOP, 0.001, TOP - 0.01);
  vec3 sun = vec3(sqrt(1.0 - muS * muS), muS, 0.0);
  vec3 L2 = vec3(0.0), F = vec3(0.0);
  for (int i = 0; i < 8; i++) for (int j = 0; j < 8; j++) {
    float ct = 1.0 - 2.0 * (float(i) + 0.5) / 8.0, ph = 2.0 * PI * (float(j) + 0.5) / 8.0, st = sqrt(1.0 - ct * ct);
    vec3 d = vec3(st * cos(ph), ct, st * sin(ph));
    vec2 g = shell(R0, h, d.y, 0.0), t = shell(R0, h, d.y, TOP);
    bool hit = g.y >= g.x && g.x > 0.0;
    float L = hit ? g.x : t.y;
    vec3 T = vec3(1.0), ray, ext; float mie, ds = L / 20.0;
    for (int k = 0; k < 20; k++) {
      float s = (float(k) + 0.5) * ds, hs = altAt(R0, h, d.y, s);
      vec3 up = normalize(vec3(0.0, R0 + h, 0.0) + d * s);
      medium(hs, ray, mie, ext);
      vec3 a = exp(-ext * ds), sc = ray + mie, in1 = sc * (1.0 - a) / max(ext, 1e-7);
      F += T * in1 / 64.0;
      L2 += T * in1 * sunT(hs, dot(up, sun)) / (4.0 * PI) / 64.0;
      T *= a;
    }
    if (hit) {
      vec3 up = normalize(vec3(0.0, R0 + h, 0.0) + d * L);
      L2 += T * sunT(0.0, dot(up, sun)) * sat(dot(up, sun)) * 0.2 / PI / 64.0;
    }
  }
  o = vec4(L2 / (1.0 - F), 1.0);
}`;

const VIEW_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv; out vec4 o;
${MEDIUM}
${T_LOOKUP}
uniform vec3 uSunDir, uSunE;
uniform float uR, uCamH;
float hg(float c, float g) { return (1.0 - g * g) / (4.0 * PI * pow(1.0 + g * g - 2.0 * g * c, 1.5)); }
void main() {
  float h = max(uCamH, 0.001), hz = asin(-sqrt(h * (2.0 * uR + h)) / (uR + h));
  float v = vUv.y * 2.0 - 1.0;
  float el = v > 0.0 ? hz + v * v * (0.5 * PI - hz) : hz - v * v * (0.5 * PI + hz);
  float az = (gl_FragCoord.x - 0.5) / float(LUT_W - 1) * PI;
  float mu = uSunDir.y, sh = sqrt(max(1.0 - mu * mu, 0.0));
  vec3 d = vec3(cos(el) * cos(az), sin(el), cos(el) * sin(az)), sun = vec3(sh, mu, 0.0);
  vec2 g = shell(uR, h, d.y, 0.0), t = shell(uR, h, d.y, TOP / uThin);
  if (t.y < max(t.x, 0.0)) { o = vec4(0.0); return; } // looking past the planet from space
  if (g.y < g.x) g.x = sqrt(h * (2.0 * uR + h)); // rounding can make a ray that just touches the ground miss it
  float s0 = max(t.x, 0.0), L = (v < 0.0 && g.x > 0.0 ? g.x : t.y) - s0;
  float c = dot(d, sun), pr = 3.0 / (16.0 * PI) * (1.0 + c * c);
  float pm = mix(hg(c, 0.70), hg(c, -0.1), 0.15);
  vec3 T = vec3(1.0), S = vec3(0.0), ray, ext; float mie, last = 0.0;
  const int N = 48;
  bool down = v < 0.0;
  for (int i = 0; i < N; i++) {
    // put the samples where the air is thick: near the camera, or near the ground
    float a = float(i + 1) / float(N), m = (float(i) + 0.5) / float(N);
    float dense = h > 5.0 && down ? 1.0 : 0.0;
    float e = L * mix(a * a, 1.0 - (1.0 - a) * (1.0 - a), dense), s = s0 + L * mix(m * m, 1.0 - (1.0 - m) * (1.0 - m), dense);
    if (h > 5.0 && !down && d.y < 0.0) { e = L * a; s = s0 + L * m; } // past the planet's edge: thickest halfway
    float ds = e - last; last = e;
    float hs = altAt(uR, h, d.y, s) * uThin;
    float ms = dot(normalize(vec3(0.0, uR + h, 0.0) + d * s), sun);
    medium(hs, ray, mie, ext);
    ray *= uThin; mie *= uThin; ext *= uThin;
    vec3 st = sunT(hs, ms), src = st * (ray * pr + mie * pm) + multi(hs, ms) * (ray + mie);
    vec3 k = exp(-ext * ds);
    S += T * src * (1.0 - k) / max(ext, 1e-7);
    T *= k;
  }
  o = vec4(S * uSunE * 1.3, 1.0); // a camera lifts the sky a little against the ground
}`;

// four texels: ambient (hemisphere average), zenith, horizon away from sun, horizon under sun
const PROBE_FRAG = /* glsl */ `
in vec2 vUv; out vec4 o;
${SKY_GLSL}
void main() {
  int k = int(gl_FragCoord.x);
  vec3 s = normalize(vec3(uSunDir.x, 0.0, uSunDir.z) + vec3(1e-5, 0.0, 0.0));
  vec3 c = vec3(0.0);
  if (k == 0) {
    for (int i = 0; i < 12; i++) for (int j = 0; j < 16; j++) {
      float ct = sqrt((float(i) + 0.5) / 12.0), st = sqrt(1.0 - ct * ct), p = (float(j) + 0.5) / 16.0 * 2.0 * PI;
      c += skyIn(vec3(st * cos(p), ct, st * sin(p))) / 192.0;
    }
  } else c = skyIn(k == 1 ? vec3(0.0, 1.0, 0.0) : normalize((k == 2 ? -s : s) + vec3(0.0, 0.035, 0.0)));
  o = vec4(c, 1.0);
}`;

/** Share of sunlight reaching altitude h (km) with the sun el degrees up. */
export function sunThroughAir(elDeg, h, haze) {
  const mu = Math.sin((elDeg * Math.PI) / 180);
  const r = R0 + h;
  const d = -r * mu + Math.sqrt(r * r * (mu * mu - 1) + (R0 + TOP) ** 2);
  const tau = [0, 0, 0];
  let last = 0;
  for (let i = 0; i < 200; i++) {
    const e = d * ((i + 1) / 200) ** 2;
    const s = d * ((i + 0.5) / 200) ** 2;
    const z = Math.max(Math.sqrt((r + s * mu) ** 2 + s * s * (1 - mu * mu)) - R0, 0);
    const aer = 4.44e-3 * Math.exp(-z / 1.2) + haze[0] * 1.04 * Math.exp(-z / haze[1]);
    const oz = Math.max(0, 1 - Math.abs(z - 25) / 15);
    for (let k = 0; k < 3; k++) tau[k] += (RAY[k] * Math.exp(-z / 8) + aer + OZO[k] * oz) * (e - last);
    last = e;
  }
  return tau.map((x) => Math.exp(-x));
}

export function createAtmosphere(renderer, U) {
  const rt = (w, h, type = THREE.HalfFloatType) => {
    const t = new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: false });
    t.texture.generateMipmaps = false;
    return t;
  };
  const W = 192;
  const trans = rt(256, 64);
  const multi = rt(32, 32);
  const viewRT = rt(W, 256);
  const probe = rt(4, 1, THREE.FloatType);
  U.tTrans.value = trans.texture;
  U.tMulti.value = multi.texture;
  U.tSkyView.value = viewRT.texture;
  const quads = {
    trans: new FullScreenQuad(quadMat(TRANS_FRAG, U)),
    multi: new FullScreenQuad(quadMat(MULTI_FRAG, U)),
    view: new FullScreenQuad(quadMat(VIEW_FRAG, U, { LUT_W: W })),
    probe: new FullScreenQuad(quadMat(PROBE_FRAG, U)),
  };
  const draw = (q, target) => {
    const prev = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    quads[q].render(renderer);
    renderer.setRenderTarget(prev);
  };
  return {
    /** after the haze changes */
    medium() { draw('trans', trans); draw('multi', multi); },
    /** after the sun, haze or camera altitude changes */
    view() { draw('view', viewRT); },
    /** reads a few sky colours back to the CPU; call only when the sun changes */
    probe() {
      draw('probe', probe);
      const b = new Float32Array(16);
      renderer.readRenderTargetPixels(probe, 0, 0, 4, 1, b);
      return [0, 4, 8, 12].map((i) => [b[i], b[i + 1], b[i + 2]]);
    },
  };
}
