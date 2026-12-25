/* Where the live sea meets the land.
 *
 * The aerial photo has its own surf and shallows, so the sea does not run up to
 * the beach: it takes over from the photo in ragged patches between about 1 and
 * 2.6 km out.  Beyond the photo there is only a plain, and there the sea comes
 * all the way in to a natural, uneven shoreline.
 */
import TIERS from '../assets/site/tiers.json';

const F = TIERS.far;
const f1 = (v) => v.toFixed(1);
export const seaOn = { value: 0 };

export const COAST_GLSL = /* glsl */ `
  float cstHash(vec2 p) { return fract(sin(dot(p, vec2(41.31, 289.17))) * 4375.85); }
  float cstNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(cstHash(i), cstHash(i + vec2(1, 0)), f.x), mix(cstHash(i + vec2(0, 1)), cstHash(i + vec2(1, 1)), f.x), f.y);
  }
  // x: metres out to sea from the beach, y: 0 inside the photo, 1 beyond it
  vec2 coastAt(vec2 p) {
    float beyond = smoothstep(${f1(F.size / 2 - 1800)}, ${f1(F.size / 2 - 60)}, abs(p.y - ${f1(F.z0 + F.size / 2)}));
    float wander = (cstNoise(p.yy / 5200.0) - 0.5) * 1500.0 + (cstNoise(p.yy / 1300.0 + 7.0) - 0.5) * 380.0 + (cstNoise(p / 260.0) - 0.5) * 60.0;
    return vec2(p.x - 0.3186 * p.y - 590.0 - wander * beyond, beyond);
  }
  // true where the sea draws this pixel, false where the ground does
  bool seaHere(vec2 p) {
    vec2 c = coastAt(p);
    float share = smoothstep(mix(900.0, 0.0, c.y), mix(2600.0, 30.0, c.y), c.x);
    // ragged patches of deeper water, not a line
    float patchy = cstNoise(p / 420.0) * 0.45 + cstNoise(p / 110.0) * 0.3 + cstNoise(p / 23.0) * 0.25;
    float grain = clamp((patchy - 0.2) / 0.6, 0.0, 1.0);
    return share > grain * 0.998 + 0.001;
  }`;

/** Make a ground material step aside where the live sea is drawn. */
export function giveWay(mat, plain) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uSeaOn = seaOn;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vCoast;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCoast = position.xz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform float uSeaOn; varying vec2 vCoast;\n${COAST_GLSL}`)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + (plain ? '' : 'if (uSeaOn > 0.5) ') + 'if (seaHere(vCoast)) discard;');
    if (plain) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `
      // marsh, scrub and pans behind a pale beach
      float mA = cstNoise(vCoast / 2300.0) * 0.45 + cstNoise(vCoast / 610.0 + 3.0) * 0.25 + cstNoise(vCoast / 170.0) * 0.17 + cstNoise(vCoast / 45.0) * 0.13;
      float mB = cstNoise(vCoast.yx / 3100.0 + 31.0) * 0.6 + cstNoise(vCoast / 520.0 + 9.0) * 0.25 + cstNoise(vCoast / 120.0) * 0.15;
      vec3 marsh = mix(vec3(0.125, 0.125, 0.092), vec3(0.235, 0.195, 0.150), smoothstep(0.25, 0.75, mA));
      marsh = mix(marsh, vec3(0.135, 0.155, 0.130), smoothstep(0.50, 0.72, mB) * 0.8);
      float shore = coastAt(vCoast).x;
      marsh = mix(marsh, vec3(0.50, 0.43, 0.34), smoothstep(-230.0, -60.0, shore));
      diffuseColor.rgb = marsh;`);
  };
  mat.needsUpdate = true;
}
