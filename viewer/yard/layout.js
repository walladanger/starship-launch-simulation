/* What stands where in the working yards.  Each row is
 *   [model, x, z, degrees, options]
 * in the site frame (metres; 0 degrees faces +x, 90 faces +z).  Positions and
 * headings were read off the 2025 NOAA photo; heights and fittings are typical
 * of each class.  Zones are drawn, and skipped, as one piece each.
 */
export const ZONES = {
  BuildYard: [
    ['dumpster', -473.5, -112.5, 60], ['flatbed', -468.5, -97.5, 43, { mat: 'boxRed', load: 'rebar' }], ['flatTrailer', -468.6, -103.6, 40, { L: 6 }],
    ['boomLift', -468.5, -112, 30], ['office', -454.5, -109.2, 65, { L: 13, W: 4.2 }], ['office', -458.6, -111, 65, { L: 13, W: 4.2 }],
    ['container', -446, -120.3, -20, { L: 12.2, mat: 'boxGrey' }], ['office', -432, -125, -20, { L: 15, W: 3.6 }],
    ['beams', -448, -101, 105, { L: 11 }], ['telehandler', -447.5, -94.8, 70], ['flatbed', -450.3, -91.5, 42, { mat: 'boxBlue', deck: 5 }],
    ['container', -453.5, -100, 65, { L: 3, mat: 'boxWhite' }], ['excavator', -439, -98, 50, { mat: 'machineGrey', scale: 0.95 }],
    ['container', -430, -104.3, -8, { L: 12.2, mat: 'boxRed' }], ['pallets', -429, -108.2, -4, { n: 9, w: 14 }],
    ['mound', -428, -87, 0, { r: 6.5, h: 2.6 }], ['mound', -428, -97, 0, { r: 3.4, h: 1.5, sand: true }],
    ['loader', -418.5, -98, 80], ['skidSteer', -422.6, -95.5, 120], ['roller', -418.8, -88, 20], ['dumpTruck', -437.5, -85.6, 50],
    ['formwork', -463.5, -107, 65, { n: 6 }], ['timber', -466, -89, 40], ['timber', -470.5, -85.5, 38], ['rebar', -462.5, -84, 48, { L: 9 }], ['rebar', -466, -79, 52, { L: 9 }], ['scrap', -471.5, -90, 0, { r: 3.4 }],
    ['plates', -461, -71.5, 45, { n: 5, sand: true }], ['plates', -455.5, -69.2, 45, { n: 4, sand: true }], ['plates', -449.4, -71.2, 0], ['container', -455.4, -62.6, 0, { L: 5, mat: 'boxWhite' }],
    ['generator', -450.8, -65, 90, { L: 3 }], ['generator', -448, -65, 90, { L: 3 }], ['frameRack', -443.5, -63, 0, { L: 6 }],
    ['flatbed', -416.2, -71, 90, { deck: 5 }], ['cart', -412, -111, 20], ['cart', -409.8, -108.5, 200, { mat: 'boxGrey' }],
    ['office', -403, -121, 0, { L: 13, W: 3.5 }], ['office', -402.5, -111.8, 0, { L: 13, W: 3 }], ['container', -401.5, -107.2, 0, { L: 9, mat: 'boxWhite' }],
    ['office', -403, -99.9, 0, { L: 14, W: 3.2, mat: 'boxGrey' }], ['container', -400, -103.7, 0, { L: 6.06, mat: 'boxNavy' }], ['tent', -392, -113, 0], ['container', -406.6, -92.7, 90, { L: 7, mat: 'boxBlue', open: true }],
    ['container', -411.6, -94, 90, { L: 7.5, mat: 'boxTan' }], ['washout', -389.8, -125.6, 0], ['boomLift', -384.6, -109, 170, { angle: 0.32, length: 10 }],
    ['dozer', -383, -117.6, 15], ['mixer', -352.6, -111.8, 5], ['timber', -348, -118.4, 0, { L: 6 }], ['container', -391.8, -104.6, 0, { L: 4.2, mat: 'boxWhite' }], ['generator', -388, -94.4, 0, { L: 5.5 }],
    ['vault', -349.5, -87.5, 45], ['vault', -345, -87.5, 45], ['vault', -340.5, -87.5, 45], ['roller', -395.6, -78, 90], ['roller', -390.6, -78, 90],
    ['pipes', -414, -103.6, 90, { L: 6 }],
    ['lightTower', -459, -92.6, 200], ['lightTower', -424, -114.6, 100], ['lightTower', -369, -100.6, 200], ['signs', -483, -109, 125],
    ['boomLift', -355, -101.5, 200, { mat: 'skyBlue', angle: 0.6, length: 9 }], ['pallets', -363, -92, 0, { n: 8, w: 10 }], ['rebar', -330, -101.5, 8, { L: 11 }], ['formwork', -331, -92, 0, { n: 5 }], ['pipes', -318, -98, 0, { L: 9, n: 6 }],
  ],
  FenceStrip: [
    ['panels', -389.5, -135.6, 0, { n: 25, w: 25 }], ['hut', -372.3, -138.9, 0], ['loader', -365.6, -137.6, 10], ['dozer', -357, -137.6, 5], ['excavator', -348.6, -131.6, -30, { mat: 'machineGrey' }],
    ['skidSteer', -343.6, -139.6, 0], ['excavator', -256, -129.6, 160, { scale: 0.7 }], ['scissorLift', -227.5, -132, 0, { mat: 'liftRed' }],
    ['shed', -222, -143, 0, { w: 13, h: 5, d: 6 }], ['shed', -207.4, -143.4, 0, { w: 12.5, h: 4.4, d: 6.5 }], ['cart', -198.6, -135.6, 0], ['slab', -156.5, -141.5, 0, { w: 17, d: 8.5, bolts: true }],
    ['slab', -138, -144, 0, { w: 9, d: 5.6 }], ['excavator', -126.6, -145.4, 200, { scale: 0.8 }], ['excavator', -114.6, -137, 20], ['telehandler', -74, -145.6, 0], ['mobileCrane', -80, -134.6, 0, { angle: 0.12, length: 15 }],
    ['scissorLift', -58.5, -134.5, 0, { mat: 'liftRed' }], ['boomLift', -28, -134.5, 0, { mat: 'liftRed' }], ['scissorLift', -18, -134.3, 0, { mat: 'liftRed' }],
    ['timber', -301.5, -140.4, 0], ['rebar', -296, -138, 0, { L: 7 }], ['tanker', -8, -145.4, 0], ['tanker', 26, -145.4, 0], ['jersey', -50, -147.2, 0, { n: 8 }], ['pallets', -178, -142, 0, { n: 6, w: 9 }], ['pipes', -99, -145.8, 0, { L: 9 }],
    ['container', 86.2, -145, 0, { L: 3.8, mat: 'boxNavy' }], ['container', 86.2, -140.8, 0, { L: 3.8, mat: 'boxNavy' }], ['container', 81.5, -136.2, 0, { L: 4, mat: 'boxGrey' }],
  ],
  PadTwo: [
    ['steelFrame', -376, 25, 11], ['crawlerCrane', -319, -7, -14, { mat: 'orange', boom: 82, angle: 1.17 }],
    ['mobileCrane', -306, 10, 172, { crawler: true, angle: 0.34, length: 30 }], ['crawlerCrane', -243, -44, 134.4, { mat: 'boxWhite', boomMat: 'boomBlack', boom: 112, angle: 0.012 }],
    ['mobileCrane', -384, 47, -82, { mat: 'boxTan', angle: 0.5, length: 32 }], ['excavator', -404.5, 27.6, 215, { scale: 0.9 }], ['frameRack', -411, 33, 48, { L: 13 }],
    ['boomLift', -391.4, 40.8, 60, { mat: 'liftRed' }], ['boomLift', -395, 53, 30, { mat: 'liftRed', angle: 0.5, length: 9 }], ['boomLift', -332, -37, 170, { mat: 'liftRed' }], ['scissorLift', -305.6, -12, 0, { mat: 'liftRed' }],
    ['cart', -373.6, 42.6, 20, { mat: 'boxBlue' }], ['container', -404, 54, 62, { L: 6.06, mat: 'boxNavy' }], ['boxTruck', -399.4, 63.4, 62], ['scissorLift', -391, 57.8, 20],
    ['flatbed', -386, 67, -50, { load: 'pipes', deck: 5 }], ['flatTrailer', -378, 59.4, -20, { L: 7 }], ['container', -377.6, 66.6, -25, { mat: 'boxGrey' }],
    ['plates', -371.2, 61, 0, { L: 5 }], ['plates', -371.2, 65, 0, { L: 5 }], ['plates', -309, -18, 90], ['pallets', -367, 57, 0, { n: 5, w: 6 }],
    ['container', -359.4, 60, -38, { L: 12.2, mat: 'boxBlue', open: true }], ['container', -345, 49.4, -30, { L: 12.2, mat: 'boxWhite', open: true }], ['container', -355, 50.4, -30, { mat: 'boxTan' }], ['container', -347.4, 45.2, -30, { L: 3, mat: 'boxTan' }],
    ['formwork', -389, 76, 50, { n: 7 }], ['beams', -382.6, 74, 45, { L: 8 }], ['generator', -364, -28, 0], ['telehandler', -315.6, -22, 200], ['cart', -340.6, 1.4, 90, { mat: 'boxRed' }],
    ['hut', -322.4, 13.4, 0], ['container', -313.6, 18, 0, { L: 3, mat: 'boxWhite' }], ['pipeYard', -428.4, -7, 0], ['beams', -436.6, -28, 90, { L: 9 }], ['flatTrailer', -431.4, -22.6, 0, { L: 12, load: 'pipes' }], ['skidSteer', -422, -17.6, 180, { forks: true }],
    ['generator', -286, -47.6, 0, { mat: 'boxNavy' }], ['scissorLift', -276, -52.6, 0], ['cribs', -271, -30, 45], ['frameRack', -253.6, -24.6, -45, { L: 9 }], ['vaultBox', -353, -56, 0], ['excavator', -340.6, -53.6, 190, { mat: 'orange', scale: 0.6 }],
    ['semi', -372.6, -52.8, 4], ['lightTower', -399, 74, 270], ['lightTower', -300.6, 2.4, 180], ['timber', -328, -24.6, 10],
  ],
  CarPark: [
    ['breakRoom', 0, 0, 0], ['cart', -155.8, 9.3, 30, { mat: 'boxGrey' }], ['cart', -131, 8.6, 10], ['flatTrailer', -122.6, 0.2, 0, { L: 13 }], ['tractor', -112.4, 0, 0, { mat: 'boxRed' }],
    ['container', -100.4, 9.2, 90, { L: 6.06, mat: 'boxGrey' }], ['generator', -96.2, 8.4, 90, { L: 6.4, W: 2.6, H: 2.6, towed: false }], ['generator', -91.4, 8, 90, { L: 5, W: 2.4, H: 2.4, towed: false }], ['generator', -87.2, 6, 90, { L: 4.4, W: 2, H: 2.2, towed: false }],
    ['flatTrailer', -180, -37.4, 4, { L: 14.6 }], ['tractor', -167, -36.4, 4], ['roundTank', -133, 14.6, 0], ['roundTank', -133, 18.8, 0], ['container', -127.6, 18.6, 90, { L: 11, mat: 'boxWhite' }], ['generator', -138, 31.4, 60],
    ['flatTrailer', -214.6, -55.6, 180, { L: 6 }], ['container', -84.6, -53.4, 90, { L: 9.6, mat: 'boxTan' }], ['container', -83.6, -44.6, 90, { L: 4, mat: 'boxTan' }], ['cart', -167.8, -44.8, 0, { mat: 'boxGrey' }], ['signs', -181.4, 2.6, 0], ['pallets', -108, 9, 90, { n: 5, w: 6 }],
  ],
  Roadside: [
    ['block', -330.5, -164, 0], ['block', -635.6, -3.2, 40], ['semi', -355, -184, 0, { L: 10 }], ['foldedBoom', -352, -178, 0], ['foldedBoom', -352, -172.6, 4, { mat: 'machineGrey' }],
    ['vault', -138.8, -177, 37], ['vault', -135.2, -174.3, 37], ['vault', -131.6, -171.6, 37], ['vault', 66.3, -176, 38], ['vault', 69.9, -173.2, 38], ['vault', 73.5, -170.4, 38],
    ['shopTent', -385.6, -204, 0], ['office', -384.6, -219.6, -16, { L: 9, mat: 'boxGrey' }], ['office', -384.4, -215, -16, { L: 11 }], ['cart', -361.5, -193.4, 10, { mat: 'boxBlue' }], ['boomLift', -350, -209, -10],
  ],
};

