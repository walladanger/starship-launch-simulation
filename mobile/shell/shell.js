/* Runs on the start menu and beside the viewer inside the Android app, as
 * desktop/preload.cjs does in the Windows app. The viewer itself is the same
 * file as on Windows; everything Android-only sits here.
 *
 * Plugins: Capacitor puts every installed plugin on Capacitor.Plugins, so a
 * new one (npm install @capacitor/haptics, npm run sync) is used here as
 * Capacitor.Plugins.Haptics with no import or bundler.
 */
(() => {
  const P = window.Capacitor?.Plugins || {};
  const App = P.App;
  const onMenu = !location.pathname.endsWith('/viewer.html');
  const toMenu = () => location.replace('index.html');

  // Android's back gesture: from a scene back to the menu, from the menu out of the app
  App?.addListener('backButton', () => (onMenu ? App.exitApp() : toMenu()));
  if (onMenu) {
    sessionStorage.removeItem('reloaded');
    return;
  }

  // Leaving the app pauses the film, so it has not run on when they come back.
  App?.addListener('pause', () => {
    const anim = window.BRAIN?.anim;
    if (anim?.state?.playing) anim.pause?.();
  });

  window.addEventListener('DOMContentLoaded', () => {
    const menu = document.createElement('button');
    menu.id = 'appMenu';
    menu.dataset.code = 'mobile/shell/shell.js'; // a note about this button names this file
    menu.textContent = 'Menu';
    menu.style.cssText =
      'position:fixed;z-index:60;top:64px;' +
      (location.search.includes('anim=1') ? 'left:' : 'right:') + 'max(12px,env(safe-area-inset-left));' +
      'min-width:56px;min-height:36px;padding:6px 12px;border:0;border-radius:8px;' +
      'background:rgba(8,10,14,.6);color:#e9edf2;font:13px system-ui,sans-serif';
    menu.onclick = toMenu;
    document.body.append(menu);

    // Phones drop the graphics state more often than computers, for example
    // when the app goes to the background. Load the scene afresh, once.
    document.getElementById('c')?.addEventListener('webglcontextlost', () => {
      if (sessionStorage.getItem('reloaded')) return;
      sessionStorage.setItem('reloaded', '1');
      location.reload();
    });
  });
})();
