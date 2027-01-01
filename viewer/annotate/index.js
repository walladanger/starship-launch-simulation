/* Notes: point at anything on screen, say what is wrong with it, and save the
 * comment, a marked-up picture and the code behind it as files on the PC.
 * Only an app can write files (window.notesHost: desktop/notes.cjs on Windows,
 * the Android app's notes-host.js on a phone), so nothing appears without one.
 * host.showLabel, if set, names the button that follows a saved note. */
import './trace.js'; // first: it has to be watching before the scene is built
import { pickAt, elementsAt } from './pick.js';
import { createEditor } from './editor.js';
import { broadcastFrame } from '../anim.js';
import * as timeline from '../timeline.js';
import { landing } from '../flight.js';
import CSS_TEXT from './notes.css';

const { eventsFor, formatClock, stageAt, ACTIVE: FLIGHT = 'film' } = timeline;
const host = typeof window !== 'undefined' ? window.notesHost : null;
const svg = (d) => `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICON = {
  bubble: svg('<path d="M4 5h16v11H11l-5 4v-4H4z"/>'),
  pen: svg('<path d="M4 20l1-5L16 4l4 4L9 19z"/>'),
  square: svg('<rect x="4" y="5" width="16" height="14"/>'),
  circle: svg('<ellipse cx="12" cy="12" rx="9" ry="8"/>'),
  undo: svg('<path d="M8 5L4 9l4 4M4 9h10a5 5 0 010 10h-3"/>'),
  bin: svg('<path d="M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13"/>'),
};
const COLORS = ['#ff3b30', '#ffcc00', '#34c759', '#0a84ff', '#ffffff'];
const FORMATS = { png: 'PNG picture', jpg: 'JPEG picture', webp: 'WebP picture', pdf: 'PDF page' };

/** h('button.on', { onclick, title }, ...children) */
function h(spec, props = {}, ...kids) {
  const [tag, ...cls] = spec.split('.');
  const n = document.createElement(tag);
  if (cls.length) n.className = cls.join(' ');
  const { icon, ...rest } = props;
  Object.assign(n, rest);
  if (icon) n.innerHTML = ICON[icon];
  n.append(...kids);
  return n;
}
const frames = (n) => new Promise((ok) => {
  const step = () => (n-- > 0 ? requestAnimationFrame(step) : ok());
  step();
});

export function installNotes({ scene, camera, renderer }) {
  if (!host) return;
  document.head.append(h('style', { textContent: CSS_TEXT }));
  const root = document.documentElement;
  const mine = (n) => !!n.closest('.notes-ui');
  let busy = false; // pointing, or the note window is open
  let opts = null; // { root, folder, format, folders }

  /* ------------------------------------------------------------- the menu */
  const button = h('button.notes-ui.notes-chip', { icon: 'bubble', title: 'Notes (N adds one)', onclick: () => toggle() });
  button.id = 'notesButton';
  const panel = h('div.notes-ui.notes-panel', { hidden: true });
  const toast = h('div.notes-ui.notes-toast', { hidden: true });
  document.body.append(panel, toast);
  // sits beside the app's Menu button, which is added once the page has loaded
  const place = () => anchor === button && (document.getElementById('desktopBar') || document.body).append(button);
  let anchor = button;
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', () => setTimeout(place));
  else place();
  // the launch has its own icon bar (icons.js), built when it first plays; move in there once it shows
  if (window.BRAIN.anim) {
    const wait = setInterval(() => {
      const { bar } = window.BRAIN.anim;
      if (!bar || !bar.root.offsetWidth) return;
      clearInterval(wait);
      anchor = bar.add({ id: 'annotate', icon: 'annotate', label: 'Notes', key: 'N', onClick: () => toggle() }).el;
      button.remove();
    }, 500);
  }

  let toastTimer;
  function say(text, action) {
    toast.replaceChildren(text, ...(action ? [h('button', action)] : []));
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast.hidden = true), 6000);
  }
  /** Runs a host call; a failure is shown, never swallowed. */
  async function ask(call, ...args) {
    try {
      const r = await host[call](...args);
      if (r && r.root) opts = r;
      return r;
    } catch (e) {
      say(String(e.message || e).replace(/^Error invoking remote method '[^']*': (Error: )?/, ''));
      return null;
    }
  }

  async function toggle(open = panel.hidden, tab = 'notes') {
    if (open && !(await ask('state'))) return;
    panel.hidden = !open;
    if (!open) return;
    showTab(tab);
    const b = anchor.getBoundingClientRect();
    panel.style.top = `${b.bottom + 6}px`;
    panel.style.left = `${Math.max(8, Math.min(b.left, innerWidth - panel.offsetWidth - 8))}px`;
  }

  function showTab(tab) {
    const tabs = h('div.notes-tabs', {}, ...[['notes', 'Notes'], ['options', 'Options']].map(([id, label]) =>
      h(id === tab ? 'button.on' : 'button', { textContent: label, onclick: () => showTab(id) })));
    if (tab === 'notes') {
      const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => file.files[0] && markPicture(file.files[0]) });
      panel.replaceChildren(tabs,
        h('button', { textContent: 'Add note (N)', onclick: startPointing }),
        h('button', { textContent: 'Take a screenshot', onclick: screenshot }),
        h('button', { textContent: 'Mark up a picture…', onclick: () => file.click() }), file,
        h('label', { textContent: 'Folder' }), folderRow());
    } else {
      panel.replaceChildren(tabs,
        h('label', { textContent: 'Save pictures as' }), formatSelect(),
        h('label', { textContent: 'Keep notes in' }), h('div.notes-path', { textContent: opts.root }),
        h('button', { textContent: 'Choose another place…', onclick: async () => { await ask('chooseRoot'); showTab('options'); } }));
    }
  }

  function formatSelect() {
    const s = h('select', { onchange: () => ask('setOptions', { format: s.value }) },
      ...Object.entries(FORMATS).map(([value, textContent]) => h('option', { value, textContent })));
    s.value = opts.format;
    return s;
  }

  /** Folder list with New, Rename and Show. */
  function folderRow() {
    const row = h('div.notes-folder');
    const list = () => {
      const s = h('select', { onchange: () => ask('setOptions', { folder: s.value }) },
        ...opts.folders.map((f) => h('option', { value: f, textContent: f })));
      s.value = opts.folder;
      row.replaceChildren(s,
        h('button', { textContent: 'New', onclick: () => name('newFolder', '') }),
        h('button', { textContent: 'Rename', onclick: () => name('renameFolder', opts.folder) }),
        h('button', { textContent: 'Show', title: 'Open this folder in Explorer', onclick: () => ask('show') }));
    };
    const name = (call, value) => {
      const input = h('input', { value, placeholder: 'Folder name', maxLength: 60 });
      const ok = async () => {
        if (await ask(call, input.value)) list();
      };
      input.onkeydown = (e) => {
        if (e.key === 'Enter') ok();
        if (e.key === 'Escape') list();
        if (e.key === 'Enter' || e.key === 'Escape') e.preventDefault();
      };
      row.replaceChildren(input, h('button', { textContent: 'OK', onclick: ok }), h('button', { textContent: 'Cancel', onclick: list }));
      input.focus();
      input.select();
    };
    list();
    return row;
  }

  /* ------------------------------------------------------------- pointing */
  const veil = h('div.notes-ui.notes-veil', { hidden: true });
  const outline = h('div.notes-ui.notes-outline', { hidden: true });
  document.body.append(veil, outline);
  let resume = false;

  function hold() { // the launch waits while a note is written
    const anim = window.BRAIN.anim;
    resume = !!anim?.state.playing;
    if (resume) anim.pause();
  }
  function release() {
    busy = false;
    if (resume) {
      const { anim } = window.BRAIN;
      const shown = anim.graphicsShown(); // play() turns them on
      anim.play();
      anim.showGraphics(shown);
    }
    resume = false;
  }

  async function startPointing() {
    if (busy) return;
    busy = true;
    if (!(await ask('state'))) {
      busy = false;
      return;
    }
    panel.hidden = true;
    hold();
    veil.hidden = false;
    say('Click what the note is about. Esc cancels.');
  }
  function stopPointing() {
    veil.hidden = outline.hidden = toast.hidden = true;
  }
  veil.onpointermove = (e) => {
    const n = elementsAt(e.clientX, e.clientY, mine)[0];
    outline.hidden = !n;
    if (!n) return;
    const b = n.getBoundingClientRect();
    outline.style.cssText = `left:${b.left - 3}px;top:${b.top - 3}px;width:${b.width + 6}px;height:${b.height + 6}px`;
  };
  veil.onclick = async (e) => {
    const [x, y] = [e.clientX, e.clientY];
    stopPointing();
    try {
      const targets = pickAt(x, y, { scene, camera, renderer, fx: window.BRAIN.fx, ignore: mine });
      openNote({ image: await grab(), targets, point: { x: x / innerWidth, y: y / innerHeight } });
    } catch (err) {
      release();
      say(`The note could not be started: ${err.message}`);
    }
  };
  // automation hook: what a click at a screen point would resolve to
  window.BRAIN.pick = (x, y) => pickAt(x, y, { scene, camera, renderer, fx: window.BRAIN.fx, ignore: () => false });

  async function grab() {
    root.classList.add('notes-hide');
    try {
      await frames(2); // let the screen redraw without our own controls
      // a picture that never arrives must not leave the tool stuck; a software
      // renderer working through a backlog of frames can take its time to answer
      const late = new Promise((_, no) => setTimeout(() => no(new Error('the screen did not answer. Try again.')), 90000));
      return await createImageBitmap(new Blob([await Promise.race([host.capture(), late])], { type: 'image/png' }));
    } finally {
      root.classList.remove('notes-hide');
    }
  }

  async function screenshot() {
    if (busy) return;
    busy = true;
    panel.hidden = true;
    hold();
    try {
      openNote({ image: await grab(), targets: [{ kind: 'screenshot', name: 'Whole screen' }] });
    } catch (err) {
      release();
      say(`The screenshot failed: ${err.message}`);
    }
  }

  async function markPicture(file) {
    if (busy) return;
    busy = true;
    panel.hidden = true;
    hold();
    try {
      openNote({ image: await createImageBitmap(file), targets: [{ kind: 'picture', name: file.name }] });
    } catch {
      release();
      say(`${file.name} could not be opened as a picture.`);
    }
  }

  /* ---------------------------------------------------------- note window */
  function moment() {
    const anim = window.BRAIN.anim;
    if (!anim) return undefined;
    const t = anim.state.t;
    const f = broadcastFrame(t);
    return {
      clock: formatClock(f.clock),
      missionSeconds: +f.clock.toFixed(2),
      showSeconds: +t.toFixed(2), // what BRAIN.anim.seek() takes in this version
      stage: stageAt(eventsFor(FLIGHT, landing), f.clock, f.focus),
      onCamera: f.focus,
    };
  }
  function eye() {
    const d = camera.getWorldDirection(camera.position.clone());
    const r = (v) => v.toArray().map((n) => +n.toFixed(3));
    return { position: r(camera.position), direction: r(d), fov: +camera.fov.toFixed(1) };
  }

  function openNote({ image, targets, point }) {
    const ed = createEditor(image);
    if (point) {
      const r = image.width / 40;
      ed.add({ type: 'circle', color: ed.state.color, x: point.x * image.width - r, y: point.y * image.height - r, w: 2 * r, h: 2 * r });
    }
    const inApp = targets[0].kind !== 'picture';
    const flight = inApp ? moment() : undefined;
    const view = inApp ? eye() : undefined;
    let target = targets[0];

    /* tools */
    const tool = (id, title) => h('button', { icon: id, title, onclick: () => { ed.setTool(id); lit(); } });
    const tools = { pen: tool('pen', 'Pen'), square: tool('square', 'Square'), circle: tool('circle', 'Circle') };
    const swatches = COLORS.map((c) => {
      const b = h('button.notes-swatch', { title: 'Colour', onclick: () => { ed.setColor(c); lit(); } });
      b.style.background = c;
      b.dataset.color = c;
      return b;
    });
    const any = h('input', { type: 'color', title: 'Any colour', value: ed.state.color, oninput: () => { ed.setColor(any.value); lit(); } });
    const lit = () => {
      for (const id in tools) tools[id].classList.toggle('on', ed.state.tool === id);
      for (const s of swatches) s.classList.toggle('on', s.dataset.color === ed.state.color);
      any.value = ed.state.color;
    };
    lit();
    const bar = h('div.notes-tools', {}, ...Object.values(tools), ...swatches, any,
      h('button', { icon: 'undo', title: 'Undo', onclick: ed.undo }),
      h('button', { icon: 'bin', title: 'Delete the selected mark', onclick: ed.remove }));

    /* the form */
    const where = h('div.notes-code');
    const showWhere = () => {
      const c = target.code;
      where.textContent = c ? `${c.file}${c.line ? `:${c.line}` : ''}${c.function ? `  ${c.function}` : ''}` : '';
      where.title = c?.code || '';
    };
    const what = h('select', { onchange: () => { target = targets[what.value]; showWhere(); } },
      ...targets.map((t, value) => h('option', { value, textContent: t.name })));
    showWhere();
    const comment = h('textarea', { placeholder: 'What should change?', rows: 7 });
    const problem = h('div.notes-problem');
    const save = h('button.notes-main', { textContent: 'Save' });
    const box = h('dialog.notes-ui.notes-dialog', {},
      h('div.notes-picture', {}, bar, h('div', {}, ed.canvas)),
      h('div.notes-form', {},
        h('label', { textContent: 'Note about' }), what, where,
        comment,
        h('label', { textContent: 'Folder' }), folderRow(),
        h('label', { textContent: 'Picture' }), formatSelect(),
        problem,
        h('div.notes-end', {}, h('button', { textContent: 'Cancel', onclick: () => box.close() }), save)));

    box.oncancel = (e) => {
      if (comment.value.trim()) e.preventDefault(); // Esc never throws away typing; Cancel does
    };
    box.onclose = () => {
      box.remove();
      image.close();
      release();
    };
    for (const type of ['keydown', 'keyup']) {
      box.addEventListener(type, (e) => {
        e.stopPropagation(); // the launch has its own single-letter keys
        const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
        if (type === 'keydown' && !typing && (e.key === 'Delete' || e.key === 'Backspace')) ed.remove();
        if (type === 'keydown' && !typing && e.ctrlKey && e.key.toLowerCase() === 'z') ed.undo();
      });
    }
    save.onclick = async () => {
      save.disabled = true;
      problem.textContent = '';
      try {
        const words = comment.value.trim();
        const { format, folder } = opts;
        const done = await host.save({
          folder,
          format,
          title: target.name,
          picture: await ed.file(format),
          // a bare picture stays just a picture
          note: words || point ? {
            comment: words,
            target,
            otherTargets: targets.filter((t) => t !== target).map(({ kind, name, code }) => ({ kind, name, code })),
            point: point && { x: +point.x.toFixed(4), y: +point.y.toFixed(4) },
            picture: { width: image.width, height: image.height, marks: ed.marks() },
            flight,
            camera: view,
            scene: inApp ? location.search : undefined,
          } : null,
        });
        box.close();
        say(`Saved ${done.file} in ${done.folder}.`, { textContent: host.showLabel || 'Show', onclick: () => ask('show', done.file) });
      } catch (e) {
        save.disabled = false;
        problem.textContent = `Not saved: ${String(e.message || e).replace(/^Error invoking remote method '[^']*': (Error: )?/, '')}`;
      }
    };

    document.body.append(box);
    box.showModal();
    ed.draw();
    comment.focus();
  }

  /* ----------------------------------------------------------------- keys */
  panel.addEventListener('keydown', (e) => {
    e.stopPropagation(); // typing a folder name must not fly the camera
    if (e.key === 'Escape' && e.target.tagName !== 'INPUT') toggle(false);
  });
  addEventListener('keydown', (e) => {
    if (!veil.hidden && e.key === 'Escape') {
      e.stopImmediatePropagation(); // or the fly camera would switch off too
      stopPointing();
      release();
      return;
    }
  }, true);
  addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'n' || e.repeat || e.ctrlKey || e.altKey || e.metaKey) return;
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    startPointing();
  });
  addEventListener('pointerdown', (e) => {
    if (!panel.hidden && !panel.contains(e.target) && !anchor.contains(e.target)) panel.hidden = true;
  }, true);

  window.BRAIN.notes = { add: startPointing, menu: () => toggle() };
}
