/* What is left when a flight goes wrong: a rolling ball of burning methane that
 * rises, cools to dark smoke and thins out. Marched through one sphere, so it
 * works on the ground, at sea and high up. Pure function of its age.
 * Drawn after sky and haze, which would paint over anything see-through. */
import * as THREE from 'three';
import { Pass } from 'three/addons/postprocessing/Pass.js';

export function createFireball() {
  const scene = new THREE.Scene();
  const u = {
    tDepth: { value: null }, uSize: { value: new THREE.Vector2() }, uLogFar: { value: 1 }, uFwd: { value: new THREE.Vector3() },
    uAge: { value: 0 }, uC: { value: new THREE.Vector3() }, uR: { value: 1 }, uSun: { value: new THREE.Vector3(0.5, 0.6, -0.6).normalize() },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.BackSide, depthTest: false,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `
      varying vec3 vW;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform float uAge, uR, uLogFar; uniform vec3 uC, uSun, uFwd; uniform sampler2D tDepth; uniform vec2 uSize;
      varying vec3 vW;
      float h(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float n(vec3 p) {
        vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      float fbm(vec3 p) { float s = 0.0, a = 0.5; for (int k = 0; k < 5; k++) { s += a * n(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
      // p in ball radii
      float body(vec3 p) {
        float roll = uAge * 0.55;
        float f = fbm(p * 2.6 + vec3(0.0, -roll, 3.0));
        return clamp((0.86 - length(p * vec3(1.0, 1.12, 1.0)) + (f - 0.5) * 1.35) * 4.0, 0.0, 1.0);
      }
      void main() {
        vec3 d = normalize(vW - cameraPosition), o = (cameraPosition - uC) / uR;
        float b = dot(o, d), c = dot(o, o) - 1.69, q = b * b - c;
        if (q <= 0.0) discard;
        q = sqrt(q);
        float t0 = max(-b - q, 0.0), t1 = -b + q;
        float floorY = -uC.y / uR; // the ground, or the sea
        if (d.y < -1e-4) t1 = min(t1, (floorY - o.y) / d.y);
        // whatever stands in front hides it (three's logarithmic depth)
        float w = exp2(texture2D(tDepth, gl_FragCoord.xy / uSize).r / uLogFar) - 1.0;
        t1 = min(t1, w / max(dot(d, uFwd), 1e-3) / uR);
        if (t1 <= t0) discard;
        const int N = 28;
        float dt = (t1 - t0) / float(N), T = 1.0;
        vec3 L = vec3(0.0);
        float t = t0 + dt * h(vec3(gl_FragCoord.xy, 1.0));
        float hot = exp(-uAge / 1.7), thin = exp(-max(uAge - 2.0, 0.0) / 5.0);
        for (int k = 0; k < N; k++, t += dt) {
          vec3 p = o + d * t;
          float m = body(p);
          if (m < 0.01) continue;
          float lit = 1.0 - 0.75 * body(p + uSun * 0.22);
          float e = clamp(hot * 1.7 - 0.55 * length(p) + (fbm(p * 5.0 - vec3(0.0, uAge, 0.0)) - 0.5) * 1.5, 0.0, 1.0);
          vec3 glow = mix(vec3(0.9, 0.10, 0.01), vec3(1.0, 0.62, 0.22), e) * e * e * 9.0;
          vec3 smoke = vec3(0.10, 0.09, 0.085) + vec3(0.62, 0.55, 0.48) * lit * 0.55;
          float a = 1.0 - exp(-m * dt * 9.0 * thin);
          L += T * a * (smoke * 0.55 + glow);
          T *= 1.0 - a;
          if (T < 0.01) break;
        }
        gl_FragColor = vec4(L, 1.0 - T);
      }`,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1.35, 24, 16), mat);
  mesh.name = 'Fireball';
  mesh.visible = false;
  mesh.frustumCulled = false;
  scene.add(mesh);

  class FirePass extends Pass {
    constructor(camera, sky) {
      super();
      this.camera = camera;
      this.sky = sky; // holds the scene's depth
      this.needsSwap = false;
    }
    render(renderer, writeBuffer, readBuffer) {
      if (!mesh.visible) return;
      u.tDepth.value = this.sky.depth;
      u.uSize.value.set(readBuffer.width, readBuffer.height);
      u.uLogFar.value = 1 / Math.log2(this.camera.far + 1);
      this.camera.getWorldDirection(u.uFwd.value);
      const clear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.setRenderTarget(readBuffer);
      renderer.render(scene, this.camera);
      renderer.autoClear = clear;
    }
  }

  /** burst: { age, size, x, y, z } or null. */
  function update(burst) {
    mesh.visible = !!burst && burst.age < 20;
    if (!mesh.visible) return;
    const { age, size, x, y, z } = burst;
    const r = size * (30 + 62 * (1 - Math.exp(-age / 0.7)) + 5 * age);
    u.uAge.value = age;
    u.uR.value = r;
    u.uC.value.set(x, Math.max(y, 0) + 0.45 * r + 7 * age, z);
    mesh.position.copy(u.uC.value);
    mesh.scale.setScalar(r);
    mesh.updateMatrixWorld();
  }
  return { update, makePass: (camera, sky) => new FirePass(camera, sky) };
}
