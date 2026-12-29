/* Screen passes: clouds and sunbeams at reduced size, then haze over the whole
 * picture; and a light sun glare after everything else. */
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { quadMat } from './atmosphere.js';
import { CLOUD_GLSL, SUNLIT_GLSL } from './clouds.js';

const VIEW = /* glsl */ `
uniform vec3 uCam, uCx, uCy, uCz; // camera position km, basis scaled by tan(half fov)
uniform sampler2D tDepth;
uniform float uLogFar;
vec3 ray(vec2 uv, out float rl) {
  vec2 n = uv * 2.0 - 1.0;
  vec3 d = uCz + uCx * n.x + uCy * n.y;
  rl = length(d);
  return d / rl;
}
// three's logarithmic depth buffer, to km along the ray; sky is very far
float sceneKm(vec2 uv, float rl) {
  float z = texture(tDepth, uv).r;
  return z >= 0.999999 ? 1e9 : (exp2(z / uLogFar) - 1.0) * rl * 1e-3;
}
${SUNLIT_GLSL}// where the ray crosses the low cloud layer: x start, y end
vec2 layer(vec3 d) {
  vec2 a = shell(uR, uCamH, d.y, uCloud.y), b = shell(uR, uCamH, d.y, uCloud.y + uCloud.z);
  vec2 g = shell(uR, uCamH, d.y, 0.0);
  float t0, t1;
  if (uCamH < uCloud.y) {
    if (g.y >= g.x && g.x > 0.0) return vec2(1.0, 0.0);
    t0 = a.y; t1 = b.y;
  } else if (uCamH > uCloud.y + uCloud.z) {
    if (b.y < b.x || b.x < 0.0) return vec2(1.0, 0.0);
    t0 = b.x; t1 = a.y >= a.x && a.x > 0.0 ? a.x : b.y;
  } else { t0 = 0.0; t1 = a.y >= a.x && a.x > 0.0 ? a.x : b.y; }
  return vec2(max(t0, 0.0), t1);
}`;

const MARCH_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
layout(location = 0) out vec4 o0; // light added, share of background left
layout(location = 1) out vec4 o1; // cloud distance km, sunbeam share
${CLOUD_GLSL}
${VIEW}
uniform float uFrame, uSteps, uPix; // uPix: angle of one pixel

