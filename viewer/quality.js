/* Picture quality levels. High is the default look. Phone and Performance
 * trade sharpness for speed; Ultra draws smoke and flame at the full sharpness a
 * rendered video uses, and never lowers it to keep the frame rate up.
 *
 * The desktop start menu saves the choice under the same storage key.
 */
export const LEVELS = [
  // phones and tablets, sized on a Galaxy S24 (Adreno 750): drawn at one pixel
  // per screen point, which is already about a sixth of a 1080p picture
  { id: 'phone', name: 'Phone', about: 'for phones and tablets, softest smoke and clouds',
    smoke: 0.35, smokeSteps: 48, clouds: 0.3, cloudSteps: 28, inset: { clouds: 0.2, cloudSteps: 16 }, edges: 2, shadows: 2048, pixels: 1, gas: { grid: 'low' }, adapts: true },
  { id: 'performance', name: 'Performance', about: 'fast, softer smoke and clouds',
    smoke: 0.4, smokeSteps: 56, clouds: 0.35, cloudSteps: 32, inset: { clouds: 0.25, cloudSteps: 20 }, edges: 2, shadows: 2048, pixels: 1, gas: { grid: 'medium' }, adapts: true },
  { id: 'high', name: 'High', about: 'sharp, eases smoke if frames run slow',
    smoke: 0.6, smokeSteps: 80, clouds: 0.5, cloudSteps: 48, inset: { clouds: 0.35, cloudSteps: 28 }, edges: 4, shadows: 4096, pixels: 1, gas: { grid: 'high' }, adapts: true },
  // pixels: up to two device pixels per CSS pixel, so scaled displays are drawn at their real resolution
  { id: 'ultra', name: 'Ultra', about: 'video sharpness, needs a strong graphics card',
    smoke: 1, smokeSteps: 80, clouds: 0.75, cloudSteps: 64, inset: { clouds: 0.5, cloudSteps: 48 }, edges: 4, shadows: 4096, pixels: 2, gas: { grid: 'high' }, adapts: false },
];
export const DEFAULT_LEVEL = 'high';
export const STORAGE_KEY = 'starship.quality';

export const levelOf = (id) => LEVELS.find((l) => l.id === id) || LEVELS.find((l) => l.id === DEFAULT_LEVEL);
export const nextLevel = (id) => LEVELS[(LEVELS.indexOf(levelOf(id)) + 1) % LEVELS.length].id;

/** A level's settings, with any given in the page address taking over. */
export function settingsFor(id, P) {
  const q = structuredClone(levelOf(id));
  const own = (key, set) => {
    const v = parseFloat(P.get(key));
    if (Number.isFinite(v)) set(v);
  };
  own('fxq', (v) => { q.smoke = v; });
  own('fxsteps', (v) => { q.smokeSteps = v; });
  own('skyq', (v) => { q.clouds = v; });
  own('skysteps', (v) => { q.cloudSteps = v; });
  own('aa', (v) => { q.edges = v; });
  return q;
}

export function savedLevel() {
  try { return levelOf(localStorage.getItem(STORAGE_KEY)).id; } catch { return DEFAULT_LEVEL; }
}
export function saveLevel(id) {
  try { localStorage.setItem(STORAGE_KEY, id); } catch { /* private window: lasts until the page closes */ }
}
