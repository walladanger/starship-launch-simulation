/* The key guide as a game controller: a 3D gamepad in the same dark plastic as
 * the keycaps, with the button layout of the pad in use (viewer/input/gamepad.js
 * says which). Xbox pads have the left stick high and the D-pad low;
 * PlayStation pads the D-pad high and both sticks low. The shell is our own
 * shape, not a copy of either maker's. Nintendo and other makers' pads get
 * details() too, with the pad's own name, and face buttons named by where
 * they sit when their letters cannot be known.
 *
 * The seven guide inputs on the pad, as pilot/controls.js reads them:
 *   ← → ↑ ↓   left stick (it tilts) and D-pad (the arm goes down)
 *   less       L2 / LT        more   R2 / RT
 *   action     ✕ / A (south)
 * What the colours and motion mean is in rig.js. */
import * as THREE from 'three';
import { createRig, printed, lights, ringsFor, glowFor } from './rig.js';
import { glyph, lastId, lettered, padName } from '../input/gamepad.js';

const W = 344;
const H = 196;
const TOP = 0.66; // height of the face of the shell
const PLASTIC = 0x2b2f37;
const DARK = 0x16181d;

/** Where things sit, [x, z]: z towards the viewer. */
const LAYOUTS = {
  xbox: { stick: [-1.75, -0.3], dpad: [-0.95, 0.72], right: [0.95, 0.72], face: [1.75, -0.3] },
  playstation: { dpad: [-1.75, -0.3], stick: [-0.95, 0.78], right: [0.95, 0.78], face: [1.75, -0.3] },
};
LAYOUTS.generic = LAYOUTS.xbox;
LAYOUTS.nintendo = LAYOUTS.xbox;
const ACCENT = 0x3d9fd1; // the trim of the makes that are neither Xbox nor PlayStation

/** The shell: a wide body with two grips, our own outline. */
function outline() {
  const s = new THREE.Shape();
  s.moveTo(0, 1.3);
  s.bezierCurveTo(1.2, 1.36, 2.3, 1.42, 2.85, 1.1);
  s.bezierCurveTo(3.3, 0.82, 3.35, 0.2, 3.25, -0.5);
  s.bezierCurveTo(3.15, -1.3, 3.05, -2.15, 2.45, -2.3);
  s.bezierCurveTo(1.95, -2.42, 1.7, -1.75, 1.45, -1.15);
  s.bezierCurveTo(1.2, -0.75, 0.6, -0.68, 0, -0.68);
  s.bezierCurveTo(-0.6, -0.68, -1.2, -0.75, -1.45, -1.15);
  s.bezierCurveTo(-1.7, -1.75, -1.95, -2.42, -2.45, -2.3);
  s.bezierCurveTo(-3.05, -2.15, -3.15, -1.3, -3.25, -0.5);
  s.bezierCurveTo(-3.35, 0.2, -3.3, 0.82, -2.85, 1.1);
  s.bezierCurveTo(-2.3, 1.42, -1.2, 1.36, 0, 1.3);
  return s;
}
function shellGeometry() {
  const g = new THREE.ExtrudeGeometry(outline(), { depth: 0.36, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.16, bevelSegments: 5, curveSegments: 40 });
  g.rotateX(-Math.PI / 2); // the outline's up is away from the viewer, thickness upward
  g.translate(0, 0.15, 0);
  return g;
}

/** A flat legend lying on top of a part. */
function decal(text, size, ink = '#eef1f4', font) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: printed({ text, bg: null, ink, size: font }), transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

/** A face button named by where it sits: four dots in a diamond, its own
 *  filled. For pads whose letters we cannot know. */