float toSun(vec3 p, float lod) {
  float tau = 0.0, s = 0.045, d = 0.03;
  for (int i = 0; i < 5; i++) { tau += max(cloud(p + uSunDir * d, lod + float(i) * 0.4, i < 3), 0.0) * s; d += s * 1.2; s *= 1.9; }
  return tau * uCloud.w;
}
vec4 cirrus(vec3 d, float phase, out float dist) {
  dist = 1e9;
  vec2 c = shell(uR, uCamH, d.y, uCirrus.y);
  float s = c.x > 0.0 ? c.x : c.y;
  vec2 g = shell(uR, uCamH, d.y, 0.0);
  if (uCirrus.x <= 0.0 || c.y < c.x || s <= 0.0 || s > 700.0 || (g.y >= g.x && g.x > 0.0 && g.x < s)) return vec4(0.0, 0.0, 0.0, 1.0);
  dist = s;
  vec2 q = (uCam + d * s).xz + uWind.zw;
  q = mat2(0.82, 0.57, -0.57, 0.82) * q;
  float lod = log2(max(s * uPix / max(abs(d.y), 0.08) / 0.3, 0.1));
  float high = fromSpace();
  vec3 w = slice(q / 61.0, 0.4, lod, high).rgb - 0.5, w2 = slice(q.yx / 233.0, 0.9, lod, high).rgb - 0.5;
  q += w.xz * vec2(4.0, 3.0) + w2.xz * 26.0;
  float field = slice(q / 83.0, 0.87, lod, high).b * 0.65 + slice(q.yx / 311.0, 0.33, lod, high).b * 0.35;
  // fibres at three sizes, each turned a little, so no weave shows from space
  vec2 q2 = mat2(0.97, 0.24, -0.24, 0.97) * q, q3 = mat2(0.96, -0.28, 0.28, 0.96) * q;
  float fib = slice(q * vec2(0.013, 0.083), 0.23, lod, high).b * 0.45 + slice(q2 * vec2(0.06, 0.33), 0.61, lod, high).b * 0.33
    + slice(q3 * vec2(0.21, 0.9), 0.47, lod + 1.0, high).b * 0.22;
  fib = mix(fib, 0.56, max(smoothstep(60.0, 260.0, s) * 0.6, high * 0.5)); // combed lines melt into veils from space
  float a = sat(field + uCirrus.x * 0.5 - 0.66) * 2.0 * smoothstep(0.38, 0.68, fib);
  a = 1.0 - exp(-a * 0.55 * min(1.0 / max(abs(d.y), 0.12), 3.0));
  vec3 L = uSunE * sunT(uCirrus.y, uSunDir.y) * (min(phase, 0.45) * 1.3 + 0.10) + uAmbTop * 0.7;
  vec3 T, S; haze(d, s, T, S);
  a *= smoothstep(700.0, 350.0, s);
  a *= mix(1.0, smoothstep(0.95, 0.62, s / sqrt(max(uCamH, 1.0) * (2.0 * uR + uCamH))), high); // no hard, beaded edge round the planet
  return vec4((L * T + S) * a, 1.0 - a);
}
void main() {
  float rl; vec3 d = ray(vUv, rl);
  float scene = sceneKm(vUv, rl);
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uFrame * 5.588238, vec2(0.06711056, 0.00583715))));
  float mu = dot(d, uSunDir);
  // forward-scattering gives the bright rim around a cloud in front of the sun
  float phase = min(mix(hg(mu, 0.8), hg(mu, -0.2), 0.45), 0.9);

  // sunbeams: how much of the haze along this ray the clouds leave in the sun
  float beam = 1.0;
  vec2 lay = layer(d);
  if (uCamH < uCloud.y && uCloud.x > 0.0) {
    float far = min(min(scene, 22.0), lay.y > lay.x ? lay.x : 22.0), w = 0.0; beam = 0.0;
    for (int i = 0; i < 12; i++) {
      float s = far * pow((float(i) + jit) / 12.0, 1.4) + 0.02;
      vec3 p = uCam + d * s;
      float k = exp(-max(p.y, 0.0) / uHaze.y) * (s + 0.2);
      beam += sunlit(p) * k; w += k;
    }
    beam /= max(w, 1e-5);
  }

  vec3 L = vec3(0.0); float T = 1.0, dist = 0.0, dw = 0.0;
  bool hit = lay.y > lay.x && uCloud.x > 0.0;
  // a tower or rocket in front of the clouds is cut out at full sharpness
  // later, so here the clouds carry on behind it and stay smooth
  if (hit && scene > lay.x) lay.y = min(lay.y, scene);
  if (hit && lay.x < 700.0) {
    float path = lay.y - lay.x, t = lay.x, prevT = t;
    vec3 sunC = uSunE * sunT(uCloud.y + uCloud.z * 0.6, uSunDir.y);
    float minStep = min(path, 24.0) / uSteps * 0.25, empty = 0.0;
    bool first = true;
    for (int i = 0; i < int(uSteps * 2.4); i++) {
      if (t >= lay.y || T < 0.015) break;
      float st = clamp(0.018 + t * (0.0055 + t * 0.00025), minStep, max(path / 10.0, minStep));
      if (first) { t += st * jit * 2.0; first = false; }
      vec3 p = uCam + d * t;
      p.y = altAt(uR, uCamH, d.y, t);
      float lod = log2(max(t, 0.05) * uPix / 0.041);
      float n = cloud(p, lod, empty <= 2.0);
      if (n < 0.0) { empty = 0.0; t += st; continue; }
      if (n == 0.0) { empty += 1.0; t += st * (empty > 2.0 ? 4.0 : 1.0); continue; } // stride through clear air
      if (empty > 2.0) { // strode into a cloud: home in on its surface
        float a = t - st * 4.0, b = t;
        for (int k = 0; k < 4; k++) {
          float m = 0.5 * (a + b); vec3 q = uCam + d * m; q.y = altAt(uR, uCamH, d.y, m);
          if (cloud(q, lod, false) > 0.0) b = m; else a = m;
        }
        empty = 0.0; t = a + st * jit; continue;
      }
      empty = 0.0;
      float hn = sat((p.y - uCloud.y) / uCloud.z), sig = n * uCloud.w;
      float tau = toSun(p, max(lod, -1.0));
      // three rounds of scattering: each reaches deeper and is less directional
      float sun = exp(-tau) * phase + exp(-tau * 0.35) * mix(phase, 0.0796, 0.5) * 0.62 + exp(-tau * 0.09) * 0.0796 * 0.55;
      sun *= mix(1.0, 1.0 - 0.75 * exp(-sig * 0.10), sat(0.6 - mu * 0.6)); // dark creases, seen away from the sun
      vec3 src = sunC * sun * 2.6 + mix(uAmbLow, uAmbTop, 0.25 + 0.75 * hn) * mix(0.75, 1.0, exp(-tau * 0.1));
      float a = exp(-sig * st);
      float w = T * (1.0 - a);
      L += src * w; dist += t * w; dw += w;
      T *= a;
      t += st;
    }
    if (dw > 0.0) {
      dist /= dw;
      if (T < 0.015) T = 0.0;
      vec3 Ta, S; haze(d, dist, Ta, S);
      float fade = smoothstep(700.0, 420.0, dist);
      // a long lens magnifies the far rim of the layer beyond what the steps can
      // resolve, and it breaks up into specks: let the haze have it
      fade *= mix(1.0, smoothstep(60.0, 30.0, dist), smoothstep(0.0009, 0.0005, uPix));
      // along the planet's edge the layer is seen side on, and its puffs line up
      // like beads on a string: melt them into the air there
      float rim = sqrt(max(uCamH, 0.0) * (2.0 * uR + uCamH));
      fade *= mix(1.0, smoothstep(0.92, 0.62, dist / max(rim, 1.0)), fromSpace());
      L = (L * Ta + S * mix(1.0, beam, 0.5) * (1.0 - T)) * fade; T = mix(1.0, T, fade);
    }
  }
  float cd; vec4 ci = cirrus(d, phase, cd);
  if (cd < scene) {
    if (uCamH < uCirrus.y) { L += ci.rgb * T; T *= ci.a; if (dw <= 0.0) dist = cd; }
    else { L = L * ci.a + ci.rgb; T *= ci.a; if (dw <= 0.0) dist = cd; }
  }
  if (dist <= 0.0) dist = 60.0;
  o0 = vec4(L, T);
  o1 = vec4(min(dist, 6e4), beam, 0.0, 1.0);
}`;

/* Average with earlier frames, moved to where the camera now is. */
const RESOLVE_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
layout(location = 0) out vec4 o0;
layout(location = 1) out vec4 o1;
uniform sampler2D tCur0, tCur1, tOld0, tOld1;
uniform vec3 uCx, uCy, uCz;
uniform mat4 uReproj;
uniform float uKeep, uClamp;
void main() {
  ivec2 c = ivec2(gl_FragCoord.xy), m = textureSize(tCur0, 0) - 1;
  vec4 a = texelFetch(tCur0, c, 0), b = texelFetch(tCur1, c, 0), m1 = vec4(0.0), m2 = vec4(0.0);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    vec4 v = texelFetch(tCur0, clamp(c + ivec2(x, y), ivec2(0), m), 0); m1 += v; m2 += v * v;
  }
  m1 /= 9.0; vec4 sd = sqrt(max(m2 / 9.0 - m1 * m1, 0.0));
  vec2 n = vUv * 2.0 - 1.0;
  vec4 q = uReproj * vec4(normalize(uCz + uCx * n.x + uCy * n.y) * b.x, 1.0);
  vec2 uv = q.xy / q.w * 0.5 + 0.5;
  float k = q.w > 0.0 && all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0))) ? uKeep : 0.0;
  vec4 old = clamp(texture(tOld0, uv), m1 - sd * uClamp, m1 + sd * uClamp);
  vec4 ob = texture(tOld1, uv);
  if (any(isnan(old)) || any(isnan(ob))) k = 0.0;
  o0 = mix(a, old, k);
  o1 = vec4(b.x, mix(b.y, ob.y, k), 0.0, 1.0);
}`;

