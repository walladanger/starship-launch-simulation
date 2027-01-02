/* The start screen: choose a ship, read about it, choose a mission, settings.
 * Views follow the address: #home #ships #ship/<id> #missions #settings #smoke, and for
 * an invented ship #paper/<id>/<n> and #sheet/<id>. */
import { SHIPS, GROUPS, shipById, engineCount } from '../../viewer/ships/catalogue.js';
import { createStudio } from '../../viewer/ships/studio.js';
import { LEVELS, DEFAULT_LEVEL, STORAGE_KEY } from '../../viewer/quality.js';
import { SECTIONS, TABS, TUNE, setTune, resetTune, isChanged, loadSaved, saveNow } from '../../viewer/fx/tuning.js';
import '../../viewer/input/padnav.js';
import { playFor, PLACE } from './play.js';
import * as pictures from './pictures.js';
import { extras, paperPage, sheetPage, power } from './tomorrow.js';

const $ = (id) => document.getElementById(id);
const app = $('app');

/** h('button.big', { onclick }, 'text', child...) */
function h(tag, props = {}, ...kids) {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name);
  if (classes.length) el.className = classes.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (k in el && !k.startsWith('aria')) el[k] = v;
    else if (v != null) el.setAttribute(k, v);
  }
  el.append(...kids.flat(3).filter((k) => k != null && k !== false));
  return el;
}

/* ------------------------------------------------------------- settings */
const store = {
  get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* lasts until the app closes */ } },
};
const chosen = () => shipById(store.get('starship.ship', 'v3'));
const choose = (id) => store.set('starship.ship', shipById(id).id);
// names only; the skies themselves live in viewer/sky/index.js
const SKIES = { '': 'Default', morning: 'Morning', sunrise: 'Sunrise', golden: 'Golden hour', midday: 'Midday', hazy: 'Gulf haze', broken: 'Broken cloud', clear: 'Clear', sunset: 'Sunset' };

const start = (scene, ship = chosen()) => window.shell.open({ scene, ship: ship.id, sky: store.get('starship.sky', '') });

/* ------------------------------------------------------------ the 3D view */
const gl = document.createElement('canvas').getContext('webgl2');
const info = gl && gl.getExtension('WEBGL_debug_renderer_info');
const card = gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : '';
const software = !gl || /swiftshader|basic render|llvmpipe/i.test(card); // no graphics card: show the picture only
if (gl) gl.getExtension('WEBGL_lose_context')?.loseContext();

const stage = $('stage');
const canvas = $('model');
let studio = null;
let onStage = null;
let angle = 0;
let spin = true;

function present(ship) {
  if (onStage === ship.id) return;
  onStage = ship.id;
  stage.classList.remove('live');
  $('still').src = pictures[ship.id];
  if (software) return;
  // let the page appear first; building a ship takes a moment
  setTimeout(() => {
    if (onStage !== ship.id) return;
    try {
      studio ??= createStudio(canvas);
      studio.show(ship.id);
      studio.reset();
    } catch (e) {
      console.warn('3D view unavailable', e); // the picture stays
      return;
    }
    angle = ship.id === 'heliotrope' ? 0.5 : -0.95;
    spin = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    paint();
    stage.classList.add('live');
  }, 60);
}
function paint() {
  studio.draw(angle, canvas.clientWidth, canvas.clientHeight, Math.min(devicePixelRatio, 2));
}
let last = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  if (!stage.classList.contains('live') || stage.hidden || document.hidden) return;
  if (spin && !held) angle += dt * 0.22;
  paint();
}
let held = null;
stage.addEventListener('pointerdown', (e) => { held = [e.clientX, e.clientY]; stage.setPointerCapture(e.pointerId); });
stage.addEventListener('pointermove', (e) => {
  if (!held || !studio) return;
  angle += (e.clientX - held[0]) * 0.008;
  studio.tilt((e.clientY - held[1]) * 0.005);
  held = [e.clientX, e.clientY];
  spin = false;
});
for (const type of ['pointerup', 'pointercancel']) stage.addEventListener(type, () => { held = null; });
stage.addEventListener('wheel', (e) => { if (studio) studio.zoom(Math.exp(-e.deltaY * 0.001)); }, { passive: true });
stage.addEventListener('dblclick', () => { if (studio) { studio.reset(); spin = true; } });

