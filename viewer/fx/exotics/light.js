/* Things made of light, in the frame of a ship: additive surfaces drawn after the
 * sky and the haze, which would paint over anything see-through. Each one looks
 * up the scene's depth itself, so a hull or the ground still hides it. */
import * as THREE from 'three';

/** Shared by all of them: what the camera of the moment looks like. */
export const view = { tDepth: { value: null }, uSize: { value: new THREE.Vector2(1, 1) }, uLogFar: { value: 1 }, uT: { value: 0 } };

const NOISE = `
float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
float h(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float n(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }`;
const HEAD = `varying vec3 vP, vE, vN; varying vec2 vUv; uniform float uT, uK, uLogFar, uSoft; uniform vec2 uSize; uniform sampler2D tDepth;`;

/** body: GLSL that sets `vec3 c`. It may use vP (local place), vUv, f (1 facing
 *  the eye, 0 edge on), uT, uK (strength) and any uniform in `more`. */
export function light(geometry, body, { more = {}, soft = 1, flat = false, vertex = '', back = false } = {}) {
  const u = { ...view, uK: { value: 0 }, uSoft: { value: soft } };
  let decl = '';
  for (const [k, v] of Object.entries(more)) {
    u[k] = { value: v };
    decl += `uniform ${typeof v === 'number' ? 'float' : v.isVector2 ? 'vec2' : v.isVector4 ? 'vec4' : 'vec3'} ${k};\n`;
  }
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true, side: back ? THREE.BackSide : THREE.DoubleSide,
    vertexShader: `${HEAD}\n${decl}${NOISE}
      void main() {
        vec3 p = position; vUv = uv; ${vertex}
        vP = p; vN = normalMatrix * normal;
        vec4 mv = ${flat ? 'modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0) + vec4(p.xy * length(modelMatrix[0].xyz), 0.0, 0.0)' : 'modelViewMatrix * vec4(p, 1.0)'};
        vE = mv.xyz; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `${HEAD}\n${decl}${NOISE}
      void main() {
        float room = exp2(texture2D(tDepth, gl_FragCoord.xy / uSize).r / uLogFar) - 1.0 + vE.z;
        if (room <= 0.0) discard;
        float f = abs(dot(normalize(vN), normalize(vE)));
        vec3 c = vec3(0.0);
        ${body}
        gl_FragColor = vec4(max(c, 0.0) * uK * smoothstep(0.0, uSoft, room), 0.0);
      }`,
  });
  const m = new THREE.Mesh(geometry, mat);
  m.frustumCulled = false;
  m.u = u;
  /** Strength; at nothing it is not drawn at all. */
  m.set = (k) => { u.uK.value = k; m.visible = k > 0.002; };
  m.set(0);
  return m;
}

/** Round glow that always faces the camera. size in metres. */
export function flare(size, rgb, power = 2.4) {
  const m = light(new THREE.PlaneGeometry(2, 2), `float r = length(vP.xy); c = uRgb * (pow(max(1.0 - r, 0.0), ${power.toFixed(2)}) + 0.9 * exp(-r * r * 90.0));`, { more: { uRgb: new THREE.Vector3(...rgb) }, flat: true, soft: size * 0.25 });
  m.scale.setScalar(size);
  return m;
}

/** Body of revolution through [radius, y] points. */
export const spun = (pts, seg = 96) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 0.001), y)), seg);

/** Glowing air in front of a ship that falls tail first: a bowl under the base
 *  whose fire runs up past the sides. */
export function bowShock(R, H, low = 0) {
  const pts = Array.from({ length: 44 }, (_, i) => { const u = i / 43; return [R * 1.75 * Math.sqrt(u) * (1 + 0.15 * u), low - 0.34 * R + u * u * H * 0.8]; });
  return light(spun(pts), `
    float up = (vP.y - ${(low - 0.34 * R).toFixed(2)}) / ${(H * 0.8).toFixed(2)}, a = atan(vP.x, vP.z);
    float s = n(vec3(a * 5.0, vP.y * 0.10 - uT * 7.0, 1.0)) * 0.6 + n(vec3(a * 14.0, vP.y * 0.22 - uT * 13.0, 5.0)) * 0.4;
    float edge = 0.22 + 1.4 * pow(1.0 - f, 2.2);
    vec3 hot = mix(vec3(1.0, 0.66, 0.50), vec3(1.0, 0.24, 0.16), smoothstep(0.0, 0.25, up));
    c = mix(hot, vec3(0.75, 0.16, 0.34), smoothstep(0.2, 0.9, up)) * edge * (0.35 + 1.1 * s) * pow(max(1.0 - up, 0.0), 1.6) * 2.4;`, { soft: 2 });
}