const COMP_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv; out vec4 o;
${CLOUD_GLSL}
${VIEW}
uniform sampler2D tScene, tC0, tC1;
uniform vec3 uShade;
bool bad(vec4 v) { return any(isnan(v)) || any(isinf(v)); }
void main() {
  vec4 s = texture(tScene, vUv);
  if (bad(s)) s = vec4(0.0, 0.0, 0.0, 1.0);
  float rl; vec3 d = ray(vUv, rl);
  float km = sceneKm(vUv, rl);
  float beam = texture(tC1, vUv).y;
  vec3 c = s.rgb;
  if (km < 1e8) {
    float lit = sunlit(uCam + d * km);
    c *= mix(uShade, vec3(1.0), lit); // cloud shadow leaves the skylight
    vec3 T, S; haze(d, km, T, S);
    c = c * T + S * mix(1.0, beam, 0.5);
  } else {
    // beams also cross the open sky, in the hazy part low down
    float z = 1.0 - exp(-uHaze.x * inf(uHaze.y, d.y));
    c *= mix(1.0, beam, z * 0.45);
  }
  vec2 lay = layer(d);
  bool cirrusFront = uCamH > uCirrus.y;
  if (!(km < 1e8 && (lay.y <= lay.x ? !cirrusFront : km <= lay.x))) {
    // depth-aware enlarge, so clouds never smear over a tower's edge
    vec2 sz = vec2(textureSize(tC0, 0)), p = vUv * sz - 0.5, f = fract(p); ivec2 b = ivec2(floor(p));
    vec4 a = vec4(0.0); float w = 0.0;
    for (int k = 0; k < 4; k++) {
      ivec2 j = ivec2(k & 1, k >> 1), q = clamp(b + j, ivec2(0), ivec2(sz) - 1);
      vec2 g = mix(1.0 - f, f, vec2(j));
      float r2, z = sceneKm((vec2(q) + 0.5) / sz, r2);
      float same = z <= lay.x || z > 1e8 ? 1e8 : z;
      float e = g.x * g.y / (0.02 + abs(log2(same) - log2(min(km, 1e8)))) + 1e-6;
      vec4 v = texelFetch(tC0, q, 0);
      if (bad(v)) continue;
      a += v * e; w += e;
    }
    a = w > 0.0 ? a / w : vec4(0.0, 0.0, 0.0, 1.0);
    c = c * a.a + a.rgb;
  }
  o = vec4(c, s.a);
}`;

const v3 = () => ({ value: new THREE.Vector3() });

/* Draws the 3D scene into its own target. The composer's two buffers take turns,
 * and a pass may not read a depth buffer attached to the target it writes. */
export class ScenePass extends Pass {
  constructor(scene, camera, samples = 0) {
    super();
    Object.assign(this, { scene, camera, needsSwap: false });
    this.rt = new THREE.WebGLRenderTarget(1, 1, { samples, type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(1, 1, THREE.FloatType) });
  }
  setSize(w, h) { this.rt.setSize(w, h); }
  setSamples(n) {
    if (this.rt.samples === n) return;
    this.rt.samples = n;
    this.rt.dispose(); // made again, with the new count, at the next draw
  }
  render(renderer) {
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.render(this.scene, this.camera);
  }
  dispose() { this.rt.dispose(); }
}

/** One per camera view (a picture-in-picture view needs its own).
 *  After it has run, .depth is the scene's depth texture for later passes. */
export class SkyPass extends Pass {
  constructor(camera, scenePass, U, { scale = 0.5, steps = 48, live = true } = {}) {
    super();
    Object.assign(this, { camera, scenePass, scale, live, frame: 0, fresh: true, depth: null });
    const rt = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, count: 2 });
    this.cur = rt();
    this.hist = [rt(), rt()];
    this.view = { uCam: v3(), uCx: v3(), uCy: v3(), uCz: v3(), tDepth: { value: null }, uLogFar: { value: 1 } };
    const u = { ...U, ...this.view };
    this.mu = { ...u, uFrame: { value: 0 }, uSteps: { value: steps }, uPix: { value: 0.001 } };
    this.shots = live ? 1 : 8; // a recorded frame averages this many finished passes
    this.march = new FullScreenQuad(quadMat(MARCH_FRAG, this.mu));
    this.ru = { ...this.view, tCur0: { value: this.cur.textures[0] }, tCur1: { value: this.cur.textures[1] }, tOld0: { value: null }, tOld1: { value: null }, uReproj: { value: new THREE.Matrix4() }, uKeep: { value: 0 }, uClamp: { value: 1 } };
    this.resolve = new FullScreenQuad(quadMat(RESOLVE_FRAG, this.ru));
    this.cu = { ...u, tScene: { value: null }, tC0: { value: null }, tC1: { value: null } };
    this.comp = new FullScreenQuad(quadMat(COMP_FRAG, this.cu));
    this.prev = new THREE.Matrix4();
    this.at = new THREE.Vector3();
    this.m = new THREE.Matrix4();
    this.still = new THREE.Matrix4();
  }

  /** Takes effect at the next setSize. */
  setQuality({ scale, steps }) {
    this.scale = scale;
    this.mu.uSteps.value = steps;
  }

  setSize(w, h) {
    const W = Math.max(1, Math.round(w * this.scale));
    const H = Math.max(1, Math.round(h * this.scale));
    for (const t of [this.cur, ...this.hist]) t.setSize(W, H);
    this.fresh = true;
  }

  render(renderer, writeBuffer) {
    const from = this.scenePass.rt;
    const cam = this.camera;
    cam.updateMatrixWorld();
    const e = cam.matrixWorld.elements;
    const ty = Math.tan((cam.fov * Math.PI) / 360);
    const v = this.view;
    v.uCam.value.set(e[12], e[13], e[14]).multiplyScalar(1e-3);
    v.uCx.value.set(e[0], e[1], e[2]).multiplyScalar(ty * cam.aspect);
    v.uCy.value.set(e[4], e[5], e[6]).multiplyScalar(ty);
    v.uCz.value.set(-e[8], -e[9], -e[10]);
    v.uLogFar.value = 1 / Math.log2(cam.far + 1);
    this.depth = v.tDepth.value = from.depthTexture;

    this.mu.uPix.value = (2 * ty) / this.cur.height;

    const p = v.uCam.value;
    const jump = p.distanceTo(this.at) > 2; // a cut to another camera
    // last frame's view, fed positions relative to this frame's camera
    this.ru.uReproj.value.copy(this.prev).multiply(this.m.makeTranslation(p.x, p.y, p.z));
    this.at.copy(p);
    const k = this.m.copy(cam.matrixWorldInverse); // projection x view, in km
    k.elements[12] *= 1e-3; k.elements[13] *= 1e-3; k.elements[14] *= 1e-3;
    this.prev.copy(cam.projectionMatrix).multiply(k);
    this.ru.uClamp.value = this.live ? 1.4 : 1e6;
    let src;
    for (let i = 0; i < this.shots; i++) {
      this.mu.uFrame.value = this.live ? this.frame % 64 : i;
      renderer.setRenderTarget(this.cur);
      this.march.render(renderer);
      const old = this.hist[this.frame & 1];
      src = this.hist[(this.frame + 1) & 1];
      this.ru.uKeep.value = !this.live ? i / (i + 1) : this.fresh || jump ? 0 : 0.9;
      if (!this.live) this.ru.uReproj.value.copy(this.prev).multiply(this.still.makeTranslation(p.x, p.y, p.z));
      this.ru.tOld0.value = old.textures[0];
      this.ru.tOld1.value = old.textures[1];
      renderer.setRenderTarget(src);
      this.resolve.render(renderer);
      this.fresh = false;
      this.frame++;
    }
    this.cu.tScene.value = from.texture;
    this.cu.tC0.value = src.textures[0];
    this.cu.tC1.value = src.textures[1];
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.comp.render(renderer);
  }

  dispose() {
    for (const t of [this.cur, ...this.hist]) t.dispose();
    for (const q of [this.march, this.resolve, this.comp]) q.material.dispose();
  }
}

/* ------------------------------------------------------------------ glare */

const GLARE_VERT = /* glsl */ `
out vec2 vUv; flat out float vSee;
uniform sampler2D tDepth, tScene; uniform vec3 uAt; uniform float uAspect;
void main() {
  vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0);
  // how much of the sun is really visible: solid things hide it by depth,
  // cloud and smoke by dimming the picture there
  float a = 0.0;
  for (int i = 0; i < 16; i++) {
    float r = sqrt((float(i) + 0.5) / 16.0) * uAt.z, p = float(i) * 2.39996;
    vec2 q = uAt.xy + vec2(cos(p) / uAspect, sin(p)) * r;
    if (any(lessThan(q, vec2(0.0))) || any(greaterThan(q, vec2(1.0)))) continue;
    if (textureLod(tDepth, q, 0.0).r < 0.999999) continue;
    vec3 c = textureLod(tScene, q, 0.0).rgb;
    a += smoothstep(1.5, 30.0, max(c.r, max(c.g, c.b)));
  }
  vSee = a / 16.0;
}`;
const GLARE_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv; flat in float vSee; out vec4 o;
uniform sampler2D tScene; uniform vec3 uAt, uTint; uniform float uAspect, uAmount;
void main() {
  vec4 s = texture(tScene, vUv);
  if (vSee > 0.001) {
    vec2 a = vec2(uAspect, 1.0), d = (vUv - uAt.xy) * a; float r = length(d), th = atan(d.y, d.x);
    float veil = 0.006 / (r + 0.05) + 0.0005 / (r * r + 0.0025);
    float star = pow(abs(cos(th * 4.0 + 0.35)), 90.0) * exp(-r * 9.0) * 0.20 + pow(abs(cos(th * 4.0 + 0.74)), 160.0) * exp(-r * 15.0) * 0.16;
    vec3 g = uTint * (veil + star);
    // three faint lens ghosts on the line through the middle of the picture
    vec2 ax = (0.5 - uAt.xy) * a;
    for (int i = 0; i < 3; i++) {
      float k = i == 0 ? 0.62 : i == 1 ? 1.35 : 1.8, z = i == 0 ? 0.030 : i == 1 ? 0.055 : 0.10;
      float q = length(d - ax * k) / z;
      vec3 t = i == 0 ? vec3(0.5, 0.9, 1.0) : i == 1 ? vec3(1.0, 0.75, 0.45) : vec3(0.55, 1.0, 0.7);
      g += uTint * t * smoothstep(1.0, 0.8, q) * (0.35 + 0.65 * q * q) * 0.007;
    }
    s.rgb += g * vSee * uAmount;
  }
  o = s;
}`;

