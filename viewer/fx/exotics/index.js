/* What the engines of Tomorrow's Rockets look like beyond an ordinary flame:
 *   Emberlance   fire running down the plug, glowing air when it falls tail first
 *   Thunderhead  a flash, a jet of tungsten and a growing shell for every pulse
 *   Lantern      the glow round its seven lamps
 * Each reads the `fx` of a state (flights/tomorrow.js) and nothing else, so a
 * picture is a pure function of the flight. Drawn after sky and haze (light.js). */
import * as THREE from 'three';
import { Pass } from 'three/addons/postprocessing/Pass.js';
import { view, light, flare, spun, bowShock } from './light.js';
import { kick, BURST } from '../../flights/tomorrow.js';
import { plugR, PLUG } from '../../vehicle/tomorrow/emberlance.js';
import { WAIST } from '../../vehicle/tomorrow/lantern.js';
import { TUNE } from '../tuning.js';

const fire = () => (TUNE.flame.on ? TUNE.flame.bright : 0);
const air = () => (TUNE.entry.on ? TUNE.entry.bright : 0);

function emberlance(frame) {
  // one skin of fire on the plug, one outside it where the chambers' jets run
  const skinPts = Array.from({ length: 24 }, (_, i) => { const y = PLUG.top - 0.5 - ((PLUG.top - 0.5 - PLUG.low) * i) / 23; return [plugR(y) + 0.12, y]; });
  const body = `
    float a = atan(vP.x, vP.z), down = clamp((5.9 - vP.y) / uLong, 0.0, 1.0);
    float jets = 0.35 + 0.65 * pow(0.5 + 0.5 * cos(a * 24.0 + 3.14159), 1.0 + 3.0 * (1.0 - down));
    float s = n(vec3(a * 9.0, vP.y * 0.55 + uT * 26.0, 3.0)) * 0.6 + n(vec3(a * 26.0, vP.y * 1.1 + uT * 41.0, 9.0)) * 0.4;
    c = mix(vec3(1.0, 0.42, 0.34), vec3(1.0, 0.10, 0.20), smoothstep(0.0, 0.7, down)) * jets * (0.45 + 0.9 * s) * pow(1.0 - down, 1.3);`;
  const skin = light(spun(skinPts), body, { more: { uLong: 7 }, soft: 0.25 });
  const sheet = light(spun(Array.from({ length: 24 }, (_, i) => { const u = i / 23; return [5.85 - 1.15 * Math.sin((Math.PI / 2) * Math.min(u * 2, 1)), 5.8 - 13 * u]; })), body, { more: { uLong: 13 }, soft: 0.8 });
  const bow = bowShock(7, 46);
  frame.add(skin, sheet, bow);
  return ({ fx }) => {
    skin.set(0.9 * fx.spark * fire());
    sheet.set(0.55 * fx.spark * fire());
    bow.set(0.55 * fx.bow * air());
  };
}

