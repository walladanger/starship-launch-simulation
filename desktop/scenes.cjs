// What each button of the start screen opens: the address settings of the viewer.
// Not every ship has every scene; desktop/home/play.js picks those that fit.
const film = { anim: '1', autoplay: '1', ui: '0' };
const pilot = (mission, landing = 'barge') => ({ anim: '1', pilot: mission, ui: '0', landing });

module.exports = {
  launch: { ...film, landing: 'barge' }, // a ship that flies alone has its real flight here
  tower: { ...film, landing: 'tower' },
  safe: { ...film, landing: 'safe' },
  fly: { anim: '1', fly: '1', ui: '0' },
  pilotLaunch: pilot('launch'),
  pilotCatch: pilot('catch'),
  pilotBarge: pilot('barge'),
  pilotArms: pilot('arms', 'tower'),
  pilotHop: pilot('hop'),
  pilotOrbit: pilot('orbit'),
  pilotFlip: pilot('flip'),
  walk: { walk: '1' },
  look: {},
};
