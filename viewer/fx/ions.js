/* The light of Heliotrope's ion engines: a soft shine on the skin round each
 * line, a short fan of glowing gas where it fires, and the halo a lens puts
 * round anything that bright. Nothing lingers: the only
 * streak is the blur of a camera's shutter while the ship turns. Which engine
 * fires, and how hard, comes from ships/ions.js. A picture is a pure function
 * of the flight.
 * Also the flash that fills the view when the main engine first lights.
 * Drawn after sky and haze, which would paint over anything see-through. */
import * as THREE from 'three';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { TUNE } from './tuning.js';
import { ENGINES, COUNT, ION, fire, idle } from '../ships/ions.js';

const D2R = Math.PI / 180;
const FANS = [[-0.30, 0.45], [-0.14, 0.8], [0, 1], [0.14, 0.8], [0.30, 0.45]]; // tilt and weight
const REACH = 5; // metres, a jet at full glow
const HALO = 13; // metres out from a line to where its halo ends
const SPOTS = 4; // soft discs in a row that make up one engine's halo
const SHUTTER = 1 / 30; // seconds
const BLUR = 5; // pictures of a turning jet in that time
const clamp = (v, a = 0, b = 1) => Math.min(Math.max(v, a), b);

const ROOM = 'uniform sampler2D tDepth; uniform vec2 uSize; uniform float uLogFar; varying float vZ;\nfloat room() { return exp2(texture2D(tDepth, gl_FragCoord.xy / uSize).r / uLogFar) - 1.0 - vZ; }';
const PAINT = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, premultipliedAlpha: true };

/* Strips on the hull (v across the line) and fans standing out from it (v along
 * the jet), all in the ship's own frame. */
function shapes(hullAt) {
  const skin = { p: [], uv: [], id: [], ix: [] };
  const jet = { p: [], uv: [], id: [], w: [], ix: [] };
  const at = (e, u) => [e.kind === 'ring' ? e.a + u * e.half : e.a, e.kind === 'ring' ? e.y : e.y + u * e.half];
  const grid = (o, n, m, put) => {
    const base = o.p.length / 3;
    for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) put((i / n) * 2 - 1, j / m);
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const k = base + i * (m + 1) + j; o.ix.push(k, k + m + 1, k + 1, k + 1, k + m + 1, k + m + 2); }
  };
  for (const e of ENGINES) {
    const ring = e.kind === 'ring';
    grid(skin, 14, 6, (u, v) => {
      const [a0, y0] = at(e, u * 1.12);
      const s = (v * 2 - 1) * 1.3;
      const y = ring ? y0 + s : y0;
      const r = hullAt(y) + 0.05;
      const a = ring ? a0 : a0 + s / Math.max(r, 0.4);
      skin.p.push(r * Math.sin(a), y, r * Math.cos(a));
      skin.uv.push(u * 1.12, v * 2 - 1);
      skin.id.push(e.id);
    });
    for (const [tilt, w] of FANS) {
      grid(jet, 14, 4, (u, v) => {
        const [a, y] = at(e, u * (1 + 0.12 * v));
        const r = hullAt(Math.min(y, 61)) + 0.02;
        const out = v * REACH;
        const [dir, up] = ring ? [a, Math.tan(tilt)] : [a + tilt, 0];
        jet.p.push(r * Math.sin(a) + out * Math.sin(dir), y + out * up, r * Math.cos(a) + out * Math.cos(dir));
        jet.uv.push(u, v);
        jet.id.push(e.id);
        jet.w.push(w);
      });
    }
  }
  // the halo: discs that face the camera, close enough together to read as one glow
  const halo = { p: [], uv: [], id: [], w: [], ix: [] };
  for (const e of ENGINES) {
    for (let k = 0; k < SPOTS; k++) {
      const [a, y] = at(e, ((k + 0.5) / SPOTS) * 2 - 1);
      const r = hullAt(Math.min(y, 61)) + 0.3;
      const base = halo.p.length / 3;
      for (const c of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        halo.p.push(r * Math.sin(a), y, r * Math.cos(a));
        halo.uv.push(...c);
        halo.id.push(e.id);
        halo.w.push((e.half * (e.kind === 'ring' ? r : 1)) / (3 * SPOTS)); // as much light as it is long
      }
      halo.ix.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
  }
  const geo = (o) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(o.uv, 2));
    g.setAttribute('aIon', new THREE.Float32BufferAttribute(o.id, 1));
    if (o.w) g.setAttribute('aW', new THREE.Float32BufferAttribute(o.w, 1));
    g.setIndex(o.ix);
    return g;
  };
  return { skin: geo(skin), jet: geo(jet), halo: geo(halo) };
}

