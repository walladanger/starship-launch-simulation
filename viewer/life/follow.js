/* A camera that flies alongside one bird or drone.  B steps to the next one,
 * dragging looks round it, the wheel moves closer, Esc lets go. */
import * as THREE from 'three';

const CSS = 'position:fixed;left:18px;top:18px;padding:7px 14px;border-radius:4px;background:rgba(8,10,14,.6);color:#e9edf2;font:12px/1.4 "Segoe UI",system-ui,sans-serif;letter-spacing:.04em;pointer-events:none;display:none;z-index:42;white-space:nowrap';

export function createFollow({ life, camera, dom, quiet, onChange }) {
  const S = { on: false, i: -1, az: 0, el: 0, dist: 3 };
  const tag = document.createElement('div');
  tag.id = 'lifeTag';
  tag.style.cssText = CSS;
  document.body.appendChild(tag);
  const at = new THREE.Vector3();
  let saved = null;

  function choose(i) {
    const n = life.subjects.length;
    S.i = ((i % n) + n) % n;
    const s = life.subjects[S.i];
    Object.assign(S, { az: 38, el: 12, dist: s.span * (s.kind === 'bird' ? 2.6 : 2.2) });
    if (!S.on) saved = { near: camera.near, fov: camera.fov };
    S.on = true;
    tag.textContent = `${s.label} · B next · drag to look round · scroll closer · Esc leave`;
    tag.style.display = quiet ? 'none' : '';
    onChange(true);
  }
  function leave() {
    if (!S.on) return;
    S.on = false;
    tag.style.display = 'none';
    camera.near = saved.near;
    camera.fov = saved.fov;
    camera.updateProjectionMatrix();
    onChange(false);
  }

  /** Put the camera beside the subject.  Call last, just before drawing. */
  function apply(t, launchTime, ground) {
    if (!S.on) return;
    const s = life.subjects[S.i];
    const { pos, heading } = life.locate(s, t, launchTime);
    const a = heading + (S.az * Math.PI) / 180;
    const e = (S.el * Math.PI) / 180;
    at.copy(pos);
    camera.position.set(pos.x + Math.sin(a) * Math.cos(e) * S.dist, pos.y + Math.sin(e) * S.dist, pos.z + Math.cos(a) * Math.cos(e) * S.dist);
    camera.position.y = Math.max(camera.position.y, ground(camera.position.x, camera.position.z) + 0.15);
    camera.near = Math.min(0.05, S.dist * 0.05);
    camera.fov = 34;
    camera.updateProjectionMatrix();
    camera.up.set(0, 1, 0);
    camera.lookAt(at);
  }

  // while following, the mouse and Esc belong to this camera
  let down = null;
  const take = (type, fn) => window.addEventListener(type, (ev) => { if (S.on && ev.target === dom) { ev.stopPropagation(); fn(ev); } }, { capture: true, passive: false });
  take('pointerdown', (ev) => { down = [ev.clientX, ev.clientY]; });
  take('pointermove', (ev) => {
    if (!down) return;
    S.az -= (ev.clientX - down[0]) * 0.3;
    S.el = Math.max(-80, Math.min(85, S.el + (ev.clientY - down[1]) * 0.25));
    down = [ev.clientX, ev.clientY];
    onChange(true);
  });
  window.addEventListener('pointerup', () => { down = null; }, true);
  take('wheel', (ev) => {
    ev.preventDefault();
    const { span } = life.subjects[S.i];
    S.dist = Math.max(span * 0.7, Math.min(span * 40, S.dist * Math.exp(ev.deltaY * 0.0012)));
    onChange(true);
  });
  window.addEventListener('keydown', (ev) => {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName || '') || ev.target.isContentEditable || ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const k = ev.key.toLowerCase();
    if (k === 'b' && !ev.repeat) choose(S.i + (ev.shiftKey ? -1 : 1));
    else if (S.on && (k === 'escape' || k === 'v')) { ev.stopImmediatePropagation(); leave(); }
  }, true);

  return {
    state: S, choose, leave, apply,
    /** by id, such as 'FpvQuad' or 'pelican-0' */
    watch(id, view = {}) {
      const i = life.subjects.findIndex((s) => s.id === id);
      if (i < 0) throw new Error(`no bird or drone called ${id}`);
      choose(i);
      Object.assign(S, view);
      onChange(true);
    },
  };
}
