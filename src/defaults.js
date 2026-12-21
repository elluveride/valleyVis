// Defaults seeded from Team2844_Season2026/team2844simple (Constants.java, PedroConstants.java,
// commands/, AutoBase.java). Everything here is editable on the Settings page.

export const SETTINGS_VERSION = 5; // 2: named points can carry a heading and Java; 3: park matches AutoPaths of Nov 17; 4: old park route off; 5: CAD outline

const TEAM = 'org.firstinspires.ftc.team2844simple';

export const DEFAULT_COMMANDS = [
  {
    id: 'shoot', name: 'Shoot', type: 'command', color: '#ef4444',
    java: 'new ShootCmd(subsystems.intake, subsystems.pollen, subsystems.transfer, {timeoutMs})',
    params: [{ key: 'timeoutMs', label: 'Timeout (ms)', default: 4000 }],
    duration: 'timeoutMs / 1000',
    requires: 'intake, pollen, transfer',
    imports: `${TEAM}.commands.shoot.ShootCmd`,
  },
  {
    id: 'intakeTransfer', name: 'Intake + transfer', type: 'command', color: '#3b82f6',
    java: 'CommandFactory.intakeAndTransfer(subsystems.intake, subsystems.transfer)',
    params: [],
    duration: 'forever',
    requires: 'intake, transfer',
    imports: `${TEAM}.commands.CommandFactory`,
  },
  {
    id: 'intake', name: 'Intake', type: 'command', color: '#60a5fa',
    java: 'new IntakeCmd(subsystems.intake, {speed})',
    params: [{ key: 'speed', label: 'Speed', default: 1.0 }],
    duration: 'forever',
    requires: 'intake',
    imports: `${TEAM}.commands.intake.IntakeCmd`,
  },
  {
    id: 'transfer', name: 'Transfer', type: 'command', color: '#93c5fd',
    java: 'new TransferCmd(subsystems.transfer, {speed})',
    params: [{ key: 'speed', label: 'Speed', default: 0.6 }],
    duration: 'forever',
    requires: 'transfer',
    imports: `${TEAM}.commands.transfer.TransferCmd`,
  },
  {
    id: 'spinUp', name: 'Spin up shooter', type: 'instant', color: '#f97316',
    java: 'subsystems.pollen.shoot();', params: [], duration: '0', requires: '', imports: '',
  },
  {
    id: 'idleShooter', name: 'Idle shooter', type: 'instant', color: '#fb923c',
    java: 'subsystems.pollen.idleShoot();', params: [], duration: '0', requires: '', imports: '',
  },
  {
    id: 'stopIntake', name: 'Stop intake', type: 'instant', color: '#64748b',
    java: 'subsystems.intake.stopIntake();', params: [], duration: '0', requires: '', imports: '',
  },
  {
    id: 'stopTransfer', name: 'Stop transfer', type: 'instant', color: '#64748b',
    java: 'subsystems.transfer.stop();', params: [], duration: '0', requires: '', imports: '',
  },
  {
    id: 'openGates', name: 'Open gates', type: 'instant', color: '#a3e635',
    java: 'subsystems.transfer.openGates();', params: [], duration: '0', requires: '', imports: '',
  },
  {
    id: 'closeGates', name: 'Close gates', type: 'instant', color: '#84cc16',
    java: 'subsystems.transfer.closeGates();', params: [], duration: '0', requires: '', imports: '',
  },
  {
    id: 'switchSide', name: 'Switch target side', type: 'instant', color: '#a855f7',
    java: 'Constants.changeSide((Constants.side == Constants.AUDIENCE_SIDE) ? Constants.BACK_SIDE : Constants.AUDIENCE_SIDE);',
    params: [], duration: '0', requires: '',
    imports: `${TEAM}.helpers.Constants`,
  },
  {
    id: 'holdPosition', name: 'Hold position', type: 'command', color: '#14b8a6',
    java: 'new HoldPosition(subsystems.drive)',
    params: [], duration: 'forever', requires: 'drive',
    imports: `${TEAM}.commands.drive.HoldPosition`,
  },
];

/**
 * Blue-frame points drawn on the field. A point with a heading is a pose that paths can end on;
 * if it also has Java, the export writes that expression instead of raw coordinates.
 */
export const DEFAULT_POINTS = [
  { name: 'Blue audience cell', x: 84, y: 66, h: null, java: '' }, // Constants.BLUE_AUDIENCE_X/Y
  { name: 'Blue back cell', x: 84, y: 78, h: null, java: '' },
  { name: 'xFlower', x: 96, y: 'L/2', h: -90, java: 'AutoPaths.xFlower(f)' },
  { name: 'yFlower', x: '144-L/2', y: 96, h: 0, java: 'AutoPaths.yFlower(f)' },
  { name: 'park', x: '144-L/2', y: 24, h: 180, java: 'AutoPaths.park(f)' },
];