/* Highway signs: [x, z, degrees faced, kind]. */
export const SIGNS = [
  [-262, -149.4, 0, 'gate'], [-232, -149.2, 0, 'gate'], [78, -150.6, 0, 'gate'], [-420, -147, 20, 'speed'], [30, -163.4, 180, 'speed'], [-150, -163, 180, 'warn'], [-560, -70, 45, 'warn'], [150, -151.2, 0, 'warn'], [-306, -149.6, 0, 'warn'], [-372, -144.4, 15, 'speed'],
];

/* Cones: [x, z] of the first, step, count. */
export const CONES = [[-257, -151.6, 3.4, 0, 5], [-222, -151.8, 4, 0, 4], [-486, -110.6, 2.6, -2.2, 5], [58, -150.8, 3, 0, 4], [-300, -124.6, 3, 0, 6], [-406, 20, 1.6, 2.6, 4]];

/* People on foot: [x, z, how far they wander, group size]. */
export const CREWS = [
  [-463, -101, 5, 4], [-442, -103, 4, 3], [-433, -92, 3, 2], [-410, -105, 6, 4], [-394, -116, 4, 3], [-372, -108, 5, 3], [-352, -95, 5, 4], [-343, -137, 4, 3], [-322, -131, 5, 5], [-300, -129, 4, 2], [-216, -137, 4, 3], [-120, -141, 4, 3], [-64, -139, 5, 3],
  [-372, 36, 5, 5], [-392, 48, 3, 3], [-350, 36, 5, 5], [-338, 22, 3, 3], [-322, 5, 4, 3], [-312, -16, 3, 2], [-425, -12, 4, 3], [-399, 68, 3, 2], [-262, -36, 6, 3], [-366, 52, 3, 2],
  [-167, 24, 3, 6], [-150, 6, 6, 3], [-117, 4, 4, 2], [-104, 13, 3, 2], [-174, -46, 5, 2], [-374, -200, 6, 4], [-364, -214, 4, 2], [-248, -171, 5, 3], [100, -170, 6, 3],
];

