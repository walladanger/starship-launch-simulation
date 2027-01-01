/* A gas simulation for the smoke at the pad, solved on the graphics card.
 *
 * The air round the pad is cut into cells.  In every step gas carries its own
 * speed, heat, steam, dust and unburnt fuel along; hot gas rises, the engines push
 * and let more gas in, the wind drags, and a pressure found from all of it turns
 * the flow round the ground, the berm, the tanks and the buildings.  What goes in
 * is worked out from the engines' thrust in gasPhysics.js.
 *
 * Steps have fixed lengths and start from the same still air, so a moment looks
 * the same however it is reached.  Going back restarts from a kept state.
 *
 * What it is not: gas this fast is squeezed in reality, here it is not; and eddies
 * smaller than a cell (2 m at liftoff, over 10 m later) are only imitated.
 */
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { ageOf, stepAt, boxAt, cloudOf, sourceAt, patternsAt, keptAges, jetSpeed, VOLUME, THRUST } from './gasPhysics.js';
import { WALL_DIR } from './launchState.js';
import * as S from './gasShaders.js';

const VERT = 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }';
/** Cells x, y, z and levels side by side. All can be divided by 4. */
export const SIZES = {
  low: [64, 32, 64, 8], medium: [96, 40, 96, 8], high: [128, 48, 128, 8], ultra: [192, 64, 192, 8],
};
const MAP = 512; // the height map: this many squares across
const MAP_HALF = 700; // and this far out, m
const COARSE_ROUNDS = 26;

const target = ([x, y, z, w], count, type = THREE.HalfFloatType) => {
  const rt = new THREE.WebGLRenderTarget(x * w, z * Math.ceil(y / w), { type, depthBuffer: false, count });
  for (const t of rt.textures) {
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
    t.generateMipmaps = false;
  }
  return rt;
};
const v3 = () => ({ value: new THREE.Vector3() });
const v4 = () => ({ value: new THREE.Vector4() });
const tx = () => ({ value: null });

/** What the picture reads; part of the shared uniforms, so it exists before the
 *  simulation does. */
export const gasUniforms = () => ({
  uGas: { value: 0 }, // 1 while the simulated smoke is shown
  tGas: tx(), tGasA: tx(), tGasB: tx(), tGasRoom: tx(), tGasShade: tx(),
  uGN: v4(), uGFew: v4(), uGHalf: v4(), uGLo: v3(), uGSpan: v3(),
  uGLay: { value: [new THREE.Vector4(), new THREE.Vector4()] }, // noise offset, size of the folds
  uGW: { value: new THREE.Vector4() }, // weights of the two patterns, age, warmth shown
  uGLook: { value: new THREE.Vector4(1, 1, 1, 1) }, // density, fine detail, edge softness, clearness
  uGTint: { value: new THREE.Vector4(1, 1, 1, 1) }, // dust colour strength, glow, ambient depth, puff size
});

