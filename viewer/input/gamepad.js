/* Game controllers: PlayStation, Xbox, Nintendo and other pads, by cable or
 * by Bluetooth.
 *
 * The operating system pairs a Bluetooth pad (Windows Settings > Bluetooth, or
 * Android Settings > Connected devices); after that the browser engine lists
 * it in navigator.getGamepads(), the same in the Electron app on Windows as in
 * an Android WebView or Chrome. Chromium gives DualShock 4, DualSense and Xbox
 * pads the "standard" layout, so one table of button numbers serves all three.
 *
 * This file turns whichever pad was used last into named buttons and sticks,
 * so nothing else in the viewer deals with button numbers, and it can shake
 * the pad. No three.js; the DOM only for the connect events.
 *
 *   const pads = createPads({ onChange })   // onChange({ kind, name, connected })
 *   pads.poll()      -> null, or { kind, name, down: { south, ... }, fresh: { pressed
 *                       since the last poll }, l2, r2: 0..1, lx, ly, rx, ry: -1..1 }
 *   pads.rumble('liftoff')                  // see FEEL
 *   glyph('playstation', 'south') -> '✕'
 *   padName(kind, id) -> 'Xbox controller', '8BitDo Pro 2', 'Nintendo Pro Controller'
 */

/** Button names in the order of the standard layout (w3c.github.io/gamepad). */
export const BUTTONS = ['south', 'east', 'west', 'north', 'l1', 'r1', 'l2', 'r2', 'select', 'start', 'l3', 'r3', 'up', 'down', 'left', 'right', 'home', 'touchpad'];

/** What is printed on each button, by make. A Nintendo pad has B at the bottom
 *  and A on the right, the other way round from Xbox. */
const GLYPHS = {
  playstation: { south: '✕', east: '○', west: '□', north: '△', l1: 'L1', r1: 'R1', l2: 'L2', r2: 'R2', select: 'Share', start: 'Options', l3: 'L3', r3: 'R3', home: 'PS', touchpad: 'Touch pad' },
  xbox: { south: 'A', east: 'B', west: 'X', north: 'Y', l1: 'LB', r1: 'RB', l2: 'LT', r2: 'RT', select: 'View', start: 'Menu', l3: 'LS', r3: 'RS', home: 'Xbox' },
  nintendo: { south: 'B', east: 'A', west: 'Y', north: 'X', l1: 'L', r1: 'R', l2: 'ZL', r2: 'ZR', select: '−', start: '+', l3: 'L3', r3: 'R3', home: 'Home', touchpad: 'Capture' },
  // a pad from another maker that prints A B X Y where Xbox does
  lettered: { south: 'A', east: 'B', west: 'X', north: 'Y', l1: 'L1', r1: 'R1', l2: 'L2', r2: 'R2', select: 'Select', start: 'Start', l3: 'L3', r3: 'R3', home: 'Home' },
  // anything else: the letters vary from maker to maker, so the face buttons
  // are named by where they sit, which is right on every pad
  generic: { south: 'Bottom', east: 'Right', west: 'Left', north: 'Top', l1: 'L1', r1: 'R1', l2: 'L2', r2: 'R2', select: 'Select', start: 'Start', l3: 'L3', r3: 'R3', home: 'Home' },
};
const ARROWS = { up: 'D-pad up', down: 'D-pad down', left: 'D-pad left', right: 'D-pad right' };
const NAMES = { playstation: 'PlayStation controller', xbox: 'Xbox controller', nintendo: 'Nintendo controller', generic: 'Controller' };

/** Other makers, by USB vendor number. lettered: prints A B X Y where an
 *  Xbox pad does. 8BitDo is not: its pads change letters with their mode. */
const MAKERS = {
  '2dc8': { name: '8BitDo' },
  '046d': { name: 'Logitech', lettered: true },
  '0e6f': { name: 'PDP', lettered: true },
  '20d6': { name: 'PowerA', lettered: true },
  '24c6': { name: 'PowerA', lettered: true },
  '1532': { name: 'Razer', lettered: true },
  '28de': { name: 'Steam', lettered: true },
  '18d1': { name: 'Stadia', lettered: true },
  '0955': { name: 'NVIDIA Shield', lettered: true },
  '1949': { name: 'Amazon Luna', lettered: true },
  '0738': { name: 'Mad Catz', lettered: true },
  '1038': { name: 'SteelSeries', lettered: true },
  '0b05': { name: 'ASUS ROG', lettered: true },
  '3537': { name: 'GameSir' },
  '0f0d': { name: 'HORI' },
  '2e24': { name: 'Hyperkin' },
  '2563': { name: 'ShanWan' },
  '0079': { name: 'DragonRise' },
};
/** Names that say nothing about the pad. */
const VAGUE = /^(usb |wireless |bluetooth |generic |2\.4g )*(gamepad|game ?pad|joystick|controller|wireless controller|usb joystick|twin usb joystick)$/i;

