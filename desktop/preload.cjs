// Runs beside each page. On the menu it exposes three calls; on the viewer it
// adds the loading notice, the frame-rate readout, the Menu and Full screen
// buttons, and pauses the film when the window is minimized.
const { contextBridge, ipcRenderer, webFrame } = require('electron');

const onMenu = location.pathname.endsWith('/menu.html');

if (onMenu) {
  sessionStorage.removeItem('reloaded');
  contextBridge.exposeInMainWorld('shell', {
    open: (name) => ipcRenderer.send('open-scene', String(name)),
    quit: () => ipcRenderer.send('quit'),
  });
} else {
  // notes and marked-up screenshots, saved by notes.cjs
  const calls = ['state', 'save', 'capture', 'newFolder', 'renameFolder', 'setOptions', 'chooseRoot', 'show'];
  contextBridge.exposeInMainWorld('notesHost',
    Object.fromEntries(calls.map((c) => [c, (...a) => ipcRenderer.invoke(`notes:${c}`, ...a)])));
  window.addEventListener('DOMContentLoaded', addOverlay);
}

const readViewer = () =>
  webFrame.executeJavaScript(
    'window.BRAIN ? { ready: BRAIN.ready, error: BRAIN.error && String(BRAIN.error), frames: BRAIN.frames } : null'
  );

// If the graphics driver restarts, the viewer comes back with its lighting gone
// (black rocket, blank sky). Load the scene afresh, but only once, so a card
// that keeps failing gets a message instead of an endless loop.
let failed = false;
function watchGraphics(fps) {
  const onLost = () => {
    if (!sessionStorage.getItem('reloaded')) {
      sessionStorage.setItem('reloaded', '1');
      ipcRenderer.send('reload-scene'); // the shell blocks pages from navigating themselves
      return;
    }
    failed = true;
    fps.style.display = '';
    fps.textContent = 'The graphics card stopped responding. Go back to the menu and try again.';
  };
  document.getElementById('c').addEventListener('webglcontextlost', onLost);
}

function addOverlay() {
  const bar = document.createElement('div');
  bar.id = 'desktopBar';
  bar.dataset.code = 'desktop/preload.cjs'; // a note about this bar names this file
  // The launch display uses the right-hand corner; the other scenes use the left.
  const side = location.search.includes('anim=1') ? 'left' : 'right';
  bar.style.cssText =
    `position:fixed;top:64px;${side}:18px;z-index:60;` +
    'display:flex;gap:8px;align-items:center;' +
    'font:12px "Segoe UI",system-ui,sans-serif;color:#e9edf2';
  const chip = 'background:rgba(8,10,14,.6);border:0;border-radius:4px;padding:6px 10px;color:inherit;font:inherit';

  const fps = document.createElement('div');
  fps.id = 'desktopFps';
  fps.style.cssText = chip + ';font-variant-numeric:tabular-nums';
  fps.textContent = 'Loading…';

  const menu = document.createElement('button');
  menu.id = 'desktopMenu';
  menu.style.cssText = chip + ';cursor:pointer';
  menu.textContent = 'Menu (F2)';
  menu.onclick = () => ipcRenderer.send('show-menu');

  const full = document.createElement('button');
  full.id = 'desktopFull';
  full.style.cssText = chip + ';cursor:pointer';
  const label = (on) => { full.textContent = on ? 'Exit full screen (F11)' : 'Full screen (F11)'; };
  ipcRenderer.invoke('is-full-screen').then(label);
  ipcRenderer.on('full-screen', (_e, on) => label(on));
  full.onclick = () => {
    ipcRenderer.send('toggle-full-screen');
    full.blur(); // the keyboard flies the camera, so the button must not keep Space
  };
  menu.addEventListener('click', () => menu.blur());

  bar.append(fps, menu, full);
  document.body.append(bar);
  watchGraphics(fps);
  ipcRenderer.on('app-hidden', () =>
    webFrame.executeJavaScript('window.BRAIN?.anim?.state?.playing && BRAIN.anim.pause()'));
  ipcRenderer.on('toggle-fps', () => {
    fps.style.display = fps.style.display === 'none' ? '' : 'none';
  });

  // The viewer counts every frame it draws, so this is the real drawing rate.
  let last = null;
  let lowest = Infinity;
  let warmup = 3; // ignore the first seconds, when shaders are still compiling
  const timer = setInterval(async () => {
    if (failed) return;
    const v = await readViewer();
    if (!v || (!v.ready && !v.error)) return;
    if (v.error) {
      clearInterval(timer);
      fps.style.display = '';
      fps.textContent = 'The 3D scene could not start: ' + v.error.split('\n')[0];
      return;
    }
    const now = performance.now();
    if (document.hidden) {
      last = null;
      return;
    }
    if (last) {
      const rate = ((v.frames - last.frames) * 1000) / (now - last.now);
      if (warmup > 0) warmup--;
      else lowest = Math.min(lowest, rate);
      fps.textContent =
        `${Math.round(rate)} fps` + (lowest < Infinity ? ` · lowest ${Math.round(lowest)}` : '');
    }
    last = { frames: v.frames, now };
  }, 1000);
}
