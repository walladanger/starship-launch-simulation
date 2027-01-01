/* Icon set and the corner icon bar.
 *
 * Icons are 24x24 line drawings in currentColor, 1.8 stroke, round caps, no
 * fill, so they take the colour of whatever they sit on. Other tools can put a
 * button in the bar: bar.add({ id, group, icon, label, key, onClick }), or a list
 * with bar.addMenu({ ..., items, current, onPick }).
 *
 * A panel is a see-through pop-up under one button, in sections, each choice
 * with a line about it: bar.addPanel({ id, group, icon, label, key, sections }),
 * where sections() returns [{ title, items: [{ id, name, about, key, on,
 * disabled, pick }] }]. bar.add({ ..., panel: 'display', about }) puts a tool in
 * that panel as one more choice instead of a button of its own.
 */
const PATHS = {
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  back: '<path d="M18 5.5v13L8.5 12z"/><path d="M6 5.5v13"/>',
  next: '<path d="M6 5.5v13l9.5-6.5z"/><path d="M18 5.5v13"/>',
  // named cameras: a frame with a lens in it
  views: '<path d="M3 8V5h3M18 5h3v3M21 16v3h-3M6 19H3v-3"/><circle cx="12" cy="12" r="3.5"/>',
  restart: '<path d="M4 5v5h5"/><path d="M4.6 10A8 8 0 1 1 4 13.5"/>',
  // a dial with the needle past centre
  speed: '<path d="M4.2 17.5a9 9 0 1 1 15.6 0"/><path d="M12 13.5l4-4.5"/>',
  // film camera
  auto: '<rect x="3" y="7" width="12" height="10" rx="2"/><path d="M15 11l6-3.5v9L15 13"/>',
  // a vehicle with a path around it
  orbit: '<path d="M12 4.5c1.5 1.6 2 3.4 2 5.5v6h-4v-6c0-2.1.5-3.9 2-5.5z"/><path d="M7.5 10.3C4.8 11 3 12.2 3 13.6c0 2.3 4 4.2 9 4.2s9-1.9 9-4.2c0-1.4-1.8-2.6-4.5-3.3"/>',
  // four-way arrows
  fly: '<path d="M12 3v18M3 12h18"/><path d="M9.5 5.5L12 3l2.5 2.5M9.5 18.5L12 21l2.5-2.5M5.5 9.5L3 12l2.5 2.5M18.5 9.5L21 12l-2.5 2.5"/>',
  // a control stick
  stick: '<circle cx="12" cy="5.5" r="2.5"/><path d="M12 8v8M5 20.5v-2.5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v2.5z"/>',
  pip: '<rect x="3" y="5" width="18" height="14" rx="2"/><rect x="12" y="11.5" width="6" height="4.5" rx=".8"/>',
  split: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 5v14"/>',
  swap: '<path d="M4 8.5h15M15.5 5L19 8.5 15.5 12"/><path d="M20 15.5H5M8.5 12L5 15.5 8.5 19"/>',
  // two arms closing on a rocket
  landing: '<path d="M12 3c1.4 1.5 1.9 3.1 1.9 5v6.5h-3.8V8c0-1.9.5-3.5 1.9-5z"/><path d="M3 9.5h4.5M16.5 9.5H21"/><path d="M4 20.5h16M12 17v1"/>',
  hide: '<path d="M3 12c2.2-3.9 5.3-5.8 9-5.8s6.8 1.9 9 5.8c-2.2 3.9-5.3 5.8-9 5.8S5.2 15.9 3 12z"/><path d="M4.5 4.5l15 15"/>',
  // three sliders
  quality: '<path d="M4 7h9M17 7h3M4 12h3M11 12h9M4 17h11M19 17h1"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="17" cy="17" r="2"/>',
  // a flame
  effects: '<path d="M12 3c.6 3.2 5.5 5.2 5.5 10.2a5.5 5.5 0 0 1-11 0c0-2 .9-3.4 2.1-4.6.2 1.4.8 2.2 1.6 2.6C10.3 8 11 5.5 12 3z"/>',
  sound: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11"/>',
  mute: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/>',
  annotate: '<path d="M4 5.5h16v11h-8.5L7 20.5v-4H4z"/><path d="M8 9.5h8M8 12.7h5"/>',
};

export const ICON_NAMES = Object.keys(PATHS);

