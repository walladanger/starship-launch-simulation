// Starship desktop shell: a start menu plus the existing single-file viewer.
// The viewer itself is not modified; everything here sits around it.
const { app, BrowserWindow, Menu, ipcMain } = require('electron');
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

let win;

function showMenu() {
  return win.loadFile(path.join(__dirname, 'menu.html'));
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

ipcMain.on('open-scene', (_e, name) => {
  if (Object.hasOwn(SCENES, name)) win.loadFile(VIEWER, { query: SCENES[name] });
});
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
