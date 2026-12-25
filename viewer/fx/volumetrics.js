/* Post pass that ray-marches the flame and ground cloud through the finished
 * scene. Runs after RenderPass, reads its depth, renders at a fraction of
 * screen size and blends back with an edge-aware upsample. */
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { WALL_DIR } from './launchState.js';
import { NOISE_FRAG, MARCH_FRAG, COMPOSITE_FRAG } from './shaders.js';

const VERT = `out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const quadMat = (fragmentShader, uniforms) =>
  new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader, uniforms,
    depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
  });

export function makeNoise(renderer, size = 128) {
  const rt = new THREE.WebGL3DRenderTarget(size, size, size, { depthBuffer: false });
  const tx = rt.texture;
  tx.wrapS = tx.wrapT = tx.wrapR = THREE.RepeatWrapping;
  tx.minFilter = tx.magFilter = THREE.LinearFilter;
  tx.generateMipmaps = false;
  const fill = () => {
    const m = quadMat(NOISE_FRAG, { uZ: { value: 0 } });
    const q = new FullScreenQuad(m);
    const prev = renderer.getRenderTarget();
    for (let z = 0; z < size; z++) {
      m.uniforms.uZ.value = (z + 0.5) / size;
      renderer.setRenderTarget(rt, z);
      q.render(renderer);
    }
    renderer.setRenderTarget(prev);
    m.dispose();
    q.dispose();
  };
  fill();
  // A graphics reset wipes textures made on the GPU, and blank noise means no
  // smoke at all. three.js restores itself first, so refill just after.
  renderer.domElement.addEventListener('webglcontextrestored', () => setTimeout(fill, 0));
  tx.userData = { fill };
  return tx;
}

const v4 = () => new THREE.Vector4();
const plume = () => ({ inv: new THREE.Matrix4(), a: v4(), b: v4(), ring: [v4(), v4(), v4()], lit: v4(), gim: v4() });

export function makeFieldUniforms(noise) {
  const c = () => ({ value: new THREE.Color() });
  return {
    uNoise: { value: noise }, uWallDir: { value: WALL_DIR }, uBlast: { value: v4() }, uTime: { value: 0 },
    uCloud: { value: v4() }, uCloudB: { value: v4() }, uCloudC: { value: v4() },
    uP: { value: [plume(), plume()] },
    uNozzle: c(), uCore: c(), uAfter: c(), uEdge: c(), uHigh: c(), uGlow: c(),
    uProp: { value: v4() },
  };
}

export class VolumetricPass extends Pass {
  constructor(camera, field, { scale = 0.6, steps = 80, share = null } = {}) {
    super();
    this.camera = camera;
    this.scale = scale;
    this.active = false;
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    // a second view of the same flame and smoke shares every value; the ones
    // that belong to a camera are set again before each draw
    this.u = share || {
      ...field,
      tDepth: { value: null }, uCam: { value: new THREE.Vector3() },
      uCx: { value: new THREE.Vector3() }, uCy: { value: new THREE.Vector3() }, uCz: { value: new THREE.Vector3() },
      uLogFar: { value: 1 }, uSteps: { value: steps },
      uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1.45, 1.27, 1.02) },
      uSkyCol: { value: new THREE.Color(0.20, 0.265, 0.36) }, uGndCol: { value: new THREE.Color(0.12, 0.105, 0.085) },
      uFog: { value: new THREE.Color(0.65, 0.68, 0.72) }, uFogR: { value: new THREE.Vector2(950, 3600) },
      uJet: { value: [v4(), v4()] }, uJetB: { value: [v4(), v4()] },
    };
    this.march = new FullScreenQuad(quadMat(MARCH_FRAG, this.u));
    this.cu = {
      tScene: { value: null }, tFx: { value: this.rt.texture }, tDepth: { value: null },
      uTexel: { value: new THREE.Vector2() }, uLogFar: { value: 1 },
    };
    this.comp = new FullScreenQuad(quadMat(COMPOSITE_FRAG, this.cu));
  }

  setSize(w, h) {
    const W = Math.max(1, Math.round(w * this.scale));
    const H = Math.max(1, Math.round(h * this.scale));
    this.rt.setSize(W, H);
    this.cu.uTexel.value.set(1 / W, 1 / H);
  }

  setActive(on) {
    this.active = on;
    this.enabled = on; // costs nothing when there is no flame or smoke
  }

  render(renderer, writeBuffer, readBuffer) {
    const cam = this.camera;
    cam.updateMatrixWorld();
    const e = cam.matrixWorld.elements;
    const ty = Math.tan((cam.fov * Math.PI) / 360);
    this.u.uCam.value.setFromMatrixPosition(cam.matrixWorld);
    this.u.uCx.value.set(e[0], e[1], e[2]).multiplyScalar(ty * cam.aspect);
    this.u.uCy.value.set(e[4], e[5], e[6]).multiplyScalar(ty);
    this.u.uCz.value.set(-e[8], -e[9], -e[10]);
    // three's logarithmic depth: z = log2(1 + w) / log2(far + 1)
    this.u.uLogFar.value = this.cu.uLogFar.value = 1 / Math.log2(cam.far + 1);
    this.u.tDepth.value = this.cu.tDepth.value = readBuffer.depthTexture;
    renderer.setRenderTarget(this.rt);
    this.march.render(renderer);
    this.cu.tScene.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.comp.render(renderer);
  }

  dispose() {
    this.rt.dispose();
    this.march.material.dispose();
    this.comp.material.dispose();
  }
}
