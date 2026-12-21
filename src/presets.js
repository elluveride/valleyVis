// The team's autos (team2844/autos/routines + geometries, ValleyX/FtcRobotController@37aee6c) rebuilt
// as ValleyVis projects, so the visualizer can be checked against code that already runs.

import { defaultZones } from './defaults.js';

const piecewiseHold = (a, b) => ({
  mode: 'piecewise',
  pieces: [
    { until: a, mode: 'constant', hold: 'start' },
    { until: b, mode: 'linear', from: 'start', to: 'end' },
    { until: 1, mode: 'constant', hold: 'end' },
  ],
});
// .until(a, constant(start)).until(1, linear(start, end))
const holdThenTurn = (a) => ({
  mode: 'piecewise',
  pieces: [
    { until: a, mode: 'constant', hold: 'start' },
    { until: 1, mode: 'linear', from: 'start', to: 'end' },
  ],
});

const cmd = (lib, params = {}) => ({ lib, params });
const shoot = () => cmd('shoot');
const intakeTransfer = () => cmd('intakeTransfer');
const marker = (id, at, lib) => ({ id, at, cmd: cmd(lib) });
const line = (x, y) => ({ type: 'line', controls: [], end: { x, y } });
const path = (id, name, endName, segments, endH, heading, extra = {}) => ({
  id, type: 'path', name, endName, segments, endH, heading, maxSpeed: null, timeout: null, during: [], markers: [], ...extra,
});
const action = (id, label, lib) => ({ id, type: 'action', label, cmds: [cmd(lib)], timeout: null });

function upRoutine() {
  return {
    version: 1,
    name: 'Up (from UpRoutine)',
    className: 'UpVisRoutine',
    opModeName: 'Vis Up',
    blueTarget: 'GlobalConstants.BACK_SIDE',
    redTarget: 'GlobalConstants.AUDIENCE_SIDE',
    start: { name: 'start', x: '96-L/2', y: '144-W/2', h: 0 },
    steps: [
      { id: 'u1', type: 'action', label: 'Shoot preloaded', cmds: [shoot()], timeout: null },
      path('u2', 'toGarden', 'intakeFromGarden', [line('144-L/2', '144-W/2')], 0, { mode: 'linear', endT: 1, long: false },
        { timeout: 6, during: [intakeTransfer()] }),
      path('u3', 'readyShoot1', 'readyToShoot', [line(96, 108)], -90, piecewiseHold(0.2, 0.8)),
      action('u4', 'Spin up', 'spinUp'),
      action('u5', 'Wait for the goal tag', 'waitForTag'),
      { id: 'u6', type: 'action', label: 'Shoot', cmds: [shoot()], timeout: null },
      path('u7', 'pickupYFlower', 'yFlower', [line('144-L/2-3.5', 96)], 0, { mode: 'linear', endT: 0.6, long: false },
        { during: [intakeTransfer()], markers: [marker('u7m', 0.6, 'flowerOut')] }),
      path('u8', 'readyShoot2', 'readyToShoot', [line(96, 108)], -90, piecewiseHold(0.2, 0.8),
        { markers: [marker('u8m', 0.2, 'flowerIn')] }),
      { id: 'u9', type: 'action', label: 'Shoot', cmds: [shoot()], timeout: null },
    ],
    zones: defaultZones(),
  };
}

function downRoutine() {
  return {
    version: 1,
    name: 'Down (from DownRoutine)',
    className: 'DownVisRoutine',
    opModeName: 'Vis Down',
    blueTarget: 'GlobalConstants.AUDIENCE_SIDE',
    redTarget: 'GlobalConstants.BACK_SIDE',
    start: { name: 'start', x: '72+W/2', y: 'L/2', h: -90 },
    steps: [
      path('d1', 'readyShoot', 'shoot', [line(96, 18)], 90, holdThenTurn(0.2)),
      action('d2', 'Spin up', 'spinUp'),
      action('d3', 'Wait for the goal tag', 'waitForTag'),
      { id: 'd4', type: 'action', label: 'Shoot', cmds: [shoot()], timeout: null },
      { id: 'd5', type: 'turn', h: -90 },
      action('d6', 'Front bar out', 'flowerOut'),
      path('d7', 'pickupXFlower', 'xFlower', [line(96, 'L/2+3.5')], -90, { mode: 'constant', hold: 'start' },
        { during: [intakeTransfer()] }),
      path('d8', 'backToShoot', 'shoot', [line(96, 18)], 90, holdThenTurn(0.5)),
      action('d9', 'Front bar in', 'flowerIn'),
      { id: 'd10', type: 'action', label: 'Shoot', cmds: [shoot()], timeout: null },
    ],
    zones: defaultZones(),
  };
}

function soloRoutine() {
  return {
    version: 1,
    name: 'Solo (from SoloRoutine)',
    className: 'SoloVisRoutine',
    opModeName: 'Vis Solo',
    blueTarget: 'GlobalConstants.BACK_SIDE',
    redTarget: 'GlobalConstants.AUDIENCE_SIDE',
    start: { name: 'start', x: '72+L/2', y: '144-W/2', h: 0 },
    steps: [
      { id: 's1', type: 'action', label: 'Shoot preloaded', cmds: [shoot()], timeout: null },
      path('s2', 'toGarden', 'intakeFromGarden', [line('144-L/2', '144-W/2')], 0, { mode: 'linear', endT: 1, long: false },
        { timeout: 6, during: [intakeTransfer()] }),
      action('s3', 'Lock turret', 'lockTurret'),
      // SoloGeometry: MID (82, 112) facing -90; beforeMiddle (82, 137), afterMiddle (82, 107)
      path('s4', 'underpassFromGarden', 'flippedShoot', [
        { type: 'curve', controls: [{ x: 82, y: 137 }], end: { x: 82, y: 112 } },
        { type: 'curve', controls: [{ x: 82, y: 107 }], end: { x: 82, y: 24 } },
      ], 45, piecewiseHold(0.2, 0.8)),
      action('s5', 'Switch side', 'switchSide'),
      action('s6', 'Unlock turret', 'unlockTurret'),
      { id: 's7', type: 'action', label: 'Shoot', cmds: [shoot()], timeout: null },
      path('s8', 'pickupXFlower', 'xFlower', [line(96, 'L/2+3.5')], -90, { mode: 'linear', endT: 0.6, long: false },
        { during: [intakeTransfer()], markers: [marker('s8m', 0.2, 'flowerOut')] }),
      path('s9', 'shootAgain', 'flippedShoot', [line(82, 24)], 45, holdThenTurn(0.3),
        { markers: [marker('s9m', 0.8, 'flowerIn')] }),
      { id: 's10', type: 'action', label: 'Shoot', cmds: [shoot()], timeout: null },
    ],
    zones: defaultZones(),
  };
}

export const PRESETS = [
  { id: 'up', label: 'Up routine (team code)', make: upRoutine },
  { id: 'solo', label: 'Solo routine (team code)', make: soloRoutine },
  { id: 'down', label: 'Down routine (team code)', make: downRoutine },
];
