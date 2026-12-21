// Assembles the Java sources for the team simulator and generates the small amount of glue that
// depends on the team's code (which OpModes exist, the webcam numbers, the named poses).
//
//   node teamsim/generate.mjs <teamRepoDir> <depsDir> <outSrcDir>
//
// Nothing here edits the team's logic. The one change made to every copied library and team file is
// System.nanoTime()/currentTimeMillis()/Thread.sleep() -> SimClock, so the simulation runs faster than real time.
import fs from 'node:fs';
import path from 'node:path';

const [teamRepo, deps, out] = process.argv.slice(2);
const HERE = path.dirname(new URL(import.meta.url).pathname);
const MODULE = process.env.TEAM_MODULE || 'Team2844_Season2026';
const TEAM_PKG = process.env.TEAM_PKG || 'org/firstinspires/ftc/team2844';
const GLOBAL_PKG = process.env.GLOBAL_PKG || 'org/firstinspires/ftc/team2844global';
const JAVA_ROOT = path.join(teamRepo, MODULE, 'src/main/java');
// TeleOps and the Pedro tuning OpModes are driver/tuner tools; the simulator does not run them
const SKIP = [/\/teleops\//, /\/pedro\/procedures\//, /\/pedro\/Tuning[^/]*\.java$/];
const REVHUB_FILES = ['drivetrains/Mecanum.java', 'drivetrains/MecanumConfig.java', 'drivetrains/CachedMotor.java', 'localizers/PinpointLocalizer.java', 'localizers/PinpointConfig.java', 'Loggers.java'];
const VALLEYLIB_FTC_SKIP = [/\/samples\//];

const warnings = [];

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}

/** Virtual time for everything that reads the wall clock. */
function simClock(src) {
  return src
    .replace(/\bSystem\.nanoTime\(\)/g, 'com.valleyvis.sim.SimClock.nanoTime()')
    .replace(/\bSystem\.currentTimeMillis\(\)/g, 'com.valleyvis.sim.SimClock.currentTimeMillis()')
    // a real wait (the Pinpoint's IMU calibration) becomes simulated time passing
    .replace(/\bThread\.sleep\(/g, 'com.valleyvis.sim.SimClock.sleep(');
}

function copyTree(from, to, { filter = () => true, transform = (s) => s } = {}) {
  let n = 0;
  for (const f of walk(from)) {
    if (!f.endsWith('.java') || !filter(f)) continue;
    const rel = path.relative(from, f);
    const dest = path.join(to, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, transform(fs.readFileSync(f, 'utf8'), f));
    n++;
  }
  return n;
}

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const counts = {};
counts.pedro = copyTree(path.join(deps, 'pedro-core'), out, { transform: simClock });
counts.revhub = 0;
for (const f of REVHUB_FILES) {
  const src = path.join(deps, 'pedro-revhub/com/pedropathing/revhub', f);
  const dest = path.join(out, 'com/pedropathing/revhub', f);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, simClock(fs.readFileSync(src, 'utf8')));
  counts.revhub++;
}
counts.valleyLib = copyTree(path.join(deps, 'valleyLib/valleyLib-core/src/main/java'), out, { transform: simClock })
  + copyTree(path.join(deps, 'valleyLib/valleyLib-ftc/src/main/java'), out, { filter: (f) => !VALLEYLIB_FTC_SKIP.some((r) => r.test(f)), transform: simClock });
/**
 * DriveSubsystem.autoRoute() returns null when it finds no way, and the commands that use it then
 * quietly do nothing. The simulator wraps it to log those, and leaves the team's method as it is.
 */
function watchAutoRoute(src, file) {
  if (!/[\\/]subsystems[\\/]DriveSubsystem\.java$/.test(file)) return src;
  const re = /^([ \t]*)public\s+Path\s+autoRoute\s*\(\s*Pose\s+(\w+)\s*,\s*Pose\s+(\w+)\s*\)/m;
  if (!re.test(src)) return src;
  return src.replace(re, (m, pad, a, b) => `${pad}public Path autoRoute(Pose ${a}, Pose ${b}) {\n${pad}    Path p = autoRouteTeam(${a}, ${b});\n${pad}    com.valleyvis.sim.SimWorld.routed(${a}, ${b}, p);\n${pad}    return p;\n${pad}}\n\n${pad}public Path autoRouteTeam(Pose ${a}, Pose ${b})`);
}

counts.team = copyTree(path.join(JAVA_ROOT, TEAM_PKG), path.join(out, TEAM_PKG), { filter: (f) => !SKIP.some((r) => r.test(f)), transform: (src, f) => watchAutoRoute(simClock(src), f) })
  + copyTree(path.join(JAVA_ROOT, GLOBAL_PKG), path.join(out, GLOBAL_PKG), { transform: simClock });
counts.shims = copyTree(path.join(HERE, 'shims'), out);
counts.harness = copyTree(path.join(HERE, 'harness'), out);

/* ---------- what the team's code has ---------- */

const teamFiles = walk(path.join(out, TEAM_PKG)).filter((f) => f.endsWith('.java'));
const pkgOf = (src) => (src.match(/^\s*package\s+([\w.]+)\s*;/m) || [])[1];
const read = (f) => fs.readFileSync(f, 'utf8');

// @Autonomous OpModes (concrete classes only)
const opModes = [];
for (const f of teamFiles) {
  const src = read(f);
  const ann = src.match(/@Autonomous\s*\(([^)]*)\)/);
  const cls = src.match(/public\s+class\s+(\w+)\s+extends\s+(\w+)/);
  if (!ann || !cls || /\babstract\s+class\b/.test(src)) continue;
  const name = (ann[1].match(/name\s*=\s*"([^"]*)"/) || [])[1] || cls[1];
  const group = (ann[1].match(/group\s*=\s*"([^"]*)"/) || [])[1] || '';
  opModes.push({ fqcn: `${pkgOf(src)}.${cls[1]}`, simple: cls[1], name, group, routine: cls[2] });
}
opModes.sort((a, b) => a.name.localeCompare(b.name));