/** The USB vendor number in the name the browser gives a pad: Chromium writes
 *  "Vendor: 2dc8", Firefox starts with "2dc8-6006-". */
export function vendorOf(id = '') {
  const m = /vendor:\s*([0-9a-f]{1,4})/i.exec(id) || /^([0-9a-f]{1,4})-[0-9a-f]{1,4}-/i.exec(id);
  return m ? m[1].toLowerCase().padStart(4, '0') : '';
}

/** Which make a pad is, from the name the browser gives it. Sony's USB vendor
 *  number is 054c, Microsoft's 045e and Nintendo's 057e; Bluetooth pads report
 *  the same. */
export function kindOf(id = '') {
  const s = id.toLowerCase();
  if (/045e|microsoft|xbox|xinput/.test(s)) return 'xbox'; // first: Xbox pads are also "Wireless Controller"
  if (/054c|sony|playstation|dualsense|dualshock|\bps[345]\b/.test(s)) return 'playstation';
  if (/057e|nintendo|pro controller|joy-?con|switch/.test(s)) return 'nintendo';
  if (/wireless controller/.test(s) && !MAKERS[vendorOf(id)]) return 'playstation'; // what Sony pads call themselves
  return 'generic';
}

/** The pad's own name, tidied: "8BitDo Pro 2", "Logitech Dual Action",
 *  "PowerA controller". '' when the browser says nothing useful. */
export function modelOf(id = '') {
  const maker = MAKERS[vendorOf(id)];
  let name = id
    .replace(/\((standard gamepad\s*)?vendor:.*?\)/i, '')
    .replace(/\(standard gamepad\)|\(xinput standard gamepad\)/i, '')
    .replace(/^[0-9a-f]{1,4}-[0-9a-f]{1,4}-/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!name || VAGUE.test(name)) name = '';
  if (maker && !name.toLowerCase().includes(maker.name.toLowerCase().split(' ')[0])) name = name ? `${maker.name} ${name}` : `${maker.name} controller`;
  return name;
}

/** Which table of printed labels fits a generic pad. */
const tableOf = (kind, id) => (kind === 'generic' && MAKERS[vendorOf(id)]?.lettered ? 'lettered' : kind);

/** The browser's name for the pad of each make last used, so labels and the 3D
 *  guide can be exact without being handed it. */
const seen = {};
export const lastId = (kind) => seen[kind] || '';

/** The DualSense calls its Share button Create. Product numbers 0ce6 and 0df2
 *  are the DualSense and DualSense Edge. */
const isDualSense = (id = '') => /dualsense|0ce6|0df2/i.test(id);

/** The label to show for a button: glyph('xbox', 'south') -> 'A'. id, the
 *  browser's name for the pad, makes it exact for some pads. */
export function glyph(kind, button, id = lastId(kind)) {
  if (ARROWS[button]) return ARROWS[button];
  if (kind === 'playstation' && button === 'select' && isDualSense(id)) return 'Create';
  return (GLYPHS[tableOf(kind, id)] || GLYPHS.generic)[button] || button;
}
/** Does this pad print letters, so the face buttons need no drawing of where
 *  they sit? */
export const lettered = (kind, id = lastId(kind)) => kind !== 'generic' || tableOf(kind, id) === 'lettered';
/** What to call a pad: "Xbox controller", or for another make its own name. */
export function padName(kind, id = lastId(kind)) {
  const model = modelOf(id);
  if (kind === 'generic' && model) return model;
  if (kind === 'nintendo' && model) return /nintendo/i.test(model) ? model : `Nintendo ${model}`;
  return NAMES[kind] || NAMES.generic;
}

const DEAD = 0.14; // stick travel that counts as resting
/** Stick to -1..1 with a dead zone and a gentle start, so small corrections
 *  are possible. */
export const soft = (v) => (Math.abs(v) < DEAD ? 0 : Math.sign(v) * ((Math.abs(v) - DEAD) / (1 - DEAD)) ** 1.5);

/** One pad as named buttons. Sticks: x right, y down, -1..1 untreated. */
export function readPad(pad) {
  const b = pad.buttons || [];
  const a = pad.axes || [];
  const down = {};
  BUTTONS.forEach((name, i) => { down[name] = !!b[i]?.pressed; });
  const kind = kindOf(pad.id);
  return {
    kind, name: padName(kind, pad.id), id: pad.id, index: pad.index, standard: pad.mapping === 'standard',
    down, l2: b[6]?.value || 0, r2: b[7]?.value || 0,
    lx: a[0] || 0, ly: a[1] || 0, rx: a[2] || 0, ry: a[3] || 0,
  };
}

