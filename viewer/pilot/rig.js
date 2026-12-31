/* What every 3D key guide does, whatever it shows: a keyboard (keycaps.js) or a
 * game controller (pad3d.js). The seven guide inputs (lanes.js order: ← → ↑ ↓
 * less more action) each have a part on the model, and every part tells the
 * same story:
 *
 *   orange   the press is a second or two away; the glow grows as it nears
 *   green    press now: the part presses itself, over and over, to show it
 *   shaking  still not pressed: it shakes and flashes harder the longer it waits
 *   taps     quick presses coming: it hammers by itself, rings on the surface
 *   held     pressed down, green, by the person or the autopilot
 *   red      pressed when the guide does not want it, for as long as it is held
 *
 * createRig(root, { title, build }) -> { box, update(input), shown(on) }
 *   build(canvas, dpr) -> { renderer, scene, camera, parts: [7 parts], W, H }
 *   a part: { holder: Object3D that shakes, press(k) 0..1 how far down,
 *             mats: materials that light up, glow: Mesh or null, rings: [Mesh],
 *             tag: Vector3 where its label goes, span: width for the rings }
 * update(): same input as createLanes().update(). It draws on its own frame
 * loop while shown, so the motion is smooth even when update() comes 20 times
 * a second. */
import * as THREE from 'three';
import { barsOf } from './lanes.js';
import { cuesOf, urgency, tagOf, COLOURS_SOON, COLOURS_WRONG } from './cues.js';

export const COLOURS = { soon: COLOURS_SOON, go: '#7fe0a0', wrong: COLOURS_WRONG };
const ORANGE = new THREE.Color(COLOURS.soon);
const GREEN = new THREE.Color(COLOURS.go);
const RED = new THREE.Color(COLOURS.wrong);
const WHITE = new THREE.Color('#ffffff');
const TAPS = 6.5; // a second, when it presses itself

export const RIG_CSS = `
.pilot .rig{position:absolute;left:18px;top:62px;padding:9px 12px 8px;border-radius:6px;background:rgba(8,10,14,.66)}
.pilot .rig[hidden]{display:none}
.pilot .rig .top{display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin-bottom:4px;font-size:13px;font-weight:600}
.pilot .rig .top span{color:${COLOURS.go};font-variant-numeric:tabular-nums}
.pilot .rig .stage{position:relative}
.pilot .rig canvas{display:block}
.pilot .rig .stage.shake{animation:rigjolt .09s linear infinite}
@keyframes rigjolt{0%{transform:translate(0,0)}25%{transform:translate(1.5px,-1px)}50%{transform:translate(-1px,1.5px)}75%{transform:translate(-1.5px,-.5px)}}
.pilot .rig .tag{position:absolute;transform:translate(-50%,-100%);padding:1px 6px;border-radius:3px;background:${COLOURS.go};color:#0a0c10;font-size:11px;font-weight:700;letter-spacing:.04em;white-space:nowrap;font-variant-numeric:tabular-nums;pointer-events:none}
.pilot .rig .tag:empty{display:none}
.pilot .rig .tag.soon{background:${COLOURS.soon}}
.pilot .rig .tag.wrong{background:${COLOURS.wrong};color:#fff}
.pilot .rig .tag.tap{animation:rigtap .14s ease-out infinite}
@keyframes rigtap{0%{transform:translate(-50%,-100%) scale(1.18)}100%{transform:translate(-50%,-100%) scale(1)}}
.pilot .rig .flash{position:absolute;inset:0;border-radius:4px;pointer-events:none;opacity:0;box-shadow:inset 0 0 0 2px ${COLOURS.go}}
.pilot .rig .flash.wrong{box-shadow:inset 0 0 0 2px ${COLOURS.wrong}}
.pilot .rig p{margin:6px 0 0;font-size:12px;line-height:1.4;max-width:344px}
.pilot .rig p b{font-weight:600}
@media (prefers-reduced-motion:reduce){.pilot .rig .stage.shake,.pilot .rig .tag.tap{animation:none}}`;