// the webcam: DetectionSubsystem's CameraBuilder chain (copy of a common builder plus overrides)
function cameraParams() {
  const f = teamFiles.find((x) => x.endsWith('/subsystems/DetectionSubsystem.java'));
  const builderFile = walk(path.join(out, GLOBAL_PKG)).find((x) => x.endsWith('/vision/CameraBuilder.java'));
  const p = { width: 320, height: 240, tilt: 15, heightOnRobot: 18, direction: 0, vFov: 40, hFov: 50, forward: 0, right: 0, name: '' };
  if (builderFile) {
    const b = read(builderFile);
    const num = (re, k) => { const m = b.match(re); if (m) p[k] = Number(m[1]); };
    num(/int CAMERA_WIDTH\s*=\s*([\d.]+)/, 'width'); num(/int CAMERA_HEIGHT\s*=\s*([\d.]+)/, 'height');
    num(/double CAMERA_TILT\s*=\s*([-\d.]+)/, 'tilt'); num(/double HEIGHT_ON_ROBOT\s*=\s*([-\d.]+)/, 'heightOnRobot');
    num(/double DIRECTION\s*=\s*([-\d.]+)/, 'direction'); num(/double vFOV\s*=\s*([-\d.]+)/, 'vFov'); num(/double hFOV\s*=\s*([-\d.]+)/, 'hFov');
    num(/double FORWARD_OFFSET\s*=\s*([-\d.]+)/, 'forward'); num(/double RIGHT_OFFSET\s*=\s*([-\d.]+)/, 'right');
  }
  // the smallest blob the processors keep (ProcessorFactory.MIN_AREA), which limits how far a ball is seen
  const pf = walk(path.join(out, GLOBAL_PKG)).find((x) => x.endsWith('/vision/ProcessorFactory.java'));
  const minArea = pf ? read(pf).match(/MIN_AREA\s*=\s*([\d.]+)/) : null;
  if (minArea) p.minArea = Number(minArea[1]);
  if (!f) { warnings.push('No DetectionSubsystem.java: the simulated webcam uses the CameraBuilder defaults.'); return [p]; }
  const src = read(f).replace(/\/\/.*$/gm, '');
  // each builder: `x = new CameraBuilder(..)...;` or `x = other.copy()...;`, then the calls on it
  const builders = new Map();
  const apply = (q, call, args) => {
    const n = (i) => Number(args[i]);
    if (call === 'resolution') { q.width = n(0); q.height = n(1); }
    else if (call === 'tilt') q.tilt = n(0);
    else if (call === 'fov') { q.vFov = n(0); q.hFov = n(1); }
    else if (call === 'heightOnRobot') q.heightOnRobot = n(0);
    else if (call === 'offset') { q.forward = n(0); q.right = n(1); }
    else if (call === 'direction') q.direction = n(0);
    else if (call === 'name') q.name = args[0].replace(/"/g, '');
  };
  for (const stmt of src.split(';')) {
    const m = stmt.match(/(\w+)\s*=\s*(?:new\s+CameraBuilder\s*\(([^)]*)\)|(\w+)\s*\.\s*copy\s*\(\s*\))([\s\S]*)$/);
    if (!m) continue;
    const q = m[3] && builders.has(m[3]) ? { ...builders.get(m[3]) } : { ...p };
    if (m[2] !== undefined && /"[^"]+"/.test(m[2])) q.name = m[2].match(/"([^"]*)"/)[1];
    for (const c of m[4].matchAll(/\.(resolution|tilt|fov|heightOnRobot|offset|direction|name)\(([^()]*)\)/g)) apply(q, c[1], c[2].split(',').map((x) => x.trim()));
    builders.set(m[1], q);
  }
  // the cameras are the builders that get built
  const built = [...src.matchAll(/(\w+)\s*\.\s*build\s*\(/g)].map((m) => builders.get(m[1])).filter(Boolean);
  const cams = built.length ? built : builders.size ? [[...builders.values()].pop()] : [p];
  for (const q of cams) for (const [k, v] of Object.entries(q)) if (k !== 'name' && !Number.isFinite(v)) { warnings.push(`Could not read webcam ${q.name || ''}'s ${k} from DetectionSubsystem.java (it is not a plain number); using 0.`); q[k] = 0; }
  return cams;
}
const cameras = cameraParams();
const camera = cameras[0];

// named poses: public static Pose x(PoseFactory f) in AutoPaths
const autoPathsFile = teamFiles.find((x) => x.endsWith('/autos/AutoPaths.java'));
const autoPathsPkg = autoPathsFile ? pkgOf(read(autoPathsFile)) : null;
const namedPoses = autoPathsFile ? [...read(autoPathsFile).matchAll(/public\s+static\s+Pose\s+(\w+)\s*\(\s*PoseFactory\s+\w+\s*\)/g)].map((m) => m[1]) : [];

// the detection state machine: a class with getStateMachine() and a (Subsystems, PoseFactory, int) constructor
const fsmFile = teamFiles.find((x) => /getStateMachine\s*\(\s*\)/.test(read(x)) && /\(\s*Subsystems\s+\w+\s*,\s*PoseFactory\s+\w+\s*,\s*int\s+\w+\s*\)/.test(read(x)));
const fsm = fsmFile ? { fqcn: `${pkgOf(read(fsmFile))}.${path.basename(fsmFile, '.java')}`, simple: path.basename(fsmFile, '.java') } : null;
if (!fsm) warnings.push('No detection state machine found (a class with getStateMachine() and a (Subsystems, PoseFactory, int) constructor).');
const fsmStates = fsmFile ? ((read(fsmFile).match(/enum\s+\w+\s*\{([^}]*)\}/) || [])[1] || '').split(',').map((s) => s.trim()).filter(Boolean) : [];

const has = (rel, re) => { const f = path.join(out, rel); return fs.existsSync(f) && re.test(read(f)); };
const constantsRel = `${TEAM_PKG}/helpers/Constants.java`;
const globalRel = `${GLOBAL_PKG}/GlobalConstants.java`;
const teamPkgDots = TEAM_PKG.replace(/\//g, '.');
const globalPkgDots = GLOBAL_PKG.replace(/\//g, '.');

// AutoBase: the detection state machine runs as the routine of a small OpMode built on it
const autoBaseRel = `${TEAM_PKG}/autos/AutoBase.java`;
const autoBaseSrc = fs.existsSync(path.join(out, autoBaseRel)) ? read(path.join(out, autoBaseRel)) : '';
const abstracts = [...autoBaseSrc.matchAll(/(public|protected)\s+abstract\s+([\w<>.]+)\s+(\w+)\s*\(\s*\)/g)].map((m) => ({ vis: m[1], type: m[2], name: m[3] }));
const knownAbstracts = { startingPose: 'Pose', alliance: 'int', target: 'int', routine: 'Command' };
const autoBaseOk = autoBaseSrc && /protected\s+Subsystems\s+subsystems\s*;/.test(autoBaseSrc) && abstracts.every((a) => a.name in knownAbstracts);
if (autoBaseSrc && !autoBaseOk) warnings.push(`AutoBase has members the simulator does not know (${abstracts.map((a) => a.name).join(', ')}); the detection state machine cannot be run inside it.`);
const fsmRunnable = !!(fsm && autoBaseOk);
const hasDetection = has(`${TEAM_PKG}/subsystems/DetectionSubsystem.java`, /getFilteredBalls\s*\(/) && has(`${TEAM_PKG}/helpers/Subsystems.java`, /DetectionSubsystem\s+detection\s*;/);
const hasPedroConstants = has(`${TEAM_PKG}/pedro/PedroConstants.java`, /drivetrainConfig\s*\(\s*\)/) && has(`${TEAM_PKG}/pedro/PedroConstants.java`, /foresightConfig\s*=/);
const matchInfoSrc = (() => { try { return fs.readFileSync(path.join(JAVA_ROOT, GLOBAL_PKG, 'MatchInfo.java'), 'utf8'); } catch { return ''; } })();
const matchInfoBallCount = /static\s+int\s+ballCount\s*=\s*(\d+)\s*;/.exec(matchInfoSrc)?.[1] ?? '0';
const hasMatchReset = /public\s+static\s+void\s+reset\s*\(\s*\)/.test(matchInfoSrc);
const hasAutoRoute = has(`${TEAM_PKG}/subsystems/DriveSubsystem.java`, /public\s+Path\s+autoRoute\s*\(\s*Pose\s+\w+\s*,\s*Pose\s+\w+\s*\)/);
const hasGates = has(constantsRel, /OPEN_GATE\s*=/) && has(constantsRel, /CLOSED_GATE\s*=/);
if (!hasAutoRoute) warnings.push('DriveSubsystem has no autoRoute(Pose, Pose): auto routing is off.');
if (!hasDetection) warnings.push('No DetectionSubsystem with getFilteredBalls(): the camera tracks are not shown.');

if (autoBaseOk) {
  const methods = abstracts.map((a) => {
    const body = { startingPose: 'return new Pose(sx, sy, sh);', alliance: 'return simAlliance;', target: 'return simSide;', routine: `machine = com.valleyvis.sim.gen.Generated.stateMachine(subsystems, field(), alliance());\n        return machine;` }[a.name];
    return `    @Override\n    ${a.vis} ${a.type} ${a.name}() {\n        ${body}\n    }`;
  }).join('\n\n');
  const fsmOp = `package com.valleyvis.sim.gen;

import com.pedropathing.math.Pose;
import com.vcs.valleylib.core.command.Command;
import com.vcs.valleylib.core.fsm.StateMachine;

/** Generated: the team's AutoBase with the detection state machine as its routine. */
public class FsmOpMode extends ${teamPkgDots}.autos.AutoBase {
    public static double sx, sy, sh;
    public static int simAlliance, simSide;
    public static StateMachine<?> machine;

${methods}
}
`;
  fs.mkdirSync(path.join(out, 'com/valleyvis/sim/gen'), { recursive: true });
  fs.writeFileSync(path.join(out, 'com/valleyvis/sim/gen/FsmOpMode.java'), fsmOp);
  fs.writeFileSync(path.join(out, TEAM_PKG, 'autos/SimAccess.java'), `package ${teamPkgDots}.autos;

/** Generated: lets the simulator read the subsystems an AutoBase made. */
public final class SimAccess {
    private SimAccess() {}
    public static ${teamPkgDots}.helpers.Subsystems subsystems(Object op) {
        return op instanceof AutoBase ? ((AutoBase) op).subsystems : null;
    }
}
`);
}

const j = (s) => JSON.stringify(s);
const gen = `package com.valleyvis.sim.gen;

import com.pedropathing.api.PoseFactory;
import com.pedropathing.follower.Follower;
import com.pedropathing.math.Pose;
import com.pedropathing.paths.Path;
import com.qualcomm.robotcore.eventloop.opmode.OpMode;
import com.qualcomm.robotcore.hardware.HardwareMap;
import com.valleyvis.sim.Json;
import com.valleyvis.sim.SimReflect;
import com.valleyvis.sim.SimRobot;
import com.vcs.valleylib.core.fsm.StateMachine;

/** Generated by teamsim/generate.mjs from the team's code. Do not edit. */
public final class Generated {
    private Generated() {}

    public static final String CAMERA_JSON = ${j(JSON.stringify(camera))};
    public static final String CAMERAS_JSON = ${j(JSON.stringify(cameras))};
    public static final String OPMODES_JSON = ${j(JSON.stringify(opModes.map(({ fqcn, name, group }) => ({ fqcn, name, group }))))};
    public static final String FSM_NAME = ${j(fsm ? fsm.simple : '')};
    public static final String FSM_STATES_JSON = ${j(JSON.stringify(fsmStates))};
    public static final int BLUE_ALLIANCE = ${globalPkgDots}.GlobalConstants.BLUE_ALLIANCE;
    public static final int RED_ALLIANCE = ${globalPkgDots}.GlobalConstants.RED_ALLIANCE;

    public interface Transition { void on(String from, String to); }

    /** balls the team's code thinks are in the robot when the match starts (MatchInfo.ballCount) */
    public static int preload() {
        return ${matchInfoBallCount};
    }

    public static void setup() {
        ${hasMatchReset ? `${globalPkgDots}.MatchInfo.reset();` : ''}
        ${has(`${GLOBAL_PKG}/collision/CollisionBox.java`, /getCorners\s*\(/) ? `SimReflect.cornersOf = (b) -> ((${globalPkgDots}.collision.CollisionBox) b).getCorners();` : ''}
        ${fsmRunnable ? 'FsmOpMode.machine = null;' : ''}
        watched = false;
    }

    public static OpMode opMode(String fqcn) {
        switch (fqcn) {
${opModes.map((o) => `            case ${j(o.fqcn)}: return new ${o.fqcn}();`).join('\n')}
            default: return null;
        }
    }

    public static boolean fsmAvailable() { return ${fsmRunnable}; }

    public static StateMachine<?> stateMachine(${teamPkgDots}.helpers.Subsystems subsystems, PoseFactory field, int alliance) {
        ${fsm ? `return new ${fsm.fqcn}(subsystems, field, alliance).getStateMachine();` : 'return null;'}
    }

    public static OpMode fsmOpMode(double x, double y, double h, int alliance, int side) {
        ${fsmRunnable ? `FsmOpMode.sx = x; FsmOpMode.sy = y; FsmOpMode.sh = h; FsmOpMode.simAlliance = alliance; FsmOpMode.simSide = side;
        return new FsmOpMode();` : 'return null;'}
    }

    public static String fsmState() {
        ${fsmRunnable ? 'return FsmOpMode.machine == null || FsmOpMode.machine.getState() == null ? "" : FsmOpMode.machine.getState().toString();' : 'return "";'}
    }

    private static boolean watched;

    @SuppressWarnings({"unchecked", "rawtypes"})
    public static void watchStateMachine(Transition t) {
        ${fsmRunnable ? `if (watched || FsmOpMode.machine == null) return;
        watched = true;
        ((StateMachine) FsmOpMode.machine).onTransition((from, to) -> t.on(String.valueOf(from), String.valueOf(to)));` : ''}
    }

    public static Follower follower(OpMode op) {
        ${autoBaseOk ? `${teamPkgDots}.helpers.Subsystems s = ${teamPkgDots}.autos.SimAccess.subsystems(op);
        return s == null || s.drive == null ? null : s.drive.getFollower();` : 'return null;'}
    }

    /** the camera's filtered balls: [x, y, trackId, colorId] each */
    public static void detections(OpMode op, StringBuilder sb) {
        ${autoBaseOk && hasDetection ? `${teamPkgDots}.helpers.Subsystems s = ${teamPkgDots}.autos.SimAccess.subsystems(op);
        sb.append('[');
        if (s != null && s.detection != null) {
            boolean first = true;
            for (${globalPkgDots}.vision.Ball b : s.detection.getFilteredBalls()) {
                if (!first) sb.append(',');
                first = false;
                sb.append('[').append(Json.n(b.getPose().x())).append(',').append(Json.n(b.getPose().y())).append(',').append(b.getTrackID()).append(',').append(b.getColorID()).append(']');
            }
        }
        sb.append(']');` : 'sb.append("[]");'}
    }

    public static void configureRobot(SimRobot r) {
        ${hasPedroConstants ? `com.pedropathing.revhub.drivetrains.MecanumConfig d = ${teamPkgDots}.pedro.PedroConstants.drivetrainConfig();
        r.fl = d.frontLeftName.get(); r.fr = d.frontRightName.get(); r.bl = d.backLeftName.get(); r.br = d.backRightName.get();
        r.maxForward = ${teamPkgDots}.pedro.PedroConstants.foresightConfig.maxAchievableForwardVelocity.get();
        r.maxStrafe = ${teamPkgDots}.pedro.PedroConstants.foresightConfig.maxAchievableStrafeVelocity.get();
        r.maxTurn = r.maxForward / ((robotLength() + robotWidth()) / 4.0) * 0.8;` : 'r.fl = "leftFront"; r.fr = "rightFront"; r.bl = "leftBack"; r.br = "rightBack";'}
    }

    public static double gateOpenAbove() {
        return ${hasGates ? `(${teamPkgDots}.helpers.Constants.OPEN_GATE + ${teamPkgDots}.helpers.Constants.CLOSED_GATE) / 2.0` : '0.65'};
    }

    private static Object router;

    public static Path autoRoute(Pose a, Pose b) {
        ${hasAutoRoute ? `if (router == null) router = new ${teamPkgDots}.subsystems.DriveSubsystem(new HardwareMap(), a);
        return ((${teamPkgDots}.subsystems.DriveSubsystem) router).autoRoute(a, b);` : 'return null;'}
    }

    public static String namedPosesJson() {
        ${autoPathsPkg ? `PoseFactory f = PoseFactory.degrees();` : ''}
        StringBuilder sb = new StringBuilder("{");
${namedPoses.map((n, i) => `        sb.append(${j(`${i ? ',' : ''}"${n}":`)}).append(Json.pose(${autoPathsPkg}.AutoPaths.${n}(f)));`).join('\n')}
        return sb.append("}").toString();
    }

    public static double robotLength() { return ${has(constantsRel, /ROBOT_LENGTH\s*=/) ? `${teamPkgDots}.helpers.Constants.ROBOT_LENGTH` : '18.0'}; }
    public static double robotWidth() { return ${has(constantsRel, /ROBOT_WIDTH\s*=/) ? `${teamPkgDots}.helpers.Constants.ROBOT_WIDTH` : '18.0'}; }

    /** obstacles autoRoute avoids, the corners it aims for, and the walls */
    public static String collisionsJson() {
        StringBuilder sb = new StringBuilder("{\\"collisions\\":");
        ${has(globalRel, /COLLISIONS\s*=/) ? `Json.boxes(sb, ${globalPkgDots}.GlobalConstants.COLLISIONS);` : 'sb.append("[]");'}
        sb.append(",\\"safe\\":");
        ${has(constantsRel, /SAFE_COLLISIONS\s*=/) ? `Json.boxes(sb, ${teamPkgDots}.helpers.Constants.SAFE_COLLISIONS);` : 'sb.append("[]");'}
        sb.append(",\\"walls\\":");
        ${has(globalRel, /WALL_COLLISIONS\s*=/) ? `Json.boxes(sb, ${globalPkgDots}.GlobalConstants.WALL_COLLISIONS);` : 'sb.append("[]");'}
        return sb.append("}").toString();
    }
}
`;
fs.mkdirSync(path.join(out, 'com/valleyvis/sim/gen'), { recursive: true });
fs.writeFileSync(path.join(out, 'com/valleyvis/sim/gen/Generated.java'), gen);

const info = { counts, opModes, camera, cameras, namedPoses, fsm, fsmStates, fsmRunnable, hasAutoRoute, hasDetection, warnings };
fs.writeFileSync(path.join(out, '..', 'generate-info.json'), JSON.stringify(info, null, 2));
console.log(`assembled ${Object.entries(counts).map(([k, v]) => `${v} ${k}`).join(', ')} files; ${opModes.length} OpModes, FSM: ${fsm ? fsm.simple : 'none'}`);
for (const w of warnings) console.log(`warning: ${w}`);
