/* What can be started from here. `needs` is what the ship must be able to do. */
export const PLAY = [
  { group: 'Watch', items: [
    { scene: 'launch', needs: 'watch', name: 'Barge landing', text: 'The tower catches the booster, then the ship lands at sea.' },
    { scene: 'tower', needs: 'watch', name: 'Double catch', text: 'Two towers catch both stages at the same moment.' },
  ] },
  { group: 'Fly it yourself', items: [
    { scene: 'pilotLaunch', needs: 'fly', name: 'Fly the launch', text: 'From liftoff to orbit, you steer.' },
    { scene: 'pilotCatch', needs: 'fly', name: 'Fly the booster home', text: 'Into the arms of the tower.' },
    { scene: 'pilotBarge', needs: 'fly', name: 'Land on the barge', text: 'Flip the ship and touch down at sea.' },
    { scene: 'pilotArms', needs: 'fly', name: 'Land in the arms', text: 'Bring the ship to the second tower.' },
  ] },
  { group: 'Explore', items: [
    { scene: 'fly', needs: 'watch', name: 'Look around the launch', text: 'Go anywhere, pause, slow it down, ride with the rocket.' },
    { scene: 'look', needs: 'watch', name: 'Look over the rocket', text: 'On its pad. Drag to turn, scroll to zoom.' },
    { scene: 'walk', needs: null, name: 'Walk around Starbase', text: 'W A S D to move, F to fly.' },
  ] },
];