/** Is someone touching this pad? Used to follow the pad in someone's hands
 *  when two are connected. A button held all along does not count, so a pad
 *  lying on something does not take over. */
export function busy(p) {
  if (BUTTONS.some((n) => p.fresh?.[n])) return true;
  return [p.lx, p.ly, p.rx, p.ry].some((v) => Math.abs(v) > 0.5) || p.l2 > 0.3 || p.r2 > 0.3;
}

/** How each moment feels in the hands: big and small motor, 0..1, and
 *  milliseconds. Pads without motors, or browsers without rumble, feel
 *  nothing and come to no harm. */
export const FEEL = {
  ignite: { strong: 0.35, weak: 0.7, ms: 2800 }, // engines light at T-3
  liftoff: { strong: 1, weak: 0.8, ms: 1600 },
  stage: { strong: 0.9, weak: 0.3, ms: 260 }, // the booster lets go
  engines: { strong: 0.3, weak: 0.6, ms: 220 },
  touchdown: { strong: 0.5, weak: 0.4, ms: 350 },
  crash: { strong: 1, weak: 1, ms: 800 },
  tap: { strong: 0, weak: 0.25, ms: 40 }, // moving between buttons on a card
};

/** Shake one pad. Chromium has playEffect, Firefox the older pulse. */
export function shake(pad, { strong = 0.5, weak = 0.5, ms = 200 } = {}) {
  try {
    const a = pad?.vibrationActuator;
    if (a?.playEffect) {
      const p = a.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak });
      p?.catch?.(() => {});
      return true;
    }
    const h = pad?.hapticActuators?.[0];
    if (h?.pulse) {
      h.pulse(Math.max(strong, weak), ms)?.catch?.(() => {});
      return true;
    }
  } catch { /* a pad that went away mid-call */ }
  return false;
}

const RUMBLE_KEY = 'starship.rumble';

/** nav: what to ask for the list of pads, for tests. */
export function createPads({ onChange = () => {}, nav = globalThis.navigator, store = globalThis.localStorage } = {}) {
  const list = () => [...(nav?.getGamepads?.() || [])].filter((p) => p && p.connected);
  let current = null; // index of the pad in use
  let rumbleOn = true;
  try { rumbleOn = store?.getItem(RUMBLE_KEY) !== 'off'; } catch { /* storage may be blocked */ }

  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('gamepadconnected', (e) => {
      const kind = kindOf(e.gamepad.id);
      seen[kind] = e.gamepad.id;
      if (current === null) current = e.gamepad.index;
      onChange({ kind, name: padName(kind, e.gamepad.id), connected: true, standard: e.gamepad.mapping === 'standard' });
    });
    window.addEventListener('gamepaddisconnected', (e) => {
      const kind = kindOf(e.gamepad.id);
      if (current === e.gamepad.index) current = null;
      onChange({ kind, name: padName(kind, e.gamepad.id), connected: false });
    });
  }

  const before = new Map(); // buttons down at the last poll, by pad
  /** The pad in use: the one touched last, else the first one there is. Its
   *  fresh buttons are those pressed since the last poll; on a pad seen for
   *  the first time nothing is fresh. */
  function pick() {
    const pads = list();
    if (!pads.length) { current = null; before.clear(); return null; }
    const read = pads.map((pad) => {
      const p = readPad(pad);
      seen[p.kind] = p.id;
      const was = before.get(p.index);
      p.fresh = {};
      for (const n of BUTTONS) p.fresh[n] = !!was && p.down[n] && !was[n];
      before.set(p.index, p.down);
      return p;
    });
    const touched = read.find((p) => p.index !== current && busy(p));
    if (touched) current = touched.index;
    return read.find((p) => p.index === current) || ((current = read[0].index), read[0]);
  }

  return {
    poll: pick,
    get connected() { return list().length > 0; },
    get rumbleOn() { return rumbleOn; },
    set rumbleOn(on) {
      rumbleOn = !!on;
      try { store?.setItem(RUMBLE_KEY, rumbleOn ? 'on' : 'off'); } catch { /* fine */ }
    },
    /** what: a name from FEEL, or { strong, weak, ms }. */
    rumble(what) {
      if (!rumbleOn || current === null) return false;
      const pad = list().find((p) => p.index === current);
      return shake(pad, typeof what === 'string' ? FEEL[what] : what);
    },
  };
}
