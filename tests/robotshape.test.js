import { test } from 'node:test';
import assert from 'node:assert/strict';

import { wallOverrun } from '../src/collision.js';
import { cloneDeep, DEFAULT_SETTINGS } from '../src/defaults.js';
import { cadMounts, footprintLocal, frontReach, robotFootprint, ROBOT_CAD } from '../src/robotshape.js';
import { normalizeSettings } from '../src/schema.js';

const withBar = (bar, shape = 'cad') => { const s = cloneDeep(DEFAULT_SETTINGS); s.robot.shape = shape; s.robot.bar = bar; return s; };

test('robot CAD: the outline is a closed shape around the wheel centre, and the bar only adds to the front', () => {
  for (const bar of ['out', 'in']) {
    const pts = ROBOT_CAD.outline[bar];
    assert.ok(pts.length >= 8);
    const area = pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
    assert.ok(area > 150, `${bar}: ${area} in²`); // a 13 x 17 in robot
  }
  const out = ROBOT_CAD.extent.out;
  const inn = ROBOT_CAD.extent.in;
  assert.ok(out.front > inn.front + 2, 'the bar reaches past the body');
  assert.equal(out.back, inn.back);
  assert.ok(out.left > 5 && out.left < 8 && out.right < -5 && out.right > -8);
});

test('robot CAD: the three C920s face front, left and right, tilted down', () => {
  const byName = Object.fromEntries(ROBOT_CAD.cameras.map((c) => [c.name, c]));
  assert.deepEqual(Object.keys(byName).sort(), ['front', 'left', 'right']);
  assert.equal(byName.front.direction, 0);
  assert.equal(byName.left.direction, 90);
  assert.equal(byName.right.direction, -90);
  assert.ok(byName.left.right < 0 && byName.right.right > 0, 'left camera is on the left');
  for (const c of ROBOT_CAD.cameras) assert.ok(c.tilt > 5 && c.tilt < 40 && c.height > 4 && c.height < 14, JSON.stringify(c));
});

test('robot CAD: cadMounts matches the team code cameras by the way they face', () => {
  const code = [{ name: 'frontCamera', direction: 0 }, { name: 'rightCamera', direction: -90 }, { name: 'leftCamera', direction: 90 }, { name: 'backCamera', direction: 180 }];
  const m = Object.fromEntries(cadMounts(code).map((x) => [x.name, x]));
  assert.equal(m.rightCamera.direction, -90);
  assert.equal(m.leftCamera.direction, 90);
  assert.equal(m.frontCamera.height, ROBOT_CAD.cameras.find((c) => c.name === 'front').height);
  assert.equal(m.backCamera, undefined, 'nothing in the CAD faces backwards');
});

test('robot CAD: wall checks use the outline, so the bar out pokes past a wall the box does not', () => {
  const pose = { x: 144 - 9, y: 72, h: 0 }; // 144-L/2 with an 18 in robot, facing the wall
  assert.ok(wallOverrun(robotFootprint(pose, withBar('out'))) > 2.5); // front 11.78 in ahead of the body centre
  assert.ok(wallOverrun(robotFootprint(pose, withBar('in'))) < wallOverrun(robotFootprint(pose, withBar('out'))));
  const box = withBar('out', 'box'); box.robot.length = 18; box.robot.width = 14;
  assert.ok(wallOverrun(robotFootprint(pose, box)) < 1e-9);
  assert.equal(footprintLocal(box).length, 4);
  assert.equal(frontReach(box), 9);
  assert.equal(frontReach(withBar('out')), ROBOT_CAD.extent.out.front);
});

test('settings: older saves get the CAD outline and the bar in (up) at the start; bad values fall back', () => {
  const old = normalizeSettings({ version: 4, robot: { length: 18, width: 14, shape: 'box', bar: 'out' } });
  assert.equal(old.robot.shape, 'cad');
  assert.equal(old.robot.bar, 'in');
  const kept = normalizeSettings({ version: 6, robot: { shape: 'box', bar: 'out' } });
  assert.equal(kept.robot.shape, 'box');
  assert.equal(kept.robot.bar, 'out');
  const bad = normalizeSettings({ version: 6, robot: { shape: 'blob', bar: 'sideways' } });
  assert.equal(bad.robot.shape, 'cad');
  assert.equal(bad.robot.bar, 'in');
});

