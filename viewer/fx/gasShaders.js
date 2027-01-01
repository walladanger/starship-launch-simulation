/* Shaders of the gas simulation (gas.js).  Every grid lies flat in one picture,
 * one tile a level, so that a whole pass over the volume is a single draw.
 *
 * State:  V  velocity, m/s (w: lattice nearby)
 *         D  steam and droplets (1 = solid white), dust, degrees above the air, unburnt fuel
 *         A, B  for the two painted patterns: how far back the gas here came from, m
 */
import { TRENCH_GLSL } from '../trench.js';

/** Looking things up in a tiled grid.  n: cells x, y, z and tiles across. */
export const GRID_GLSL = /* glsl */ `
vec4 gridAt(sampler2D s, vec4 n, vec3 g) { // g: 0..1 inside the box
  float y = clamp(g.y * n.y - 0.5, 0.0, n.y - 1.0), j = floor(y);
  vec2 q = clamp(g.xz * n.xz, vec2(0.5), n.xz - 0.5), px = 1.0 / vec2(textureSize(s, 0));
  float k = min(j + 1.0, n.y - 1.0);
  return mix(textureLod(s, (q + n.xz * vec2(mod(j, n.w), floor(j / n.w))) * px, 0.0),
             textureLod(s, (q + n.xz * vec2(mod(k, n.w), floor(k / n.w))) * px, 0.0), y - j);
}
`;