/** SVG text of one icon. */
export function icon(name, size = 20) {
  if (!PATHS[name]) throw new Error(`no icon called ${name}`);
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[name]}</svg>`;
}

const CSS = `
.iconbar{position:absolute;top:14px;right:14px;display:flex;gap:8px;pointer-events:none;font:12px "Segoe UI",system-ui,sans-serif}
.iconbar div{position:relative;display:flex;border-radius:4px;background:rgba(8,10,14,.6);pointer-events:auto}
.iconbar button{position:relative;display:flex;align-items:center;gap:5px;height:34px;min-width:36px;justify-content:center;padding:0 8px;border:0;border-radius:4px;background:none;color:#e9edf2;font:inherit;font-weight:600;cursor:pointer}
.iconbar button:hover{background:rgba(255,255,255,.14)}
.iconbar button:focus-visible{outline:2px solid #fff;outline-offset:-2px}
.iconbar button.on{background:rgba(255,90,60,.85);color:#fff}
.iconbar button:disabled{opacity:.35;cursor:default;background:none}
.iconbar button::after{content:attr(aria-label);position:absolute;top:40px;right:0;padding:5px 9px;border-radius:4px;background:rgba(8,10,14,.85);color:#e9edf2;font-weight:400;white-space:nowrap;opacity:0;pointer-events:none}
.iconbar ul{position:absolute;top:40px;right:0;margin:0;padding:4px;list-style:none;border-radius:4px;background:rgba(8,10,14,.85)}
.iconbar ul[hidden]{display:none}
.iconbar li button{width:100%;justify-content:flex-start;white-space:nowrap;font-weight:400}
.iconbar li button::after{content:none}
.iconbar button[aria-expanded=true]::after{content:none}
.iconbar button:hover::after,.iconbar button:focus-visible::after{opacity:1}
.iconbar .pop{display:block;position:absolute;top:40px;right:0;z-index:2;width:340px;max-height:calc(100vh - 150px);overflow:auto;padding:6px;border-radius:8px;background:rgba(8,10,14,.5);border:1px solid rgba(255,255,255,.12);box-shadow:0 12px 36px rgba(0,0,0,.35);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);scrollbar-width:thin}
.iconbar .pop[hidden]{display:none}
.iconbar .pop h3{margin:8px 8px 4px;font-size:10.5px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;color:rgba(233,237,242,.6)}
.iconbar .pop h3:first-child{margin-top:2px}
.iconbar .pop button{display:grid;grid-template-columns:1fr auto;align-items:baseline;gap:0 8px;width:100%;height:auto;min-height:0;padding:5px 8px;text-align:left;font-weight:400;border-radius:5px}
.iconbar .pop button::after{content:none}
.iconbar .pop b{font-weight:600}
.iconbar .pop kbd{font:11px "Segoe UI",system-ui,sans-serif;color:rgba(233,237,242,.55)}
.iconbar .pop small{grid-column:1/-1;font-size:11.5px;line-height:1.35;color:rgba(233,237,242,.68)}
.iconbar .pop button.on{background:rgba(255,90,60,.78)}
.iconbar .pop button.on small,.iconbar .pop button.on kbd{color:rgba(255,255,255,.85)}`;

export function createIconBar(parent) {
  if (!document.getElementById('iconbarCss')) {
    const style = document.createElement('style');
    style.id = 'iconbarCss';
    style.textContent = CSS;
    document.head.appendChild(style);
  }
  const root = document.createElement('div');
  root.className = 'iconbar';
  root.setAttribute('role', 'toolbar');
  root.setAttribute('aria-label', 'Launch controls');
  parent.appendChild(root);
  const groups = {};
  const panels = {};

  function add({ id, group = 'tools', icon: name, label, key, onClick, panel, about }) {
    if (panel && panels[panel]) return panels[panel].extra({ id, label, key, about, onClick });
    if (!groups[group]) {
      groups[group] = document.createElement('div');
      root.appendChild(groups[group]);
    }
    const el = document.createElement('button');
    el.type = 'button';
    el.dataset.tool = id;
    groups[group].appendChild(el);
    const b = {
      el,
      set(icn, text, value = '') {
        el.innerHTML = icon(icn);
        el.setAttribute('aria-label', key ? `${text} (${key})` : text);
        if (value) el.append(value);
      },
      setActive(on) {
        el.classList.toggle('on', on);
        el.setAttribute('aria-pressed', String(on));
      },
      setEnabled(on) { el.disabled = !on; },
    };
    b.set(name, label);
    el.addEventListener('click', (e) => {
      onClick(e);
      // the keyboard flies the camera, so a clicked button must not keep Space
      if (e.detail) el.blur();
    });
    return b;
  }

  /** A button that opens a small list. items() returns [{ id, name }]. */
  function addMenu({ items, current, onPick, ...opts }) {
    const list = document.createElement('ul');
    list.hidden = true;
    const close = () => {
      list.hidden = true;
      b.el.setAttribute('aria-expanded', 'false');
    };
    const b = add({
      ...opts,
      onClick: () => {
        if (!list.hidden) return close();
        list.replaceChildren(...items().map(({ id, name }) => {
          const li = document.createElement('li');
          const pick = document.createElement('button');
          pick.type = 'button';
          pick.textContent = name;
          pick.classList.toggle('on', id === current());
          pick.addEventListener('click', () => {
            onPick(id);
            close();
          });
          li.append(pick);
          return li;
        }));
        list.hidden = false;
        b.el.setAttribute('aria-expanded', 'true');
      },
    });
    b.el.setAttribute('aria-expanded', 'false');
    b.el.parentNode.appendChild(list);
    window.addEventListener('pointerdown', (e) => { if (!b.el.parentNode.contains(e.target)) close(); });
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    return b;
  }

  /** A button that opens a see-through panel of choices, with a line about each. */
  function addPanel({ sections, stay = false, ...opts }) {
    const pop = document.createElement('div');
    pop.className = 'pop';
    pop.hidden = true;
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', opts.label);
    pop.dataset.panel = opts.id;
    const extras = []; // tools other files put here (see add)
    const isOpen = () => !pop.hidden;
    const close = () => {
      pop.hidden = true;
      b.el.setAttribute('aria-expanded', 'false');
    };
    function render() {
      const all = sections().map((s) => ({ ...s, items: [...s.items] }));
      if (extras.length) {
        const last = all[all.length - 1];
        last.items.push(...extras.map((x) => x.item()));
      }
      pop.replaceChildren(...all.flatMap(({ title, items }) => {
        const out = [];
        if (title) {
          const h = document.createElement('h3');
          h.textContent = title;
          out.push(h);
        }
        for (const it of items) {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.dataset.pick = it.id;
          btn.classList.toggle('on', !!it.on);
          btn.setAttribute('aria-pressed', String(!!it.on));
          btn.disabled = !!it.disabled;
          const name = document.createElement('b');
          name.textContent = it.name;
          btn.append(name);
          const key = document.createElement('kbd');
          key.textContent = it.key || '';
          btn.append(key);
          if (it.about) {
            const about = document.createElement('small');
            about.textContent = it.about;
            btn.append(about);
          }
          btn.addEventListener('click', (e) => {
            it.pick(e);
            if (stay && !it.closes) render();
            else close();
            if (e.detail) btn.blur(); // the keyboard flies the camera
          });
          out.push(btn);
        }
        return out;
      }));
    }
    const b = add({
      ...opts,
      onClick: () => {
        if (isOpen()) return close();
        render();
        pop.hidden = false;
        b.el.setAttribute('aria-expanded', 'true');
      },
    });
    b.el.setAttribute('aria-expanded', 'false');
    b.el.parentNode.appendChild(pop);
    window.addEventListener('pointerdown', (e) => { if (isOpen() && !b.el.parentNode.contains(e.target)) close(); });
    window.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    b.open = () => { if (!isOpen()) b.el.click(); };
    b.close = close;
    b.isOpen = isOpen;
    /** Draw it again if it is open, after something it shows has changed. */
    b.refresh = () => { if (isOpen()) render(); };
    b.extra = ({ id, label, key, about, onClick }) => {
      const x = { name: label, on: false, disabled: false };
      x.item = () => ({ id, name: x.name, key, about, on: x.on, disabled: x.disabled, pick: onClick });
      extras.push(x);
      b.refresh();
      return {
        el: b.el,
        set(_icon, text) { x.name = text; b.refresh(); },
        setActive(on) { x.on = on; b.refresh(); },
        setEnabled(on) { x.disabled = !on; b.refresh(); },
      };
    };
    panels[opts.id] = b;
    return b;
  }

  return { root, add, addMenu, addPanel };
}