/* Loose gear that a launch can knock over: [what, x, z, degrees, how many, metres
 * apart].  Standing away from the walls, in the way of the gas.  The first rows
 * were read off the photo; the gear on the pad itself is typical, not surveyed. */
export const GEAR = [
  ['toilet', -447.6, -114.6, 70, 3], ['toilet', -418, -118.4, 90, 2], ['toilet', -365, 51.4, 60, 3], ['toilet', -111, 14.4, 90, 2], ['toilet', 114.5, -171, 90, 2],
  ['spool', -434, -114.5, 10, 4, 2.3], ['spool', -304, 21, 20, 3, 2.3],
  ['toilet', 62, -60, 0, 2], ['drum', 72, -64, 20, 5, 0.75], ['bin', 86, -60, 0, 2, 1], ['pallet', 90, -52, 15, 2, 1.6], ['sign', 60, -52, 130], ['cone', 78, -52, 90, 6, 3],
  ['barrel', 122, -66, 90, 5, 3], ['spool', 84, -84, 40, 2, 2.6], ['drum', 124, -72, 70, 4, 0.8], ['bin', 128, -58, 30], ['cone', 126, -50, 30, 5, 3],
  ['toilet', -96, -8, 200, 2], ['drum', -84, 2, 40, 6, 0.75], ['drum', -88, -20, 80, 3, 0.75], ['bin', -66, 12, 0, 2, 1], ['pallet', -98, -2, 30, 3, 1.5], ['spool', -108, -16, 70, 3, 2.3],
  ['sign', -66, 4, 0], ['sign', -62, -28, 60], ['cone', -72, -12, 10, 7, 3], ['barrel', -58, 30, 40, 5, 3], ['barrel', -112, -30, 90, 4, 3], ['bin', -116, -8, 45, 2, 1],
];
