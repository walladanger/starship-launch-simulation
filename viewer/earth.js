/* Planet Earth for the orbit phase of the launch animation.
 *
 * 1/10 scale (radius 637.1 km, the classic Kerbal trick): the flight keeps
 * its show-time altitudes, and at 100 km up the curvature is three times
 * stronger than reality — the "world falling away" read the user asked for.
 * The sphere is anchored so the Boca Chica site sits exactly on its surface
 * at the north pole of our world (centre at y = -R), with the texture rotated
 * so the pad maps to the real Gulf-coast position.
 *
 * Layers: Blue Marble day map and NASA Black Marble city lights on the night
 * side. Air, haze and clouds over it come from viewer/sky.
 */
import * as THREE from 'three';
import dayUrl from './assets/earth/earth_day.jpg';
import lightsUrl from './assets/earth/earth_lights.jpg';
import waterUrl from './assets/earth/earth_water.jpg';

const R = 637100; // metres, 1/10 real scale
const loader = new THREE.TextureLoader();

function load(url) {
  const t = loader.load(url);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

export function buildEarth() {
  const g = new THREE.Group();
  g.name = 'Earth';

  const day = load(dayUrl);
  const lights = load(lightsUrl);
  const water = load(waterUrl);
  water.colorSpace = THREE.NoColorSpace;

  // surface: day colour, city lights as emissive, oceans slightly shinier
  const surface = new THREE.MeshStandardMaterial({
    map: day,
    emissiveMap: lights,
    emissive: new THREE.Color(0xffd9a0),
    emissiveIntensity: 0.85,
    roughnessMap: water,
    roughness: 0.9,
    metalness: 0.0,
    fog: false,
  });
  surface.onBeforeCompile = (s) => { // city lights only on the night side
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      totalEmissiveRadiance *= smoothstep(0.06, -0.12, dot(normal, directionalLights[0].direction));`);
  };
  const globe = new THREE.Mesh(new THREE.SphereGeometry(R, 384, 256), surface);
  globe.name = 'EarthSurface';
  g.add(globe);

  // place the site on the sphere surface: centre directly below the pad, and
  // rotate the globe so the texture position of Boca Chica (26°N, -97°W)
  // lands at our world's top (the pad). Longitude about Y, latitude about Z.
  g.position.set(0, -R, 0);
  const lat = (25.996 * Math.PI) / 180;
  const lon = (-97.154 * Math.PI) / 180;
  const cl = Math.cos(lat);
  const sl = Math.sin(lat);
  // three's sphere UVs put lon/lat at (cos lat cos lon, sin lat, -cos lat sin lon)
  const up = new THREE.Vector3(cl * Math.cos(lon), sl, -cl * Math.sin(lon));
  const east = new THREE.Vector3(-Math.sin(lon), 0, -Math.cos(lon));
  const north = new THREE.Vector3(-sl * Math.cos(lon), cl, sl * Math.sin(lon));
  const h = (103.437 * Math.PI) / 180; // compass heading of the game's +X axis
  const px = east.clone().multiplyScalar(Math.sin(h)).addScaledVector(north, Math.cos(h));
  const spin = new THREE.Group();
  spin.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(px, up, px.clone().cross(up)).transpose());
  spin.add(globe);
  g.add(spin);

  /* Low down the planet is full size, so the horizon and haze are true to life.
   * It shrinks smoothly to 1/10 as the flat site hands over (f 0 -> 1). */
  let scale = 10;
  function setFade(f01) {
    scale = 10 ** (1 - f01);
    g.scale.setScalar(scale);
    g.position.y = -R * scale - 20 * (1 - f01); // tucked under the site's own ground
  }
  setFade(0);

  /** Keeps the globe under a vehicle at world x, turned to the ground that is
   *  really `down` metres down range. */
  const roll = new THREE.Quaternion();
  const axis = new THREE.Vector3(0, 0, 1);
  const home = spin.quaternion.clone();
  function setUnder(x, down) {
    g.position.x = x;
    spin.quaternion.copy(roll.setFromAxisAngle(axis, down / 6371000)).multiply(home);
  }

  return { group: g, setFade, setUnder, radius: R, radiusKm: () => (R * scale) / 1000 };
}
