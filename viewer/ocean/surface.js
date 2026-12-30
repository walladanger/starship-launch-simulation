/* The visible sea. A sheet of points spaced evenly on the screen, not on the
 * ground, so there is always detail where the camera looks, from a metre away
 * out to the horizon. It is laid out again for whichever camera is drawing, so
 * a second camera (picture in picture) works by itself.
 *
 * Shading: Fresnel mirror of the sky, the water's own colour with light coming
 * through thin crests, sun glitter, foam lace, and the barge, ship and engine
 * flame mirrored in the surface (the ray is tested against simple shapes).
 */
import { COAST_GLSL } from './coast.js';
import * as THREE from 'three';
import { SEA_Y } from './seastate.js';
import { SEA_GLSL } from './waves.js';
import { HULL_GLSL, TANK_GLSL } from './hullwash.js';

const COLS = 560;
const ROWS = 420;

/** Tiling lace of bubbles: r holds the order in which foam thins out, a holds soft noise. */
function foamTexture(rng) {
  const S = 512;
  const layers = [[90, 1.0], [420, 0.62], [1700, 0.36]].map(([n, amp]) => {
    const g = Math.floor(Math.sqrt(n));
    const cell = [];
    for (let i = 0; i < g * g; i++) cell.push([rng(), rng()]);
    return { g, cell, amp };
  });
  const edge = (L, x, y) => { // distance to the nearest wall between two bubbles
    const gx = x * L.g;
    const gy = y * L.g;
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    let a = 9;
    let b = 9;
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const c = L.cell[((iy + j + L.g) % L.g) * L.g + ((ix + i + L.g) % L.g)];
        const d = Math.hypot(ix + i + c[0] - gx, iy + j + c[1] - gy);
        if (d < a) { b = a; a = d; } else if (d < b) b = d;
      }
    }
    return b - a;
  };
  // soft tiling clouds of noise for mist and steam, in the last channel
  const octaves = [4, 8, 16, 32, 64].map((g) => ({ g, v: Array.from({ length: g * g }, () => rng()) }));
  const soft = (u, v) => {
    let sum = 0;
    let amp = 0.5;
    for (const { g, v: a } of octaves) {
      const x = u * g;
      const y = v * g;
      const i = Math.floor(x);
      const j = Math.floor(y);
      const f = (x - i) ** 2 * (3 - 2 * (x - i));
      const h = (y - j) ** 2 * (3 - 2 * (y - j));
      const at = (p, q) => a[(q % g) * g + (p % g)];
      sum += amp * ((at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - h) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * h);
      amp *= 0.5;
    }
    return sum;
  };
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const u = x / S;
      const v = y / S;
      // bend the lookup so the cells do not look like a net
      const wu = (u + 0.018 * Math.sin(2 * Math.PI * (v * 3 + 0.2)) + 0.010 * Math.sin(2 * Math.PI * (v * 7 + u * 2)) + 1) % 1;
      const wv = (v + 0.018 * Math.sin(2 * Math.PI * (u * 2 + 0.6)) + 0.010 * Math.sin(2 * Math.PI * (u * 6 - v * 3)) + 1) % 1;
      const e = layers.map((L) => 1 - Math.min(edge(L, wu, wv) * 2.4, 1));
      const lace = Math.max(e[0] ** 1.6, 0.78 * e[1] ** 1.5, 0.55 * e[2] ** 1.3) * 0.75 + 0.25 * (e[0] * 0.4 + e[1] * 0.35 + e[2] * 0.25);
      const p = (y * S + x) * 4;
      data[p] = Math.round(255 * Math.min(lace, 1));
      data[p + 1] = Math.round(255 * e[2]);
      data[p + 2] = Math.round(255 * e[1]);
      data[p + 3] = Math.round(255 * soft(u, v));
    }
  }
  const t = new THREE.DataTexture(data, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

export function createSurface({ waves, wash, shared, rng, sky }) {
  const pos = new Float32Array(COLS * ROWS * 3);
  for (let j = 0, p = 0; j < ROWS; j++) {
    for (let i = 0; i < COLS; i++, p += 3) {
      pos[p] = (i / (COLS - 1)) * 2 - 1;
      pos[p + 1] = j / (ROWS - 1);
    }
  }
  const idx = new Uint32Array((COLS - 1) * (ROWS - 1) * 6);
  for (let j = 0, q = 0; j < ROWS - 1; j++) {
    for (let i = 0; i < COLS - 1; i++) {
      const a = j * COLS + i;
      idx.set([a, a + 1, a + COLS, a + 1, a + COLS + 1, a + COLS], q);
      q += 6;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));

  const foam = foamTexture(rng);
  const u = {
    ...waves.uniforms, ...wash.uniforms, ...shared,
    uFoamTex: { value: foam },
    uEye: { value: new THREE.Vector3() }, uEx: { value: new THREE.Vector3() }, uEy: { value: new THREE.Vector3() }, uEz: { value: new THREE.Vector3() },
    uSpan: { value: new THREE.Vector4() }, // lowest and highest screen row, metres per point at 1 m, how far it runs
    ...(sky ? sky.uniforms : {}),
  };

  // three's own lighting, shadows and haze; only the surface itself is ours
  const mat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.1, metalness: 0, ior: 1.333, envMapIntensity: 1 });
  mat.customProgramCacheKey = () => `sea${sky ? 1 : 0}`;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        uniform vec3 uEye, uEx, uEy, uEz; uniform vec4 uSpan;
        ${SEA_GLSL}${HULL_GLSL}${TANK_GLSL}
        varying vec2 vRest; varying vec3 vPos; varying float vLift;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', `
        vec3 ray = uEz + uEx * position.x * 1.12 + uEy * mix(uSpan.x, uSpan.y, position.y);
        float down = max(-ray.y, 1e-6);
        float far = (uEye.y - uHull.w) / down;
        vec2 rest = uEye.xz + ray.xz * far;
        float reach = length(ray.xz) * far;
        if (reach > uSpan.w) { rest = uEye.xz + ray.xz / length(ray.xz) * uSpan.w; reach = uSpan.w; }
        vec3 push = seaPush(rest, uSpan.z * length(vec3(rest.x, uHull.w, rest.y) - uEye));
        push *= 1.0 - smoothstep(3000.0, 9000.0, reach);
        vec2 at = rest + push.xz;
        // far out the sea bends away with the planet, which is full size at
        // every height the sea is drawn from (earth.js)
        float bend = max(reach * reach - 3.24e8, 0.0);
        vec3 transformed = vec3(at.x, uHull.w + push.y + tankAt(at).x - bend / 12742000.0, at.y);
        vRest = rest; vPos = transformed; vLift = push.y;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        ${sky ? `${sky.GLSL}
        uniform vec4 uCloud; uniform vec3 uShade;
        ${sky.SUNLIT_GLSL}` : ''}
        uniform sampler2D uFoamTex;
        uniform float uSeaT; uniform vec4 uShip; uniform vec4 uShipAxis; uniform vec4 uFlame;${sky ? '' : ' uniform vec3 uSunDir;'}
        ${SEA_GLSL}${HULL_GLSL}${TANK_GLSL}${COAST_GLSL}
        varying vec2 vRest; varying vec3 vPos; varying float vLift;
        float gFoam, gSss, gLost; vec3 gN; vec3 gGlow;
        vec2 any2(ivec2 c) {
          uvec2 q = uvec2(c + 32768) * uvec2(1597334673u, 3812015801u);
          uint n = (q.x ^ q.y) * 1597334673u; n ^= n >> 15; n *= 2798796415u;
          return vec2(n >> 16, n & 65535u) / 65536.0;
        }
        // each patch's waves run up to 30 degrees off the wind, so crests never form long parallel lines
        mat2 turn(float r) { float a = (r - 0.5) * 1.05, c = cos(a), n = sin(a); return mat2(c, n, -n, c); }
        void patches(vec2 p, out vec3 w, out vec2 o[3]) {
          vec2 s = vec2(p.x - p.y * 0.57735, p.y * 1.1547), f = fract(s); ivec2 c = ivec2(floor(s));
          bool up = f.x + f.y < 1.0;
          w = up ? vec3(1.0 - f.x - f.y, f) : vec3(f.x + f.y - 1.0, 1.0 - f.y, 1.0 - f.x);
          o[0] = any2(up ? c : c + 1); o[1] = any2(c + ivec2(1, 0)); o[2] = any2(c + ivec2(0, 1));
          w = w * w; w /= w.x + w.y + w.z;
        }
        // first hit of a ray with the hull box, in the barge's own axes; -1 = miss
        float hitBox(vec3 o, vec3 d, vec3 b, out vec3 n) {
          vec3 m = 1.0 / (d + vec3(1e-6)), k = abs(m) * b, a = -m * o - k, z = -m * o + k;
          float near = max(max(a.x, a.y), a.z), far = min(min(z.x, z.y), z.z);
          n = -sign(d) * step(a.yzx, a.xyz) * step(a.zxy, a.xyz);
          return near > far || far < 0.0 ? -1.0 : max(near, 0.0);
        }
        vec3 hullPaint(vec3 p, vec3 n, float y) {
          vec3 c = mix(vec3(0.20, 0.045, 0.030), vec3(0.055, 0.062, 0.070), smoothstep(0.25, 0.45, y));
          return c * (0.35 + 1.5 * max(dot(n, uSunDir), 0.0));
        }`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
        if (!seaHere(vRest)) discard;
        float hull = hullDist(vPos.xz);
        if (hull < -0.9 && vPos.y < uHull.z - 0.3) discard;`)
      .replace('#include <map_fragment>', `
        float eye = length(vViewPosition);
        float px = max(length(dFdx(vRest)), length(dFdy(vRest)));
        vec4 s0 = texture2D(tSlope[0], vRest / TILE.x), s1 = texture2D(tSlope[1], vRest / TILE.y), s2 = texture2D(tSlope[2], vRest / TILE.z);
        // from higher up many copies of a tile show at once and line up in rows:
        // out there each patch of sea takes its own random piece of the waves
        // (three nearest corners of a triangle grid, blended)
        float far = smoothstep(450.0, 1500.0, eye), foamFar = 0.0;
        if (far > 0.0) {
          vec2 a = vec2(0.0), b = vec2(0.0);
          vec3 w; vec2 o[3];
          vec2 gx = dFdx(vRest), gy = dFdy(vRest);
          patches(vRest / 330.0, w, o);
          for (int i = 0; i < 3; i++) {
            mat2 m = turn(o[i].x);
            vec2 at = m * vRest / TILE.x + o[i];
            vec2 dx = m * gx / TILE.x, dy = m * gy / TILE.x;
            a += textureGrad(tSlope[0], at, dx, dy).xy * m * w[i];
            foamFar += textureGrad(tDisp[0], at, dx, dy).a * w[i];
          }
          float even = 1.0 / length(w); // waves in a seam stay as steep as beside it
          patches(vRest / 57.0 + 7.3, w, o);
          for (int i = 0; i < 3; i++) {
            mat2 m = turn(o[i].x);
            b += textureGrad(tSlope[1], m * vRest / TILE.y + o[i], m * gx / TILE.y, m * gy / TILE.y).xy * m * w[i];
          }
          // gusts roughen some water and leave some smooth, as on a real sea
          float puff = texture2D(uFoamTex, mat2(0.88, 0.47, -0.47, 0.88) * vRest / 5300.0).a + texture2D(uFoamTex, mat2(0.29, -0.96, 0.96, 0.29) * vRest / 1900.0 + 0.4).a;
          puff = mix(0.62, 1.38, smoothstep(0.75, 1.2, puff));
          s0.xy = mix(s0.xy, a * even * mix(1.0, puff, 0.5), far);
          s1.xy = mix(s1.xy, b / length(w) * puff, far);
        }
        // the same ripples again, turned and shrunk: cat's paws under a metre
        vec2 rr = mat2(0.80, 0.60, -0.60, 0.80) * vRest;
        vec2 s3 = mat2(0.80, -0.60, 0.60, 0.80) * texture2D(tSlope[2], rr / (TILE.z * 0.171)).xy;
        vec2 slope = s0.xy + s1.xy + s2.xy + s3 * 0.42 * exp(-eye / 60.0);
        vec4 tank = tankAt(vPos.xz);
        const float E = 0.8;
        vec2 tg = vec2(tankAt(vPos.xz + vec2(E, 0.0)).x - tankAt(vPos.xz - vec2(E, 0.0)).x, tankAt(vPos.xz + vec2(0.0, E)).x - tankAt(vPos.xz - vec2(0.0, E)).x) / (2.0 * E);
        slope += tg;
        // waves smaller than a pixel turn into roughness instead of flicker
        vec3 lod = log2(max(px * 256.0 / TILE, vec3(1e-3)));
        gLost = dot(clamp(lod / 6.0, 0.0, 1.0), vec3(0.0035, 0.013, 0.021));
        gN = normalize(vec3(-slope.x, 1.0, -slope.y));

        // ---- foam: breaking crests in the open sea, wash along the hull
        float f0 = mix(texture2D(tDisp[0], vRest / TILE.x).a, foamFar, far), f1 = texture2D(tDisp[1], vRest / TILE.y).a;
        float gust = texture2D(tDisp[0], vRest / TILE.x * 0.31 + 0.2).y; // breaks up the repeats
        float amount = f0 * 0.75 + f1 * 0.42 * smoothstep(-0.4, 0.7, gust + vLift * 0.6) + tank.z;
        vec2 fu = (vRest - uTank.xy) * 0.115;
        vec2 fw = 0.05 * vec2(sin(uSeaT * 0.31 + fu.y * 2.1), cos(uSeaT * 0.27 + fu.x * 1.7));
        float lace = texture2D(uFoamTex, fu + fw).r * 0.62 + texture2D(uFoamTex, fu * 3.7 - fw * 1.3).r * 0.38;
        // the last of a patch is thin strings, the fresh middle is solid white
        float cut = 1.0 - clamp(amount, 0.0, 1.0);
        gFoam = smoothstep(cut * 0.92, cut * 0.92 + 0.30, lace) * smoothstep(0.02, 0.16, amount);
        // from far off: the same torn edges, one size up, then a plain average
        float torn = texture2D(uFoamTex, fu * 0.23).r * 0.6 + texture2D(uFoamTex, fu * 0.61 + fw).r * 0.4;
        float farFoam = mix(smoothstep(cut * 0.78, cut * 0.78 + 0.35, torn) * smoothstep(0.02, 0.25, amount), amount * 0.55, clamp(px * 0.35 - 0.6, 0.0, 1.0));
        gFoam = mix(gFoam, farFoam, clamp(px * 1.5 - 0.2, 0.0, 1.0));
        gFoam = clamp(gFoam, 0.0, 1.0);
        float bubbles = clamp((amount - tank.z) * 0.16 + tank.z * 1.2, 0.0, 1.0); // air under the surface: milky green

        vec3 V = normalize(cameraPosition - vPos);
        // light through the thin top of a wave seen against the sun
        gSss = pow(max(dot(-V, normalize(uSunDir + vec3(0.0, -0.25, 0.0) - gN * 0.35)), 0.0), 3.0) * smoothstep(-0.2, 1.5, vLift + tank.x)
             + 0.10 * smoothstep(0.0, 1.6, vLift + tank.x);
        gSss *= mix(0.15, 1.0, exp(-eye / 260.0)); // from far off only the surface shows
        vec3 body = mix(vec3(0.0035, 0.020, 0.030), vec3(0.030, 0.145, 0.140), clamp(gSss * 1.0 + bubbles * 0.55, 0.0, 1.0));

        // sandy shallows, the colour of the photo's water where the two meet
        body = mix(body, vec3(0.060, 0.095, 0.080), 1.0 - smoothstep(600.0, 5200.0, coastAt(vRest).x));

        // hull seen down through the water
        vec3 inside = refract(-V, gN, 0.75);
        vec2 bp = toBarge(vPos.xz);
        vec2 bd = toBarge(uBarge.xy + inside.xz);
        vec3 bn;
        float deep = hitBox(vec3(bp.x, 0.0, bp.y), vec3(bd.x, inside.y, bd.y), vec3(uHull.x, 3.4, uHull.y), bn);
        if (deep >= 0.0 && hull > -0.5) body = mix(body, vec3(0.10, 0.045, 0.035), exp(-deep * 0.55) * 0.75);

        diffuseColor.rgb = mix(body * 1.6, vec3(0.86, 0.90, 0.91), gFoam);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(sqrt(clamp(0.0035 + gLost * 1.4, 0.0, 0.2)), 0.85, gFoam);')
      .replace('#include <normal_fragment_maps>', `
        vec3 fn = gN;
        if (gFoam > 0.01) {
          float b = texture2D(uFoamTex, fu * 9.0).g;
          fn = normalize(gN + vec3(dFdx(b), 0.0, dFdy(b)) * 0.8 * gFoam);
        }
        // never face away from the eye, or far waves sparkle black
        float facing = dot(fn, V);
        if (facing < 0.02) fn = normalize(fn + V * (0.02 - facing));
        normal = normalize((viewMatrix * vec4(fn, 0.0)).xyz);`)
      .replace('#include <lights_fragment_maps>', `
        #if defined( USE_ENVMAP )
          vec3 R = reflect(-V, fn);
          R.y = abs(R.y) + 0.015; // a ray into the next wave meets sky-lit water, much like the horizon
          R = normalize(R);
          ${sky ? 'vec3 mir = skyRadiance(R);' : 'vec3 mir = textureCubeUV(envMap, envMapRotation * R, max(material.roughness * 0.8, 0.06)).rgb * envMapIntensity;'}
          // barge, ship and flame in the mirror
          vec3 at = vec3(bp.x, vPos.y - 0.5 * (uHull.z + uHull.w), bp.y);
          vec2 rb = toBarge(uBarge.xy + R.xz);
          vec3 hn;
          float hit = hitBox(at, vec3(rb.x, R.y, rb.y), vec3(uHull.x + 2.0, 0.5 * (uHull.z - uHull.w) + 0.3, uHull.y), hn);
          float soft = clamp(1.0 - material.roughness * 1.4, 0.0, 1.0);
          if (hit >= 0.0 && hull > 0.0) mir = mix(mir, hullPaint(vPos, hn, vPos.y + R.y * hit - uHull.w), soft * exp(-hit / 24.0));
          else if (uShip.w > 0.0) {
            // steel cylinder: its mirrored side shows the sky again
            vec3 A = uShipAxis.xyz, o = vPos - uShip.xyz;
            float dA = dot(R, A), oA = dot(o, A);
            vec3 dp = R - A * dA, op = o - A * oA;
            float qa = dot(dp, dp), qb = dot(dp, op), qc = dot(op, op) - 20.3, disc = qb * qb - qa * qc;
            if (disc > 0.0 && qa > 1e-5) {
              float th = (-qb - sqrt(disc)) / qa, y = oA + th * dA;
              float in1 = smoothstep(-0.5, 0.5, y) * smoothstep(50.5, 47.0, y);
              if (th > 0.0 && in1 > 0.0) {
                vec3 sn = normalize(op + dp * th);
                vec3 steel = vec3(0.30, 0.32, 0.35) * (0.45 + 1.6 * max(dot(sn, uSunDir), 0.0));
                mir = mix(mir, steel, in1 * soft * smoothstep(0.0, 6.0, disc) * exp(-th / 260.0));
              }
            }
          }
          gGlow = vec3(0.0);
          if (uFlame.w > 0.0) {
            // the burning exhaust: a bright mirror streak and a warm wash
            vec3 fo = uFlame.xyz - vPos;
            float along = max(dot(fo, R), 0.0), miss = length(fo - R * along);
            gGlow = vec3(1.0, 0.45, 0.16) * uFlame.w * (26.0 * exp(-miss * miss / 60.0) * step(0.1, along) + 340.0 / (dot(fo, fo) + 500.0) * (0.12 + gFoam));
          }
          radiance += mir;
          iblIrradiance += getIBLIrradiance(normal);
        #endif`)
      .replace('#include <opaque_fragment>', `
        outgoingLight += gGlow * mix(pow(1.0 - max(dot(fn, V), 0.0), 4.0) * 0.8 + 0.02, 1.0, gFoam);
        // a glint can outshine the camera a thousand times; cap it or the glow turns to blocks
        outgoingLight = min(outgoingLight, vec3(5.0));
        ${sky ? `
        // A cloud takes the sun off the water but leaves the sky mirrored in it,
        // which is most of what the sea shows. The sky pass darkens whatever lies
        // under a cloud as if it were dry land (sky/pass.js), so undo that here.
        float lit = sunlit(vPos * 1e-3);
        // seen flat across the water, each far cloud's shadow is squeezed into a
        // ruled stripe: even them out with distance and keep only a hint
        float sun = mix(lit, 0.75, 0.94 * smoothstep(500.0, 3200.0, eye));
        outgoingLight = max(outgoingLight - (reflectedLight.directDiffuse + reflectedLight.directSpecular) * (1.0 - sun), vec3(0.0));
        // the shadow itself: a slightly deeper blue, its edge softer with distance.
        // The blur is long along the view, where shadows are squeezed the most
        float shade = 0.0, wide = 0.05 + eye * 2e-5;
        vec2 away = normalize(vPos.xz - cameraPosition.xz + 1e-3);
        for (int i = 0; i < 9; i++) {
          vec2 k = vec2(float(i / 3) - 1.0, float(i % 3) - 1.0);
          shade += sunlit(vPos * 1e-3 + vec3(away.x * k.x * 2.5 - away.y * k.y, 0.0, away.y * k.x * 2.5 + away.x * k.y) * wide) / 9.0;
        }
        outgoingLight *= mix(vec3(0.52, 0.64, 0.74), vec3(1.0), shade);
        outgoingLight /= mix(uShade, vec3(1.0), lit);` : ''}
        #include <opaque_fragment>`);
    if (!s.fragmentShader.includes('skyRadiance(R)') && !s.fragmentShader.includes('vec3 mir')) throw new Error('sea shader: three.js changed its chunks');
  };

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'Sea';
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.onBeforeRender = (renderer, scene, cam) => {
    const e = cam.matrixWorld.elements;
    const ty = Math.tan((cam.fov * Math.PI) / 360) / (cam.zoom || 1);
    u.uEye.value.setFromMatrixPosition(cam.matrixWorld);
    u.uEx.value.set(e[0], e[1], e[2]).multiplyScalar(ty * cam.aspect);
    u.uEy.value.set(e[4], e[5], e[6]).multiplyScalar(ty);
    u.uEz.value.set(-e[8], -e[9], -e[10]);
    const h = Math.max(u.uEye.value.y - SEA_Y, 0.3);
    // screen row where the sheet reaches its far end
    const reach = 22000 + 1.2 * Math.sqrt(2 * 6371000 * h); // just past the horizon
    const top = u.uEy.value.y > 1e-4 ? (-u.uEz.value.y - Math.abs(u.uEx.value.y) * 1.12 - h / reach) / u.uEy.value.y : 1.2;
    const low = -1.2 - Math.min(4 / h, 3) / Math.max(ty * 3, 0.3); // waves nearer than the frame can stand up into it
    u.uSpan.value.set(low, Math.min(Math.max(top, low), 1.2), (2.24 * ty * cam.aspect) / COLS, reach);
    mat.uniformsNeedUpdate = true;
  };
  /** 1 = solid; below 1 the planet's own sea shows through. */
  const setFade = (f) => {
    if (mat.transparent !== f < 1) { mat.transparent = f < 1; mat.needsUpdate = true; }
    mat.opacity = f;
  };
  return { mesh, uniforms: u, setFade };
}