/* ----------------------------------------------------------------- views */
const num = (r) => h('div.row', {}, h('dt', {}, r.label), h('dd', {}, r.value, r.est && h('abbr.est', { title: 'Not published. Worked out for this app.' }, 'estimate')));

/** The write-up of an engine, for a ship that has one. */
const engineOf = ({ engine: e }) => (e ? [
  h('h3', { id: 'engine' }, e.name), h('p', {}, e.about), h('dl', {}, e.spec.map(num)),
  h('h4', {}, 'How it is built'), h('dl.parts', {}, e.parts.map(([k, t]) => h('div.row', {}, h('dt', {}, k), h('dd', {}, t)))),
  h('h4', {}, 'How it starts'), h('dl.parts', {}, e.start.map(([k, t]) => h('div.row', {}, h('dt', {}, k), h('dd', {}, t)))),
  h('p', {}, e.limits),
] : []);

function home() {
  const ship = chosen();
  present(ship);
  const [film] = playFor(ship)[0].items;
  return h('section.home', {},
    h('h1', {}, 'STARSHIP'),
    h('p.now', {}, h('b', {}, ship.name), ship.status),
    h('nav', { 'aria-label': 'Start' },
      h('button.primary', { 'data-scene': 'launch', onclick: () => start('launch') }, 'Launch', h('span', {}, film.text)),
      h('button', { id: 'toShips', onclick: () => go('ships') }, 'Load ship', h('span', {}, `${SHIPS.length} ships, from the first hopper to ships of the 2060s`)),
      h('button', { id: 'toMissions', onclick: () => go('missions') }, 'Load mission', h('span', {}, 'Watch, fly it yourself, or explore')),
      h('button', { id: 'toSettings', onclick: () => go('settings') }, 'Settings', h('span', {}, 'Picture quality, sky, full screen')),
      h('button', { id: 'quit', onclick: () => window.shell.quit() }, 'Quit')));
}

function shipCard(s) {
  const tall = s.spec.find((r) => r.label === 'Height');
  return h('button.card', { 'data-ship': s.id, 'aria-label': `${s.name}, ${s.tag}`, onclick: () => go(`ship/${s.id}`) },
    h('img', { src: pictures[s.id], alt: '', loading: 'lazy' }),
    h('span.name', {}, s.name), h('span.tag', {}, s.tag), h('span.tall', {}, tall.value),
    s.id === chosen().id && h('span.on', {}, 'Loaded'));
}
const ships = () => h('section.wide', {}, h('h2', {}, 'Load ship'),
  GROUPS.map((g) => h('div.group', {}, h('h3', {}, g.name), h('div.cards', {}, SHIPS.filter((s) => s.group === g.id).map(shipCard)))));

/* Height next to things people know. */
function heights(ship) {
  const metres = (s) => s.body.ship.height + (s.body.booster ? s.body.booster.height : 0);
  const list = [{ name: ship.name, m: metres(ship), me: true }, { name: 'Saturn V', m: 110.6 }, { name: 'Statue of Liberty', m: 93 }, { name: 'Space Shuttle', m: 56.1 }];
  if (ship.id !== 'v3') list.splice(1, 0, { name: 'Starship V3', m: metres(shipById('v3')) });
  list.sort((a, b) => b.m - a.m);
  return h('div.bars', {}, list.map((x) => h(x.me ? 'div.bar.me' : 'div.bar', {}, h('span', {}, x.name), h('i', { style: `width:${((x.m / list[0].m) * 100).toFixed(1)}%` }), h('b', {}, `${Math.round(x.m)} m`))));
}

const RESULT = { success: 'Success', partial: 'Partly worked', failure: 'Lost', planned: 'Planned' };
const flightRow = (m, extra) => h('li', { className: m.result }, h('div', {}, h('b', {}, m.name), h('time', {}, m.date), h('em', {}, RESULT[m.result])), extra, h('p', {}, m.text));

