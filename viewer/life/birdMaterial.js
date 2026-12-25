/* Plumage: vertex colour plus feather detail worked out per pixel, so it stays
 * sharp however close the camera gets.  Barbs, shaft and worn edges on the flight
 * feathers, overlapping scales on the body, wet eyes, and sunlight glowing
 * through the wings when they are between the camera and the sun. */
import * as THREE from 'three';
import { POSE_GLSL } from './birdPose.js';
import { SPECIES, wingBones } from './birdModel.js';

function patchVertex(s, uniforms, normals) {
  Object.assign(s.uniforms, uniforms);
  s.vertexShader = s.vertexShader
    .replace('#include <common>', `#include <common>\n${POSE_GLSL}\nvec3 lifeP; varying vec4 vRig; varying vec4 vVane; varying vec2 vFeather;`)
    .replace('#include <begin_vertex>', `${normals ? '' : 'vec3 lifeN = vec3(0.0); lifeP = position; birdPose(lifeP, lifeN);'}\nvec3 transformed = lifeP; vRig = aRig; vVane = aVane; vFeather = uv;`);
  if (normals) {
    s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nlifeP = position; birdPose(lifeP, objectNormal);');
  }
}

const DETAIL = /* glsl */ `
  uniform vec3 uUnder; uniform float uFringe; uniform float uSize;
  varying vec4 vRig; varying vec4 vVane; varying vec2 vFeather;
  float lifeH = 0.0; float lifeSkin = 0.0; float lifeEye = 0.0; float lifeThin = 0.0;
  float lh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float ln(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(lh(i), lh(i + vec2(1, 0)), f.x), mix(lh(i + vec2(0, 1)), lh(i + vec2(1, 1)), f.x), f.y); }
  void plumage(inout vec3 col, bool front) {
    float kind = vRig.x;
    if (kind > 2.5) { lifeEye = 1.0; return; }
    if (kind > 1.5) {
      lifeSkin = 1.0;
      vec2 q = vFeather * vec2(26.0, 60.0);
      float n = ln(q) * 0.6 + ln(q * 2.7) * 0.4;
      lifeH = n * uSize * 0.00015; col *= 0.9 + 0.2 * n; return;
    }
    if (kind > 0.5) {
      float soft = 1.0 - smoothstep(0.8, 0.95, kind);
      float L = vVane.y, W = vVane.z, u = vFeather.x, v = vFeather.y;
      if (!front) col = mix(col, uUnder * (0.8 + 0.4 * dot(col, vec3(0.33))), vVane.w);
      float pitch = uSize * 0.0013;                                   // spacing of the barbs
      float x = (v * L + abs(u) * W * 0.45) / pitch;
      float keep = 1.0 - smoothstep(0.25, 0.7, fwidth(x));
      float barb = sin(x * 6.2832) * keep;
      float split = smoothstep(0.93, 1.0, ln(vec2(x * 0.09, floor(u * 1.5) * 7.0 + L * 91.0))) * smoothstep(0.35, 1.0, abs(u)); // small gaps in the vane
      float sw = max(0.05 * (1.0 - v * 0.75), fwidth(u) * 0.6);
      float shaft = (1.0 - 0.85 * soft) * (1.0 - smoothstep(sw * 0.4, sw, abs(u - 0.05)));
      float edge = smoothstep(0.72, 1.0, abs(u)) + smoothstep(0.9, 1.0, v);
      col *= 1.0 + 0.10 * barb - 0.4 * split;
      col = mix(col, col * 0.45 + vec3(0.05, 0.045, 0.04), shaft * 0.6);
      col = mix(col, col * 1.35 + vec3(0.05), clamp(edge, 0.0, 1.0) * uFringe * (1.0 - 0.6 * soft));
      col *= mix(mix(0.62, 0.86, soft), 1.0, smoothstep(0.0, 0.55, v));                // shaded where the next row covers it
      col *= 0.9 + 0.2 * ln(vec2(L * 517.0, W * 911.0) + vec2(v * 3.0, u));
      lifeH = (barb * 0.10 * pitch) + shaft * uSize * 0.0004; lifeThin = 1.0;
      return;
    }
    // body: soft contour feathers, combed back, with the odd edge showing
    vec2 q = vec2(vFeather.x * 44.0, vFeather.y * 70.0);
    q += (vec2(ln(q * 0.7), ln(q * 0.7 + 9.0)) - 0.5) * 1.3;          // no two rows line up
    float row = floor(q.y); q.x += mod(row, 2.0) * 0.5;
    vec2 cell = vec2(floor(q.x), row); vec2 f = fract(q) - vec2(0.5, 0.0);
    float d = length(vec2(f.x * 1.15, (1.0 - f.y) * 0.85));
    float keep = 1.0 - smoothstep(0.3, 0.9, max(fwidth(q.x), fwidth(q.y)));
    float rim = smoothstep(0.45, 1.0, d) * keep * lh(cell + 1.7);
    vec2 c1 = vec2(vFeather.x * 330.0 + ln(q * 0.8) * 3.0, vFeather.y * 46.0);
    float k1 = 1.0 - smoothstep(0.3, 0.9, fwidth(c1.x));
    float comb = (ln(c1) * 0.65 + ln(c1 * vec2(2.6, 1.7)) * 0.35 - 0.5) * k1; // fine strands lying along the body
    col *= 1.0 - 0.12 * rim * (0.6 + uFringe) + 0.20 * comb + 0.05 * (lh(cell + 3.0) - 0.5) * keep;
    lifeH = (comb * 0.8 - rim * 0.25) * uSize * 0.0004;
  }
`;

export function birdMaterials(key) {
  const sp = SPECIES[key];
  const { S, E, W } = wingBones(sp);
  const v3 = (a) => ({ value: new THREE.Vector3(...a) });
  const uniforms = {
    uS: v3(S), uE: v3(E), uW: v3(W), uUnder: { value: sp.colors.under },
    uFringe: { value: sp.colors.fringe }, uSize: { value: sp.span },
  };
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, side: THREE.DoubleSide, envMapIntensity: 0.75 });
  mat.name = `Bird_${key}`;
  mat.onBeforeCompile = (s) => {
    patchVertex(s, uniforms, true);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${DETAIL}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nplumage(diffuseColor.rgb, gl_FrontFacing);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.48, lifeSkin), 0.04, lifeEye);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
          vec3 r1 = cross(dy, normal), r2 = cross(normal, dx);
          float det = dot(dx, r1);
          vec3 g = sign(det) * (dFdx(lifeH) * r1 + dFdy(lifeH) * r2);
          normal = normalize(abs(det) * normal - g);
        }`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          reflectedLight.directDiffuse += lifeThin * 0.16 * max(dot(-normal, directionalLights[0].direction), 0.0) * directionalLights[0].color * sqrt(diffuseColor.rgb + 0.002) * vec3(1.0, 0.93, 0.82) * (0.25 + diffuseColor.rgb);
        #endif`);
  };
  mat.customProgramCacheKey = () => 'life-bird';
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide });
  depth.onBeforeCompile = (s) => patchVertex(s, uniforms, false);
  depth.customProgramCacheKey = () => 'life-bird-depth';
  return { mat, depth };
}
