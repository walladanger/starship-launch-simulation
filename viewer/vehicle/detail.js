/* Per-frame vehicle upkeep: how much geometry each part needs from where the
 * camera is, and how iced or sooty the hull should look at this point. */
import * as THREE from 'three';
import { setEngineDetail } from './engines.js';

const ramp = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const show = (films, k) => {
  for (const f of films) {
    f.visible = k > 0.01;
    f.material.opacity = k;
  }
};

/** stacked: the ship this close above the booster's base is still attached. */
export function createDetail(booster, ship, STACKED = 71.5) {
  let tileMode = 'auto'; // 'geo' and 'far' pin it, for stills
  let tilesNear = false;
  const local = new THREE.Vector3();
  const { height = 50, radius = 4.5 } = ship;

  function setTiles(near) {
    tilesNear = near;
    if (!ship.tileMeshes.length) return;
    for (const m of ship.tileMeshes) m.visible = near;
    if (ship.tileShell) ship.tileShell.visible = !near;
  }

  function engines(v, camera, pxPerRad) {
    local.copy(camera.position);
    v.group.worldToLocal(local);
    // only a camera under the skirt can see past the bells
    const near = local.y < 0.6 && (3 / Math.max(local.length(), 1)) * pxPerRad > 45;
    setEngineDetail(v.bodies, near);
  }

  /** Call before each frame is drawn. */
  function update(camera, viewHeight) {
    const pxPerRad = viewHeight / (2 * Math.tan((camera.fov * Math.PI) / 360));
    ship.group.updateWorldMatrix(true, false);
    if (booster) {
      booster.group.updateWorldMatrix(true, false);
      engines(booster, camera, pxPerRad);
    }
    engines(ship, camera, pxPerRad);

    if (tileMode === 'auto') {
      local.copy(camera.position);
      ship.group.worldToLocal(local);
      local.y -= Math.min(height, Math.max(0, local.y)); // nearest point of the hull axis
      const px = (0.29 / Math.max(local.length() - radius, 1)) * pxPerRad;
      setTiles(px > (tilesNear ? 6.5 : 7.5)); // a little slack, so it never flickers
    }

    if (!booster) {
      const y = ship.group.position.y;
      show(ship.frost, 1 - ramp(1500, 26000, y));
      show(ship.soot, 0.4);
      return;
    }
    // ice and soot follow from where the stages are, never from the clock, so
    // they stay right when the flight timeline changes
    const apart = ship.group.parent ? booster.group.position.distanceTo(ship.group.position) : Infinity;
    const free = ramp(STACKED, 1500, apart);
    const alt = booster.group.position.y;
    const ice = apart > STACKED ? 0 : 1 - ramp(1500, 26000, alt);
    show(booster.frost, ice);
    show(ship.frost, ice);
    show(booster.soot, 0.22 + 0.78 * free);
    show(ship.soot, 0.12 + 0.75 * (apart > STACKED ? 1 - ramp(30000, 58000, ship.group.position.y) : 0));
  }

  return {
    update,
    point(stage, x, y, z) {
      const g = (stage === 'ship' || !booster ? ship : booster).group;
      g.updateWorldMatrix(true, false);
      return g.localToWorld(new THREE.Vector3(x, y, z)).toArray();
    },
    tiles(mode) {
      tileMode = mode;
      if (mode !== 'auto') setTiles(mode === 'geo');
    },
    /** Everything at full detail, for the GLB export. */
    full() {
      setTiles(true);
      tileMode = 'geo';
      if (booster) setEngineDetail(booster.bodies, true);
      setEngineDetail(ship.bodies, true);
    },
  };
}