function shipPage(id) {
  const ship = shipById(id);
  present(ship);
  const i = SHIPS.indexOf(ship);
  const step = (d) => SHIPS[(i + d + SHIPS.length) % SHIPS.length];
  const loaded = chosen().id === ship.id;
  const { booster, ship: upper } = ship.body;
  const engines = engineCount(upper.engines) + (booster ? engineCount(booster.engines) : 0);
  const height = ship.spec.find((r) => r.label === 'Height');
  const place = PLACE[ship.group];
  const big = [[height.value.replace(' m', ''), 'metres tall'], upper.jet ? [power(ship.body), 'GW of exhaust'] : [engines, engines > 1 ? 'engines' : 'engine'], ship.missions.length ? [ship.missions.length, ship.missions.length > 1 ? 'flights' : 'flight'] : [`${ship.body.dia}`, 'metres wide']];
  const more = ship.abilities && extras(ship, { h, go, row: flightRow, picture: pictures[`${ship.id}Flight`] });
  return h('section.page', { 'data-page': ship.id },
    h('div.paper', { tabIndex: -1 },
      h('p.tag', {}, `${GROUPS.find((g) => g.id === ship.group).name} · ${ship.status}`),
      h('h2', {}, ship.name),
      h('p.lead', {}, ship.summary),
      h('div.big', {}, big.map(([n, t]) => h('div', {}, h('b', {}, String(n)), t))),
      h('div.acts', {},
        h('button.primary', { autofocus: true, onclick: () => { choose(ship.id); start('launch', ship); } }, 'Launch it'),
        h('button', { id: 'load', disabled: loaded, onclick: () => { choose(ship.id); render(); } }, loaded ? 'Loaded' : 'Load this ship'),
        h('button', { id: 'pick', onclick: () => { choose(ship.id); go('missions'); } }, 'Choose a mission')),
      place && h('p.small', {}, place),
      more?.before,
      h('h3', {}, 'Specifications'), h('dl', {}, ship.spec.map(num)),
      h('h3', {}, 'How tall is that?'), heights(ship),
      ...engineOf(ship),
      h('h3', {}, 'The science'), h('ul.science', {}, ship.science.map((t) => h('li', {}, t))),
      more ? more.record : [h('h3', {}, ship.missions.length ? 'Missions' : 'Missions: none'),
      ship.missions.length ? h('ol.flights', {}, ship.missions.map((m) => flightRow(m))) : h('p', {}, ship.group === 'fantasy' ? 'It has never flown, and nobody could build it yet.' : 'It stayed on paper.')],
      h('h3', {}, more ? 'Where the idea comes from' : 'History'), ship.history.map((t) => h('p', {}, t)),
      h('h3', {}, more ? 'Real sources' : 'Where this comes from'),
      h('ul.sources', {}, ship.sources.map((s) => h('li', {}, h('button.link', { title: s.url, onclick: () => window.shell.source(s.url) }, s.name))))),
    h('div.turn', {},
      h('button', { id: 'prev', onclick: () => go(`ship/${step(-1).id}`, true) }, `‹ ${step(-1).name}`),
      h('button', { id: 'next', onclick: () => go(`ship/${step(1).id}`, true) }, `${step(1).name} ›`)));
}

function missions() {
  const ship = chosen();
  const log = SHIPS.flatMap((s) => s.missions.map((m) => ({ ...m, ship: s }))).sort((a, b) => new Date(b.date) - new Date(a.date));
  return h('section.wide', {}, h('h2', {}, 'Load mission'),
    h('p.now', {}, 'Ship: ', h('b', {}, ship.name), h('button.link', { onclick: () => go('ships') }, 'change')),
    h('div.play', {}, playFor(ship).map((g) => h('div', {}, h('h3', {}, g.group), g.items.map((m) => (
      h('button', { 'data-scene': m.scene, onclick: () => start(m.scene) }, m.name, h('span', {}, m.text))))))),
    h('h3', {}, `Every real flight so far (${log.length})`),
    h('ol.flights.log', {}, log.map((m) => flightRow(m, h('button.link', { onclick: () => go(`ship/${m.ship.id}`) }, m.ship.name)))));
}