export const DEFAULT_SETTINGS = {
  version: SETTINGS_VERSION,
  robot: {
    length: 15.875, // front-to-back, along the heading (Constants.ROBOT_LENGTH)
    width: 15.875, // side-to-side (Constants.ROBOT_WIDTH)
    lengthJava: 'Constants.ROBOT_LENGTH',
    widthJava: 'Constants.ROBOT_WIDTH',
    shape: 'cad', // 'cad': the outline from the robot's STEP file (src/robotcad.js); 'box': L x W
    bar: 'out', // the front bar (Flower-Arm) during auto: 'out' or 'in'
  },
  motion: {
    // PedroConstants: maxAchievableForwardVelocity / maxAchievableStrafeVelocity (in/s).
    // Pedro's mecanum model blends them by drive direction: 1 / (|cos|/forward + |sin|/strafe).
    maxVelForward: 74.45,
    maxVelStrafe: 58.21,
    accel: 60, // in/s^2
    decel: 45, // in/s^2
    lateralAccel: 70, // in/s^2, caps speed through curves (v <= sqrt(a/curvature))
    turnRate: 220, // deg/s for in-place turns and heading changes
    settle: 0.25, // s spent settling at the end of a follow / turn
  },
  match: {
    routineTimeout: 20, // AutoBase: routine().withTimeout(20.0)
    parkTimeout: 9.75, // AutoBase: GoToCmd(routeToPark).withTimeout(9.75)
    autoLength: 30,
    enforceTimeout: true, // cut the routine at routineTimeout during playback, like AutoBase
    showPark: false, // the old routeToPark preview; team2844's AutoBase now parks with autoRoute()
    wallTolerance: 0.5, // in the robot may poke past a wall before it's flagged
  },
  park: {
    // AutoPaths.routeToPark as the team code has it (commit 3ce19d4, Nov 17 2026). false = exactly
    // the team code; any edit switches to the exported replacement in src/park.js.
    edited: false,
    middleMaxX: 96, // blue frame: a robot that ends with x below this uses the middle corridor
    middleX: '72+W/2', // middle corridor: the x the first leg drives to (straight along y)
    middleEndX: 84, // middle corridor: its x at the approach line
    outerX: 120, // outer corridor x
    approachY: 24, // the corridor is driven down to this y, then the robot goes in to the park pose
    corridorH: 0, // heading reached by the end of the first leg
    approachH: 0, // heading reached at the end of the corridor
    firstLegSpeed: 0.75, // fraction of top speed for the drive to the corridor (null = full speed)
    pose: { x: '144-L/2', y: 24, h: 180 }, // AutoPaths.park(f)
  },
  camera: {
    // HuskyLens (original, SEN0305): the one the BIOBUZZ manual names (R702) and the FTC SDK drives.
    // Robot frame: x forward, y left, from the robot's centre. Export → Vision setup writes these
    // as Constants.HUSKY_* lines.
    deviceName: 'huskylens',
    x: 7, // in forward of the robot centre
    y: 0, // in left of the robot centre
    height: 9, // in from the tiles to the lens
    yaw: 0, // deg the camera is turned left of straight ahead
    pitch: 25, // deg the camera is tilted down
    hfov: 60, // deg horizontal field of view: not published for this camera, measure it
    vfov: 45, // deg vertical field of view: same
    calibrated: false, // set once the numbers have been checked with the HuskyLensCheck OpMode
    idPollen: 1, // color IDs as learned on the HuskyLens
    idNectarRed: 2,
    idNectarBlue: 3,
    minArea: 100, // px² (about 10 x 10): smaller blobs are ignored, which also limits how far it can see
    lookTime: 0.3, // s to look at each heading before turning to the next one
    commitDistance: 12, // in: closer than this, stop re-aiming (the ball drops out of view)
    reaimDistance: 3, // in: re-plan the approach if the ball's position moves more than this
    ballInJava: '', // optional Java that is true once a ball is in (for a future sensor)
  },
  field: {
    image: 'assets/field-biobuzz.webp',
    customImage: null, // data URL from the Settings page
    customImagePlusX: 'up', // where +x points in the custom image
    plusX: 'up', // where +x points on screen (the bundled image is drawn for 'up')
    opacity: 1,
    grid: false,
    snap: 0.5,
  },
  alliance: {
    redTransform: 'point', // AutoPaths.RED = PoseFactory.degrees().mirrorX(72).mirrorY(72)
  },
  constants: [
    // extra named numbers usable in any coordinate field, e.g. { name: 'MID_X', value: 82, java: 'MID_X' }
  ],
  points: DEFAULT_POINTS,
  code: {
    routinePackage: `${TEAM}.autos.routines`,
    geometryPackage: `${TEAM}.autos.geometries`,
    bluePackage: `${TEAM}.autos.blue`,
    redPackage: `${TEAM}.autos.red`,
    baseClass: 'AutoBase',
    baseImport: `${TEAM}.autos.AutoBase`,
    constantsImport: `${TEAM}.helpers.Constants`,
    drive: 'subsystems.drive',
    poseFactory: 'field()',
    turnTemplate: 'new TurnToCmd({drive}, {heading})',
    turnImports: `${TEAM}.commands.drive.TurnToCmd`,
    visionPackage: `${TEAM}.vision`, // where the generated HuskyLens files go
    husky: 'subsystems.husky', // the HuskyLens subsystem, once added to Subsystems.java
    goToImport: `${TEAM}.commands.drive.GoToCmd`, // follows a path built when it starts (after a pickup)
    extraImports: `${TEAM}.autos.AutoPaths`, // one per line; only added when the class is actually used
    blueAlliance: 'Constants.BLUE_ALLIANCE',
    redAlliance: 'Constants.RED_ALLIANCE',
    // 'pedroAutoDsl': PedroAutoDsl.auto(drive, ...) with a PedroSubsystem.
    // 'autoDsl': ValleyLib's plain AutoDsl.auto(...), driving Pedro's Follower directly.
    builder: 'pedroAutoDsl',
    follower: 'subsystems.drive.getFollower()', // AutoDsl: how to reach Pedro's Follower
    followCmd: '', // AutoDsl: blank = the generated follow() helper, or e.g. new FollowCmd(robot, {path})
    followImports: '',
    setStartPose: true, // AutoDsl: first step sets the follower's pose to startingPose()
    hasTarget: true, // the OpModes override target()
  },
  commands: DEFAULT_COMMANDS,
};

