import { test } from 'node:test';
import assert from 'node:assert/strict';

import { generateJava } from '../src/codegen.js';
import { cloneDeep, CODE_PROFILES, DEFAULT_SETTINGS } from '../src/defaults.js';
import { resolveProject } from '../src/resolve.js';
import { normalizeProject, normalizeSettings } from '../src/schema.js';

const t12841 = CODE_PROFILES.find((p) => p.id === 'team12841');

function settings12841() {
  const s = cloneDeep(DEFAULT_SETTINGS);
  s.code = t12841.code();
  s.commands.push(...cloneDeep(t12841.commands));
  Object.assign(s.robot, t12841.robot);
  return normalizeSettings(s);
}

/** Team 12841's UpRoutine, as a ValleyVis routine. */
function upRoutine(extra = []) {
  return normalizeProject({
    name: 'Up', className: 'UpRoutine', opModeName: 'Up', start: { x: '72+W/2', y: '144-L/2', h: -90 },
    steps: [
      { id: 'a1', type: 'action', label: 'spin up shooter', cmds: [{ lib: 'drumPower', params: { power: 0.5 } }] },
      { id: 'a2', type: 'action', label: 'feed pollen', cmds: [{ lib: 'feederPower', params: { power: 1.0 } }] },
      { id: 'w', type: 'wait', seconds: 3 },
      { id: 'p', type: 'path', name: 'getPath', endName: 'parkPose', segments: [{ type: 'curve', controls: [{ x: 82.5, y: 25 }], end: { x: 131, y: 19.5 } }], endH: 180, heading: { mode: 'linear' } },
      ...extra,
    ],
    zones: [],
  });
}
const gen = (p, s) => generateJava(p, s, resolveProject(p, s, 'blue'));