// the loading animation's look (viewer/loader/loader.js reads the same key)
const LOOK_KEY = 'starship.loader.look';
const LOOKS = [['orbit', 'Orbit', 'A ship trails light round the planet.'], ['liftoff', 'Liftoff', 'The rocket lifts off its pad and climbs.']];
function loaderLook() {
  const now = store.get(LOOK_KEY, 'orbit') === 'liftoff' ? 'liftoff' : 'orbit';
  const about = h('p.about', {}, LOOKS.find(([v]) => v === now)[2]);
  const radios = LOOKS.map(([v, name, text]) => h('label', {}, h('input', { type: 'radio', name: 'loaderLook', value: v, checked: v === now,
    onchange: () => { store.set(LOOK_KEY, v); about.textContent = text; } }), name));
  // shows the intro as it will look next time; a tap or key ends it early
  const preview = h('button.more', { id: 'loaderPreview', onclick: () => { window.StarshipLoader?.show({ intro: true, label: '' }); window.StarshipLoader?.hide(); } },
    'Preview', h('span', {}, 'Plays the intro once'));
  return [h('fieldset', {}, h('legend', {}, 'Loading animation'), radios), about, preview];
}

const QUALITY = { phone: 'Lightest. For phones, tablets and weak graphics.', performance: 'Fast. Softer smoke and clouds.', high: 'Sharp. Smoke softens a little if frames run slow.', ultra: 'Smoke as sharp as rendered video. Needs a strong card.' };
function settings() {
  const about = h('p.about', {});
  const level = store.get(STORAGE_KEY, DEFAULT_LEVEL);
  const radios = LEVELS.map((l) => h('input', { type: 'radio', name: 'quality', value: l.id, checked: l.id === level, onchange: () => { store.set(STORAGE_KEY, l.id); about.textContent = QUALITY[l.id]; } }));
  if (!radios.some((r) => r.checked)) radios.find((r) => r.value === DEFAULT_LEVEL).checked = true;
  about.textContent = QUALITY[radios.find((r) => r.checked).value];
  const check = (key, dflt, title, text, then) => h('label.switch', {}, h('input', { type: 'checkbox', name: key, checked: store.get(key, dflt) === '1', onchange: (e) => { store.set(key, e.target.checked ? '1' : '0'); then?.(e.target.checked); } }), h('span', {}, h('b', {}, title), text));
  const sky = h('select', { id: 'skyPick', onchange: (e) => store.set('starship.sky', e.target.value) }, Object.entries(SKIES).map(([v, t]) => h('option', { value: v, selected: v === store.get('starship.sky', '') }, t)));
  // the app itself remembers this one, as F11 and the button in a scene change it too
  const full = check('starship.fullscreen', '1', 'Start in full screen', 'F11 switches at any time.', (on) => window.shell.fullscreen(on));
  window.shell.isFullscreen().then((on) => { full.querySelector('input').checked = on; });
  return h('section.narrow', {}, h('h2', {}, 'Settings'),
    h('fieldset', {}, h('legend', {}, 'Picture quality'), radios.map((r, i) => h('label', {}, r, LEVELS[i].name))), about,
    h('label.field', {}, 'Sky', sky),
    loaderLook(),
    h('button.more', { id: 'toSmoke', onclick: () => go('smoke') }, 'Smoke simulation', h('span', {}, 'Spread, density, particle size, energy, cost')),
    full,
    check('starship.fps', '1', 'Show the frame rate', 'F3 switches it during a scene.'),
    h('h3', {}, 'Keys'),
    h('dl.keys', {}, [['F2, Alt+← or mouse Back', 'Back to this screen'], ['F3', 'Frame rate'], ['F4', 'Picture quality'], ['F11', 'Full screen'], ['N', 'Add a note during any scene'], ['Esc', 'Back'], ['Pad', 'Left stick moves, ✕ / A picks, ○ / B goes back, right stick scrolls']].map(([k, t]) => h('div', {}, h('dt', {}, k), h('dd', {}, t)))),
    h('p.small', {}, 'This is a fan project. It is not made or approved by SpaceX.'));
}

/** The smoke simulation's own page: the same settings as under F6 in a scene, kept
 *  in the same place. */
