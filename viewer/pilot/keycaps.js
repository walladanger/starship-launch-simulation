/* The key guide as real keys: the seven flying keys drawn as 3D mechanical
 * keycaps on a small keyboard plate, laid out as on a keyboard (Q and E, the
 * Space bar, the arrow cluster). The falling bars (lanes.js) are the other view;
 * G switches between them.
 *
 * What the keys do:
 *   soon   a green glow under the cap that grows as the press comes closer
 *   now    the cap flashes and shakes; the longer it waits, the harder, and it
 *          turns orange when it has waited too long
 *   taps   several quick presses coming: the cap hammers up and down on its own
 *          with rings on the plate, so it reads as "tap tap tap"
 *   held   the cap goes down 4 mm, as a real switch does, whoever presses it
 *
 * Same inputs as createLanes().update(); its own small WebGL canvas, made the
 * first time the view is shown. */
import * as THREE from 'three';
import { barsOf } from './lanes.js';
import { cuesOf, urgency, tagOf } from './cues.js';

const GREEN = new THREE.Color('#7fe0a0');
const HOT = new THREE.Color('#ff5a3c');
const WHITE = new THREE.Color('#ffffff');
const W = 344; // css pixels
const H = 168;
const TRAVEL = 0.21; // 4 mm of a 19 mm key pitch
const CAP_H = 0.44;
const STEM = 0.26; // switch housing the cap sits on

// seven keys, in the order of lanes.js: ← → ↑ ↓ Q E Space. [x, z] in key pitches, width
const LAYOUT = [
  [4.55, 1.05, 1], [6.65, 1.05, 1], [5.6, 0, 1], [5.6, 1.05, 1], [0, 0, 1], [1.05, 0, 1], [1.05, 1.05, 3.05],
];
const LEGEND = ['←', '→', '↑', '↓', 'Q', 'E', 'SPACE'];
const ACT = ['left', 'right', 'away', 'closer', 'less', 'more', ''];

export const KEYCAPS_CSS = `
.pilot .keycaps{position:absolute;left:18px;top:62px;padding:9px 12px 8px;border-radius:6px;background:rgba(8,10,14,.66)}
.pilot .keycaps[hidden]{display:none}
.pilot .keycaps .top{display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin-bottom:4px;font-size:13px;font-weight:600}
.pilot .keycaps .top span{color:#7fe0a0;font-variant-numeric:tabular-nums}
.pilot .keycaps .stage{position:relative;width:${W}px;height:${H}px}
.pilot .keycaps canvas{display:block;width:${W}px;height:${H}px}
.pilot .keycaps .stage.shake{animation:keyjolt .09s linear infinite}
@keyframes keyjolt{0%{transform:translate(0,0)}25%{transform:translate(1.5px,-1px)}50%{transform:translate(-1px,1.5px)}75%{transform:translate(-1.5px,-.5px)}}
.pilot .keycaps .tag{position:absolute;transform:translate(-50%,-100%);padding:1px 6px;border-radius:3px;background:#7fe0a0;color:#0a0c10;font-size:11px;font-weight:700;letter-spacing:.04em;white-space:nowrap;font-variant-numeric:tabular-nums}
.pilot .keycaps .tag:empty{display:none}
.pilot .keycaps .tag.hot{background:#ff5a3c;color:#fff}
.pilot .keycaps .tag.tap{animation:keytap .14s ease-out infinite}
@keyframes keytap{0%{transform:translate(-50%,-100%) scale(1.18)}100%{transform:translate(-50%,-100%) scale(1)}}
.pilot .keycaps .flash{position:absolute;inset:0;border-radius:4px;pointer-events:none;box-shadow:inset 0 0 0 2px #7fe0a0;opacity:0}
.pilot .keycaps .flash.hot{box-shadow:inset 0 0 0 2px #ff5a3c}
.pilot .keycaps p{margin:6px 0 0;font-size:12px;line-height:1.4;max-width:${W}px}
.pilot .keycaps p b{font-weight:600}`;