test('AutoDsl: the routine is built with AutoDsl.auto and b.run, like a hand-written one', () => {
  const j = gen(upRoutine(), settings12841());
  const r = j.routineClass;
  assert.match(r, /^package org\.firstinspires\.ftc\.team12841\.CompBot\.autos\.pedro\.routines;/);
  assert.match(r, /import com\.vcs\.valleylib\.core\.auto\.AutoDsl;/);
  assert.doesNotMatch(r, /PedroAutoDsl|subsystems\./);
  assert.match(r, /return AutoDsl\.auto\(b -> \{/);
  assert.match(r, /b\.run\(\(\) -> robot\.getFollower\(\)\.setPose\(startingPose\(\)\)\);/);
  assert.match(r, /b\.run\(\(\) -> robot\.setDrumSpeedPower\(0\.5\)\);/);
  assert.match(r, /b\.waitFor\(3\.0\);/);
  assert.match(r, /b\.command\(follow\(getPath\)\);/);
  assert.match(r, /private Command follow\(Path path\) \{\s+return Commands\.sequence\(\s+Commands\.runOnce\(\(\) -> robot\.getFollower\(\)\.follow\(path\)\),\s+Commands\.waitUntil\(this::pathDone\)\);/);
  assert.match(r, /return !follower\.following\(\) && !\(follower\.holding\(\) && follower\.isBusy\(\)\);/);
  assert.doesNotMatch(r, /double maxSpeed|turnTo|reached\(/, 'only the helpers it uses');
  assert.match(r, /public abstract class UpRoutine extends AutoBase/);
  assert.match(r, /import org\.firstinspires\.ftc\.team12841\.CompBot\.autos\.pedro\.AutoBase;/);
});

test('AutoDsl: turns, speed limits and markers get helpers that drive the follower', () => {
  const p = upRoutine([
    { id: 't', type: 'turn', h: 90 },
    { id: 'q', type: 'path', name: 'back', endName: 'backPose', segments: [{ type: 'line', controls: [], end: { x: 120, y: 40 } }], endH: 90, heading: { mode: 'constant', hold: 'end' }, maxSpeed: 0.5, timeout: 3, markers: [{ id: 'm', at: 0.5, cmd: { lib: 'drumPower', params: { power: 0.2 } } }] },
  ]);
  const r = gen(p, settings12841()).routineClass;
  assert.match(r, /b\.command\(turnTo\(f\.of\(131\.0, 19\.5, 90\.0\)\.heading\(\)\)\);/);
  assert.match(r, /b\.command\(follow\(back, 0\.5\)\s+\.withTimeout\(3\.0\)\s+\.deadlineWith\(/);
  assert.match(r, /path\.with\(\(\(Foresight\) follower\.algorithm\(\)\)\.config\.maxPathSpeed\.at\(maxSpeed\)\)/);
  assert.match(r, /import com\.pedropathing\.algorithm\.Foresight;/);
  assert.match(r, /private Command turnTo\(double heading\)/);
  assert.match(r, /return Math\.abs\(Math\.atan2\(Math\.sin\(error\), Math\.cos\(error\)\)\) < TURN_TOLERANCE;/);
  assert.match(r, /private boolean reached\(int segment, double inchesLeft\) \{\s+Follower follower = robot\.getFollower\(\);/);
});

test('AutoDsl: OpModes skip target() when the AutoBase has none', () => {
  const j = gen(upRoutine(), settings12841());
  assert.match(j.blueOpMode, /^package org\.firstinspires\.ftc\.team12841\.CompBot\.autos\.pedro\.pointers;/);
  assert.match(j.blueOpMode, /public int alliance\(\) \{\s+return Constants\.BLUE_ALLIANCE;/);
  assert.doesNotMatch(j.blueOpMode, /target\(\)/);
  assert.match(j.redOpMode, /return Constants\.RED_ALLIANCE;/);
  const withTarget = gen(upRoutine(), DEFAULT_SETTINGS);
  assert.match(withTarget.blueOpMode, /public int target\(\)/);
});

test('AutoDsl: the team layout keeps paths in the Geometry class and helpers in the routine', () => {
  const j = gen(upRoutine([{ id: 't', type: 'turn', h: 0 }]), settings12841());
  assert.match(j.geometryClass, /^package org\.firstinspires\.ftc\.team12841\.CompBot\.autos\.pedro\.geometry;/);
  assert.match(j.geometryClass, /public static Path getPath\(PoseFactory f\)/);
  assert.doesNotMatch(j.geometryClass, /follow\(|AutoDsl/);
  assert.match(j.teamRoutineClass, /b\.command\(follow\(UpGeometry\.getPath\(f\)\)\);/);
  assert.match(j.teamRoutineClass, /private Command follow\(Path path\)/);
  assert.match(j.teamRoutineClass, /private Command turnTo\(double heading\)/);
  assert.match(j.teamRoutineClass, /import com\.pedropathing\.paths\.Path;/);
});

test('AutoDsl: your own follow command can be used instead, with a warning if it has no speed', () => {
  const s = settings12841();
  s.code.followCmd = 'new FollowCmd(robot, {path})';
  s.code.followImports = 'org.firstinspires.ftc.team12841.CompBot.autos.pedro.FollowCmd';
  const p = upRoutine();
  p.steps[3].maxSpeed = 0.6;
  const j = gen(p, s);
  assert.match(j.routineClass, /b\.command\(new FollowCmd\(robot, getPath\)\);/);
  assert.match(j.routineClass, /import org\.firstinspires\.ftc\.team12841\.CompBot\.autos\.pedro\.FollowCmd;/);
  assert.doesNotMatch(j.routineClass, /private Command follow\(/);
  assert.ok(j.warnings.some((w) => /no \{speed\}/.test(w)));
});

test('AutoDsl: pickups and PedroAutoDsl-only Java are flagged, not silently broken', () => {
  const p = upRoutine([
    { id: 'v', type: 'vision', name: 'grab', target: 'pollen' },
    { id: 'j', type: 'java', code: 'b.waitUntilDriveIdle();', duration: 0 },
  ]);
  const j = gen(p, settings12841());
  assert.match(j.routineClass, /\/\/ TODO grab: HuskyLens pickups need the PedroAutoDsl builder/);
  assert.doesNotMatch(j.routineClass, /VisionPickupCmd/);
  assert.ok(j.warnings.some((w) => /not support yet/.test(w) || /does not support yet/.test(w)));
  assert.ok(j.warnings.some((w) => /waitUntilDriveIdle/.test(w)));
});

test('AutoDsl: the start-pose step can be turned off, and a bad builder value falls back', () => {
  const s = settings12841();
  s.code.setStartPose = false;
  assert.doesNotMatch(gen(upRoutine(), s).routineClass, /setPose/);
  assert.equal(normalizeSettings({ code: { builder: 'nope' } }).code.builder, 'pedroAutoDsl');
});

test('the team 12841 preset matches their repo', () => {
  const c = t12841.code();
  assert.equal(c.builder, 'autoDsl');
  assert.equal(c.follower, 'robot.getFollower()');
  assert.equal(c.hasTarget, false);
  assert.equal(c.baseImport, 'org.firstinspires.ftc.team12841.CompBot.autos.pedro.AutoBase');
  assert.deepEqual(t12841.commands.map((x) => x.java), ['robot.setDrumSpeedPower({power});', 'robot.setFeederMotorPower({power});', 'robot.setIntakeMotorPower({power});']);
  // PedroAutoDsl stays the default
  assert.equal(DEFAULT_SETTINGS.code.builder, 'pedroAutoDsl');
});