export class Gas {
  /** most: full thrust of the stage that lifts off, N; solo: it has no booster. */
  constructor(renderer, field, { most = THRUST, solo = false } = {}) {
    this.solo = solo;
    this.scale = Math.sqrt(most / THRUST);
    this.r = renderer;
    this.field = field;
    this.size = null;
    this.world = null;
    this.n = -1;
    this.kept = [];
    this.behind = false;
    const u = this.u = {
      uN: v4(), uLo: v3(), uSpan: v3(), uLo0: v3(), uSpan0: v3(), uLo1: v3(), uSpan1: v3(), uDt: { value: 0.05 },
      tHigh: tx(), uHigh: { value: new THREE.Vector3(MAP_HALF, 0, 0) }, uWind: v4(),
      uNoise: field.uNoise, uTime: { value: 0 }, uWallDir: { value: WALL_DIR }, uFull: { value: most / THRUST },
      uSrc: v4(), uSrcB: v4(), uSrcC: v4(),
      tV: tx(), tD: tx(), tC: tx(), tA: tx(), tB: tx(), tP: tx(), tCoarse: tx(), tD0: tx(), tA0: tx(), tB0: tx(), tD1: tx(), tA1: tx(), tB1: tx(),
      uHow: v4(), uMake: v4(), uMix: v4(), uFeed: v4(), uPaint: { value: new THREE.Vector2() },
      uFine: v4(), uFew: v4(), uFade: { value: new THREE.Vector2(0, 1) }, uOld: v4(), uHole: { value: new THREE.Vector2(70, 330) },
      uFirst: { value: 0 }, uSun: field.uSun || v3(),
    };
    const quad = (fragmentShader) => new FullScreenQuad(new THREE.ShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader, uniforms: u,
      depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
    }));
    this.q = {};
    for (const k of ['CURL', 'FORCE', 'DIV', 'COARSE', 'FINE', 'PRESS', 'PROJECT', 'CARRY', 'SHOW', 'ROOM', 'SHADE', 'COPY', 'COPY1']) this.q[k] = quad(S[`${k}_FRAG`]);
    this.high = this.flat();
    u.tHigh.value = this.high;
    // a graphics reset wipes the state: work it out again
    renderer.domElement.addEventListener('webglcontextrestored', () => { this.n = -1; this.kept.forEach((k) => { k.n = -1; }); this.key = ''; });
  }

  flat() {
    const d = new THREE.DataTexture(new Float32Array(MAP * MAP * 2), MAP, MAP, THREE.RGFormat, THREE.FloatType);
    d.minFilter = d.magFilter = THREE.NearestFilter;
    d.needsUpdate = true;
    return d;
  }

  /** ground(x, z): height; boxes [x0 y0 z0 x1 y1 z1]: solid things. */
  land({ ground, boxes }) {
    this.world = { ground, boxes };
    this.mapped = null;
    this.restart();
  }

  /** Heights of the ground and of what stands on it, round the place where it blows. */
  survey([cx, cz]) {
    if (!this.world || (this.mapped && Math.hypot(this.mapped[0] - cx, this.mapped[1] - cz) < 150)) return;
    this.mapped = [cx, cz];
    this.u.uHigh.value.set(MAP_HALF, cx, cz);
    const { ground, boxes } = this.world;
    const d = this.high.image.data;
    const C = (2 * MAP_HALF) / MAP;
    for (let j = 0; j < MAP; j++) for (let i = 0; i < MAP; i++) {
      const k = (j * MAP + i) * 2;
      d[k] = Math.max(ground(cx + (i + 0.5) * C - MAP_HALF, cz + (j + 0.5) * C - MAP_HALF), 0);
      d[k + 1] = 0;
    }
    const cell = (x) => Math.min(Math.max(Math.floor((x + MAP_HALF) / C), 0), MAP - 1);
    for (const [x0, y0, z0, x1, y1, z1] of boxes) {
      if (y1 < 1.5 || Math.hypot((x0 + x1) / 2, (z0 + z1) / 2) < 16) continue; // the mount itself is the trench's business
      if (x1 < cx - MAP_HALF || x0 > cx + MAP_HALF || z1 < cz - MAP_HALF || z0 > cz + MAP_HALF) continue;
      const open = y1 > 60 || y0 > 6; // towers and bridges: steelwork that gas blows through
      for (let j = cell(z0 - cz); j <= cell(z1 - cz); j++) for (let i = cell(x0 - cx); i <= cell(x1 - cx); i++) {
        const k = (j * MAP + i) * 2 + (open ? 1 : 0);
        d[k] = Math.max(d[k], y1);
      }
    }
    this.high.needsUpdate = true;
  }

  /** Grid size by name; frees and makes the pictures the state is kept in. */
  setSize(name) {
    if (name === this.size) return;
    this.free();
    this.size = name;
    const n = this.N = SIZES[name];
    const few = this.few = [n[0] / 4, n[1] / 4, n[2] / 4, 4];
    const half = this.half = [n[0] / 2, n[1] / 2, n[2] / 2, 8];
    this.V = [target(n, 1), target(n, 1)];
    this.Vt = target(n, 1);
    this.C = target(n, 1);
    this.D = [target(n, 3), target(n, 3)];
    this.P = [target(n, 1), target(n, 1)];
    this.Q = [target(few, 1), target(few, 1)];
    this.room = [target(few, 1), target(few, 1)];
    this.shade = target(half, 1);
    this.shown = target(n, 3);
    const f = this.field;
    f.tGas.value = this.shown.textures[0]; f.tGasA.value = this.shown.textures[1]; f.tGasB.value = this.shown.textures[2];
    f.tGasShade.value = this.shade.texture;
    f.uGN.value.set(...n); f.uGFew.value.set(...few); f.uGHalf.value.set(...half);
    this.restart();
  }

  free() {
    for (const k of ['V', 'D', 'P', 'Q', 'room']) (this[k] || []).forEach((t) => t.dispose());
    for (const k of ['Vt', 'C', 'shade', 'shown']) this[k]?.dispose();
    this.drop();
  }

  drop() { for (const k of this.kept) { k.V?.dispose(); k.D?.dispose(); } this.kept = []; }

  /** Begin again from still air: after a change to how the gas behaves. */
  restart() { this.n = -1; this.key = ''; for (const k of this.kept) k.n = -1; }

  get megabytes() {
    if (!this.N) return 0;
    const cells = this.N[0] * this.N[1] * this.N[2] * 8;
    return (cells * (2 + 2 + 6 + 2 + 3 + this.kept.filter((k) => k.V).length * 4)) / 1e6;
  }

  draw(name, to) {
    this.r.setRenderTarget(to);
    this.q[name].render(this.r);
  }

  box(age, how) {
    return boxAt(age, { id: this.cloud.id, x: this.home[0], z: this.home[1], wind: how.wind, size: this.scale, room: 0.55 + 0.45 * Math.max(how.spread, how.energy) });
  }

  settle(box, to = '') {
    this.u[`uLo${to}`].value.set(...box.lo);
    this.u[`uSpan${to}`].value.set(...box.span);
  }

  /** One step: from state n to n + 1. */
  step(how, boosterAt) {
    const { u } = this;
    const { rate } = how;
    const a0 = ageOf(this.n, rate), a1 = ageOf(this.n + 1, rate);
    const t = this.cloud.from + (a0 + a1) / 2;
    const src = sourceAt(t, boosterAt(t), { ground: this.stand, id: this.cloud.id, solo: this.solo });
    const E = Math.sqrt(how.energy);
    const s = this.n & 1, d = 1 - s; // which of each pair holds the present state
    u.uTime.value = a0;
    u.uDt.value = a1 - a0;
    u.uWind.value.set(...how.wind, 0, 0);
    u.uSrc.value.set(src.x, src.climb + this.stand, src.z, src.power);
    u.uSrcB.value.set(src.trench, src.pad, src.water, 255 * E);
    u.uSrcC.value.set(jetSpeed(1, src.power, 1e9) * E, VOLUME, 900, src.reach);
    u.uHow.value.set(how.rise, 0.40 * how.swirl, how.weight, 0.02);
    u.uMake.value.set(how.spread, 700 * 1.6 * how.react, 0, 0);
    u.uMix.value.set(0.14 * how.cooling, 0.011 / how.life, 0.20 * how.dust * (this.solo ? 2.5 : 1), 1.6 * how.react);
    u.uFeed.value.set(how.steam, 620 + 330 * how.react, 0.35 * how.react * (0.35 + 0.65 * this.scale), 0);
    u.uN.value.set(...this.N);
    this.settle(this.box(a0, how), 0);
    this.settle(this.box(a1, how));
    const pat = patternsAt(a1), old = patternsAt(a0);
    u.uPaint.value.set(...pat.map((p, i) => (p.id !== old[i].id ? 1 : 0)));

    u.tV.value = this.V[s].texture;
    this.draw('CURL', this.C);
    u.tC.value = this.C.texture;
    const D = this.D[s].textures;
    [u.tD.value, u.tA.value, u.tB.value] = D;
    this.draw('FORCE', this.Vt);
    u.tV.value = this.Vt.texture;
    this.draw('DIV', this.P[0]);
    // pressure: first on the coarse grid, then a few rounds on the fine one
    u.tP.value = this.P[0].texture;
    u.uFine.value.set(...this.N);
    u.uN.value.set(...this.few);
    this.draw('COARSE', this.Q[0]);
    for (let i = 0; i < COARSE_ROUNDS; i++) { u.tP.value = this.Q[i & 1].texture; this.draw('PRESS', this.Q[1 - (i & 1)]); }
    u.uN.value.set(...this.N);
    u.uFew.value.set(...this.few);
    u.tCoarse.value = this.Q[COARSE_ROUNDS & 1].texture;
    u.tP.value = this.P[0].texture;
    this.draw('FINE', this.P[1]);
    let p = 1;
    for (let i = 0; i < how.rounds; i++) { u.tP.value = this.P[p].texture; p = 1 - p; this.draw('PRESS', this.P[p]); }
    u.tP.value = this.P[p].texture;
    this.draw('PROJECT', this.V[d]);
    u.tV.value = this.V[d].texture;
    this.draw('CARRY', this.D[d]);
    this.n++;
    this.keep(rate);
  }

  clear() {
    const c = this.r.getClearColor(new THREE.Color()), a = this.r.getClearAlpha();
    this.r.setClearColor(0, 0);
    for (const rt of [...this.V, ...this.D]) { this.r.setRenderTarget(rt); this.r.clear(true, false, false); }
    this.r.setClearColor(c, a);
    this.n = 0;
  }

  copy(V, D, V2, D2) {
    const { u } = this;
    u.tV.value = V.texture;
    this.draw('COPY1', V2);
    [u.tD.value, u.tA.value, u.tB.value] = D.textures;
    this.draw('COPY', D2);
  }

  keep(rate) {
    const k = this.kept.find((x) => stepAt(x.age, rate) === this.n);
    if (!k) return;
    k.V ||= target(this.N, 1);
    k.D ||= target(this.N, 3);
    this.copy(this.V[this.n & 1], this.D[this.n & 1], k.V, k.D);
    k.n = this.n;
  }

  /** Bring the smoke to show time t.  how: see howFrom(); boosterAt(t): the booster
   *  then; most: steps at a time, the rest at the next call; changed: what the
   *  flight did after t is no longer true.  Returns whether any smoke is there. */
  goTo(t, how, boosterAt, { most = Infinity, changed = false } = {}) {
    const cloud = cloudOf(t);
    this.behind = false;
    if (!cloud) return false;
    const prev = this.r.getRenderTarget();
    const auto = this.r.autoClear;
    this.r.autoClear = false;
    this.setSize(how.grid);
    const key = `${cloud.id}|${cloud.from}|${how.key}`;
    if (key !== this.key) {
      this.restart();
      this.key = key;
      this.cloud = cloud;
      const b = boosterAt(cloud.id === 'catch' ? cloud.from + 8 : cloud.from);
      this.home = [b.x || 0, b.z || 0];
      this.stand = boosterAt(-8).alt;
      this.survey(this.home);
    }
    if (this.kept.length !== how.keep) { this.drop(); this.kept = keptAges(how.keep).map((age) => ({ age, n: -1 })); }
    const { rate } = how;
    const age = t - cloud.from;
    const want = stepAt(age, rate) + 1; // the moment lies between this state and the one before
    if (changed) for (const k of this.kept) if (k.n > want) k.n = -1;
    if (this.n < 0 || this.n > want || (changed && this.n > want)) {
      const best = this.kept.filter((k) => k.n > 0 && k.n < want).sort((a, b) => b.n - a.n)[0];
      if (best) {
        this.n = best.n;
        for (const i of [0, 1]) this.copy(best.V, best.D, this.V[i], this.D[i]);
      } else this.clear();
    } else if (want - this.n > 200) {
      const best = this.kept.filter((k) => k.n > this.n + 50 && k.n < want).sort((a, b) => b.n - a.n)[0];
      if (best) { this.n = best.n; for (const i of [0, 1]) this.copy(best.V, best.D, this.V[i], this.D[i]); }
    }
    for (let i = 0; this.n < want && i < most; i++) this.step(how, boosterAt);
    this.behind = this.n < want;
    this.show(this.behind ? ageOf(this.n, rate) : age, how);
    this.r.setRenderTarget(prev);
    this.r.autoClear = auto;
    return true;
  }

  /** Lay out the state at this age for the picture. */
  show(age, how) {
    const { u, field: f } = this;
    const s = this.n & 1;
    const n0 = Math.max(this.n - 1, 0);
    const a0 = ageOf(n0, how.rate), a1 = ageOf(this.n, how.rate);
    const x = a1 > a0 ? Math.min(Math.max((age - a0) / (a1 - a0), 0), 1) : 1;
    u.uN.value.set(...this.N);
    this.settle(this.box(a0, how), 0);
    this.settle(this.box(a1, how), 1);
    const box = this.box(age, how);
    this.settle(box);
    const [D0, D1] = [this.D[1 - s], this.D[s]];
    [u.tD0.value, u.tA0.value, u.tB0.value] = D0.textures;
    [u.tD1.value, u.tA1.value, u.tB1.value] = D1.textures;
    u.uFade.value.set(1 - x, x);
    const now = patternsAt(age), p0 = patternsAt(a0), p1 = patternsAt(a1);
    u.uOld.value.set(...p1.map((p, i) => (p.id !== p0[i].id ? 1 : 0)), 0, 0);
    this.draw('SHOW', this.shown);
    f.uGLo.value.copy(u.uLo.value);
    f.uGSpan.value.copy(u.uSpan.value);
    const frac = (v) => (v - Math.floor(v)) * 230;
    now.forEach((p, i) => {
      const k = p.id * 1.7 + (this.cloud.id === 'catch' ? 40 : 0);
      f.uGLay.value[i].set(frac(Math.sin(k + 1) * 437.5), frac(Math.sin(k + 2) * 437.5), frac(Math.sin(k + 3) * 437.5), p.scale);
      f.uGW.value.setComponent(i, p.w);
    });
    f.uGW.value.z = age;
    // clear air round it, so that the picture can stride through
    u.uFine.value.set(...this.N);
    u.uN.value.set(...this.few);
    u.tP.value = this.shown.textures[0];
    u.uFirst.value = 1;
    this.draw('ROOM', this.room[0]);
    u.uFirst.value = 0;
    for (let i = 0; i < 4; i++) { u.tP.value = this.room[i & 1].texture; this.draw('ROOM', this.room[1 - (i & 1)]); }
    f.tGasRoom.value = this.room[0].texture;
    // sunlight and skylight
    u.uN.value.set(...this.half);
    u.tD.value = this.shown.textures[0];
    this.draw('SHADE', this.shade);
  }
}

/** The settings page, as the simulation wants them.  level: the grid when
 *  the page leaves it to the picture quality. */
export function howFrom(G, level) {
  const a = (G.windDir * Math.PI) / 180;
  const how = {
    grid: G.grid === 'auto' ? level.grid : G.grid,
    rate: G.rate, rounds: G.rounds, keep: G.keep,
    spread: G.spread, energy: G.energy, rise: G.rise, react: G.react, swirl: G.swirl, cooling: G.cooling,
    life: G.life, steam: G.steam, dust: G.dust, weight: G.weight,
    wind: [G.wind * Math.cos(a), G.wind * Math.sin(a)],
  };
  how.key = JSON.stringify({ ...how, keep: 0 });
  return how;
}