function spot(name) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const at = { north: [64, 30], east: [98, 64], south: [64, 98], west: [30, 64] };
  for (const [n, [x, y]] of Object.entries(at)) {
    g.beginPath();
    g.arc(x, y, n === name ? 17 : 12, 0, Math.PI * 2);
    if (n === name) { g.fillStyle = name === 'south' ? '#eef1f4' : '#b9c2cf'; g.fill(); }
    else { g.strokeStyle = 'rgba(185,194,207,.55)'; g.lineWidth = 5; g.stroke(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

/** What makes a pad from another maker look like a real one and not a blank:
 *  a face plate with a coloured rim, a home button with a lit ring, player
 *  lights, ridged sticks, grip texture, and the pad's own name printed on it. */
function details(scene, name, sticks) {
  const flat = (scale, color, y, emissive) => {
    const g = new THREE.ShapeGeometry(outline(), 48);
    g.rotateX(-Math.PI / 2);
    g.scale(scale, 1, scale);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.1, emissive: emissive || 0x000000, emissiveIntensity: 0.35 }));
    m.position.y = y;
    scene.add(m);
    return m;
  };
  flat(0.93, ACCENT, TOP + 0.002, ACCENT); // the rim shows round the plate
  flat(0.905, 0x262a32, TOP + 0.004);
  // home button with a ring that glows
  const home = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.08, 36), new THREE.MeshStandardMaterial({ color: 0x14161b, roughness: 0.35, metalness: 0.2 }));
  home.position.set(0, TOP + 0.04, 0.32);
  scene.add(home);
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.022, 10, 48), new THREE.MeshStandardMaterial({ color: ACCENT, emissive: ACCENT, emissiveIntensity: 1.4 }));
  halo.rotation.x = Math.PI / 2;
  halo.position.set(0, TOP + 0.02, 0.32);
  scene.add(halo);
  // four player lights, the first one on
  for (let i = 0; i < 4; i++) {
    const on = i === 0;
    const led = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.04), new THREE.MeshStandardMaterial({ color: on ? ACCENT : 0x3a3f49, emissive: on ? ACCENT : 0x000000, emissiveIntensity: on ? 1.6 : 0 }));
    led.position.set(-0.225 + i * 0.15, TOP + 0.015, -0.78);
    scene.add(led);
  }
  // rings on the thumb pads
  for (const thumb of sticks) {
    const ridge = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.022, 8, 36), new THREE.MeshStandardMaterial({ color: 0x4a505c, roughness: 0.85 }));
    ridge.rotation.x = Math.PI / 2;
    ridge.position.y = 0.065; // on top of the pad
    thumb.add(ridge);
  }
  // dimpled grips
  const dots = [];
  for (const side of [-1, 1]) for (let x = 2.22; x <= 2.7; x += 0.16) for (let z = 1.3; z <= 1.92; z += 0.16) dots.push([side * x, z]);
  const dot = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 10), new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.9 }), dots.length);
  const m = new THREE.Matrix4();
  dots.forEach(([x, z], i) => dot.setMatrixAt(i, m.makeTranslation(x, TOP + 0.002, z)));
  scene.add(dot);
  // the pad's own name, small, between Select and Start and the player lights
  if (name) {
    const label = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.15), new THREE.MeshBasicMaterial({ map: printed({ w: 8, h: 1, text: name.toUpperCase(), bg: null, ink: '#8e97a6', size: 64 }), transparent: true, depthWrite: false }));
    label.rotation.x = -Math.PI / 2;
    label.position.set(0, TOP + 0.008, -0.56);
    scene.add(label);
  }
}

