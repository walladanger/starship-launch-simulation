/* Post pass that ray-marches the flame and ground cloud through the finished
 * scene. Runs after RenderPass, reads its depth, renders at a fraction of
 * screen size and blends back with an edge-aware upsample. */
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { WALL_DIR } from './launchState.js';
import { SmokeVolume, cloudBox } from './smokeVolume.js';
import { mistBoxes } from './mist.js';
import { gasUniforms } from './gas.js';
import { NOISE_FRAG, MARCH_FRAG, STEADY_FRAG, MEAN_FRAG, COMPOSITE_FRAG } from './shaders.js';

const VERT = `out vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const quadMat = (fragmentShader, uniforms, defines = {}) =>
  new THREE.ShaderMaterial({
    defines,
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

const frustum = new THREE.Frustum();
const mat = new THREE.Matrix4();
const box = new THREE.Box3();
const at = new THREE.Vector3();
const far = new THREE.Vector3();
const SLOW = typeof location !== 'undefined' && /[?&]fxfull=1/.test(location.search); // full formulas live, to compare

const v4 = () => new THREE.Vector4();
const plume = () => ({ inv: new THREE.Matrix4(), a: v4(), b: v4(), ring: [v4(), v4(), v4()], lit: v4(), gim: v4(), c: v4(), eng: [v4(), v4(), v4()] });

export function makeFieldUniforms(noise) {
  const c = () => ({ value: new THREE.Color() });
  return {
    uNoise: { value: noise }, uWallDir: { value: WALL_DIR }, uBlast: { value: v4() }, uSplash: { value: 0 }, uTime: { value: 0 },
    uCloud: { value: v4() }, uCloudB: { value: v4() }, uCloudC: { value: v4() },
    uMist: { value: v4() }, uMistB: { value: v4() }, uMistL: { value: [v4(), v4()] }, uPull: { value: v4() }, uSpray: { value: v4() },
    ...gasUniforms(),
    uVol: { value: null }, uShade: { value: null }, uVLo: { value: new THREE.Vector3() }, uVSpan: { value: new THREE.Vector3(1, 1, 1) },
    uLayA: { value: [v4(), v4()] }, uLayB: { value: [v4(), v4()] },
    uP: { value: [plume(), plume()] },
    uNozzle: c(), uCore: c(), uAfter: c(), uEdge: c(), uHigh: c(), uGlow: c(),
    uProp: { value: v4() }, uTint: { value: v4() }, uShock: { value: v4() },
    // set from the effects menu (tuning.js); all 1 in the normal look
    uTuneA: { value: new THREE.Vector4(1, 1, 1, 1) }, uTuneB: { value: new THREE.Vector4(1, 1, 1, 1) }, uTuneC: { value: new THREE.Vector3(1, 1, 1) }, uTuneD: { value: new THREE.Vector4(1, 0, 0, 0) },
    uWave: { value: v4() }, uWaveB: { value: v4() }, uWaveC: { value: new THREE.Vector3() },
  };
}

export class VolumetricPass extends Pass {
  constructor(camera, field, { scale = 0.6, steps = 80, share = null } = {}) {
    super();
    this.camera = camera;
    this.scale = this.wanted = this.asked = scale;
    this.adapts = true; // pace() may lower the sharpness
    this.held = 0;
    this.avg = 0;
    this.active = false;
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, count: 2 });
    this.rt.textures[1].minFilter = this.rt.textures[1].magFilter = THREE.NearestFilter;
    this.past = [0, 1].map(() => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }));
    this.live = false; // set for playback on screen; recorded frames must not depend on the one before
    this.shots = 4; // a recorded frame averages this many marches
    this.fresh = true;
    this.toShip = new THREE.Matrix4();
    // a second view of the same flame and smoke shares every value; the ones
    // that belong to a camera are set again before each draw
    this.u = share || {
      ...field,
      uFrame: { value: 0 },
      uHull: { value: new THREE.Vector3(4.5, 35.7, 50.3) }, uFlapA: { value: v4() }, uFlapF: { value: v4() },
      uQ: { value: v4() }, uQRot: { value: new THREE.Matrix3() }, uQDir: { value: new THREE.Vector3(0, 0, -1) }, uQCam: { value: new THREE.Vector3() },
      uHide: { value: v4() },
      tDepth: { value: null }, uCam: { value: new THREE.Vector3() },
      uCx: { value: new THREE.Vector3() }, uCy: { value: new THREE.Vector3() }, uCz: { value: new THREE.Vector3() },
      uLogFar: { value: 1 }, uSteps: { value: steps },
      uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1.45, 1.27, 1.02) },
      uSkyCol: { value: new THREE.Color(0.20, 0.265, 0.36) }, uGndCol: { value: new THREE.Color(0.12, 0.105, 0.085) },
      uFog: { value: new THREE.Color(0.65, 0.68, 0.72) }, uFogR: { value: new THREE.Vector2(950, 3600) },
      uJet: { value: [v4(), v4()] }, uJetB: { value: [v4(), v4()] },
    };
    this.march = new FullScreenQuad(quadMat(MARCH_FRAG, this.u));
    this.quick = new FullScreenQuad(quadMat(MARCH_FRAG, this.u, { FAST: 1 })); // live view: smoke read from a grid
    this.gas = new FullScreenQuad(quadMat(MARCH_FRAG, this.u, { FAST: 1, GAS: 1 })); // smoke from the gas simulation
    this.hide = new THREE.Vector4(); // part of this picture another one covers, 0..1 from the bottom left
    this.drawn = false;
    const v3 = () => ({ value: new THREE.Vector3() });
    this.su = {
      tNow: { value: this.rt.textures[0] }, tDist: { value: this.rt.textures[1] }, tPast: { value: null },
      uTexel: { value: new THREE.Vector2() }, uKeep: { value: 0 },
      uCam: this.u.uCam, uCx: this.u.uCx, uCy: this.u.uCy, uCz: this.u.uCz,
      uPCam: v3(), uPCx: v3(), uPCy: v3(), uPCz: v3(),
    };
    this.steady = new FullScreenQuad(quadMat(STEADY_FRAG, this.su));
    this.mean = new FullScreenQuad(quadMat(MEAN_FRAG, { tNow: this.su.tNow, tPast: this.su.tPast, uKeep: this.su.uKeep }));
    this.cu = {
      tScene: { value: null }, tFx: { value: null }, tDepth: { value: null },
      uTexel: { value: new THREE.Vector2() }, uLogFar: { value: 1 },
      tDist: { value: this.rt.textures[1] }, uCam: this.u.uCam, uCx: this.u.uCx, uCy: this.u.uCy, uCz: this.u.uCz,
      uWave: this.u.uWave, uWaveB: this.u.uWaveB, uWaveC: this.u.uWaveC,
    };
    this.comp = new FullScreenQuad(quadMat(COMPOSITE_FRAG, this.cu));
  }

  /** Draw everything once, tiny, while loading: a shader this size takes the
   *  driver a while to build, which would otherwise freeze the picture at the
   *  moment the first smoke appears. */
  warm(renderer) {
    const prev = renderer.getRenderTarget();
    const sim = this.u.uGas.value > 0;
    if (!sim) {
      this.u.volume ||= new SmokeVolume(renderer, this.u);
      this.u.volume.warm(renderer);
    }
    for (const q of sim ? [this.march, this.gas] : [this.march, this.quick]) {
      renderer.setRenderTarget(this.rt);
      q.render(renderer);
    }
    renderer.setRenderTarget(this.past[0]);
    this.steady.render(renderer);
    renderer.setRenderTarget(prev);
  }

  setSize(w, h) {
    this.w = w;
    this.h = h;
    const W = Math.max(1, Math.round(w * this.scale));
    const H = Math.max(1, Math.round(h * this.scale));
    this.rt.setSize(W, H);
    this.past.forEach((r) => r.setSize(W, H));
    this.fresh = true;
    this.cu.uTexel.value.set(1 / W, 1 / H);
    this.su.uTexel.value.set(1 / W, 1 / H);
  }

  /** Takes effect at the next setSize. */
  setQuality({ scale, adapts }) {
    this.scale = this.wanted = this.asked = scale;
    this.adapts = adapts;
    this.settled = false;
    this.before = null;
    this.held = this.avg = 0;
  }

  /** Called every live frame. Trades smoke sharpness for a steady frame rate:
   *  slow, clear-cut steps, because every change of size shows a little. */
  pace(dt) {
    if (!this.adapts || !this.active || this.settled || !this.drawn || !(dt < 0.25)) return;
    this.avg = this.avg ? this.avg + (dt - this.avg) * 0.04 : dt;
    if (++this.held < 50) return;
    if (this.before && this.avg > this.before.avg * 0.95) {
      // less smoke detail did not help, so something else is the limit
      this.scale = this.before.scale;
      this.settled = true;
      this.setSize(this.w, this.h);
      return;
    }
    this.before = null;
    const slow = this.avg > 1 / 45;
    const fast = this.avg < 1 / 57;
    const next = slow ? Math.max(this.scale * 0.85, 0.28) : fast ? Math.min(this.scale * 1.08, this.wanted) : this.scale;
    if (next === this.scale) return;
    // a size that proved too slow is not tried again
    if (slow) this.before = { avg: this.avg, scale: this.scale };
    if (slow) this.wanted = Math.min(this.wanted, this.scale * 0.93);
    this.scale = next;
    this.held = 0;
    this.avg = 0;
    this.setSize(this.w, this.h);
  }

  setActive(on) {
    if (on && !this.active) this.fresh = true;
    this.active = on;
    this.enabled = on; // costs nothing when there is no flame or smoke
  }

  /** Whether any flame, smoke, smoke shadow, cold mist, deluge spray or shockwave
   *  can be in this camera's picture. */
  inView() {
    const { u, camera: cam } = this;
    this.smoke = false;
    if (u.uQ.value.x > 0) return true;
    frustum.setFromProjectionMatrix(mat.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    if (u.uCloud.value.z > 0.001) {
      if (u.uGas.value) box.max.copy(box.min.copy(u.uGLo.value)).add(u.uGSpan.value);
      else cloudBox(u.uCloud.value, u.uCloudC.value, box.min, box.max);
      // its shadow falls away from the sun, 190 m at most
      const s = u.uSun.value;
      at.copy(box.min).addScaledVector(s, -190).setY(0);
      far.copy(box.max).addScaledVector(s, -190).setY(0);
      box.expandByPoint(at).expandByPoint(far);
      this.smoke = frustum.intersectsBox(box);
      if (this.smoke) return true;
    }
    if (u.uWave.value.x > 0.001) return true; // they bend the whole picture
    if (mistBoxes(u).some(([lo, hi]) => frustum.intersectsBox(box.set(at.set(...lo), far.set(...hi))))) return true;
    return u.uP.value.some((P, i) => {
      if (P.a.y <= 0.01) return false;
      mat.copy(P.inv).invert();
      box.min.set(-P.b.w, -P.a.x * 1.15, -P.b.w);
      box.max.set(P.b.w, 0, P.b.w);
      return frustum.intersectsBox(box.applyMatrix4(mat));
    });
  }

  /** Whether the smoke is large enough in the picture to repay filling its grid. */
  cloudFills() {
    const { u, camera: cam } = this;
    const c = u.uCloud.value;
    if (!this.smoke) return false;
    const o = u.uCloudC.value;
    at.set(o.x + o.z, c.y * 0.5, o.y + o.w);
    const reach = Math.max(c.x, 60);
    const away = Math.max(at.distanceTo(far.setFromMatrixPosition(cam.matrixWorld)) - reach, 1);
    return reach / (away * Math.tan((cam.fov * Math.PI) / 360)) > 0.25;
  }

  render(renderer, writeBuffer, readBuffer) {
    const cam = this.camera;
    cam.updateMatrixWorld();
    // nothing to draw: leave the picture as it is
    this.needsSwap = this.drawn = !this.live || this.renderToScreen || this.inView();
    if (!this.drawn) {
      this.fresh = true;
      return;
    }
    if (this.live) this.u.uHide.value.copy(this.hide);
    else this.u.uHide.value.set(0, 0, 0, 0);
    let march = this.march;
    if (this.u.uGas.value) march = this.gas;
    else if (this.live && !SLOW && this.cloudFills()) {
      this.u.volume ||= new SmokeVolume(renderer, this.u);
      this.u.volume.update(renderer);
      march = this.quick;
    }
    const e = cam.matrixWorld.elements;
    const { u, su } = this;
    u.uFrame.value = this.live ? (u.uFrame.value + 1) % 1024 : 0;
    const ty = Math.tan((cam.fov * Math.PI) / 360);
    this.u.uCam.value.setFromMatrixPosition(cam.matrixWorld);
    this.u.uCx.value.set(e[0], e[1], e[2]).multiplyScalar(ty * cam.aspect);
    this.u.uCy.value.set(e[4], e[5], e[6]).multiplyScalar(ty);
    this.u.uCz.value.set(-e[8], -e[9], -e[10]);
    if (u.uQ.value.x > 0) u.uQCam.value.copy(u.uCam.value).applyMatrix4(this.toShip); // in full precision, 70 km up
    // three's logarithmic depth: z = log2(1 + w) / log2(far + 1)
    this.u.uLogFar.value = this.cu.uLogFar.value = 1 / Math.log2(cam.far + 1);
    this.u.tDepth.value = this.cu.tDepth.value =
      this.sceneDepth ? this.sceneDepth.depth : readBuffer.depthTexture; // set when an earlier pass swapped the buffers
    renderer.setRenderTarget(this.rt);
    march.render(renderer);
    this.cu.tFx.value = this.rt.textures[0];
    if (this.live) {
      const [old, next] = this.past;
      su.tPast.value = old.texture;
      su.uKeep.value = this.fresh ? 0 : 0.65;
      renderer.setRenderTarget(next);
      this.steady.render(renderer);
      this.cu.tFx.value = next.texture;
      this.past.reverse();
      this.fresh = false;
      // where this view's camera was, for the next frame
      for (const k of ['Cam', 'Cx', 'Cy', 'Cz']) su[`uP${k}`].value.copy(u[`u${k}`].value);
    }
    for (let i = 0; !this.live && i < this.shots; i++) {
      if (i) {
        u.uFrame.value = i;
        renderer.setRenderTarget(this.rt);
        march.render(renderer);
      }
      const [old, next] = this.past;
      su.tPast.value = old.texture;
      su.uKeep.value = i / (i + 1);
      renderer.setRenderTarget(next);
      this.mean.render(renderer);
      this.cu.tFx.value = next.texture;
      this.past.reverse();
    }
    this.cu.tScene.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.comp.render(renderer);
  }

  dispose() {
    this.rt.dispose();
    this.past.forEach((r) => r.dispose());
    this.steady.material.dispose();
    this.mean.material.dispose();
    this.march.material.dispose();
    this.quick.material.dispose();
    this.gas.material.dispose();
    this.comp.material.dispose();
  }
}
