/* The settings menu (F6): every setting in fx/tuning.js, on a few pages (VFX
 * first), with sliders, search, a moment to loop for each effect, and named sets of settings.
 *
 * ctx = { anim, only, moments, auto, options, levels, quality, pickQuality, speed }
 *   only       ids of the sections that do something on this page
 *   moments    () => ({ section: [from, to] }) in show time
 *   auto(path) what a setting left at "as the sky" or "as the fuel" comes to
 */
import {
  SECTIONS, TABS, tuneOf, setTune, resetTune, isChanged, changedTune, loadTune, onTune, presets, savePreset, removePreset,
} from '../fx/tuning.js';
import CSS_TEXT from './panel.css';

function h(spec, props = {}, ...kids) {
  const [tag, ...cls] = spec.split('.');
  const n = Object.assign(document.createElement(tag), props);
  if (cls.length) n.className = cls.join(' ');
  n.append(...kids);
  return n;
}

export function createEffectsPanel(ctx) {
  const { anim } = ctx;
  document.head.append(h('style', { textContent: CSS_TEXT }));
  const rows = new Map(); // path -> refresh()
  const parts = []; // one per section
  const say = h('div.fxm-say');
  say.setAttribute('role', 'status');
  let sayTimer;
  const tell = (text) => {
    say.textContent = text;
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => { say.textContent = ''; }, 6000);
  };

  /* A slider can send several values per frame; only the last one counts. */
  const waiting = new Map();
  const send = (path, v) => {
    if (!waiting.size) requestAnimationFrame(() => {
      const all = [...waiting];
      waiting.clear();
      all.forEach(([p, x]) => setTune(p, x));
    });
    waiting.set(path, v);
  };

  function row(s, i) {
    const path = `${s.id}.${i.id}`;
    const id = `fxm-${s.id}-${i.id}`;
    const undo = h('button.fxm-undo', { type: 'button', textContent: 'Reset', onclick: () => resetTune(path) });
    undo.setAttribute('aria-label', `Reset ${i.name}`);
    const line = h('div.fxm-line', {}, h('label', { htmlFor: id, textContent: i.name }), undo);
    const el = h('div.fxm-row', {}, line);
    const now = () => tuneOf(path) ?? ctx.auto(path);
    let show;
    if (i.kind === 'range') {
      const k = i.percent ? 100 : 1; // shown as a percentage, kept as a multiplier
      const limits = { min: i.min * k, max: i.max * k, step: i.step * k };
      const slide = h('input', { type: 'range', ...limits });
      slide.setAttribute('aria-label', i.name);
      const box = h('input', { id, type: 'number', ...limits });
      // slow ones rebuild something, so they wait until the slider is let go
      slide.addEventListener('input', () => { if (i.slow) box.value = slide.value; else send(path, Number(slide.value) / k); });
      if (i.slow) slide.addEventListener('change', () => setTune(path, Number(slide.value) / k));
      slide.addEventListener('pointerup', () => slide.blur()); // the keyboard flies the camera
      box.addEventListener('change', () => { if (box.value !== '') setTune(path, Number(box.value) / k); show(); });
      line.append(box, h('span.fxm-unit', { textContent: i.percent ? '%' : i.unit }));
      el.append(slide);
      show = () => {
        const v = now() * k;
        slide.value = v;
        if (document.activeElement !== box || Number(box.value) !== v) box.value = Number(v.toFixed(3));
      };
    } else if (i.kind === 'toggle') {
      const box = h('input', { id, type: 'checkbox', onchange: () => setTune(path, box.checked) });
      line.append(box);
      show = () => { box.checked = now(); };
    } else if (i.kind === 'color') {
      const box = h('input', { id, type: 'color', oninput: () => send(path, box.value) });
      line.append(box);
      show = () => { box.value = now(); };
    } else {
      const box = h('select', { id, onchange: () => { setTune(path, box.value); box.blur(); } }, ...i.options.map(([value, textContent]) => h('option', { value, textContent })));
      line.append(box);
      show = () => { box.value = now(); };
    }
    el.append(h('p', { textContent: i.about }));
    const refresh = () => { show(); el.classList.toggle('changed', isChanged(path)); };
    rows.set(path, refresh);
    return { el, path, text: `${i.name} ${i.about}`.toLowerCase() };
  }

  /* ---------------------------------------------------------- moments */
  let loop = null; // { id, from, to }
  function play(id) {
    if (loop?.id === id) loop = null;
    else {
      const m = ctx.moments()[id];
      if (anim.pilot) return tell('Leave the flight first, then loop a moment of the film.');
      if (!m) return tell(id === 'sea' ? 'Choose the sea landing first.' : 'This effect does not happen in this flight.');
      loop = { id, from: m[0], to: m[1] };
      anim.play();
      anim.seek(loop.from);
    }
    syncMoments();
  }
  function syncMoments() {
    for (const p of parts) {
      if (!p.again) continue;
      p.again.classList.toggle('on', loop?.id === p.id);
      p.again.textContent = loop?.id === p.id ? 'Stop looping' : 'Loop this moment';
      p.hold.textContent = anim.state.playing ? 'Freeze' : 'Continue';
    }
  }

  const body = h('div.fxm-body');
  body.id = 'fxm-page';
  body.setAttribute('role', 'tabpanel');
  const order = TABS.flatMap((x) => x.sections);
  for (const s of SECTIONS.filter((x) => ctx.only.includes(x.id)).sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))) {
    const count = h('span.fxm-count');
    const head = h('summary', {}, h('span', { textContent: s.name }), count);
    const items = s.items.filter((i) => i.id !== 'on').map((i) => row(s, i));
    if (s.items[0].id === 'on') {
      const path = `${s.id}.on`;
      const box = h('input', { type: 'checkbox', title: s.items[0].name, onchange: () => setTune(path, box.checked) });
      box.setAttribute('aria-label', s.items[0].name);
      head.append(box);
      rows.set(path, () => { box.checked = tuneOf(path); });
    }
    const inner = h('div.fxm-in', {}, h('p', { textContent: s.about }));
    const part = { id: s.id, items, count, text: `${s.name} ${s.about}`.toLowerCase() };
    if (anim && ctx.moments()[s.id] !== undefined) {
      part.again = h('button', { type: 'button', textContent: 'Loop this moment', onclick: () => play(s.id) });
      part.hold = h('button', { type: 'button', textContent: 'Freeze', onclick: () => { anim.toggle(); syncMoments(); } });
      inner.append(h('div.fxm-moment', {}, part.again, part.hold));
    }
    if (s.id === 'perf') {
      part.speed = h('p');
      part.level = h('select', { id: 'fxm-level', onchange: () => { ctx.pickQuality(part.level.value); part.level.blur(); refreshAll(); } }, ...ctx.levels.map((l) => h('option', { value: l.id, textContent: l.name })));
      inner.append(part.speed, h('div.fxm-row', {}, h('div.fxm-line', {}, h('label', { htmlFor: 'fxm-level', textContent: 'Picture quality' }), part.level),
        h('p', { textContent: 'Sets sharpness of everything at once. F4 steps through the levels.' })));
    }
    inner.append(...items.map((r) => r.el));
    part.reset = h('button', { type: 'button', textContent: `Reset ${s.name.toLowerCase()}`, onclick: () => resetTune(s.id) });
    inner.append(h('div.fxm-moment', {}, part.reset));
    part.el = h('details', {}, head, inner);
    parts.push(part);
    body.append(part.el);
  }

  /* ------------------------------------------------------------- pages */
  const tabs = TABS.filter((x) => x.sections.some((id) => ctx.only.includes(id))).map((x) => {
    const b = h('button', { type: 'button', textContent: x.name, onclick: () => turnTo(x.id) });
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-controls', 'fxm-page');
    return { ...x, b };
  });
  const bar = h('div.fxm-tabs', {}, ...tabs.map((x) => x.b));
  bar.setAttribute('role', 'tablist');
  let page = tabs[0].id;
  /** Shows one page; while searching, every page. */
  function turnTo(id = page) {
    if (id !== page) { find.value = ''; if (folded) parts.forEach((p, k) => { p.el.open = folded[k]; }); folded = null; }
    page = id;
    for (const x of tabs) {
      x.b.setAttribute('aria-selected', x.id === id);
      x.b.tabIndex = x.id === id ? 0 : -1;
    }
    const mine = tabs.find((x) => x.id === id).sections;
    for (const p of parts) {
      p.el.hidden = !mine.includes(p.id);
      for (const r of p.items) r.el.hidden = false;
    }
    body.scrollTop = 0;
  }
  bar.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    const at = tabs.findIndex((x) => x.id === page);
    const to = tabs[(at + step + tabs.length) % tabs.length];
    turnTo(to.id);
    to.b.focus();
  });

  const find = h('input.fxm-search', { type: 'search', placeholder: 'Find a setting' });
  find.setAttribute('aria-label', 'Find a setting');
  let folded = null; // which sections were open before searching
  find.addEventListener('input', () => {
    const q = find.value.trim().toLowerCase();
    if (!q) { parts.forEach((p, k) => { if (folded) p.el.open = folded[k]; }); folded = null; turnTo(); return; }
    folded ||= parts.map((p) => p.el.open);
    parts.forEach((p) => {
      const all = p.text.includes(q);
      let any = false;
      for (const r of p.items) {
        const hit = all || r.text.includes(q);
        r.el.hidden = !hit;
        any ||= hit;
      }
      p.el.hidden = !any;
      p.el.open = any;
    });
  });
  parts[0].el.open = true; // the first page opens on its first subject
  turnTo();

  /* ------------------------------------------------- named settings */
  const list = h('select');
  list.setAttribute('aria-label', 'Saved settings');
  const name = h('input', { placeholder: 'Name for these settings', maxLength: 40 });
  name.setAttribute('aria-label', 'Name for these settings');
  const paste = h('textarea', { placeholder: 'Paste settings here' });
  paste.setAttribute('aria-label', 'Settings to load');
  const load = h('button', { type: 'button', textContent: 'Load', onclick: () => list.value && take(presets(localStorage)[list.value], list.value) });
  const drop = h('button', { type: 'button', textContent: 'Delete', onclick: () => { const n = list.value; removePreset(localStorage, n); listNames(); tell(`Deleted ${n}`); } });
  function listNames(pick) {
    const names = Object.keys(presets(localStorage)).sort((a, b) => a.localeCompare(b));
    list.replaceChildren(...(names.length ? names.map((n) => h('option', { value: n, textContent: n })) : [h('option', { value: '', textContent: 'Nothing saved yet' })]));
    if (pick) list.value = pick;
    list.disabled = load.disabled = drop.disabled = !names.length;
  }
  function take(set, what) {
    const bad = loadTune(set);
    tell(bad.length ? `Loaded ${what}, but these were not understood: ${bad.join(', ')}` : `Loaded ${what}`);
  }
  const save = () => {
    const n = savePreset(localStorage, name.value);
    if (!n) { tell(name.value.trim() ? 'Could not save on this computer.' : 'Give the settings a name first.'); return; }
    name.value = '';
    listNames(n);
    tell(`Saved ${n}`);
  };
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') save(); });
  const pasted = h('div', { hidden: true }, paste, h('button', { type: 'button', textContent: 'Use', onclick: () => {
    try {
      take(JSON.parse(paste.value), 'the pasted settings');
      pasted.hidden = true;
      paste.value = '';
    } catch { tell('That is not a set of effect settings.'); }
  } }));
  const foot = h('footer', {},
    h('div', {}, list, load, drop),
    h('div', {}, name, h('button', { type: 'button', textContent: 'Save', onclick: save })),
    h('div', {},
      h('button', { type: 'button', textContent: 'Copy settings', onclick: async () => {
        const text = JSON.stringify(changedTune(), null, 2);
        try { await navigator.clipboard.writeText(text); tell('Copied. Only what differs from normal is listed.'); } catch {
          paste.value = text; pasted.hidden = false; paste.select(); tell('Copy the text from the box.');
        }
      } }),
      h('button', { type: 'button', textContent: 'Paste settings', onclick: () => { pasted.hidden = !pasted.hidden; if (!pasted.hidden) paste.focus(); } })),
    pasted, say);

  const close = h('button', { type: 'button', textContent: 'Close (F6)', onclick: () => toggle(false) });
  const root = h('section.fxm', { hidden: true }, h('header', {}, h('b', { textContent: 'Settings' }),
    h('button', { type: 'button', textContent: 'Reset all', onclick: () => tell(resetTune() ? 'Everything is back to normal' : 'Nothing was changed') }), close), bar, find, body, foot);
  root.setAttribute('aria-label', 'Settings');
  document.body.append(root);
  // typing here must not move the camera; F keys still work
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') toggle(false);
    if (!/^F\d/.test(e.key)) e.stopPropagation();
  });
  root.addEventListener('keyup', (e) => e.stopPropagation());
  root.addEventListener('click', (e) => { if (e.detail && e.target.tagName === 'BUTTON') e.target.blur(); });

  function counts() {
    for (const p of parts) {
      const n = Object.keys(changedTune()).filter((x) => x.startsWith(`${p.id}.`)).length;
      p.count.textContent = n ? `${n} changed` : '';
      p.reset.disabled = !n;
    }
  }
  function refreshAll() {
    rows.forEach((f) => f());
    counts();
    const perf = parts.find((p) => p.level);
    if (perf) perf.level.value = ctx.quality();
  }
  onTune((path) => {
    if (root.hidden) return;
    // a sky brings its own sun, haze and clouds; a fuel its own colours
    if (/\.(preset|fuel)$/.test(path)) refreshAll();
    else rows.get(path)?.();
    counts();
  });

  let button = null;
  function toggle(on = root.hidden) {
    root.hidden = !on;
    button?.(on);
    if (!on) { document.activeElement?.blur?.(); return; }
    listNames(list.value);
    refreshAll();
    if (anim) syncMoments();
  }
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'F6' || e.repeat || e.altKey || e.ctrlKey) return;
    e.preventDefault();
    toggle();
  }, true);

  if (anim) {
    // the launch's icon bar is built when it first plays
    const wait = setInterval(() => {
      if (!anim.bar) return;
      clearInterval(wait);
      const b = anim.bar.add({ id: 'effects', group: 'screen', panel: 'display', icon: 'effects', label: 'Settings', about: 'VFX such as rocks and rubble, fire and smoke, sky, sound and speed.', key: 'F6', onClick: () => toggle() });
      button = (on) => b.setActive(on);
      button(!root.hidden);
    }, 300);
  } else {
    const b = h('button', { type: 'button', id: 'effectsBtn', textContent: 'SETTINGS', title: 'Settings (F6)', onclick: () => { toggle(); b.blur(); } });
    document.getElementById('views')?.append(b);
  }

  let wasPlaying = null;
  let frames = 0;
  let since = performance.now();
  /** Once per drawn frame. */
  function tick() {
    if (loop) {
      const { t } = anim.state;
      if (anim.pilot || t < loop.from - 2 || t > loop.to + 3) { loop = null; syncMoments(); } // taken elsewhere by hand
      else if (t >= loop.to) anim.seek(loop.from);
    }
    if (anim && !root.hidden && anim.state.playing !== wasPlaying) { wasPlaying = anim.state.playing; syncMoments(); }
    frames++;
    const now = performance.now();
    if (now - since < 700) return;
    const perf = parts.find((p) => p.speed);
    if (perf && !root.hidden && perf.el.open) perf.speed.textContent = ctx.speed((frames * 1000) / (now - since));
    frames = 0;
    since = now;
  }
  return { toggle, tick, root, loop: play, get looping() { return loop && loop.id; } };
}

