/* The sky: air, haze, clouds, sun and the light they throw on everything.
 *
 *   const sky = buildSky({ renderer, scene, preset: 'morning' });
 *   const [draw, pass] = sky.makePasses(camera); // the scene, then clouds, haze, beams
 *   const glare = sky.makeGlare(camera, pass);  // after flame and smoke, before bloom
 *   sky.update({ t, camera, planetKm });        // before every render of any camera
 *   sky.light                                   // sun and sky colours, updated in place
 *   sky.set('golden')  /  sky.setSun(az, el)
 *
 * A picture is a pure function of t and the camera, except that live view also
 * averages the clouds over earlier frames (live: false turns that off). */
import * as THREE from 'three';
import { createAtmosphere, sunThroughAir, SKY_GLSL } from './atmosphere.js';
import { makeCloudNoise, createShadowMap, CLOUD_GLSL, SUNLIT_GLSL } from './clouds.js';
import { ScenePass, SkyPass, GlarePass } from './pass.js';
import { bakeClouds } from './bake.js';

/* az: degrees from the world's +Z towards +X (the sea, east). el: height of the
 * sun. haze: [scattering per km at sea level, scale height km]; 3.9 / haze is
 * about how far one can see. cloud: cover 0-1. cirrus: high thin cloud 0-1. */
export const SKIES = {
  morning: { label: 'Morning', az: 95, el: 23, haze: [0.06, 0.75], cloud: 0.42, cirrus: 0.45 },
  sunrise: { label: 'Sunrise', az: 97, el: 3.2, haze: [0.06, 0.6], cloud: 0.44, cirrus: 0.85 },
  golden: { label: 'Golden hour', az: 95, el: 8, haze: [0.035, 0.7], cloud: 0.46, cirrus: 0.6 },
  midday: { label: 'Midday', az: 20, el: 60, haze: [0.03, 0.9], cloud: 0.48, cirrus: 0.2 },
  hazy: { label: 'Gulf haze', az: 80, el: 40, haze: [0.15, 0.9], cloud: 0.36, cirrus: 0.3 },
  broken: { label: 'Broken cloud', az: 88, el: 27, haze: [0.05, 0.8], cloud: 0.66, cirrus: 0.3 },
  clear: { label: 'Clear', az: 95, el: 23, haze: [0.02, 0.8], cloud: 0, cirrus: 0.12 },
  sunset: { label: 'Sunset', az: 300, el: 3.6, haze: [0.045, 0.7], cloud: 0.46, cirrus: 0.8 },
};
export const DEFAULT_SKY = 'morning';

const D2R = Math.PI / 180;
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

// sunlight above the air, set so a 23 degree sun lights the ground as before (3.2)
const SPACE = 3.2 / lum(sunThroughAir(23, 0, SKIES.clear.haze));

const DOME_VERT = /* glsl */ `
out vec3 vDir;
void main() {
  vDir = position;
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww; // always behind everything
}`;
const DOME_FRAG = /* glsl */ `
${SKY_GLSL}
in vec3 vDir; out vec4 o;
uniform vec3 uGround;
void main() {
  vec3 d = normalize(vDir);
  float dip = horizonDy();
  // the ground meshes have straight edges, so their rim ends a little short of
  // the true horizon: carry the sky down to meet them
  vec3 c = skyIn(normalize(vec3(d.x, max(d.y, dip + 1e-4), d.z)));
  if (d.y < dip - 0.015) { // only seen past the end of the ground meshes
    vec3 T, S; haze(d, shell(uR, uCamH, d.y, 0.0).x, T, S);
    c = uGround * T + S;
  }
  float ang = length(d - uSunDir);
  float r = ang / 0.0050; // slightly larger than life, as a lens shows it
  float disc = (1.0 - smoothstep(0.90, 1.05, r)) * (0.45 + 0.55 * sqrt(max(1.0 - r * r, 0.0)));
  c += uSunE * sunT(uCamH, uSunDir.y) * disc * 26.0 * step(dip, d.y);
  o = vec4(c, 1.0);
}`;
/* What shiny steel reflects: the same sky with simple flat clouds and a ground. */
const ENV_FRAG = /* glsl */ `
${CLOUD_GLSL}
in vec3 vDir; out vec4 o;
uniform vec3 uGround;
void main() {
  vec3 d = normalize(vDir);
  vec3 c = skyRadiance(d);
  if (d.y > 0.01 && uCloud.x > 0.0) {
    vec2 q = d.xz / d.y * 1.6;
    float n = sat((textureLod(uNoise, vec3(q / 5.3, 0.3), 0.5).r - 1.0 + cover(q)) * 5.0) * smoothstep(0.02, 0.12, d.y);
    vec3 sun = uSunE * sunT(1.8, uSunDir.y);
    c = mix(c, sun * (0.10 + 0.9 * hg(dot(d, uSunDir), 0.5)) + uAmbTop, n * 0.8);
  }
  c += uSunE * sunT(0.0, uSunDir.y) * pow(max(dot(d, uSunDir), 0.0), 1800.0) * 6.0;
  vec3 g = uGround * (0.55 + 0.75 * exp(d.y * 9.0));
  c = mix(g, c, smoothstep(-0.02, 0.01, d.y));
  o = vec4(c, 1.0);
}`;