const T12841 = 'org.firstinspires.ftc.team12841.CompBot';

/**
 * "Fill in for" presets on Settings → Java export. Each one sets the code settings (and, where
 * the team's code says so, the robot size and a few commands, added only if missing).
 */
export const CODE_PROFILES = [
  { id: 'team2844', name: 'Team 2844 (team2844simple, PedroAutoDsl)', code: () => cloneDeep(DEFAULT_SETTINGS.code) },
  {
    id: 'team12841',
    name: 'Team 12841 CompBot (plain AutoDsl)',
    note: 'Their Constants say 18 x 18 in (marked TODO).',
    code: () => ({
      ...cloneDeep(DEFAULT_SETTINGS.code),
      routinePackage: `${T12841}.autos.pedro.routines`,
      geometryPackage: `${T12841}.autos.pedro.geometry`,
      bluePackage: `${T12841}.autos.pedro.pointers`,
      redPackage: `${T12841}.autos.pedro.pointers`,
      baseClass: 'AutoBase',
      baseImport: `${T12841}.autos.pedro.AutoBase`,
      constantsImport: `${T12841}.Constants`,
      drive: 'robot',
      poseFactory: 'field()',
      turnImports: '',
      visionPackage: `${T12841}.vision`,
      husky: 'husky',
      goToImport: '',
      extraImports: `${T12841}.autos.pedro.AutoPaths`,
      builder: 'autoDsl',
      follower: 'robot.getFollower()',
      followCmd: '',
      followImports: '',
      setStartPose: true,
      hasTarget: false,
    }),
    robot: { length: 18, width: 18 },
    commands: [
      { id: 'drumPower', name: 'Drum power', type: 'instant', color: '#f97316', java: 'robot.setDrumSpeedPower({power});', params: [{ key: 'power', label: 'Power', default: 0.5 }], duration: '0', requires: '', imports: '' },
      { id: 'feederPower', name: 'Feeder power', type: 'instant', color: '#facc15', java: 'robot.setFeederMotorPower({power});', params: [{ key: 'power', label: 'Power', default: 1.0 }], duration: '0', requires: '', imports: '' },
      { id: 'intakePower', name: 'Intake power', type: 'instant', color: '#60a5fa', java: 'robot.setIntakeMotorPower({power});', params: [{ key: 'power', label: 'Power', default: 1.0 }], duration: '0', requires: '', imports: '' },
    ],
  },
];

/** Floor-level field obstacles in the Pedro frame (blue design frame). */
export function defaultZones() {
  // HIVE frame: 49.46 in wide x 38.95 in deep at the base, centred on the field.
  // Its two triangular end frames stand on the tiles at x ~ 47.3 and x ~ 96.7.
  return [
    { id: 'hive-leg-audience', name: 'Hive frame leg (x≈48)', shape: 'rect', x: 47.3, y: 52.5, w: 1.5, h: 39, clearance: 2, enabled: true, mirror: false },
    { id: 'hive-leg-back', name: 'Hive frame leg (x≈96)', shape: 'rect', x: 95.2, y: 52.5, w: 1.5, h: 39, clearance: 2, enabled: true, mirror: false },
  ];
}

export function emptyProject() {
  return {
    version: 1,
    name: 'New Auto',
    className: 'NewAutoRoutine',
    opModeName: 'New Auto',
    blueTarget: 'Constants.BACK_SIDE',
    redTarget: 'Constants.AUDIENCE_SIDE',
    start: { name: 'start', x: '72+L/2', y: '144-W/2', h: -90 },
    steps: [],
    zones: defaultZones(),
    sim: { balls: [], run: { what: 'fsm', side: 'back', start: null, seconds: 30, preload: 0, noisePx: 0.7, latency: 0.08, flywheelLag: 0.6, capacity: 3, cameras: 'cad' } },
  };
}

export function cloneDeep(v) {
  return JSON.parse(JSON.stringify(v));
}