const HEAD = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler3D;
uniform vec4 uN;            // cells x, y, z, tiles across
uniform vec3 uLo, uSpan;    // the box of the state being made
uniform vec3 uLo0, uSpan0;  // the box of the state it is made from
uniform float uDt;
ivec3 cell() {
  ivec3 n = ivec3(uN.xyz); ivec2 p = ivec2(gl_FragCoord.xy);
  return ivec3(p.x % n.x, (p.y / n.z) * int(uN.w) + p.x / n.x, p.y % n.z);
}
ivec2 pix(ivec3 c, vec4 n) { int w = int(n.w); return ivec2(c.x + (c.y % w) * int(n.x), c.z + (c.y / w) * int(n.z)); }
vec4 at(sampler2D s, ivec3 c) { return texelFetch(s, pix(clamp(c, ivec3(0), ivec3(uN.xyz) - 1), uN), 0); }
bool outside(ivec3 c) { return any(lessThan(c, ivec3(0))) || any(greaterThanEqual(c, ivec3(uN.xyz))); }
vec3 placeOf(ivec3 c) { return uLo + uSpan * (vec3(c) + 0.5) / uN.xyz; }
vec3 was(vec3 p) { return (p - uLo0) / uSpan0; }
${GRID_GLSL}
// r: height of ground, walls and tanks; g: height of open steelwork, which slows gas but lets it through
uniform sampler2D tHigh;
uniform vec3 uHigh; // half the width of that map and its middle, m
vec2 high(vec2 xz) { vec2 q = (xz - uHigh.yz) / (2.0 * uHigh.x) + 0.5; return all(lessThan(abs(q - 0.5), vec2(0.5))) ? textureLod(tHigh, q, 0.0).rg : vec2(0.0); }
uniform vec4 uWind;         // wind at 10 m, x z
vec3 windAt(float y) { return vec3(uWind.x, 0.0, uWind.y) * pow(clamp(y, 1.0, 400.0) / 10.0, 0.16); }
`;

/** Spin of the gas, for keeping small eddies alive. */
export const CURL_FRAG = HEAD + /* glsl */ `
uniform sampler2D tV;
out vec4 outColor;
void main() {
  ivec3 c = cell();
  if (c.y >= int(uN.y)) { outColor = vec4(0.0); return; }
  vec3 h = 2.0 * uSpan0 / uN.xyz;
  vec3 x = (at(tV, c + ivec3(1, 0, 0)) - at(tV, c - ivec3(1, 0, 0))).xyz / h.x;
  vec3 y = (at(tV, c + ivec3(0, 1, 0)) - at(tV, c - ivec3(0, 1, 0))).xyz / h.y;
  vec3 z = (at(tV, c + ivec3(0, 0, 1)) - at(tV, c - ivec3(0, 0, 1))).xyz / h.z;
  vec3 w = vec3(y.z - z.y, z.x - x.z, x.y - y.x);
  outColor = vec4(w, length(w));
}`;

/* Where the engines blow, and how hard. */
const SOURCE = /* glsl */ `
${TRENCH_GLSL}
uniform sampler3D uNoise;
uniform float uTime;
uniform float uWallDir;
uniform float uFull; // full thrust of this stage against 33 engines
uniform vec4 uSrc;   // engines' x, height, z; share of full thrust
uniform vec4 uSrcB;  // trench 0..1, spill 0..1, water 0..1, top speed
uniform vec4 uSrcC;  // jet speed times distance, gas let in m3/s, heat K, share of the plume that still reaches the pad
struct Blow { vec3 v; float push, gas, steam, warm; }; // speed wanted, how firmly (1/s), new gas 1/s, new steam 1/s, share of the heat left
Blow blowAt(vec3 p) {
  Blow b = Blow(vec3(0.0), 0.0, 0.0, 0.0, 1.0);
  vec2 u = vec2(cos(uWallDir), sin(uWallDir)), n = vec2(-u.y, u.x);
  float cellW = uSpan.x / uN.x;
  // nearly all of the box is out of reach of the engines: nothing to work out there
  float ta = abs(dot(p.xz, u)) - TRENCH_L, tq = abs(dot(p.xz, n)), jet = distance(p.xz, uSrc.xz);
  bool inTrench = uSrcB.x > 0.01 && ta > -13.0 && ta < 34.0 && tq < 2.6 * max(TRENCH_W + 0.60 * max(ta, 0.0), cellW * 1.3) && p.y < 52.0;
  bool inJet = uSrc.w > 0.01 && p.y < uSrc.y && jet < 2.6 * max(5.0 + 0.085 * uSrc.y, cellW * 1.15) + 30.0;
  b.steam = 0.16 * uSrcB.z * exp(-dot(p.xz, p.xz) / 900.0) * exp(-p.y * p.y / 60.0) * (1.0 - min(uSrc.w * 3.0, 1.0)); // water before the engines light: cold mist round the mount
  if (!inTrench && !inJet) return b;
  // gusts: turbulence of the jets that is far too fine for the grid
  vec3 g = texture(uNoise, p / 61.0 + vec3(0.0, -uTime * 0.9, uTime * 0.37)).rgb - vec3(0.5);
  float gust = texture(uNoise, vec3(uTime * 0.31, 0.3, p.x * 0.002)).b - 0.5;
  if (inTrench) {
    // both arms of the trench, up the ramps and out
    float s = dot(p.xz, u), q = dot(p.xz, n), a = abs(s), d = a - TRENCH_L, e = s < 0.0 ? -1.0 : 1.0;
    float wide = max(TRENCH_W + 0.60 * max(d, 0.0), cellW * 1.3), up = max(d, 0.0) * 0.42 * exp(-max(d, 0.0) / 40.0);
    float deep = max(5.5 + 0.28 * max(d, 0.0), uSpan.y / uN.y * 1.2);
    float here = exp(-q * q / (wide * wide)) * exp(-pow((p.y - 3.0 - up) / deep, 2.0)) * smoothstep(-13.0, -4.0, d) * (1.0 - smoothstep(14.0, 34.0, d));
    float v = uSrcB.w * uSrcB.x * (1.0 + 1.7 * gust) / (1.0 + max(d, 0.0) / 60.0);
    float rise = 0.42 * exp(-max(d, 0.0) / 30.0);
    b.v += here * (vec3(u.x, 0.0, u.y) * e + vec3(0.0, rise, 0.0) + vec3(n.x, 0.0, n.y) * (1.05 * q / wide + 2.4 * g.x) + vec3(0.0, 1.1 * g.y, 0.0)) * v;
    b.push += here * 26.0 * smoothstep(0.04, 0.35, uSrcB.x);
    // all the gas that comes this way, let in over the last metres of the ramps
    b.gas += here * uSrcC.y * uSrcB.x * uSrcB.x / (2.0 * 27.0 * 3.14 * wide * deep * 0.75);
    b.steam += here * 9.0 * uSrcB.x;
  }
  if (inJet) {
    // the whole plume as one free jet, straight down onto the pad
    vec2 o = p.xz - uSrc.xz; float s = uSrc.y - p.y, r = length(o);
    if (s > 0.0) {
      float w = max(5.0 * sqrt(uFull) + 0.085 * s, cellW * 1.15);
      float here = exp(-r * r / (w * w)) * uSrcC.w;
      float free = smoothstep(0.03, 0.6, uSrcB.y); // standing on the mount it all goes down the trench
      float v = min(uSrcC.x / max(s, 1.0), uSrcB.w) * free;
      b.v += here * vec3(0.0, -v * (1.0 + 0.5 * gust), 0.0);
      b.push += here * 14.0 * free * smoothstep(2.0, 14.0, v);
      if (here + uSrcB.y * uSrcC.w > 0.02) b.warm = min(1.0, 130.0 * sqrt(uFull) / max(s + 2.5 * r * step(uSrcB.x, 0.01), 1.0)); // a free jet cools as it slows
      // near the ground it turns outward; the gas it brings goes that way too
      float flat1 = exp(-pow(p.y / 9.0, 2.0)) * exp(-pow((r - 1.2 * w) / (0.8 * w + 6.0), 2.0)) * uSrcB.y * uSrc.w * uSrcC.w;
      float vol = 6.2832 * 1.2 * w * (0.8 * w + 6.0) * 1.77 * 8.0;
      float arrives = 1.0 / (1.0 + pow(uSrc.y / 420.0, 2.0));
      b.gas += flat1 * uSrcC.y * arrives / vol;
      b.v += flat1 * vec3(o.x, 0.0, o.y) / max(r, 1.0) * v * 0.55 * (1.0 + 1.6 * g.z);
      b.push += flat1 * 7.0 * free;
      b.steam += flat1 / uFull * 2.4 * arrives * (0.35 + 0.65 * uSrcB.z);
    }
  }
  return b;
}
`;

/** Carry the velocity along with itself, then push it. */
export const FORCE_FRAG = HEAD + SOURCE + /* glsl */ `
uniform sampler2D tV, tD, tC;
uniform vec4 uHow; // lift, swirl, weight of droplets and dust, drag of open steelwork
out vec4 outColor;
void main() {
  ivec3 c = cell();
  if (c.y >= int(uN.y)) { outColor = vec4(0.0); return; }
  vec3 p = placeOf(c), g = was(p), h = uSpan / uN.xyz;
  vec2 top = high(p.xz);
  if (p.y < top.r) { outColor = vec4(0.0); return; }
  vec3 v = gridAt(tV, uN, g).xyz;
  v = gridAt(tV, uN, was(p - 0.5 * uDt * v)).xyz;
  vec3 b = was(p - uDt * v);
  bool away = any(lessThan(b, vec3(-0.002, -1.0, -0.002))) || any(greaterThan(b, vec3(1.002)));
  v = away ? windAt(p.y) : gridAt(tV, uN, b).xyz;
  vec4 d = away ? vec4(0.0) : gridAt(tD, uN, b);

  // hot gas is lighter than the air it pushes aside; droplets and dust weigh it down
  float T = max(d.b, 0.0);
  v.y += uDt * 9.81 * (uHow.x * T / (T + 300.0) - uHow.z * (0.10 * d.r + 0.16 * d.g));
  // eddies smaller than the cells feed on the larger ones: give back what the grid loses
  if (!away && uHow.y > 0.0) {
    vec3 e = 1.0 / uN.xyz;
    vec4 w = gridAt(tC, uN, b);
    vec3 up = vec3(gridAt(tC, uN, b + vec3(e.x, 0, 0)).a - gridAt(tC, uN, b - vec3(e.x, 0, 0)).a,
                   gridAt(tC, uN, b + vec3(0, e.y, 0)).a - gridAt(tC, uN, b - vec3(0, e.y, 0)).a,
                   gridAt(tC, uN, b + vec3(0, 0, e.z)).a - gridAt(tC, uN, b - vec3(0, 0, e.z)).a) / h;
    float l = length(up);
    if (l > 1e-4) v += uDt * uHow.y * min(h.x, 6.0) * cross(up / l, w.xyz);
    // and stir where the gas is hot or fast
    float live = clamp(T / 250.0 + length(v) / 70.0, 0.0, 1.0) * smoothstep(0.02, 0.2, d.r + d.a);
    vec3 n = texture(uNoise, p / 83.0 + vec3(0.21, -uTime * 0.045, 0.43)).rgb - texture(uNoise, p.zxy / 83.0 + vec3(0.71, uTime * 0.05, 0.13)).rgb;
    v += uDt * uHow.y * live * n * 100.0;
  }
  Blow s = blowAt(p);
  if (s.push > 0.0) v = mix(v, s.v / max(s.push > 20.0 ? 1.0 : 0.6, 0.6), 1.0 - exp(-uDt * s.push));
  // towers and pipe racks slow it
  if (p.y < top.g) v *= 1.0 / (1.0 + uDt * uHow.w * length(v));
  // the wind takes over what has come to rest
  v += (windAt(p.y) - v) * (1.0 - exp(-uDt * 0.05));
  // rough ground holds back the lowest metres
  v.xz *= 1.0 / (1.0 + uDt * 0.006 * length(v.xz) * smoothstep(2.0 * h.y, 0.0, p.y - top.r));
  float fast = length(v);
  outColor = vec4(v * min(1.0, 320.0 / max(fast, 1e-3)), 0.0);
}`;

/** How much gas piles up in each cell: what the pressure has to push away. */
export const DIV_FRAG = HEAD + SOURCE + /* glsl */ `
uniform sampler2D tV, tD;
uniform vec4 uMake; // spread, warmth from burning K/s, -, -
out vec4 outColor;
bool solid(ivec3 c) { vec3 p = placeOf(c); return p.y < high(p.xz).r; }
void main() {
  ivec3 c = cell();
  if (c.y >= int(uN.y)) { outColor = vec4(0.0); return; }
  vec3 p = placeOf(c), h = 2.0 * uSpan / uN.xyz;
  bool s = solid(c);
  float d = 0.0;
  if (!s) {
    d = (at(tV, c + ivec3(1, 0, 0)).x - at(tV, c - ivec3(1, 0, 0)).x) / h.x
      + (at(tV, c + ivec3(0, 1, 0)).y - (c.y == 0 ? 0.0 : at(tV, c - ivec3(0, 1, 0)).y)) / h.y
      + (at(tV, c + ivec3(0, 0, 1)).z - at(tV, c - ivec3(0, 0, 1)).z) / h.z;
    vec4 gas = gridAt(tD, uN, was(p));
    float T = max(gas.b, 0.0);
    d -= uMake.x * blowAt(p).gas;                       // new gas needs room
    d -= uMake.x * uMake.y * gas.a / (T + 300.0);       // and burning swells it
  }
  outColor = vec4(0.0, d, s ? 1.0 : 0.0, 1.0);
}`;

/** The same on a grid a quarter as fine, where pressure crosses the box quickly. */
export const COARSE_FRAG = HEAD + /* glsl */ `
uniform sampler2D tP;
uniform vec4 uFine;
out vec4 outColor;
void main() {
  ivec3 c = cell();
  if (c.y >= int(uN.y)) { outColor = vec4(0.0); return; }
  float d = 0.0, s = 0.0;
  for (int z = 0; z < 4; z++) for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
    vec4 f = texelFetch(tP, pix(c * 4 + ivec3(x, y, z), uFine), 0);
    d += f.g; s += f.b;
  }
  outColor = vec4(0.0, d / 64.0, s > 32.0 ? 1.0 : 0.0, 1.0);
}`;
export const FINE_FRAG = HEAD + /* glsl */ `
uniform sampler2D tP, tCoarse;
uniform vec4 uFew;
out vec4 outColor;
void main() {
  ivec3 c = cell();
  if (c.y >= int(uN.y)) { outColor = vec4(0.0); return; }
  outColor = vec4(gridAt(tCoarse, uFew, (vec3(c) + 0.5) / uN.xyz).r, at(tP, c).gba);
}`;
/** One round of settling the pressure: each cell from its neighbours. */
export const PRESS_FRAG = HEAD + /* glsl */ `
uniform sampler2D tP;
out vec4 outColor;
float near(ivec3 c, float own) {
  if (c.y < 0) return own;            // the ground
  if (outside(c)) return 0.0;         // open air
  vec4 q = at(tP, c);
  return q.b > 0.5 ? own : q.r;
}
void main() {
  ivec3 c = cell();
  if (c.y >= int(uN.y)) { outColor = vec4(0.0); return; }
  vec4 o = at(tP, c);
  if (o.b > 0.5) { outColor = o; return; }
  vec3 w = uN.xyz / uSpan; w *= w;
  float s = w.x * (near(c + ivec3(1, 0, 0), o.r) + near(c - ivec3(1, 0, 0), o.r))
          + w.y * (near(c + ivec3(0, 1, 0), o.r) + near(c - ivec3(0, 1, 0), o.r))
          + w.z * (near(c + ivec3(0, 0, 1), o.r) + near(c - ivec3(0, 0, 1), o.r));
  outColor = vec4((s - o.g) / (2.0 * (w.x + w.y + w.z)), o.gba);
}`;
export const PROJECT_FRAG = HEAD + /* glsl */ `
uniform sampler2D tV, tP;
out vec4 outColor;
float near(ivec3 c, float own) {
  if (c.y < 0) return own;
  if (outside(c)) return 0.0;
  vec4 q = at(tP, c);
  return q.b > 0.5 ? own : q.r;
}
void main() {
  ivec3 c = cell();
  if (c.y >= int(uN.y)) { outColor = vec4(0.0); return; }
  vec4 o = at(tP, c);
  if (o.b > 0.5) { outColor = vec4(0.0); return; }
  vec3 h = 2.0 * uSpan / uN.xyz;
  vec3 v = at(tV, c).xyz - vec3(near(c + ivec3(1, 0, 0), o.r) - near(c - ivec3(1, 0, 0), o.r),
                                near(c + ivec3(0, 1, 0), o.r) - near(c - ivec3(0, 1, 0), o.r),
                                near(c + ivec3(0, 0, 1), o.r) - near(c - ivec3(0, 0, 1), o.r)) / h;
  // neighbouring cells may not drift apart into a comb
  vec3 m = (at(tV, c + ivec3(1, 0, 0)) + at(tV, c - ivec3(1, 0, 0)) + at(tV, c + ivec3(0, 1, 0)) + at(tV, c - ivec3(0, 1, 0)) + at(tV, c + ivec3(0, 0, 1)) + at(tV, c - ivec3(0, 0, 1))).xyz / 6.0;
  v += 0.10 * (m - at(tV, c).xyz);
  if (c.y == 0) v.y = max(v.y, 0.0);
  outColor = vec4(v, 0.0);
}`;

/** Carry smoke, dust, heat, fuel and the two patterns along with the gas. */
export const CARRY_FRAG = HEAD + SOURCE + /* glsl */ `
uniform sampler2D tV, tD, tA, tB;
uniform vec4 uMix;   // cooling 1/s, drying 1/s, dust lifted, burning 1/s
uniform vec4 uFeed;  // steam, heat K, fuel, -
uniform vec2 uPaint; // 1: paint this pattern afresh
layout(location = 0) out vec4 outD;
layout(location = 1) out vec4 outA;
layout(location = 2) out vec4 outB;
void main() {
  ivec3 c = cell();
  outD = outA = outB = vec4(0.0);
  if (c.y >= int(uN.y)) return;
  vec3 p = placeOf(c);
  vec2 top = high(p.xz);
  if (p.y < top.r) return;
  vec3 v = gridAt(tV, uN, (p - uLo) / uSpan).xyz;
  vec3 b = p - 0.5 * uDt * v;
  v = gridAt(tV, uN, (b - uLo) / uSpan).xyz;
  b = p - uDt * v;
  b.y = max(b.y, 0.0);
  vec3 g = was(b);
  bool away = any(lessThan(g, vec3(0.0, -1.0, 0.0))) || any(greaterThan(g, vec3(1.0)));
  vec4 d = away ? vec4(0.0) : max(gridAt(tD, uN, g), vec4(0.0));
  outA = vec4((1.0 - uPaint.x) * ((away ? vec3(0.0) : gridAt(tA, uN, g).xyz) + b - p), 1.0);
  outB = vec4((1.0 - uPaint.y) * ((away ? vec3(0.0) : gridAt(tB, uN, g).xyz) + b - p), 1.0);

  Blow s = blowAt(p);
  float in1 = 1.0 - exp(-uDt * s.steam * uFeed.x);
  d.r += (1.0 - min(d.r, 1.0)) * in1;
  float fire = 1.0 - exp(-uDt * s.push * 0.5 * min(uSrc.w / uFull * 2.0, 1.0));
  d.b = mix(d.b, max(d.b, uFeed.y * s.warm), fire);
  d.a = mix(d.a, max(d.a, uFeed.z * s.warm), fire);
  // wind this strong lifts sand and broken concrete off the ground
  float low = 1.0 - smoothstep(0.0, 1.6 * uSpan.y / uN.y, p.y - top.r);
  float wipe = max(length(v.xz) - 14.0, 0.0);
  d.g += (1.2 - min(d.g, 1.2)) * (1.0 - exp(-uDt * uMix.z * low * wipe * 0.05)) * smoothstep(0.03, 0.15, d.r + d.a);
  // left-over fuel burns as it meets air
  float burnt = d.a * (1.0 - exp(-uDt * uMix.w));
  d.a -= burnt;
  d.b += burnt * 700.0;
  // heat goes into the air and into drying drops; thin mist dries first
  d.b *= exp(-uDt * uMix.x * (1.0 + 0.0016 * d.b));
  d.r *= exp(-uDt * uMix.y * (1.0 + 5.0 * exp(-7.0 * d.r)));
  d.g *= exp(-uDt * uMix.y * 1.2);
  // fade out before the edge of the box
  vec3 e = min(vec3(c) + 0.5, uN.xyz - vec3(c) - 0.5);
  float rim = smoothstep(0.0, 6.0, min(e.x, e.z)), lid = smoothstep(0.0, 0.3, 1.0 - (float(c.y) + 0.5) / uN.y);
  d *= exp(-uDt * (3.0 * (1.0 - rim) + 0.5 * (1.0 - lid) * (1.0 - lid)));
  outD = d;
}`;

/** The state between two steps, in the form the picture needs. */
export const SHOW_FRAG = HEAD + /* glsl */ `
uniform sampler2D tD0, tA0, tB0, tD1, tA1, tB1;
uniform vec3 uLo1, uSpan1;
uniform vec2 uFade; // weight of the older and of the newer state
uniform vec4 uOld;  // 1: pattern A, B was painted afresh in the newer state
uniform vec2 uHole; // degrees at which steam turns to clear gas
layout(location = 0) out vec4 outD; // smoke, dust share, degrees, fuel
layout(location = 1) out vec4 outA;
layout(location = 2) out vec4 outB;
void main() {
  ivec3 c = cell();
  outD = outA = outB = vec4(0.0);
  if (c.y >= int(uN.y)) return;
  vec3 p = placeOf(c), g0 = was(p), g1 = (p - uLo1) / uSpan1;
  vec4 d = gridAt(tD0, uN, g0) * uFade.x + gridAt(tD1, uN, g1) * uFade.y;
  outA = gridAt(tA0, uN, g0) * (uOld.x > 0.5 ? 0.0 : uFade.x) + gridAt(tA1, uN, g1) * (uOld.x > 0.5 ? 1.0 : uFade.y);
  outB = gridAt(tB0, uN, g0) * (uOld.y > 0.5 ? 0.0 : uFade.x) + gridAt(tB1, uN, g1) * (uOld.y > 0.5 ? 1.0 : uFade.y);
  // steam above the boiling point is a clear gas; it turns white as it cools
  float white = d.r * (1.0 - smoothstep(uHole.x, uHole.y, d.b));
  float s = white + 0.75 * d.g;
  outD = vec4(s, d.g * 0.75 / max(s, 1e-3), d.b, d.a);
}`;

/** Which coarse cells hold smoke, then how many cells of clear air lie round each. */
export const ROOM_FRAG = HEAD + /* glsl */ `
uniform sampler2D tP;
uniform vec4 uFine;
uniform float uFirst;
out vec4 outColor;
void main() {
  ivec3 c = cell();
  if (c.y >= int(uN.y)) { outColor = vec4(0.0); return; }
  if (uFirst > 0.5) {
    float m = 0.0;
    for (int z = 0; z < 4; z++) for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++)
      m = max(m, texelFetch(tP, pix(c * 4 + ivec3(x, y, z), uFine), 0).r);
    outColor = vec4(m > 0.012 ? 0.0 : 9.0);
    return;
  }
  float m = at(tP, c).r;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) m = min(m, at(tP, c + ivec3(x, y, z)).r + 1.0);
  outColor = vec4(m);
}`;

/** Smoke the light crosses on its way here: r from the sun, g from straight above. */
export const SHADE_FRAG = HEAD + /* glsl */ `
uniform sampler2D tD;
uniform vec4 uFine;
uniform vec3 uSun;
out vec4 outColor;
float path(vec3 p, vec3 dir) {
  float tau = 0.0, d = 0.0, st = 7.0;
  for (int i = 0; i < 9; i++) {
    vec3 g = (p + dir * (d + st * 0.5) - uLo) / uSpan;
    if (any(lessThan(g, vec3(0.0))) || any(greaterThan(g, vec3(1.0)))) break;
    tau += smoothstep(0.05, 0.5, gridAt(tD, uFine, g).r) * st;
    d += st; st *= 1.32;
  }
  return tau;
}
void main() {
  ivec3 c = cell();
  if (c.y >= int(uN.y)) { outColor = vec4(0.0); return; }
  vec3 p = placeOf(c);
  outColor = vec4(path(p, uSun), path(p, vec3(0.0, 1.0, 0.0)), 0.0, 1.0);
}`;

export const COPY_FRAG = /* glsl */ `
precision highp float;
precision highp sampler2D;
uniform sampler2D tD, tA, tB;
layout(location = 0) out vec4 outD;
layout(location = 1) out vec4 outA;
layout(location = 2) out vec4 outB;
void main() { ivec2 p = ivec2(gl_FragCoord.xy); outD = texelFetch(tD, p, 0); outA = texelFetch(tA, p, 0); outB = texelFetch(tB, p, 0); }`;
export const COPY1_FRAG = /* glsl */ `
precision highp float;
precision highp sampler2D;
uniform sampler2D tV;
out vec4 outColor;
void main() { outColor = texelFetch(tV, ivec2(gl_FragCoord.xy), 0); }`;
