/* The director: how the two pictures are laid out and where the second camera
 * stands. Which vehicle has the main picture is part of the flight data (`focus`
 * in viewer/flights/).
 *
 * Pure functions, no DOM and no three.js.
 *
 * SpaceX's Starship streams put booster and ship side by side after stage
 * separation, booster on the left and ship on the right, each above its own
 * telemetry. That is the 'split' layout. 'pip' keeps the vehicle with the
 * action full screen and shows the other one in a small picture above its
 * telemetry panel.
 */
const D2R = Math.PI / 180;
const clamp01 = (v) => Math.min(Math.max(v, 0), 1);
const smooth = (v) => { const u = clamp01(v); return u * u * (3 - 2 * u); };
const lerp = (a, b, u) => a + (b - a) * u;

export const otherVehicle = (v) => (v === 'ship' ? 'booster' : 'ship');

/** 0 while both vehicles fit in one picture, rising to 1 as they part. */
export function pairedAt(booster, ship) {
  return smooth((Math.hypot(ship.east - booster.east, ship.alt - booster.alt) - 160) / 160);
}

/** Camera that keeps one vehicle whole in frame, for the picture the film
 * camera is not on. `v` is { east, alt, pitch }; `full` stands further back, for
 * a full-screen picture with the graphics over its lower third. */
export function chaseCam(kind, v, t, full = false, tall = 1) {
  const drift = 6 * Math.sin(t * 0.07);
  const pr = v.pitch * D2R;
  const low = 1 - smooth((v.alt - 400) / 5000);
  const high = smooth((v.alt - 40000) / 60000);
  let half;
  let cam;
  if (kind === 'ship') {
    half = 25;
    // from the sunlit steel side: the heat shield is black, and so is space
    // high up it looks down, so the Earth is behind the vehicle
    cam = { az: lerp(160 + drift, 76, low), el: lerp(lerp(7, 28, high), 5, low), dist: lerp(135, 200, low) };
  } else {
    half = 35;
    cam = { az: lerp(42 + drift, 140, low), el: lerp(lerp(8, 18, high), 5, low), dist: lerp(235, 270, low) };
  }
  if (full) cam.dist *= 1.7;
  cam.dist *= tall;
  half *= tall;
  return {
    ...cam,
    fov: 30,
    tx: v.east + half * Math.sin(pr),
    tz: v.z || 0,
    look: Math.max(v.alt + half * Math.cos(pr), 12),
  };
}

/** Screen rectangles { x, y, w, h } in CSS pixels, y down. `unit` is one
 * broadcast-graphics unit in pixels; `bare` means the graphics are hidden. */
export function pictureRects(layout, second, W, H, unit, bare = false, keepLeft = false) {
  const full = { x: 0, y: 0, w: W, h: H };
  if (!second) return { main: full, second: null };
  const px = (r) => ({ x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) });
  const left = second === 'booster'; // booster left, ship right, as their panels
  if (layout === 'split') {
    const top = bare ? 0 : Math.max(70 * unit, 62);
    const h = H - top - (bare ? 0 : 306 * unit);
    const half = Math.floor(W / 2);
    const l = px({ x: 0, y: top, w: half, h });
    const r = px({ x: half, y: top, w: W - half, h });
    return left ? { main: r, second: l } : { main: l, second: r };
  }
  const w = 470 * unit;
  const h = (w * 9) / 16;
  // the flight instruments fill the right side while someone flies
  return { main: full, second: px({ x: left || keepLeft ? 40 * unit : W - 40 * unit - w, y: H - 316 * unit - h, w, h }) };
}