/** A rounded rectangle as points, the same count whatever its size. */
function ring(hw, hd, r, y, n = 5) {
  const pts = [];
  const corners = [[hw - r, hd - r, 0], [-hw + r, hd - r, 1], [-hw + r, -hd + r, 2], [hw - r, -hd + r, 3]];
  for (const [cx, cz, q] of corners) {
    for (let k = 0; k <= n; k++) {
      const a = ((q + k / n) * Math.PI) / 2;
      pts.push([cx + r * Math.cos(a), y, cz + r * Math.sin(a)]);
    }
  }
  return pts;
}

/** A sculpted keycap: wider at the foot, a softly dished top. Group 0 is the
 *  sides, group 1 the top (with its legend). w: width in key pitches. */
function capGeometry(w) {
  const foot = [w * 0.47, 0.47];
  const top = [w * 0.47 - 0.15, 0.47 - 0.17];
  const steps = 6;
  const rings = [];
  for (let k = 0; k <= steps; k++) {
    const t = k / steps;
    const e = 1 - (1 - t) ** 1.6; // sides bow out a little, like a real cap
    rings.push(ring(foot[0] + (top[0] - foot[0]) * e, foot[1] + (top[1] - foot[1]) * e, 0.06 + 0.05 * t, CAP_H * t));
  }
  const pos = [];
  const uv = [];
  const idx = [];
  const n = rings[0].length;
  for (let k = 0; k <= steps; k++) {
    rings[k].forEach((p, j) => { pos.push(...p); uv.push(j / n, k / steps); });
  }
  for (let k = 0; k < steps; k++) {
    for (let j = 0; j < n; j++) {
      const a = k * n + j;
      const b = k * n + ((j + 1) % n);
      const c = a + n;
      const d = b + n;
      idx.push(a, c, b, b, c, d);
    }
  }
  const sides = idx.length;
  // the top: a fan from a slightly lower middle (the dish), its own vertices so
  // the edge stays crisp
  const base = pos.length / 3;
  const dish = 0.035;
  pos.push(0, CAP_H - dish, 0);
  uv.push(0.5, 0.5);
  for (const [x, , z] of rings[steps]) {
    pos.push(x, CAP_H, z);
    uv.push(x / (2 * top[0]) + 0.5, 0.5 - z / (2 * top[1]));
  }
  for (let j = 0; j < n; j++) idx.push(base, base + 1 + ((j + 1) % n), base + 1 + j);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.addGroup(0, sides, 0);
  g.addGroup(sides, idx.length - sides, 1);
  g.computeVertexNormals();
  return g;
}

