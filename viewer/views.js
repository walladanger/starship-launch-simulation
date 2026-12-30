/* Draws the launch as one or two pictures.
 *
 * The scene is drawn once per picture. The second picture is small, shares the
 * smoke's data and reuses the main picture's shadow map; when it is a small
 * inset it is redrawn on every other frame.
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const INSET_SHARPNESS = 1.5; // drawn larger, then scaled down, so a small picture stays crisp

/** Point `cam` at view.{tx, look, tz} from the view's angle and distance. */
export function aimCamera(cam, view, aspect) {
  const az = (view.az * Math.PI) / 180;
  const el = (view.el * Math.PI) / 180;
  const camY = view.camY != null ? view.camY : view.look + view.dist * Math.tan(el);
  cam.position.set(
    view.tx + view.dist * Math.cos(el) * Math.sin(az),
    camY,
    view.tz + view.dist * Math.cos(el) * Math.cos(az)
  );
  cam.fov = view.fov;
  cam.aspect = aspect;
  cam.updateProjectionMatrix();
  cam.up.set(0, 1, 0);
  cam.lookAt(view.tx, view.look, view.tz);
}

/** prepare(cam, picture) sets whatever depends on the viewer: haze, sky, tiles. */
export function createPictures({ renderer, camera, composer, fx, addScene, prepare, steady }) {
  let cam2 = null;
  let comp2 = null;
  let fx2 = null;
  let glare2 = null;
  let count = 0;
  let drawn = ''; // what the inset currently holds
  const size = { main: '', second: '' };
  const copy = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { tex: { value: null } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D tex; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(tex, vUv).rgb, 1.0); }',
    depthTest: false, depthWrite: false, toneMapped: false,
  }));

  function buildSecond(w, h) {
    cam2 = new THREE.PerspectiveCamera(30, w / h, camera.near, camera.far);
    comp2 = new EffectComposer(renderer);
    comp2.setPixelRatio(1);
    comp2.renderToScreen = false;
    if (fx) fx2 = fx.viewFrom(cam2);
    glare2 = addScene(comp2, cam2, fx2);
    comp2.addPass(new UnrealBloomPass(new THREE.Vector2(w, h), 0.2, 0.55, 1.15));
    comp2.addPass(new OutputPass());
  }

  function resize(which, comp, w, h) {
    const key = `${w}x${h}`;
    if (size[which] === key) return;
    size[which] = key;
    comp.setSize(w, h);
  }

  // three measures viewports from the bottom of the canvas, in CSS pixels
  function blit(comp, px) {
    const k = renderer.getPixelRatio();
    const r = scaled(px, 1 / k);
    const y = renderer.domElement.height / k - r.y - r.h;
    renderer.setRenderTarget(null);
    renderer.setViewport(r.x, y, r.w, r.h);
    renderer.setScissor(r.x, y, r.w, r.h);
    renderer.setScissorTest(true);
    copy.material.uniforms.tex.value = comp.readBuffer.texture;
    copy.render(renderer);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, renderer.domElement.width / k, renderer.domElement.height / k);
  }

  const scaled = (r, k) => ({ x: r.x * k, y: r.y * k, w: r.w * k, h: r.h * k });
  const whole = (r) => ({ x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) });

  /** css: { main: rect, second: rect | null, layout, view, vehicle }, in CSS pixels */
  function render(css) {
    const dpr = renderer.getPixelRatio();
    const p = { ...css, main: whole(scaled(css.main, dpr)), second: css.second && whole(scaled(css.second, dpr)) };
    const split = p.second && p.layout === 'split';
    resize('main', composer, p.main.w, p.main.h);
    composer.renderToScreen = !split;
    if (fx) {
      // smoke under the small picture would never be seen
      const s = !split && p.second;
      const m = 6;
      if (s) fx.pass.hide.set((s.x + m) / p.main.w, 1 - (s.y + s.h - m) / p.main.h, (s.x + s.w - m) / p.main.w, 1 - (s.y + m) / p.main.h);
      else fx.pass.hide.set(0, 0, 0, 0);
    }
    prepare(camera, null);
    composer.render();
    if (!p.second) {
      drawn = '';
      return;
    }

    const k = split ? 1 : INSET_SHARPNESS;
    const w = Math.max(Math.round(p.second.w * k), 1);
    const h = Math.max(Math.round(p.second.h * k), 1);
    if (!comp2) buildSecond(w, h);
    resize('second', comp2, w, h);
    const holds = `${p.vehicle} ${w}x${h}`;
    if (split || steady || drawn !== holds || count++ % 2 === 0) {
      drawn = holds;
      aimCamera(cam2, p.view, w / h);
      prepare(cam2, p);
      glare2.aim();
      if (fx2) {
        fx2.enabled = fx.pass.enabled;
        fx2.live = fx.pass.live;
      }
      renderer.shadowMap.autoUpdate = false; // the sun has not moved since the main picture
      comp2.render();
      renderer.shadowMap.autoUpdate = true;
      prepare(camera, null); // leave the scene as the main picture needs it
    }
    if (split) {
      renderer.setRenderTarget(null);
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
      blit(composer, p.main);
    }
    blit(comp2, p.second);
  }

  return { render, invalidate: () => { size.main = size.second = drawn = ''; } };
}
