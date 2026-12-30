// Starship desktop shell: a start screen plus the existing single-file viewer.
// The viewer itself is not modified; everything here sits around it.
const { app, BrowserWindow, Menu, ipcMain, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

// Laptops with two graphics chips otherwise tend to pick the slow one.
app.commandLine.appendSwitch('force_high_performance_gpu');

// Packaged: copied next to this file by electron-builder. From source: repo root.
const packaged = path.join(__dirname, 'starship-viewer.html');
const VIEWER = fs.existsSync(packaged) ? packaged : path.join(__dirname, '..', 'starship-viewer.html');

const SCENES = {
  launch: { anim: '1', autoplay: '1', ui: '0', landing: 'barge' },
  tower: { anim: '1', autoplay: '1', ui: '0', landing: 'tower' },
  fly: { anim: '1', fly: '1', ui: '0' },
  pilotLaunch: { anim: '1', pilot: 'launch', ui: '0', landing: 'barge' },
  pilotCatch: { anim: '1', pilot: 'catch', ui: '0', landing: 'barge' },
  pilotBarge: { anim: '1', pilot: 'barge', ui: '0', landing: 'barge' },
  pilotArms: { anim: '1', pilot: 'arms', ui: '0', landing: 'tower' },
  walk: { walk: '1' },
  look: {},
};

// Web pages the ship pages quote. Nothing else can be opened from the app.
const SOURCES = new Set([
  'en.wikipedia.org', 'www.spacex.com', 'www.faa.gov', 'www.space.com', 'www.nasaspaceflight.com', 'www.esa.int', 'cordis.europa.eu',
]);

let win;

function showMenu() {
  return win.loadFile(path.join(__dirname, 'start.html'));
}

function onKey(event, input) {
  if (input.type !== 'keyDown' || input.isAutoRepeat) return;
  if (input.key === 'F11') win.setFullScreen(!win.isFullScreen());
  else if (input.key === 'F2') showMenu();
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
  showMenu();
}

require('./notes.cjs')(() => win, VIEWER);

// Words from the page go into the viewer's address, so only plain ones pass.
const word = (v) => (typeof v === 'string' && /^[a-z0-9]{1,16}$/.test(v) ? v : null);
ipcMain.on('open-scene', (_e, { scene, ship, sky } = {}) => {
  if (!Object.hasOwn(SCENES, scene)) return;
  const query = { ...SCENES[scene] };
  if (word(ship)) query.ship = ship;
  if (word(sky)) query.sky = sky;
  win.loadFile(VIEWER, { query });
});
ipcMain.on('open-source', (_e, url) => {
  let u;
  try { u = new URL(url); } catch { return; }
  if (u.protocol === 'https:' && SOURCES.has(u.host)) shell.openExternal(u.href);
});
ipcMain.on('full-screen', (_e, on) => win.setFullScreen(on === true));
ipcMain.on('reload-scene', () => win.webContents.reload());
ipcMain.on('show-menu', () => showMenu());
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
