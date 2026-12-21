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
  assert.ok(wallOverrun(robotFootprint(pose, withBar('out'))) > 3);
  assert.ok(wallOverrun(robotFootprint(pose, withBar('in'))) < wallOverrun(robotFootprint(pose, withBar('out'))));
  const box = withBar('out', 'box'); box.robot.length = 18; box.robot.width = 14;
  assert.ok(wallOverrun(robotFootprint(pose, box)) < 1e-9);
  assert.equal(footprintLocal(box).length, 4);
  assert.equal(frontReach(box), 9);
  assert.equal(frontReach(withBar('out')), ROBOT_CAD.extent.out.front);
});

test('settings: older saves switch to the CAD outline with the bar out; bad values fall back', () => {
  const old = normalizeSettings({ version: 4, robot: { length: 18, width: 14, shape: 'box' } });
  assert.equal(old.robot.shape, 'cad');
  assert.equal(old.robot.bar, 'out');
  const kept = normalizeSettings({ version: 5, robot: { shape: 'box', bar: 'in' } });
  assert.equal(kept.robot.shape, 'box');
  assert.equal(kept.robot.bar, 'in');
  const bad = normalizeSettings({ version: 5, robot: { shape: 'blob', bar: 'sideways' } });
  assert.equal(bad.robot.shape, 'cad');
  assert.equal(bad.robot.bar, 'out');
});