/** A canvas texture with text printed on a cap, for legends. */
export function printed({ w = 1, h = 1, text, sub, bg = '#30343c', ink = '#eef1f4', size, round = false }) {
  const c = document.createElement('canvas');
  c.width = Math.round(128 * w);
  c.height = Math.round(128 * h);
  const g = c.getContext('2d');
  if (bg) {
    g.fillStyle = bg;
    g.fillRect(0, 0, c.width, c.height);
  }
  g.fillStyle = ink;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const big = size || ([...text].length > 2 ? 30 : round ? 70 : 62);
  g.font = `600 ${big}px "Segoe UI", "Segoe UI Symbol", system-ui, sans-serif`;
  g.fillText(text, c.width / 2, sub ? c.height * 0.41 : c.height / 2 + 2);
  if (sub) {
    g.fillStyle = 'rgba(238,241,244,.72)';
    g.font = '500 22px "Segoe UI", system-ui, sans-serif';
    g.fillText(sub, c.width / 2, c.height * 0.78);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Lights that suit the dark plastic of every model. */
export function lights(scene) {
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x1a1c22, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-3, 8, 6);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x9fc4ff, 0.8);
  rim.position.set(8, 3, -4);
  scene.add(rim);
}

/** Rings that spread on the surface around a part, for quick taps. */
export function ringsFor(parent, span = 1, r = 0.5, y = 0.012) {
  const geo = new THREE.RingGeometry(r * 0.84, r, 40);
  geo.rotateX(-Math.PI / 2);
  return [0, 1, 2].map(() => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.y = y;
    m.scale.set(span, 1, 1);
    parent.add(m);
    return m;
  });
}

/** An additive glow under a part. */
export function glowFor(parent, geo, y = 0.006) {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.position.y = y;
  parent.add(m);
  return m;
}

