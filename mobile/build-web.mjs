// Fills www/, the folder Capacitor packs into the app: the start menu, and the
// viewer (the same starship-viewer.html the Windows app uses) with the Android
// shell script added. Run `npm run build` in the repo root first.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const viewer = path.join(here, '..', 'starship-viewer.html');
const www = path.join(here, 'www');

export function addShell(html) {
  const at = html.lastIndexOf('</body>');
  if (at < 0) throw new Error('starship-viewer.html has no </body>');
  return html.slice(0, at) + '<script src="shell.js"></script>\n' + html.slice(at);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!fs.existsSync(viewer)) {
    console.error('starship-viewer.html is missing. Run `npm run build` in the repo root first.');
    process.exit(1);
  }
  fs.rmSync(www, { recursive: true, force: true });
  fs.mkdirSync(www);
  fs.writeFileSync(path.join(www, 'viewer.html'), addShell(fs.readFileSync(viewer, 'utf8')));
  for (const f of fs.readdirSync(path.join(here, 'shell'))) fs.copyFileSync(path.join(here, 'shell', f), path.join(www, f));
  const mb = (fs.statSync(path.join(www, 'viewer.html')).size / 1e6).toFixed(1);
  console.log(`www/ ready: index.html (menu), viewer.html (${mb} MB), shell.js`);
}