test('robot CAD: the outline is straight lines: square steps, and only long slanted edges', () => {
  for (const bar of ['out', 'in']) {
    const pts = ROBOT_CAD.outline[bar];
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length];
      const dx = Math.abs(b[0] - a[0]);
      const dy = Math.abs(b[1] - a[1]);
      const square = dx < 0.011 || dy < 0.011;
      assert.ok(square || Math.hypot(dx, dy) > 0.55, `${bar} edge ${i}: ${a} -> ${b}`);
    });
  }
});

test('front bar: starts in, follows flowerRampDown / flowerRampUp through the routine, and the checks follow it', async () => {
  const { PRESETS } = await import('../src/presets.js');
  const { resolveProject } = await import('../src/resolve.js');
  const { simulate } = await import('../src/simulate.js');
  const { checkCollisions } = await import('../src/collision.js');
  const s = cloneDeep(DEFAULT_SETTINGS);
  const run = (project) => {
    const r = resolveProject(project, s, 'blue');
    const sim = simulate(r, s);
    return { sim, col: checkCollisions(sim, r, s) };
  };
  const up = PRESETS.find((p) => p.id === 'up').make();
  const { sim, col } = run(up);
  const item = (id) => sim.items.find((it) => it.stepId === id);
  assert.equal(sim.barStart, 'in');
  assert.equal(sim.barAt(item('u7').t0 + 0.01), 'in', 'still up at the start of the flower pickup');
  assert.equal(sim.barAt(item('u7').t1 - 0.01), 'out', 'out from 60 % of the way');
  assert.equal(sim.barAt(item('u8').t1), 'in', 'back in on the way to shoot');
  assert.equal(sim.barEnd, 'in');
  // the preset stops 3 in short of the wall; right against it (144-L/2) the bar out reaches past it, up it does not
  const wall = (c, id) => c.issues.some((i) => i.stepId === id && /past the field wall/.test(i.msg));
  assert.ok(!wall(col, 'u7'));
  const atWall = cloneDeep(up);
  atWall.steps.find((st) => st.id === 'u7').segments[0].end.x = '144-L/2';
  assert.ok(wall(run(atWall).col, 'u7'));
  const noBar = cloneDeep(atWall);
  noBar.steps.find((st) => st.id === 'u7').markers = [];
  assert.ok(!wall(run(noBar).col, 'u7'));
  // an action step moves it too
  const down = PRESETS.find((p) => p.id === 'down').make();
  const d = run(down).sim;
  assert.equal(d.barAt(d.items.find((it) => it.stepId === 'd6').t0), 'out');
  assert.equal(d.barAt(d.items.find((it) => it.stepId === 'd10').t0), 'in');
});

test('settings: a team2844simple save moves to team2844, keeping the user\'s own commands', async () => {
  const old = {
    version: 5,
    code: { routinePackage: 'org.firstinspires.ftc.team2844simple.autos.routines', baseImport: 'org.firstinspires.ftc.team2844simple.autos.AutoBase', blueAlliance: 'Constants.BLUE_ALLIANCE', redAlliance: 'Constants.RED_ALLIANCE' },
    commands: [
      { id: 'shoot', name: 'Shoot', type: 'command', java: 'new ShootCmd(subsystems.intake, subsystems.pollen, subsystems.transfer, {timeoutMs})', params: [{ key: 'timeoutMs', default: 4000 }], duration: 'timeoutMs / 1000', imports: 'org.firstinspires.ftc.team2844simple.commands.shoot.ShootCmd' },
      { id: 'holdPosition', name: 'Hold position', type: 'command', java: 'new HoldPosition(subsystems.drive)', params: [], duration: 'forever', imports: 'org.firstinspires.ftc.team2844simple.commands.drive.HoldPosition' },
      { id: 'mine', name: 'My thing', type: 'instant', java: 'MyThing.go();', params: [], duration: '0', imports: 'org.firstinspires.ftc.team2844simple.helpers.MyThing' },
    ],
  };
  const s = normalizeSettings(old);
  assert.equal(s.code.routinePackage, 'org.firstinspires.ftc.team2844.autos.routines');
  assert.equal(s.code.blueAlliance, 'GlobalConstants.BLUE_ALLIANCE');
  const by = Object.fromEntries(s.commands.map((c) => [c.id, c]));
  assert.match(by.shoot.java, /new ShootCmd\(subsystems\.intake, subsystems\.nectar, subsystems\.pollen, subsystems\.transfer\)/);
  assert.equal(by.holdPosition, undefined, 'team2844 has no HoldPosition');
  assert.equal(by.mine.imports, 'org.firstinspires.ftc.team2844.helpers.MyThing');
  assert.match(by.flowerOut.java, /flowerRampDown/);
  assert.match(by.flowerIn.java, /flowerRampUp/);
});
