/* What is under the pointer: page elements, 3D objects, flame or smoke, sky.
 * pickAt returns the likeliest first; the note form offers the others. */
import * as THREE from 'three';
import { CodeMap } from './codemap.js';
import { originOf, pieceOf } from './trace.js';

let map = null;
let firstLine = 0; // page line on which the program starts
export function codeMap() {
  if (!map) {
    const s = document.getElementById('codeMap');
    map = new CodeMap(JSON.parse(s.textContent));
    firstLine = +s.dataset.line;
  }
  return map;
}
const traceOf = (stack) => (stack ? codeMap().trace(stack, firstLine) : []);

// small helpers such as box() or el() only draw the thing; the line that called them says what it is for
const HELPERS = new Set(['box', 'cyl', 'tube', 'barrel', 'merged', 'mark', 'add', 'done', 'el', 'text', 'chip', 'cv']);
const useful = (trace) => trace.find((p) => !HELPERS.has(p.function) && p.file !== 'viewer/kit.js') || trace[0];

const words = (s) => {
  const w = s.replace(/_\d+$/, '').replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().trim();
  return w.charAt(0).toUpperCase() + w.slice(1);
};
const round = (v) => v.toArray().map((n) => +n.toFixed(2));

/* ---------------------------------------------------------- page elements */

function selectorOf(n) {
  const out = [];
  for (let e = n; e && e !== document.body; e = e.parentElement) {
    if (e.id) {
      out.unshift(`#${CSS.escape(e.id)}`);
      break;
    }
    const same = [...e.parentElement.children].filter((c) => c.tagName === e.tagName);
    out.unshift(e.tagName.toLowerCase() + (same.length > 1 ? `:nth-of-type(${same.indexOf(e) + 1})` : ''));
  }
  return out.join(' > ');
}

/** The CSS rules in index.html that style this element. */
function cssOf(n) {
  const out = [];
  for (const sheet of document.styleSheets) {
    const at = /^(.*):(\d+)$/.exec(sheet.ownerNode?.dataset?.code || '');
    if (!at) continue;
    const text = sheet.ownerNode.textContent;
    for (const r of sheet.cssRules) {
      if (!r.selectorText || !n.matches(r.selectorText)) continue;
      const i = text.search(new RegExp(`(^|[\\n}])\\s*${r.selectorText.split(/\s*,\s*/)[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[,{]`));
      const head = i < 0 ? '' : text.slice(0, i + text.slice(i).search(/[^\s}]/));
      out.push({ selector: r.selectorText, file: at[1], line: i < 0 ? null : +at[2] + head.split('\n').length - 1 });
    }
  }
  return out;
}

function describeElement(n) {
  const trace = traceOf(originOf(n));
  const own = n.closest('[data-code]');
  if (!trace.length && own) {
    const [, file, line] = /^(.*?)(?::(\d+))?$/.exec(own.dataset.code);
    trace.push(line ? codeMap().at(file, +line) : { file });
  }
  const said = (n.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 80);
  const kind = { button: 'Button', text: 'Text', input: 'Slider', canvas: 'Canvas' }[n.tagName.toLowerCase()] || 'Panel';
  return {
    kind: 'page-element',
    name: said ? `${kind} "${said.slice(0, 40)}"` : n.id ? words(n.id) : `${kind} <${n.tagName.toLowerCase()}>`,
    selector: selectorOf(n),
    text: said || undefined,
    css: cssOf(n),
    inlineStyle: n.getAttribute('style') || undefined,
    code: useful(trace),
    trace,
  };
}

/** Elements at a point, front first, skipping see-through backdrops. */
export function elementsAt(x, y, ignore) {
  document.documentElement.classList.add('notes-seeing'); // the launch graphics normally let clicks through
  const all = document.elementsFromPoint(x, y);
  document.documentElement.classList.remove('notes-seeing');
  const screen = innerWidth * innerHeight;
  return all.filter((n) => {
    if (n.id === 'c' || n === document.body || n === document.documentElement || ignore(n)) return false;
    const b = n.getBoundingClientRect();
    return b.width * b.height < screen * 0.15 && !(n.namespaceURI.endsWith('svg') && n.tagName === 'svg');
  });
}