export function createIonLight(ship) {
  const scene = new THREE.Scene();
  const frame = new THREE.Group(); // stands where the ship stands
  frame.matrixAutoUpdate = false;
  scene.add(frame);
  const shared = { tDepth: { value: null }, uSize: { value: new THREE.Vector2(1, 1) }, uLogFar: { value: 1 }, uT: { value: 0 } };
  const u = { ...shared, uIon: { value: new Float32Array(COUNT) }, uIdle: { value: 0 }, uThin: { value: 0 }, uShare: { value: 1 } };
  const { skin, jet, halo } = shapes(ship.hullAt);

  const own = `attribute float aIon; uniform float uIon[${COUNT}]; varying float vI, vZ; varying vec2 vUv;`;
  const shine = new THREE.Mesh(skin, new THREE.ShaderMaterial({
    ...PAINT, uniforms: u,
    vertexShader: `${own} varying float vF;
      void main() { vUv = uv; vI = uIon[int(aIon + 0.5)]; vec4 mv = modelViewMatrix * vec4(position, 1.0); vZ = -mv.z;
        vF = dot(normalize(normalMatrix * vec3(position.x, 0.0, position.z)), normalize(-mv.xyz)); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `${ROOM} varying float vI, vF; varying vec2 vUv; uniform float uIdle;
      void main() {
        if (vF < 0.0 || room() < -0.12) discard; // the far side of the hull
        float d = abs(vUv.y), end = 1.0 - smoothstep(0.86, 1.12, abs(vUv.x));
        float rim = (1.0 - smoothstep(0.6, 1.0, d)) * end;
        float near = exp(-d * 9.0), wide = exp(-d * 2.6);
        vec3 c = vec3(0.05, 1.0, 0.76) * (vI * (1.1 * near + 0.42 * wide) + uIdle * (0.014 * near + 0.0025 * wide));
        gl_FragColor = vec4(c * rim * smoothstep(0.0, 0.25, vF), 0.0);
      }`,
  }));
  const jets = new THREE.Mesh(jet, new THREE.ShaderMaterial({
    ...PAINT, uniforms: u,
    vertexShader: `${own} attribute float aW; varying float vW, vId;
      void main() { vUv = uv; vI = uIon[int(aIon + 0.5)]; vW = aW; vId = aIon; vec4 mv = modelViewMatrix * vec4(position, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `${ROOM} varying float vI, vW, vId; varying vec2 vUv; uniform float uT, uThin, uShare;
      float h(float x) { return fract(sin(x * 91.7) * 4371.5); }
      float n(float x) { float i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h(i), h(i + 1.0), f); }
      void main() {
        float free = room();
        if (vI < 0.004 || free < 0.0) discard;
        float v = vUv.y / (0.25 + 0.75 * vI);
        if (v > 1.0) discard;
        float side = 1.0 - smoothstep(0.55, 1.0, abs(vUv.x));
        float grain = 0.72 + 0.56 * n(vUv.x * 13.0 + vId * 7.0 + uT * 1.7) * (0.6 + 0.4 * n(vUv.x * 41.0 - uT * 5.0));
        float body = exp(-v * 9.0) * 0.95 + exp(-v * 3.2) * mix(0.20, 0.13, uThin);
        vec3 c = mix(vec3(0.03, 0.72, 0.62), vec3(0.30, 1.0, 0.86), exp(-v * 12.0));
        gl_FragColor = vec4(c * body * side * grain * vI * vW * uShare * (1.0 - v) * smoothstep(0.0, 0.5, free + 0.3), 0.0);
      }`,
  }));
  // light spread inside the lens, so nothing hides it but what hides the engine itself
  const glare = new THREE.Mesh(halo, new THREE.ShaderMaterial({
    ...PAINT, uniforms: u,
    vertexShader: `${own.replace('varying float vI, vZ;', 'varying float vI;')} attribute float aW;
      uniform sampler2D tDepth; uniform float uLogFar;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0), mid = projectionMatrix * mv;
        float facing = dot(normalize(normalMatrix * vec3(position.x, 0.0, position.z)), normalize(-mv.xyz));
        vec2 at = mid.xy / mid.w * 0.5 + 0.5;
        float free = exp2(texture2D(tDepth, clamp(at, 0.0, 1.0)).r / uLogFar) - 1.0 + mv.z;
        float seen = at == clamp(at, 0.0, 1.0) ? smoothstep(-3.0, -0.5, free) : 1.0;
        vI = uIon[int(aIon + 0.5)] * aW * smoothstep(-0.35, 0.35, facing) * seen;
        vI *= clamp(-mv.z / 100.0, 0.35, 1.0); // a lens spreads light over its picture, not over metres: close up there is less of it on the hull
        mv.xy += uv * ${HALO.toFixed(1)};
        gl_Position = vI < 0.002 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
      }`,
    fragmentShader: `varying float vI; varying vec2 vUv;
      void main() {
        float r = length(vUv);
        if (r > 1.0) discard;
        float edge = 1.0 - r * r;
        gl_FragColor = vec4(vec3(0.03, 0.80, 0.66) * vI * (0.15 * exp(-r * 3.6)) * edge * edge, 0.0);
      }`,
  }));
  frame.add(shine, jets, glare);

  // first light of the main engine: more than an eye or a lens can take in
  const blind = { uAt: { value: new THREE.Vector3() }, uWide: { value: 1 }, uFlash: { value: 0 } };
  const flash = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    ...PAINT, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, uniforms: blind,
    vertexShader: 'varying vec2 vUv; void main() { vUv = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `varying vec2 vUv; uniform vec3 uAt; uniform float uWide, uFlash;
      void main() {
        float r = length((vUv - uAt.xy) * vec2(uWide, 1.0));
        vec3 c = vec3(0.0, 0.66, 0.50) * (1.0 + uAt.z * 1.5 * exp(-r * 2.0)) + vec3(0.5, 1.0, 0.95) * uAt.z * 5.0 * exp(-r * r * 30.0);
        gl_FragColor = vec4(c * uFlash, 0.94 * uFlash); // it drowns out the rest, so the colour stays pure
      }`,
  }));
  scene.add(flash);
  let first = 0; // how much of it there is now
  const eye = new THREE.Vector3();
  /** The same flash for each camera: weaker from far off, brightest at the engine. */
  function dazzle(camera) {
    flash.visible = first > 0.002;
    if (!flash.visible) return;
    eye.set(0, 0, 0).applyMatrix4(frame.matrix).applyMatrix4(camera.matrixWorldInverse);
    const far = eye.length();
    const ahead = eye.z < -0.1;
    eye.applyMatrix4(camera.projectionMatrix);
    blind.uAt.value.set(eye.x, eye.y, ahead ? 1 : 0);
    blind.uWide.value = camera.aspect || 1;
    blind.uFlash.value = first * Math.min((900 / far) ** 2, 1 / Math.max(first, 1));
  }

  for (const m of [shine, jets, glare, flash]) m.frustumCulled = false;
  // the blur of a camera's shutter while the ship turns: the same jets a moment ago
  const past = Array.from({ length: BLUR - 1 }, () => {
    const g = new THREE.Group();
    g.matrixAutoUpdate = false;
    const m = new THREE.Mesh(jet, jets.material);
    m.frustumCulled = false;
    g.add(m);
    scene.add(g);
    return g;
  });
  const now = new Float32Array(COUNT);
  const [q, turn] = [new THREE.Quaternion(), new THREE.Quaternion()];
  const mid = new THREE.Vector3();
  const back = new THREE.Matrix4();
  const shift = new THREE.Matrix4();
  const EAST = new THREE.Vector3(1, 0, 0);
  const SOUTH = new THREE.Vector3(0, 0, 1);
  const facing = (s, o) => o.setFromAxisAngle(SOUTH, -s.pitch * D2R).multiply(new THREE.Quaternion().setFromAxisAngle(EAST, (s.side || 0) * D2R));

  /** Only the turning blurs: the camera moves along with the ship. */
  function blur(t, s, at, lit) {
    facing(s, q);
    const moved = lit && facing(at(t - SHUTTER), turn).angleTo(q) * 30 > 0.1; // metres at the tip
    u.uShare.value = moved ? 1 / BLUR : 1;
    mid.set(0, ION.mid, 0).applyMatrix4(frame.matrix);
    past.forEach((g, k) => {
      g.visible = moved;
      if (!moved) return;
      facing(at(t - (SHUTTER * (k + 1)) / BLUR), turn).multiply(q.clone().invert());
      back.makeTranslation(mid.x, mid.y, mid.z).multiply(shift.makeRotationFromQuaternion(turn)).multiply(shift.makeTranslation(-mid.x, -mid.y, -mid.z));
      g.matrix.multiplyMatrices(back, frame.matrix);
    });
  }

  let dark = 0.3;
  let held = null; // a wish to show whatever the flight does, for pictures
  /** s: the ship now. at: the ship at any show time. */
  function update(t, s, at) {
    const w = held || s.ion;
    const lit = !idle(w) && !s.lost;
    if (lit) fire(w, now);
    else now.fill(0);
    u.uIon.value.set(ship.setIons(now, dark));
    u.uIdle.value = dark;
    first = s.lost || !TUNE.flame.on ? 0 : (s.firstLight || 0) * TUNE.flame.flash;
    u.uThin.value = 1 - Math.exp(-Math.max(s.alt, 0) / 7600);
    shared.uT.value = t;
    jets.visible = glare.visible = lit;
    ship.group.updateWorldMatrix(true, false);
    frame.matrix.copy(ship.group.matrixWorld);
    frame.visible = !s.lost;
    blur(t, s, at, lit);
    scene.updateMatrixWorld(true);
  }

  class IonPass extends Pass {
    constructor(camera, sky) {
      super();
      this.camera = camera;
      this.sky = sky; // holds the scene's depth
      this.needsSwap = false;
    }
    render(renderer, writeBuffer, readBuffer) {
      shared.tDepth.value = this.sky.depth;
      shared.uSize.value.set(readBuffer.width, readBuffer.height);
      shared.uLogFar.value = 1 / Math.log2(this.camera.far + 1);
      dazzle(this.camera);
      const clear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.setRenderTarget(readBuffer);
      renderer.render(scene, this.camera);
      renderer.autoClear = clear;
    }
  }
  return {
    update, makePass: (camera, sky) => new IonPass(camera, sky),
    /** How dark it is round the ship: 0 a bright day, about 1 from dusk on. */
    setSky(light, look) {
      const sum = (c) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
      const sun = (sum(light.sunColor) * Math.max(light.sunDir.y, 0)) / Math.PI;
      const grey = clamp((look.cloud - 0.5) / 0.4); // behind thick cloud
      const low = 1 - clamp((sun * (1 - 0.85 * grey) + sum(light.ambient) * (1 - 0.5 * grey) - 0.02) / 0.42) ** 0.6;
      dark = low * (1 + 3 * (1 - low)); // on a grey day it takes more to be seen at all
    },
    hold(w) { held = w; },
    get state() { return { dark, glow: [...u.uIon.value], flash: first }; },
  };
}
