// Starship desktop shell: a start screen plus the existing single-file viewer.
// The viewer itself is not modified; everything here sits around it.
const { app, BrowserWindow, Menu, ipcMain, powerSaveBlocker, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const loader = require('./loader.cjs');

// Laptops with two graphics chips otherwise tend to pick the slow one.
app.commandLine.appendSwitch('force_high_performance_gpu');

// Packaged: copied next to this file by electron-builder. From source: repo root.
const packaged = path.join(__dirname, 'starship-viewer.html');
const VIEWER = fs.existsSync(packaged) ? packaged : path.join(__dirname, '..', 'starship-viewer.html');

const SCENES = require('./scenes.cjs');

// Web pages the ship pages quote. Nothing else can be opened from the app.
const SOURCES = new Set([
  'en.wikipedia.org', 'www.spacex.com', 'www.faa.gov', 'www.space.com', 'www.nasaspaceflight.com', 'www.esa.int', 'cordis.europa.eu',
  'ui.adsabs.harvard.edu', 'ntrs.nasa.gov',
]);

let win;
let awake = null; // keeps the screen on while a scene plays, as the Android app does

// Full screen is remembered between runs; the first run starts full screen.
// --windowed (the tests) always starts in a window.
const SETTINGS = path.join(app.getPath('userData'), 'window.json');
const readSettings = () => {
  try {
    return JSON.parse(fs.readFileSync(SETTINGS, 'utf8'));
  } catch {
    return {};
  }
};
function setFullScreen(on) {
  win.setFullScreen(on);
  try {
    fs.writeFileSync(SETTINGS, JSON.stringify({ ...readSettings(), fullScreen: on }));
  } catch {
    // a read-only profile only loses the remembered choice
  }
}

function keepAwake(on) {
  if (on && awake === null) awake = powerSaveBlocker.start('prevent-display-sleep');
  if (!on && awake !== null) {
    powerSaveBlocker.stop(awake);
    awake = null;
  }
}

const onMenuPage = () => win.webContents.getURL().endsWith('/start.html');

async function showMenu() {
  keepAwake(false);
  await loader.cover(win.webContents, 'menu');
  return win.loadFile(path.join(__dirname, 'start.html'));
}

// The desktop's back gesture: the mouse's Back button or Alt+Left leaves a
// scene for the menu. On the menu it does nothing, so a stray click never quits.
function goBack() {
  if (!onMenuPage()) showMenu();
}

function onKey(event, input) {
  if (input.type !== 'keyDown' || input.isAutoRepeat) return;
  if (input.key === 'F11') setFullScreen(!win.isFullScreen());
  else if (input.key === 'F2') showMenu();
  else if (input.key === 'ArrowLeft' && input.alt && !input.control && !input.shift) goBack();
  else if (input.key === 'F3') win.webContents.send('toggle-fps');
  else if (input.key === 'F12' && !app.isPackaged) win.webContents.toggleDevTools();
  else return;
  event.preventDefault();
}

function createWindow() {
  win = new BrowserWindow({
    width: 1600,
    height: 900,
    minWidth: 960,
    minHeight: 540,
    backgroundColor: '#06080a',
    // no frame: the pages draw to the top edge, Windows keeps its three buttons,
    // snapping and the double click that maximises
    titleBarStyle: 'hidden',
    titleBarOverlay: { color: '#00000000', symbolColor: '#e9edf2', height: 44 },
    show: false, // shown once the intro is on the menu, so the first picture is the intro
    fullscreen: !process.argv.includes('--windowed') && readSettings().fullScreen !== false,
    title: 'Starship',
    icon: path.join(__dirname, '..', 'assets', 'starship.ico'), // the installed app uses the .exe icon
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  win.on('page-title-updated', (e) => e.preventDefault());

  const wc = win.webContents;
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-navigate', (e) => e.preventDefault()); // only this file loads pages
  wc.on('before-input-event', onKey);
  // Windows sends the mouse's Back button as an app command
  win.on('app-command', (_e, cmd) => {
    if (cmd === 'browser-backward') goBack();
  });
  // Leaving the app pauses the film, so it has not run on when they come back.
  win.on('minimize', () => wc.send('app-hidden'));
  win.on('enter-full-screen', () => wc.send('full-screen', true));
  win.on('leave-full-screen', () => wc.send('full-screen', false));
  // The menu plays the intro on the first start and fades in after a scene.
  let shown = false;
  const reveal = () => {
    if (!shown) win.show();
    shown = true;
  };
  setTimeout(reveal, 5000); // a menu that never loads still opens the window
  wc.on('did-finish-load', async () => {
    if (onMenuPage()) await loader.menu(wc);
    reveal();
  });
  showMenu();
}

require('./notes.cjs')(() => win, VIEWER);

// Words from the page go into the viewer's address, so only plain ones pass.
const word = (v) => (typeof v === 'string' && /^[a-z0-9]{1,16}$/.test(v) ? v : null);
ipcMain.on('open-scene', async (_e, { scene, ship, sky } = {}) => {
  if (!Object.hasOwn(SCENES, scene)) return;
  const query = { ...SCENES[scene] };
  if (word(ship)) query.ship = ship;
  if (word(sky)) query.sky = sky;
  keepAwake(true);
  await loader.cover(win.webContents, scene);
  win.loadFile(VIEWER, { query });
});
ipcMain.on('open-source', (_e, url) => {
  let u;
  try { u = new URL(url); } catch { return; }
  if (u.protocol === 'https:' && SOURCES.has(u.host)) shell.openExternal(u.href);
});
ipcMain.on('full-screen', (_e, on) => setFullScreen(on === true));
ipcMain.on('toggle-full-screen', () => setFullScreen(!win.isFullScreen()));
ipcMain.on('reload-scene', () => win.webContents.reload());
ipcMain.on('show-menu', () => showMenu());
ipcMain.handle('is-full-screen', () => win.isFullScreen());
ipcMain.on('quit', () => app.quit());

// A second launch focuses the running window rather than loading the scene twice.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    createWindow();
  });
  app.on('window-all-closed', () => app.quit());
}