export class GlarePass extends Pass {
  constructor(camera, sky, amount = 1) {
    super();
    Object.assign(this, { camera, sky, amount });
    this.u = { tScene: { value: null }, tDepth: { value: null }, uAt: v3(), uTint: { value: new THREE.Color() }, uAspect: { value: 1 }, uAmount: { value: amount } };
    const m = quadMat(GLARE_FRAG, this.u);
    m.vertexShader = GLARE_VERT;
    this.quad = new FullScreenQuad(m);
    this.p = new THREE.Vector3();
    this.depthFrom = null;
  }

  /** Off, at no cost, unless the sun is in the picture. */
  aim() {
    const c = this.camera;
    c.updateMatrixWorld();
    const p = this.p.copy(this.sky.light.sunDir).transformDirection(c.matrixWorldInverse);
    const ty = Math.tan((c.fov * Math.PI) / 360);
    const x = p.x / -p.z / (ty * c.aspect) / 2 + 0.5;
    const y = p.y / -p.z / ty / 2 + 0.5;
    this.enabled = this.amount > 0 && p.z < 0 && x > -0.05 && x < 1.05 && y > -0.05 && y < 1.05;
    this.u.uAt.value.set(x, y, (0.0042 / ty) / 2);
    this.u.uAspect.value = c.aspect;
  }

  render(renderer, writeBuffer, readBuffer) {
    this.u.tScene.value = readBuffer.texture;
    this.u.tDepth.value = this.depthFrom.depth;
    this.u.uAmount.value = this.amount;
    this.u.uTint.value.copy(this.sky.light.sunTint);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
  }
}
