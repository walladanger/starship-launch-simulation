// Notes on disk: a folder per topic, and per note a picture plus a JSON file
// that an agent can read. The page asks for things here; it never gets a path
// to write to, only a folder name that is checked first.
const { app, dialog, ipcMain, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const FORMATS = ['png', 'jpg', 'webp', 'pdf'];
const README = `# Starship notes

Notes taken inside the Starship app. Each folder is a topic. Each note is a JSON
file with a picture of the same name beside it.

For an agent working through them, in each .json file:

- comment: what the person wants. Do this.
- target.code: the source file, line and function behind the thing they clicked,
  with the text of that line in case line numbers have moved. target.trace lists
  the calls that led there, nearest first.
- target.css: for page elements, the style rules that apply.
- target.path, position, positionOnObject: for 3D objects, the scene names and
  the clicked point in metres.
- otherTargets: what else was under the pointer, in case the first guess is wrong.
- picture: the marked-up screenshot. marks and point are shares of the picture,
  0 to 1 from the top left.
- flight and camera: the moment of the launch and the view on screen.
- status: starts as "open". Set it to "done" once the note is dealt with.
`;

const settingsFile = () => path.join(app.getPath('userData'), 'notes.json');
let settings;
function load() {
  if (settings) return settings;
  settings = { root: path.join(app.getPath('documents'), 'Starship Notes'), folder: 'General', format: 'png' };
  try {
    Object.assign(settings, JSON.parse(fs.readFileSync(settingsFile(), 'utf8')));
  } catch (e) {
    if (e.code !== 'ENOENT') console.error('notes.json was unreadable, using defaults:', e.message);
  }
  return settings;
}
function remember(change) {
  Object.assign(load(), change);
  fs.writeFileSync(settingsFile(), JSON.stringify(settings, null, 2));
}

/** A folder name Windows accepts, or an error the person can act on. */
function folderName(raw) {
  const name = String(raw).trim();
  if (!name) throw new Error('Type a folder name first.');
  if (name.length > 60 || /[<>:"/\\|?*\x00-\x1f]/.test(name) || /^\.|\.$/.test(name) || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(name)) {
    throw new Error('That folder name cannot be used. Avoid < > : " / \\ | ? * and dots at either end.');
  }
  return name;
}

function state() {
  const s = load();
  fs.mkdirSync(s.root, { recursive: true });
  const list = () => fs.readdirSync(s.root, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('.')).map((d) => d.name).sort((a, b) => a.localeCompare(b));
  let folders = list();
  if (!folders.length) {
    fs.mkdirSync(path.join(s.root, 'General'));
    folders = list();
  }
  if (!folders.includes(s.folder)) s.folder = folders[0]; // renamed or removed in Explorer
  return { root: s.root, folder: s.folder, format: s.format, folders };
}

const slug = (s) => String(s).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40).replace(/-$/, '') || 'note';
function stamp(d) {
  const two = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}_${two(d.getHours())}-${two(d.getMinutes())}-${two(d.getSeconds())}`;
}

function save({ folder, format, title, picture, note }) {
  if (!FORMATS.includes(format)) throw new Error('Unknown picture format.');
  const { root } = state();
  const dir = path.join(root, folderName(folder));
  fs.mkdirSync(dir, { recursive: true });
  const now = new Date();
  const first = `${stamp(now)}_${slug(title)}`;
  let base = first;
  for (let i = 2; FORMATS.concat('json').some((x) => fs.existsSync(path.join(dir, `${base}.${x}`))); i++) base = `${first}-${i}`;
  const file = `${base}.${format}`;
  fs.writeFileSync(path.join(dir, file), Buffer.from(picture), { flag: 'wx' });
  if (note) {
    const { comment, ...rest } = note;
    rest.picture = { file, ...rest.picture };
    const out = { version: 1, status: 'open', comment, created: now.toISOString(), app: app.getVersion(), ...rest };
    fs.writeFileSync(path.join(dir, `${base}.json`), JSON.stringify(out, null, 2), { flag: 'wx' });
    const readme = path.join(root, 'README.md');
    if (!fs.existsSync(readme)) fs.writeFileSync(readme, README);
  }
  return { folder, file, note: note ? `${base}.json` : null };
}

/** getWindow returns the app window; viewer is the path of the only page allowed to call. */
module.exports = function notes(getWindow, viewer) {
  const calls = {
    state,
    save,
    async capture() {
      return (await getWindow().webContents.capturePage()).toPNG();
    },
    newFolder(raw) {
      const name = folderName(raw);
      const { root, folders } = state();
      if (folders.some((f) => f.toLowerCase() === name.toLowerCase())) throw new Error(`There is already a folder called ${name}.`);
      fs.mkdirSync(path.join(root, name));
      remember({ folder: name });
      return state();
    },
    renameFolder(raw) {
      const name = folderName(raw);
      const { root, folder, folders } = state();
      if (name === folder) return state();
      if (folders.some((f) => f !== folder && f.toLowerCase() === name.toLowerCase())) throw new Error(`There is already a folder called ${name}.`);
      fs.renameSync(path.join(root, folder), path.join(root, name));
      remember({ folder: name });
      return state();
    },
    setOptions({ folder, format } = {}) {
      if (folder !== undefined) remember({ folder: folderName(folder) });
      if (FORMATS.includes(format)) remember({ format });
      return state();
    },
    async chooseRoot() {
      const r = await dialog.showOpenDialog(getWindow(), {
        title: 'Keep notes in', defaultPath: state().root, properties: ['openDirectory', 'createDirectory'],
      });
      if (!r.canceled) remember({ root: r.filePaths[0] });
      return state();
    },
    async show(file) {
      const { root, folder } = state();
      const dir = path.join(root, folder);
      if (file && path.basename(file) === file && fs.existsSync(path.join(dir, file))) shell.showItemInFolder(path.join(dir, file));
      else {
        const problem = await shell.openPath(dir);
        if (problem) throw new Error(problem);
      }
    },
  };
  const allowed = (frame) => {
    const url = frame && !frame.parent && new URL(frame.url);
    return url && url.protocol === 'file:' && path.basename(decodeURIComponent(url.pathname)) === path.basename(viewer);
  };
  for (const [name, fn] of Object.entries(calls)) {
    ipcMain.handle(`notes:${name}`, (e, ...args) => {
      if (!allowed(e.senderFrame)) throw new Error('Notes are only available in the simulator.');
      return fn(...args);
    });
  }
};
