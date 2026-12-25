/* The landing flame meeting the deck: hot gas turned sideways into a flat,
 * streaming sheet, plus the light it throws on the barge. */
import * as THREE from 'three';

export function createBlast({ foamTex, seaT }) {
  const group = new THREE.Group();
  group.name = 'DeckFire';
  const u = { uPower: { value: 0 }, uT: seaT, uFoamTex: foamTex };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform float uT; uniform sampler2D uFoamTex; uniform float uPower;
      varying vec3 vP; varying float vH;
      attribute float layer;
      void main() {
        vec3 p = position;
        float r = length(p.xz), a = atan(p.z, p.x);
        // each layer of the sheet rides higher as it runs outward and curls up
        float n = texture2D(uFoamTex, vec2(a * 0.6366 + layer * 0.37, r * 0.02 - uT * 0.9)).r;
        p.y = 0.06 + layer * (0.35 + 0.11 * r) * (0.6 + 0.9 * n) * (0.5 + 0.5 * uPower);
        vP = vec3(r, a, layer); vH = n;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform float uT, uPower; uniform sampler2D uFoamTex;
      varying vec3 vP; varying float vH;
      void main() {
        #include <logdepthbuf_fragment>
        float r = vP.x, k = vP.z;
        // a whole number of repeats round the circle hides the seam
        vec2 q = vec2(vP.y / 6.2831853 * 4.0 + k * 0.31, r * 0.045 - uT * 1.9);
        float s = texture2D(uFoamTex, q).r * 0.6 + texture2D(uFoamTex, vec2(q.x * 3.0, q.y * 1.7 + 0.4)).b * 0.4;
        float reach = 19.0 * uPower + 0.01;
        float x = r / reach;
        float body = smoothstep(1.0, 0.15, x + (s - 0.45) * 0.9) * (1.0 - 0.55 * k);
        float heat = clamp(1.25 - x * 1.15 - k * 0.35 + (s - 0.4) * 0.5, 0.0, 1.0);
        vec3 c = mix(vec3(0.75, 0.10, 0.015), mix(vec3(1.0, 0.42, 0.08), vec3(1.0, 0.82, 0.55), smoothstep(0.55, 1.0, heat)), smoothstep(0.05, 0.6, heat));
        float a = body * (0.25 + 1.1 * s) * smoothstep(0.0, 0.12, uPower);
        gl_FragColor = vec4(c * a * (0.7 + 2.0 * heat * heat), 1.0);
      }`,
  });
  const N = 7;
  const pos = [];
  const lay = [];
  const idx = [];
  const RS = 18;
  const AS = 72;
  for (let k = 0; k < N; k++) {
    const base = pos.length / 3;
    for (let i = 0; i <= RS; i++) {
      for (let j = 0; j <= AS; j++) {
        const r = 0.4 + (i / RS) ** 1.3 * 23;
        const a = (j / AS) * Math.PI * 2 - Math.PI + 1e-4 * (j === 0 ? 1 : j === AS ? -1 : 0);
        pos.push(r * Math.cos(a), 0, r * Math.sin(a));
        lay.push(k / (N - 1));
        if (i && j) {
          const p = base + i * (AS + 1) + j;
          idx.push(p, p - 1, p - AS - 1, p - 1, p - AS - 2, p - AS - 1);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('layer', new THREE.Float32BufferAttribute(lay, 1));
  g.setIndex(idx);
  const fire = new THREE.Mesh(g, mat);
  fire.frustumCulled = false;
  fire.renderOrder = 5;
  group.add(fire);
  // always present: adding a light later would rebuild every material
  const lamp = new THREE.PointLight(new THREE.Color(1.0, 0.42, 0.13), 0, 420, 1.7);
  group.add(lamp);

  function update(power, lampPower, height, t) {
    fire.visible = power > 0.01;
    u.uPower.value = power;
    lamp.position.set(0, Math.min(Math.max(height * 0.45, 3.2), 60), 0.01);
    lamp.intensity = 5200 * lampPower * (1 + 0.08 * Math.sin(t * 41) + 0.05 * Math.sin(t * 67));
  }
  return { group, update };
}