export function createRig(root, { className = '', build, more = [] }) {
  const box = document.createElement('div');
  box.className = `rig ${className}`.trim();
  box.hidden = true;
  box.innerHTML = '<div class="top"><b></b><span></span></div><div class="stage"><canvas aria-hidden="true"></canvas><div class="flash"></div></div><p></p>';
  root.appendChild(box);
  const [title, next, stage, canvas, flash, foot] = ['.top b', '.top span', '.stage', 'canvas', '.flash', 'p'].map((q) => box.querySelector(q));
  const tags = Array.from({ length: 7 }, () => {
    const d = document.createElement('div');
    d.className = 'tag';
    stage.append(d);
    return d;
  });
  for (const [k, what] of more) {
    const b = document.createElement('b');
    b.textContent = k;
    if (foot.childNodes.length) foot.append(' · ');
    foot.append(b, ` ${what}`);
  }
  const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  let three = null;
  let input = null;
  let cues = [];
  let looping = false;
  let clock = 0;
  const state = Array.from({ length: 7 }, () => ({ k: 0, overdue: 0, phase: 0, ringAt: 0, ages: [9, 9, 9] }));
  const memo = {};
  const v = new THREE.Vector3();

  function make() {
    three = build(canvas, Math.min(window.devicePixelRatio || 1, 2));
    stage.style.width = `${three.W}px`;
    stage.style.height = `${three.H}px`;
    canvas.style.cssText = `width:${three.W}px;height:${three.H}px`;
    three.camera.updateMatrixWorld(); // nothing is drawn yet, and the tags are placed by where it looks
    three.parts.forEach((p, i) => {
      p.home = p.holder.position.clone();
      v.copy(p.tag).project(three.camera);
      tags[i].style.left = `${((v.x + 1) / 2) * three.W}px`;
      tags[i].style.top = `${((1 - v.y) / 2) * three.H}px`;
    });
  }

  function frame() {
    if (box.hidden || !input) { looping = false; return; }
    requestAnimationFrame(frame);
    const t = performance.now();
    const dt = Math.min((t - (clock || t)) / 1000, 0.1);
    clock = t;
    draw(t / 1000, dt);
  }

  function draw(time, dt) {
    const { down, auto } = input;
    let worst = 0;
    let wrongAny = false;
    cues.forEach((c, i) => {
      const p = three.parts[i];
      const st = state[i];
      st.overdue = c.state === 'now' ? st.overdue + dt : 0;
      const pressed = !!down[i];
      const wrong = c.state === 'wrong';
      wrongAny ||= wrong;
      // press itself when due, or hammer when taps are coming: "you have to press"
      const tapping = !pressed && (c.state === 'now' || (c.taps >= 2 && c.in < 1.4));
      let k = pressed ? 1 : 0;
      if (tapping) {
        const ph = (time * TAPS) % 1;
        if (ph < st.phase) st.ages[st.ringAt++ % 3] = 0;
        st.phase = ph;
        k = Math.max(0, Math.sin(ph * Math.PI * 2)) ** 0.5;
      } else st.phase = 0;
      st.k += (k - st.k) * Math.min(dt * 40, 1);
      p.press(st.k);
      // shake while it waits; harder the longer
      const u = c.state === 'now' ? urgency(st.overdue) : 0;
      const late = st.overdue > 0.6;
      worst = Math.max(worst, u);
      if (u) {
        const a = 0.05 * u + (late ? 0.05 : 0);
        p.holder.rotation.set(a * Math.sin(time * 47 + i), 0, a * Math.sin(time * 61 + 2 * i));
        p.holder.position.set(p.home.x + 0.05 * u * Math.sin(time * 53 + i), p.home.y, p.home.z + 0.04 * u * Math.sin(time * 41 + 3 * i));
      } else if (wrong) {
        // a short buzz, as for an error
        p.holder.rotation.set(0, 0, 0.03 * Math.sin(time * 70));
        p.holder.position.copy(p.home);
      } else {
        p.holder.rotation.set(0, 0, 0);
        p.holder.position.copy(p.home);
      }
      const blink = u ? (Math.sin(time * Math.PI * 2 * (late ? 9 : 6)) > 0 ? 1 : 0.15) : wrong ? (Math.sin(time * Math.PI * 2 * 8) > 0 ? 1 : 0.45) : 0;
      const colour = wrong ? RED : c.state === 'soon' ? ORANGE : GREEN;
      const e = wrong ? 0.5 + 0.5 * blink : u ? blink * (0.55 + 0.45 * u) : pressed ? 0.35 : c.state === 'soon' ? 0.15 + 0.35 * c.heat ** 2 : tapping ? 0.4 : 0;
      for (const m of p.mats) {
        m.emissive.copy(late && blink > 0.5 ? WHITE : colour);
        m.emissiveIntensity = e * (m.userData.dim || 1);
      }
      const s = 1 + (u ? 0.07 * blink * u : 0);
      p.holder.scale.set(s, 1, s);
      if (p.glow) {
        p.glow.material.color.copy(colour);
        p.glow.material.opacity = Math.max(c.state === 'soon' ? 0.25 + 0.6 * c.heat : 0, pressed ? 0.75 : 0, u ? 0.5 + 0.5 * blink : 0, tapping ? 0.6 : 0, wrong ? 0.9 * blink : 0);
      }
      p.rings.forEach((r, j) => {
        st.ages[j] += dt;
        const q = Math.min(st.ages[j] / 0.45, 1);
        r.material.color.copy(GREEN);
        r.scale.set(p.span * (1 + q * 0.9), 1, 1 + q * 0.9);
        r.material.opacity = q < 1 ? 0.8 * (1 - q) : 0;
      });
      set(tags[i], wrong ? 'WRONG' : tagOf(c, st.overdue));
      tags[i].classList.toggle('soon', c.state === 'soon');
      tags[i].classList.toggle('wrong', wrong);
      tags[i].classList.toggle('tap', tapping && c.taps >= 2);
    });
    stage.classList.toggle('shake', worst > 0.8);
    flash.classList.toggle('wrong', wrongAny && !worst);
    const f = worst || (wrongAny ? 0.7 : 0);
    flash.style.opacity = f ? String((Math.sin(time * Math.PI * 2 * 8) > 0 ? 1 : 0.2) * f) : '0';
    three.renderer.render(three.scene, three.camera);
  }

  /** Same as createLanes().update(), plus title: the heading to show. */
  function update(next_) {
    input = next_;
    if (!three) make();
    const { list, now, m, down, auto, act, title: heading } = input;
    set(title, heading || (auto ? 'The autopilot presses' : 'Press now'));
    const bars = barsOf(list, now, m);
    cues = cuesOf(bars, down, auto, memo, now);
    const go = bars.find(([i]) => i === 6);
    set(next, go ? `${act.key || 'Space'}${go[1] > 0.5 ? ` in ${Math.ceil(go[1])} s` : ' now'}: ${act.long}` : '');
    three.onAct?.(act);
    if (!looping && !box.hidden) { looping = true; clock = 0; requestAnimationFrame(frame); }
  }
  return {
    box,
    update,
    shown(on) {
      box.hidden = !on;
      if (on && input && !looping) { looping = true; clock = 0; requestAnimationFrame(frame); }
    },
    /** for tests: one frame at a given time, without the browser's frame loop */
    step(time, dt) { if (three && input) draw(time, dt); },
    get parts() { return three?.parts; },
    get tags() { return tags; },
    get scene() { return three?.scene; },
  };
}