function thunderhead(frame) {
  const ball = new THREE.Group(); // stands where the bead goes off
  ball.position.y = -BURST;
  const flash = flare(1, [0.86, 0.78, 1], 2.2);
  const jet = light(spun([[0.4, 0], [3, BURST * 0.45], [11.5, BURST + 0.6]], 48), `
    float u = vP.y / ${BURST.toFixed(1)};
    c = mix(vec3(1.0, 0.95, 1.0), vec3(0.66, 0.5, 1.0), u) * (0.4 + 0.9 * n(vec3(vP.xz * 0.9, vP.y * 0.3 - uT * 50.0))) * mix(1.6, 0.5, u);`, { soft: 1.5 });
  // the shell of gas: thin, folded, and dark behind the plate
  const shell = light(new THREE.SphereGeometry(1, 96, 64), `
    vec3 d = normalize(vP);
    float q = n(d * 4.0 + uSeed) * 0.5 + n(d * 9.0 + uSeed * 1.7) * 0.3 + n(d * 21.0 + uSeed * 2.3) * 0.2;
    // gas thins out towards the edge, so there is no outline
    float deep = smoothstep(0.02, 0.62, f) * (0.35 + 0.85 * exp(-pow((f - 0.48) / 0.24, 2.0)));
    float shade = 1.0 - 0.94 * smoothstep(uCut - 0.05, uCut + 0.05, d.y);
    vec3 hot = mix(vec3(0.72, 0.60, 1.0), vec3(1.0, 0.34, 0.24), smoothstep(0.08, 0.6, uAge));
    c = hot * deep * pow(smoothstep(0.22, 0.80, q), 1.4) * 1.5 * shade;`, {
    more: { uSeed: 0, uAge: 0, uCut: BURST / Math.hypot(BURST, 13) }, soft: 6,
    vertex: 'vec3 d0 = normalize(position); p *= 0.72 + 0.34 * n(d0 * 2.6 + uSeed) + 0.22 * n(d0 * 7.0 + uSeed * 1.3);',
  });
  ball.add(flash, jet, shell);
  const bow = bowShock(13, 84);
  frame.add(ball, bow);
  return ({ fx }, t) => {
    const { n, u, flash: f } = kick(t, fx.pulse);
    const power = Math.min(fx.pulse, 1) * fire();
    const thick = fx.air;
    flash.scale.setScalar((70 + 130 * u) * (0.55 + 0.45 * Math.sqrt(Math.min(fx.pulse, 1))));
    flash.set(1.5 * f * fire());
    jet.set(fx.pulse > 0.02 ? 1.2 * power * Math.exp(-u / 0.06) : 0);
    // in air it is held back at once, in space it keeps going
    shell.scale.setScalar(6 + (62 - 26 * thick) * u ** (0.55 + 0.1 * thick) * (1 + 1.6 * (1 - thick) * u));
    shell.u.uSeed.value = (n % 97) * 3.7;
    shell.u.uAge.value = u;
    shell.set(fx.pulse > 0.02 ? (1.1 + 1.3 * thick) * Math.sqrt(power) * Math.exp(-u * (2.6 + 1.6 * thick)) * (1 - u) : 0);
    bow.set(0.5 * fx.bow * air());
  };
}

function lantern(frame) {
  const glows = [];
  for (let i = 0; i < WAIST.tubes; i++) {
    const a = (i / WAIST.tubes) * 2 * Math.PI;
    for (const k of [-1, 0, 1]) {
      const m = flare(5.2, [0.46, 0.30, 1], 2.6);
      m.position.set(WAIST.at * Math.sin(a), (WAIST.low + WAIST.high) / 2 + k * 4.6, WAIST.at * Math.cos(a));
      glows.push(m);
    }
  }
  const all = flare(34, [0.34, 0.24, 1], 2.8);
  all.position.y = (WAIST.low + WAIST.high) / 2;
  frame.add(...glows, all);
  return ({ fx }, t) => {
    const k = fx.lamp * fire() * (1 + 0.05 * Math.sin(t * 23) + 0.04 * Math.sin(t * 37 + 1));
    for (const m of glows) m.set(0.16 * k);
    all.set(0.10 * k);
  };
}

const MAKERS = { emberlance, thunderhead, lantern };

/** Null for a ship that has nothing of the kind. */
export function createExotics(ship, id) {
  if (!Object.hasOwn(MAKERS, id)) return null;
  const scene = new THREE.Scene();
  const frame = new THREE.Group(); // stands where the ship stands
  frame.matrixAutoUpdate = false;
  scene.add(frame);
  const show = MAKERS[id](frame);

  class ExoticPass extends Pass {
    constructor(camera, sky) {
      super();
      Object.assign(this, { camera, sky, needsSwap: false });
    }
    render(renderer, writeBuffer, readBuffer) {
      view.tDepth.value = this.sky.depth;
      view.uSize.value.set(readBuffer.width, readBuffer.height);
      view.uLogFar.value = 1 / Math.log2(this.camera.far + 1);
      const clear = renderer.autoClear;
      renderer.autoClear = false;
      renderer.setRenderTarget(readBuffer);
      renderer.render(scene, this.camera);
      renderer.autoClear = clear;
    }
  }
  return {
    update(t, s) {
      view.uT.value = t;
      frame.visible = !s.lost && !!s.fx;
      if (!frame.visible) return;
      show(s, t);
      ship.group.updateWorldMatrix(true, false);
      frame.matrix.copy(ship.group.matrixWorld);
      scene.updateMatrixWorld(true);
    },
    makePass: (camera, sky) => new ExoticPass(camera, sky),
  };
}