/* -------------------------------------------------------------- 3D scene */

const visible = (o) => {
  for (let p = o; p; p = p.parent) if (!p.visible) return false;
  return true;
};

function describeHit(h) {
  const o = h.object;
  const path = [];
  for (let p = o; p && !p.isScene; p = p.parent) if (p.name) path.unshift(p.name);
  const piece = pieceOf(o.geometry, h.faceIndex);
  const shape = traceOf(piece?.stack);
  const placed = traceOf(originOf(o));
  const code = useful(shape) || useful(placed);
  const mat = Array.isArray(o.material) ? o.material[h.face?.materialIndex || 0] : o.material;
  const plain = (f) => f && words(f.replace(/^(build|make|create)(?=[A-Z])/, ''));
  const label = words(path.at(-1) || '') || plain(code?.function) || o.type;
  const fn = plain(shape[0]?.function || code?.function); // barrel, box, ... tells pieces apart
  return {
    kind: '3d-object',
    name: fn && fn.toLowerCase() !== label.toLowerCase() ? `${label} (${fn.toLowerCase()})` : label,
    path,
    shape: piece?.type || o.geometry.type,
    instance: h.instanceId,
    material: mat && { type: mat.type, name: mat.name || undefined, color: mat.color && `#${mat.color.getHexString()}` },
    position: round(h.point),
    positionOnObject: round(o.worldToLocal(h.point.clone())),
    distance: +h.distance.toFixed(1),
    code,
    trace: shape.length ? shape : placed,
    placedAt: useful(placed),
  };
}

/** Flame and smoke are drawn over the picture, not as objects, so read their own layer. */
function effectAt(fx, renderer, u, v) {
  const rt = fx?.pass?.active && fx.pass.rt;
  if (!rt) return null;
  const px = new Uint16Array(4);
  renderer.readRenderTargetPixels(rt, Math.floor(u * rt.width), Math.floor((1 - v) * rt.height), 1, 1, px);
  const [r, g, b, through] = [...px].map((h) => THREE.DataUtils.fromHalfFloat(h));
  const flame = r > 1.2 && r > b * 1.5;
  if (!(flame || through < 0.65)) return null;
  const gas = !flame && fx.pass.u.uGas.value > 0; // from the simulation, or the earlier smoke
  const code = codeMap().find('viewer/fx/shaders.js', flame ? 'vec3 plumeField(' : gas ? 'float gasDensity(' : 'float cloudDensity(');
  const from = flame ? ['launchState.js', 'function boosterThrottle'] : gas ? ['gas.js', 'goTo(t, how'] : ['launchState.js', 'function cloudAt'];
  return {
    kind: 'effect',
    name: flame ? 'Engine flame' : 'Launch smoke',
    thickness: +(1 - through).toFixed(2),
    color: [r, g, b].map((n) => +n.toFixed(2)),
    code,
    trace: [code, codeMap().find(`viewer/fx/${from[0]}`, from[1])],
  };
}

export function pickAt(x, y, { scene, camera, renderer, fx, ignore }) {
  const out = elementsAt(x, y, ignore).slice(0, 3).map(describeElement);
  const u = x / innerWidth;
  const v = y / innerHeight;
  const effect = effectAt(fx, renderer, u, v);
  if (effect) out.push(effect);

  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2(u * 2 - 1, 1 - v * 2), camera);
  const seen = new Set();
  const meshes = [];
  scene.traverseVisible((o) => {
    if (o.geometry && o.material && visible(o)) meshes.push(o);
  });
  for (const h of ray.intersectObjects(meshes, false)) {
    if (h.distance < camera.near) continue;
    const d = describeHit(h);
    const key = `${d.name}|${d.code?.line}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(d);
    if (seen.size === 4) break;
  }
  return out.length ? out : [{ kind: 'scene', name: 'Empty space', trace: [] }];
}