/** The legend printed on the top of a cap: the key, and what it does under it. */
function legend(w, key, what) {
  const c = document.createElement('canvas');
  c.width = Math.round(128 * w);
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#30343c';
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#eef1f4';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const big = key.length > 1 ? 30 : 62;
  g.font = `600 ${big}px "Segoe UI", system-ui, sans-serif`;
  g.fillText(key, c.width / 2, what ? 52 : 64);
  if (what) {
    g.fillStyle = 'rgba(238,241,244,.72)';
    g.font = '500 22px "Segoe UI", system-ui, sans-serif';
    g.fillText(what, c.width / 2, 100);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function buildScene(canvas, dpr) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(dpr);
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 50);
  const mid = new THREE.Vector3(3.33, 0, 0.52);
  camera.position.set(mid.x, 6.6, mid.z + 5.9);
  camera.lookAt(mid.x, 0, mid.z + 0.1);
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x1a1c22, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-3, 8, 6);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0x9fc4ff, 0.8);
  rim.position.set(8, 3, -4);
  scene.add(rim);

  // the plate the switches sit in
  const plate = new THREE.Mesh(new THREE.BoxGeometry(8.0, 0.16, 2.55), new THREE.MeshStandardMaterial({ color: 0x15181d, metalness: 0.7, roughness: 0.42 }));
  plate.position.set(3.33, -0.08, 0.52);
  scene.add(plate);

  const ringGeo = new THREE.RingGeometry(0.42, 0.5, 40);
  ringGeo.rotateX(-Math.PI / 2);
  const keys = LAYOUT.map(([x, z, w], i) => {
    const group = new THREE.Group();
    group.position.set(x + (w - 1) / 2, 0, z);
    scene.add(group);
    // switch housing, seen when the cap goes down
    const stem = new THREE.Mesh(new THREE.BoxGeometry(0.58, STEM, 0.58), new THREE.MeshStandardMaterial({ color: 0x0c0d10, roughness: 0.6 }));
    stem.position.y = STEM / 2;
    group.add(stem);
    // light under the cap, as a backlit board
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.98, 0.98), new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = 0.006;
    group.add(glow);
    const side = new THREE.MeshStandardMaterial({ color: 0x262a31, roughness: 0.66, metalness: 0.02, emissive: 0x000000 });
    const top = new THREE.MeshStandardMaterial({ map: legend(w, LEGEND[i], ACT[i]), roughness: 0.55, emissive: 0x000000 });
    const cap = new THREE.Mesh(capGeometry(w), [side, top]);
    cap.position.y = STEM;
    group.add(cap);
    // rings on the plate for rapid taps, reused round and round
    const rings = [0, 1, 2].map(() => {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: GREEN, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.position.y = 0.012;
      m.scale.set(w, 1, 1);
      group.add(m);
      return { m, age: 9 };
    });
    return { group, cap, glow, side, top, rings, w, x: group.position.x, z, y: 0, overdue: 0, phase: 0, act: ACT[i], ringAt: 0 };
  });
  return { renderer, scene, camera, keys };
}

