// Publish the same mission choices and query parameters as the desktop menu.
import { SHIPS } from './ships/catalogue.js';
import { playFor } from '../desktop/home/play.js';
import scenes from '../desktop/scenes.cjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const file = name => new URL('../' + name, import.meta.url);
const hash = name => createHash('sha256').update(readFileSync(file(name), 'utf8').replaceAll('\r\n', '\n')).digest('hex');
const ships = SHIPS.map(ship => ({ id: ship.id, name: ship.name, groups: playFor(ship) }));
const viewer = readFileSync(file("starship-viewer.html"), "utf8");
if (!viewer.includes("</body>") || ships.some(ship => !viewer.includes(ship.id)))
  throw new Error("Rebuild the viewer before publishing the catalogue");
const used = new Set(ships.flatMap(s => s.groups.flatMap(g => g.items.map(i => i.scene))));
if (used.size !== Object.keys(scenes).length || [...used].some(k => !Object.hasOwn(scenes, k)))
  throw new Error('Ship missions and desktop scenes disagree');
writeFileSync(file('android-feed.json'), JSON.stringify({
  schema: 1, version: JSON.parse(readFileSync(file('desktop/package.json'))).version,
  sha256: hash('starship-viewer.html'), loaderSha256: hash('starship-loader.js'), scenes, ships,
}, null, 2) + '\n');