function smoke() {
  const keep = () => saveNow(localStorage);
  loadSaved(localStorage);
  const shows = [];
  const refresh = () => shows.forEach((f) => f());
  const row = (s, i) => {
    const path = `${s.id}.${i.id}`;
    const id = `set-${s.id}-${i.id}`;
    const set = (v) => { setTune(path, v); keep(); refresh(); };
    const now = () => TUNE[s.id][i.id];
    const name = h('span', {}, h('b', {}, i.name), i.about);
    if (i.kind === 'toggle') {
      const box = h('input', { type: 'checkbox', name: path, onchange: () => set(box.checked) });
      shows.push(() => { box.checked = now(); });
      return h('label.switch', {}, box, name);
    }
    if (i.kind === 'select') {
      const list = h('select', { id, name: path, onchange: () => set(list.value) }, i.options.map(([v, t]) => h('option', { value: v }, t)));
      shows.push(() => { list.value = now(); });
      return h('label.slide', { htmlFor: id }, name, list);
    }
    const k = i.percent ? 100 : 1;
    const limits = { min: i.min * k, max: i.max * k, step: i.step * k };
    const slide = h('input', { type: 'range', id, name: path, ...limits, oninput: () => set(Number(slide.value) / k) });
    const box = h('input', { type: 'number', 'aria-label': i.name, ...limits, onchange: () => { if (box.value !== '') set(Number(box.value) / k); else refresh(); } });
    const el = h('div.slide', {}, h('label', { htmlFor: id }, name), h('div', {}, slide, box, h('i', {}, i.percent ? '%' : i.unit)));
    shows.push(() => { slide.value = box.value = Number((now() * k).toFixed(3)); el.classList.toggle('changed', isChanged(path)); });
    return el;
  };
  const parts = TABS.find((x) => x.id === 'gas').sections.map((id) => SECTIONS.find((s) => s.id === id));
  const page = h('section.narrow.smoke', {}, h('h2', {}, 'Smoke simulation'),
    parts.map((s) => [h('h3', {}, s.name), h('p.about', {}, s.about), s.items.map((i) => row(s, i))]).flat(2),
    h('button.reset', { id: 'smokeReset', onclick: () => { parts.forEach((s) => resetTune(s.id)); keep(); refresh(); } }, 'Back to normal'));
  refresh();
  return page;
}

/* ------------------------------------------------------------ navigation */
const TITLES = { ships: 'Load ship', missions: 'Load mission', settings: 'Settings', smoke: 'Smoke simulation' };
const go = (to, replace) => { if (replace) location.replace(`#${to}`); else location.hash = to; };
function render() {
  const [view, id, nth] = location.hash.slice(1).split('/');
  const doc = ['paper', 'sheet'].includes(view) && shipById(id).abilities ? shipById(id) : null;
  const page = doc ? (view === 'paper' ? paperPage(doc, Number(nth), { h, go }) : sheetPage(doc, { h, go, picture: pictures[doc.id] })) : ['ship', 'paper', 'sheet'].includes(view) ? shipPage(id) : { ships, missions, settings, smoke }[view]?.() || home();
  const atHome = page.classList.contains('home');
  document.body.dataset.view = page.classList[0];
  stage.hidden = !atHome && view !== 'ship';
  $('back').hidden = atHome;
  $('where').textContent = ['ship', 'paper', 'sheet'].includes(view) ? shipById(id).name : TITLES[view] || 'Starship';
  // smoke tests and curious people can read the graphics card on any view
  page.append(h('p.small', { id: 'gpu' }, gl ? `Graphics: ${card}` : 'This PC did not offer WebGL 2, so the 3D scenes will not run.'));
  app.replaceChildren(page);
  app.scrollTop = 0;
  (page.querySelector('.primary, .paper') || page.querySelector('button, input:checked, select'))?.focus({ preventScroll: true });
}
const back = () => {
  const [view, id] = location.hash.slice(1).split('/');
  go(view === 'ship' ? 'ships' : view === 'paper' || view === 'sheet' ? `ship/${shipById(id).id}` : view === 'smoke' ? 'settings' : 'home');
};
$('back').onclick = back;
addEventListener('hashchange', render);
addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && document.body.dataset.view !== 'home') back();
  else if (document.body.dataset.view === 'page' && e.target.tagName !== 'SELECT') {
    if (e.key === 'ArrowLeft') $('prev').click();
    if (e.key === 'ArrowRight') $('next').click();
  }
});
render();
requestAnimationFrame(frame);
StarshipPadNav.start(); // a game controller moves round the screen