const CIRRUS = 8.6; // height of the high veil, km
const v3 = (...a) => ({ value: new THREE.Vector3(...a) });

export function buildSky({ renderer, scene, preset = DEFAULT_SKY, live = true, clouds = true }) {
  const noise = makeCloudNoise(renderer);
  const U = {
    tTrans: { value: null }, tMulti: { value: null }, tSkyView: { value: null },
    uHaze: { value: new THREE.Vector2() }, uSunDir: v3(0, 1, 0), uSunE: v3(SPACE, SPACE, SPACE),
    uR: { value: 6371 }, uCamH: { value: 0.002 }, uThin: { value: 1 },
    uNoise: { value: noise.texture }, tShadow: { value: null }, uShadowAt: { value: new THREE.Vector2() },
    uCloud: { value: new THREE.Vector4(0, 1.15, 1.75, 34) },
    uWind: { value: new THREE.Vector4() }, uCirrus: { value: new THREE.Vector2(0, CIRRUS) },
    uAmbTop: v3(), uAmbLow: v3(), uShade: v3(1, 1, 1), uGround: v3(), uClear: { value: new THREE.Vector4() },
  };
  const air = createAtmosphere(renderer, U);
  const shadow = createShadowMap(renderer, U);

  const material = (frag) => new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, vertexShader: DOME_VERT, fragmentShader: frag, uniforms: U,
    side: THREE.BackSide, depthWrite: false, fog: false, transparent: true, toneMapped: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 32), material(DOME_FRAG));
  dome.name = 'Sky';
  dome.renderOrder = -1000;
  dome.frustumCulled = false;
  dome.onBeforeRender = (r, s, cam) => { // stays centred on whichever camera draws
    dome.position.setFromMatrixPosition(cam.matrixWorld);
    dome.updateMatrixWorld();
    dome.modelViewMatrix.multiplyMatrices(cam.matrixWorldInverse, dome.matrixWorld);
  };
  scene.add(dome);

  const envScene = new THREE.Scene();
  const envDome = new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), material(ENV_FRAG));
  envScene.add(envDome);
  const pmrem = new THREE.PMREMGenerator(renderer);
  let envRT = null;

  const col = () => new THREE.Color();
  const light = {
    sunDir: U.uSunDir.value, // unit vector towards the sun
    sunColor: col(), // sunlight at sea level, intensity included
    sunTint: col(), // the same, brightest channel = 1
    zenith: col(), horizon: col(), sunGlow: col(), // sky overhead, away from and under the sun
    ambient: col(), // average of the whole sky
    gain: 1, // suggested exposure multiplier; a low sun is much dimmer
  };
  const look = { ...SKIES[preset] || SKIES[DEFAULT_SKY] };
  const listeners = [];
  let seen = -1;
  let seenR = -1;

  function relight() {
    U.uHaze.value.set(...look.haze);
    U.uCloud.value.x = clouds ? look.cloud : 0;
    U.uCirrus.value.x = clouds ? look.cirrus : 0;
    const el = look.el * D2R;
    const az = look.az * D2R;
    U.uSunDir.value.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    // keep the sun on the pad and on the landing site, 17 km out
    const run = Math.min(1.9 / Math.max(Math.tan(el), 0.05), 30);
    const [cx, cz] = [run * Math.sin(az), run * Math.cos(az)];
    U.uClear.value.set(cx, cz, 17 + cx, cz);
    air.medium();
    const [h, r, thin] = [U.uCamH.value, U.uR.value, U.uThin.value];
    U.uCamH.value = 0.002;
    U.uR.value = 6371;
    U.uThin.value = 1;
    air.view();
    const [amb, zen, hor, glow] = air.probe();
    const sun = sunThroughAir(look.el, 0, look.haze).map((x) => x * SPACE);
    const peak = Math.max(...sun, 1e-4);
    light.sunColor.setRGB(...sun);
    light.sunTint.setRGB(...sun.map((x) => x / peak));
    light.ambient.setRGB(...amb);
    light.zenith.setRGB(...zen);
    light.horizon.setRGB(...hor);
    light.sunGlow.setRGB(...glow);
    const down = sun.map((x, i) => (x * Math.sin(el)) / Math.PI + amb[i]); // light on flat ground
    light.gain = Math.min(Math.max((0.52 / lum(down)) ** 0.42, 0.85), 2);
    const ground = [0.16, 0.14, 0.11].map((x, i) => x * down[i]);
    U.uGround.value.set(...ground);
    U.uAmbTop.value.set(...amb).multiplyScalar(1.0);
    U.uAmbLow.value.set(...amb.map((x, i) => x * 0.42 + ground[i] * 0.8));
    // under a cloud only skylight is left
    U.uShade.value.set(...amb.map((x, i) => Math.min((x * 1.7) / down[i] + 0.08, 1)));
    const old = envRT;
    envRT = pmrem.fromScene(envScene, 0, 1, 100);
    scene.environment = envRT.texture;
    if (old) old.dispose();
    U.uCamH.value = h;
    U.uR.value = r;
    U.uThin.value = thin;
    seen = -1;
    shadow.reset();
    for (const f of listeners) f(light, look);
  }

  function update({ t = 0, camera, planetKm = 6371 }) {
    const h = Math.max(camera.matrixWorld.elements[13], 1) * 1e-3;
    U.uCamH.value = h;
    U.uR.value = planetKm;
    // on the small planet the air is five times thinner, which gives its edge the
    // width it has in photos from orbit; lines of sight are shorter, so the low
    // haze is thicker. It comes on slowly, or the blue would drop away at 35 km
    const small = 6371 / planetKm;
    const up = Math.min(Math.max((h - 18) / 57, 0), 1);
    const thin = 1 + (small ** 0.7 - 1) * up * up * (3 - 2 * up);
    U.uThin.value = thin;
    U.uCirrus.value.y = CIRRUS / thin ** 0.6; // stays inside the air
    U.uHaze.value.x = look.haze[0] * Math.sqrt(small / thin);
    if (Math.abs(h - seen) > 0.004 * (h + 0.05) || Math.abs(planetKm - seenR) > 0.002 * planetKm) {
      air.view();
      seen = h;
      seenR = planetKm;
    }
    // sea breeze at cloud height, faster westerlies above
    U.uWind.value.set(t * 0.009, t * 0.004, -t * 0.03, t * 0.012);
    if (U.uCloud.value.x > 0 && h < 40) shadow.update(camera.matrixWorld.elements[12] * 1e-3, camera.matrixWorld.elements[14] * 1e-3, t, look.cloud);
  }

  // a graphics reset wipes everything drawn on the card; three.js recovers first
  renderer.domElement.addEventListener('webglcontextrestored', () => setTimeout(() => { noise.fill(); relight(); }, 0));

  relight();
  return {
    light, look, uniforms: U, GLSL: SKY_GLSL, SUNLIT_GLSL, dome, update,
    set(name) {
      if (!SKIES[name]) return false;
      Object.assign(look, SKIES[name]);
      look.name = name;
      relight();
      return true;
    },
    setSun(az, el = look.el) { Object.assign(look, { az, el }); relight(); },
    /** any of haze, cloud, cirrus */
    tune(o) { Object.assign(look, o); relight(); },
    /** the clouds as voxels and a map, for Blender */
    bake(o) { return bakeClouds(renderer, U, o); },
    onChange(f) { listeners.push(f); f(light, look); },
    /** [draws the scene, adds clouds and haze]: put both first in a composer */
    makePasses(camera, o = {}) {
      const s = new ScenePass(scene, camera, o.samples); // samples: smooth edges, 0 = off
      return [s, new SkyPass(camera, s, U, { live, ...o })];
    },
    makeGlare(camera, skyPass, amount = 1) {
      const g = new GlarePass(camera, this, amount);
      g.depthFrom = skyPass;
      return g;
    },
  };
}