/** opts: { id, name } to draw a pad other than the one last used (the demo). */
function build(kind, opts = {}) {
  const id = opts.id ?? lastId(kind);
  const neutral = kind !== 'xbox' && kind !== 'playstation';
  const name = opts.name ?? (neutral ? padName(kind, id) : '');
  const letters = lettered(kind, id);
  return (canvas, dpr) => {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    renderer.setPixelRatio(dpr);
    renderer.setSize(W, H, false);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(30, W / H, 0.1, 60);
    camera.position.set(0, 7.4, 6.1);
    camera.lookAt(0, 0, -0.25);
    lights(scene);
    const L = LAYOUTS[kind] || LAYOUTS.xbox;
    const plastic = () => new THREE.MeshStandardMaterial({ color: PLASTIC, roughness: 0.52, metalness: 0.04 });
    const shell = new THREE.Mesh(shellGeometry(), new THREE.MeshStandardMaterial({ color: 0x1f2228, roughness: 0.48, metalness: 0.08 }));
    scene.add(shell);

    // left stick: a well, the stick, and four arcs round it that light up
    const well = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.5, 0.06, 48), new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.7 }));
    well.position.set(L.stick[0], TOP + 0.01, L.stick[1]);
    scene.add(well);
    const stick = new THREE.Group();
    stick.position.copy(well.position);
    scene.add(stick);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.22, 20), new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.6 }));
    shaft.position.y = 0.11;
    const stickMat = plastic();
    const thumb = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.3, 0.12, 40), stickMat);
    thumb.position.y = 0.26;
    const grip = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.03, 8, 40), new THREE.MeshStandardMaterial({ color: 0x3a3f49, roughness: 0.8 }));
    grip.rotation.x = Math.PI / 2;
    grip.position.y = 0.32;
    stick.add(shaft, thumb, grip);
    const tilt = [0, 0, 0, 0]; // left right away closer
    const setTilt = (i, k) => {
      tilt[i] = k;
      stick.rotation.set(-(tilt[2] - tilt[3]) * 0.38, 0, -(tilt[1] - tilt[0]) * 0.38);
    };
    // dir: ← → ↑ ↓ as angles round the stick (x right, z towards the viewer)
    const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    const arcs = DIRS.map(([dx, dz]) => {
      const a = Math.atan2(-dz, dx);
      const geo = new THREE.RingGeometry(0.55, 0.68, 24, 1, a - 0.55, 1.1);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshStandardMaterial({ color: 0x343944, roughness: 0.6, side: THREE.DoubleSide });
      const m = new THREE.Mesh(geo, mat);
      m.position.set(L.stick[0], TOP + 0.012, L.stick[1]);
      scene.add(m);
      const glow = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      glow.position.copy(m.position).setY(TOP + 0.02);
      glow.scale.setScalar(1.12);
      scene.add(glow);
      return { mat, glow };
    });

    // D-pad: four arms that go down on their own
    const dpad = new THREE.Group();
    dpad.position.set(L.dpad[0], TOP, L.dpad[1]);
    scene.add(dpad);
    const hub = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.1, 0.3), plastic());
    hub.position.y = 0.05;
    dpad.add(hub);
    const ARROW = ['←', '→', '↑', '↓'];
    const arms = DIRS.map(([dx, dz], i) => {
      const arm = new THREE.Group();
      arm.position.set(dx * 0.31, 0, dz * 0.31);
      dpad.add(arm);
      const mat = plastic();
      const box = new THREE.Mesh(new THREE.BoxGeometry(dx ? 0.34 : 0.3, 0.12, dx ? 0.3 : 0.34), mat);
      box.position.y = 0.06;
      arm.add(box);
      const d = decal(ARROW[i], 0.26, '#cfd5de', 80);
      d.position.y = 0.121;
      box.add(d);
      return { arm, box, mat };
    });

    // face buttons: south is the one the guide uses
    const FACE = { south: [0, 0.44], east: [0.44, 0], west: [-0.44, 0], north: [0, -0.44] };
    const face = {};
    for (const [name, [dx, dz]] of Object.entries(FACE)) {
      const g = new THREE.Group();
      g.position.set(L.face[0] + dx, TOP, L.face[1] + dz);
      scene.add(g);
      const mat = plastic();
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.21, 0.16, 36), mat);
      b.position.y = 0.08;
      g.add(b);
      const d = letters ? decal(glyph(kind, name, id), 0.34, name === 'south' ? '#eef1f4' : '#9aa3b2', 74) : spot(name);
      d.position.y = 0.081;
      b.add(d);
      face[name] = { g, b, mat };
    }

    // right stick and the small middle buttons: there to look right, not used
    const rs = new THREE.Group();
    rs.position.set(L.right[0], TOP, L.right[1]);
    const rwell = well.clone();
    rwell.position.set(0, 0.01, 0);
    const rthumb = thumb.clone();
    rthumb.material = plastic();
    rthumb.position.y = 0.26;
    const rshaft = shaft.clone();
    rs.add(rwell, rshaft, rthumb);
    scene.add(rs);
    for (const [x, name] of [[-0.45, 'select'], [0.45, 'start']]) {
      const pill = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.14, 4, 12), new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.6 }));
      pill.rotation.z = Math.PI / 2;
      pill.position.set(x, TOP + 0.04, -0.35);
      scene.add(pill);
      const d = decal(glyph(kind, name, id), 0.5, '#8e97a6', 22);
      d.position.set(x, TOP + 0.01, -0.12);
      scene.add(d);
    }

    // shoulders: bumpers, and the triggers behind them that pull down
    const shoulder = (side, name) => {
      const x = side * 2.05;
      const bump = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.16, 0.22), new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.55 }));
      bump.position.set(x, 0.42, -1.42);
      scene.add(bump);
      const bd = decal(glyph(kind, side < 0 ? 'l1' : 'r1', id), 0.4, '#8e97a6', 44);
      bd.position.set(x, 0.505, -1.42);
      scene.add(bd);
      const pivot = new THREE.Group();
      pivot.position.set(x, 0.55, -1.55);
      scene.add(pivot);
      const mat = plastic();
      const trig = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.2, 0.5), mat);
      trig.position.set(0, 0.12, -0.25);
      pivot.add(trig);
      const d = decal(glyph(kind, name, id), 0.48, '#eef1f4', 56);
      d.position.y = 0.101;
      trig.add(d);
      return { pivot, trig, mat };
    };
    if (neutral) details(scene, name, [thumb, rthumb]);
    const lt = shoulder(-1, 'l2');
    const rt = shoulder(1, 'r2');

    // the seven parts, in lanes.js order
    const steer = (i) => {
      const { arm, box, mat } = arms[i];
      return {
        holder: arm, mats: [mat, arcs[i].mat], glow: arcs[i].glow, rings: ringsFor(arm, 1, 0.3, 0.125), span: 1,
        press: (k) => { box.position.y = 0.06 - 0.05 * k; setTilt(i, k); },
        tag: new THREE.Vector3(L.stick[0] + DIRS[i][0] * 0.95, TOP + 0.3, L.stick[1] + DIRS[i][1] * 0.95 - (DIRS[i][1] > 0 ? -0.1 : 0.2)),
      };
    };
    const trigger = ({ pivot, trig, mat }, side) => ({
      holder: trig, mats: [mat], glow: glowFor(trig, new THREE.PlaneGeometry(0.95, 0.55).rotateX(-Math.PI / 2), 0.11), rings: ringsFor(trig, 1.2, 0.4, 0.11), span: 1.2,
      press: (k) => { pivot.rotation.x = 0.55 * k; },
      tag: new THREE.Vector3(side * 2.05, 1.0, -1.95),
    });
    const south = face.south;
    const parts = [
      steer(0), steer(1), steer(2), steer(3),
      trigger(lt, -1), trigger(rt, 1),
      {
        holder: south.g, mats: [south.mat], glow: glowFor(south.g, new THREE.CircleGeometry(0.34, 32).rotateX(-Math.PI / 2), 0.005), rings: ringsFor(south.g, 1, 0.34, 0.01), span: 1,
        press: (k) => { south.b.position.y = 0.08 - 0.07 * k; },
        tag: new THREE.Vector3(L.face[0], TOP + 0.4, L.face[1] + 0.95),
      },
    ];
    return { renderer, scene, camera, parts, W, H };
  };
}

export function padMore(kind, id = lastId(kind)) {
  const g = (b) => glyph(kind, b, id);
  return [['G', 'falling bars'], [g('l1'), 'landing help'], [g('north'), 'autopilot'], [g('start'), 'pause'], [g('east'), 'back 10 s'], [g('r1'), 'fly again'], [kind === 'playstation' ? 'Share or Create' : g('select'), 'stop flying']];
}

/** kind: 'xbox', 'playstation', 'nintendo' or 'generic', as gamepad.js
 *  kindOf() says. opts: { id, name }, see build(). */
export const createPad3d = (root, kind, opts = {}) => createRig(root, { className: `pad ${kind}`, build: build(kind, opts), more: padMore(kind, opts.id ?? lastId(kind)) });