export function createKeycaps(root) {
  const box = document.createElement('div');
  box.className = 'keycaps';
  box.innerHTML = '<div class="top"><b></b><span></span></div><div class="stage"><canvas aria-hidden="true"></canvas><div class="flash"></div></div><p></p>';
  root.appendChild(box);
  const [title, next, stage, canvas, flash, more] = ['.top b', '.top span', '.stage', 'canvas', '.flash', 'p'].map((q) => box.querySelector(q));
  const tags = LAYOUT.map(() => {
    const d = document.createElement('div');
    d.className = 'tag';
    stage.append(d);
    return d;
  });
  for (const [k, what] of [['G', 'falling bars'], ['F', 'landing help'], ['O', 'autopilot'], ['P', 'pause'], ['Backspace', 'back 10 s'], ['Enter', 'start again'], ['Y', 'stop flying']]) {
    const b = document.createElement('b');
    b.textContent = k;
    if (more.childNodes.length) more.append(' · ');
    more.append(b, ` ${what}`);
  }
  const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  let three = null;
  let clock = performance.now();
  let spaceAct = '';
  const v = new THREE.Vector3();

  function place() {
    for (let i = 0; i < 7; i++) {
      const k = three.keys[i];
      v.set(k.x, STEM + CAP_H + 0.12, k.z - 0.32).project(three.camera);
      tags[i].style.left = `${((v.x + 1) / 2) * W}px`;
      tags[i].style.top = `${((1 - v.y) / 2) * H}px`;
    }
  }

  /** Same as createLanes().update(). */
  function update({ list, now, m, down, auto, act }) {
    if (!three) {
      three = buildScene(canvas, Math.min(window.devicePixelRatio || 1, 2));
      place();
    }
    const t = performance.now();
    const dt = Math.min((t - clock) / 1000, 0.1);
    clock = t;
    const time = t / 1000;
    set(title, auto ? 'The autopilot presses' : 'Keys to press');
    if (act.short !== spaceAct) {
      spaceAct = act.short;
      const top = three.keys[6].top;
      top.map.dispose();
      top.map = legend(three.keys[6].w, 'SPACE', act.short);
    }
    const bars = barsOf(list, now, m);
    const go = bars.find(([i]) => i === 6);
    set(next, go ? `Space${go[1] > 0.5 ? ` in ${Math.ceil(go[1])} s` : ' now'}: ${act.long}` : '');
    const cues = cuesOf(bars, down, auto);
    let worst = 0;
    let hot = false;
    cues.forEach((c, i) => {
      const k = three.keys[i];
      k.overdue = c.state === 'now' ? k.overdue + dt : 0;
      const pressed = !!down[i];
      // rapid taps to come and nobody holding it yet: the cap hammers by itself
      const rapid = c.taps >= 2 && !pressed && c.in < 1.4;
      let y = pressed ? -TRAVEL : 0;
      if (rapid) {
        const f = 6.5; // taps a second
        const ph = (time * f) % 1;
        if (ph < k.phase) { const r = k.rings[k.ringAt++ % 3]; r.age = 0; }
        k.phase = ph;
        y = -TRAVEL * Math.max(0, Math.sin(ph * Math.PI * 2)) ** 0.5;
      } else k.phase = 0;
      k.y += (y - k.y) * Math.min(dt * 40, 1); // springs, but quickly
      k.cap.position.y = STEM + k.y;
      // shake and flash when it is due
      const u = c.state === 'now' ? urgency(k.overdue) : 0;
      const late = k.overdue > 0.6;
      if (u) {
        worst = Math.max(worst, u);
        hot ||= late;
        const a = 0.05 * u + (late ? 0.05 : 0);
        k.cap.rotation.set(a * Math.sin(time * 47 + i), 0, a * Math.sin(time * 61 + 2 * i));
        k.cap.position.x = 0.05 * u * Math.sin(time * 53 + i);
        k.cap.position.z = 0.04 * u * Math.sin(time * 41 + 3 * i);
      } else {
        k.cap.rotation.set(0, 0, 0);
        k.cap.position.x = 0;
        k.cap.position.z = 0;
      }
      const blink = u ? (Math.sin(time * Math.PI * 2 * (late ? 9 : 6)) > 0 ? 1 : 0.15) : 0;
      const colour = late ? HOT : GREEN;
      const e = u ? blink * (0.55 + 0.45 * u) : pressed ? 0.35 : c.state === 'soon' ? 0.25 * c.heat ** 2 : rapid ? 0.4 : 0;
      for (const mat of [k.side, k.top]) {
        mat.emissive.copy(blink > 0.5 && late ? WHITE : colour);
        mat.emissiveIntensity = mat === k.top ? e * 0.7 : e;
      }
      const s = 1 + (u ? 0.07 * blink * u : 0);
      k.cap.scale.set(s, 1, s);
      k.glow.material.color.copy(colour);
      k.glow.material.opacity = Math.max(c.heat ** 1.5 * 0.9, pressed ? 0.75 : 0, u ? 0.5 + 0.5 * blink : 0, rapid ? 0.6 : 0);
      for (const r of k.rings) {
        r.age += dt;
        const p = Math.min(r.age / 0.45, 1);
        r.m.scale.set(k.w * (1 + p * 0.9), 1, 1 + p * 0.9);
        r.m.material.opacity = p < 1 ? 0.8 * (1 - p) : 0;
      }
      const tag = tagOf(c, k.overdue);
      set(tags[i], tag);
      tags[i].classList.toggle('hot', late);
      tags[i].classList.toggle('tap', rapid || (c.state === 'now' && c.taps >= 2));
    });
    // the whole keyboard jolts when a key has been waiting too long
    stage.classList.toggle('shake', worst > 0.8);
    flash.classList.toggle('hot', hot);
    flash.style.opacity = worst ? String((Math.sin(time * Math.PI * 2 * (hot ? 9 : 6)) > 0 ? 1 : 0.2) * worst) : '0';
    three.renderer.render(three.scene, three.camera);
  }
  return { box, update };
}
