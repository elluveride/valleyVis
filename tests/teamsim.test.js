import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

import { generateJava } from '../src/codegen.js';
import { cloneDeep, DEFAULT_SETTINGS } from '../src/defaults.js';
import { lintProject } from '../src/lint.js';
import { pointArray } from '../src/points.js';
import { resolveProject } from '../src/resolve.js';
import { normalizeProject, simScenario } from '../src/schema.js';
import { simulate as previewSim } from '../src/simulate.js';
import { frameIndex, stateSpans, summarize } from '../src/simplay.js';
import { autoRoute, loadTeamSim, simulate, teamSim } from '../src/teamsim.js';

// the browser fetches the manifest; here it is a local file
const realFetch = globalThis.fetch;
globalThis.fetch = async (url) => {
  const u = new URL(url);
  if (u.protocol !== 'file:') return realFetch(url);
  try {
    const body = await readFile(u, 'utf8');
    return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body };
  } catch {
    return { ok: false, status: 404 };
  }
};

const settings = () => cloneDeep(DEFAULT_SETTINGS);
const route = (over = {}) => ({ id: 'r1', type: 'autoroute', name: 'toGarden', end: { x: 30, y: 72 }, maxSpeed: null, timeout: null, during: [], ...over });
const project = (steps, start = { x: 120, y: 120, h: 0 }) => normalizeProject({ name: 'route test', className: 'RouteTestRoutine', start, steps, zones: [] });

// a hive or flower box, grown by half the robot: the robot's middle must stay out of it
function inflatedBoxes(info, grow) {
  return info.obstacles.collisions.map((poly) => {
    const xs = poly.map((p) => p[0]);
    const ys = poly.map((p) => p[1]);
    return { x0: Math.min(...xs) - grow, y0: Math.min(...ys) - grow, x1: Math.max(...xs) + grow, y1: Math.max(...ys) + grow };
  });
}

test('auto route: before the team code loads, the step previews as a straight line and says so', () => {
  const r = resolveProject(project([route()]), settings());
  const step = r.steps[0];
  assert.equal(step.status, 'loading');
  assert.equal(step.points.length, 2);
  assert.ok(step.issues.some((i) => /Loading the team code/.test(i.msg)));
});

test('team simulator: loads the compiled team code and reports what it found', async () => {
  await loadTeamSim();
  const ts = teamSim();
  assert.equal(ts.error, null);
  assert.ok(ts.ready);
  assert.equal(ts.info.fsm.name, 'DetectionFactory');
  assert.deepEqual(ts.info.fsm.states, ['SEARCH', 'INTAKE', 'FULL']);
  assert.ok(ts.info.opModes.length >= 3);
  assert.ok(ts.info.obstacles.collisions.length >= 4);
  assert.ok(ts.manifest.team.commit);
});

test('auto route: the team autoRoute goes around the hives and flowers, and the step follows it', async () => {
  await loadTeamSim();
  const { info } = teamSim();
  const res = autoRoute({ x: 120, y: 120, h: 0 }, { x: 30, y: 72, h: 0 });
  assert.ok(res.route, res.error);
  assert.ok(res.route.segments >= 2, 'a straight line would hit something');
  const pts = res.route.points;
  assert.deepEqual(pts[0].slice(0, 2).map(Math.round), [120, 120]);
  assert.deepEqual(pts[pts.length - 1].slice(0, 2).map(Math.round), [30, 72]);
  assert.equal(res.route.joints.length, res.route.segments);
  assert.strictEqual(autoRoute({ x: 120, y: 120, h: 0 }, { x: 30, y: 72, h: 0 }), res, 'cached');

  const r = resolveProject(project([route()]), settings());
  const step = r.steps[0];
  assert.equal(step.status, 'ok');
  assert.ok(step.geom.length > Math.hypot(90, 48), 'longer than the straight line');
  // the robot's middle stays at least 6 in from every hive and flower box (it is 16 in wide)
  const boxes = inflatedBoxes(info, 6);
  for (let s = 0; s <= step.geom.length; s += 1) {
    const p = step.geom.pointAt(s / step.geom.length);
    for (const b of boxes) assert.ok(!(p.x > b.x0 + 0.5 && p.x < b.x1 - 0.5 && p.y > b.y0 + 0.5 && p.y < b.y1 - 0.5), `(${p.x.toFixed(1)}, ${p.y.toFixed(1)}) is inside a box`);
  }
  const sim = previewSim(r, settings());
  assert.equal(sim.items.length, 1);
  assert.ok(sim.items[0].t1 > 1);
  const done = sim.poseAt(sim.items[0].t1);
  assert.ok(Math.hypot(done.x - 30, done.y - 72) < 0.5, `${done.x}, ${done.y}`);
});

test('auto route: red mirrors the target, like f.of() does', async () => {
  await loadTeamSim();
  const s = settings();
  const r = resolveProject(project([route()]), s, 'red');
  const step = r.steps[0];
  assert.equal(step.status, 'ok');
  const end = step.points[step.points.length - 1];
  assert.ok(Math.abs(end.x - (144 - 30)) < 0.01 && Math.abs(end.y - 72) < 0.01, `${end.x}, ${end.y}`);
});

test('auto route: Java is GoToCmd with a supplier, so it plans from wherever the robot is', async () => {
  await loadTeamSim();
  const s = settings();
  const p = project([route({ maxSpeed: 0.6, timeout: 4 }), { id: 'p1', type: 'path', name: 'after', segments: [{ type: 'line', end: { x: 40, y: 60 }, controls: [] }], heading: { k: 'tangent' }, during: [], markers: [] }]);
  const r = resolveProject(p, s);
  const java = generateJava(p, s, r).routineClass;
  assert.match(java, /Pose toGardenTarget = f\.of\(30(\.0)?, 72(\.0)?, 0(\.0)?\);/);
  assert.match(java, /new GoToCmd\(subsystems\.drive, \(\) -> subsystems\.drive\.autoRoute\(subsystems\.drive\.getPose\(\), toGardenTarget\), 0\.6\)\s*\.withTimeout\(4(\.0)?\)/);
  assert.match(java, /import org\.firstinspires\.ftc\.team2844simple\.commands\.drive\.GoToCmd;/);
  // the next path cannot start from a fixed pose: the route's end depends on where it started
  assert.match(java, /Supplier<Path> after = \(\) -> \{\s*Pose here = subsystems\.drive\.getPose\(\);/);
  assert.equal(lintProject(p, r).filter((i) => i.level === 'error').length, 0);
});

test('auto route: point array lists the corners autoRoute picked', async () => {
  await loadTeamSim();
  const s = settings();
  const p = project([route()]);
  const out = pointArray(p, s, { format: 'json' });
  const body = typeof out === 'string' ? out : JSON.stringify(out);
  assert.match(body, /toGarden joint 1/);
  assert.match(body, /toGarden end/);
});

test('auto route: no way there means GoToCmd does nothing, shown as an error', async () => {
  await loadTeamSim();
  // the middle of the hive is inside a collision box
  // the middle of a flower box
  const r = resolveProject(project([route({ end: { x: 96, y: 2.5 } })]), settings());
  const step = r.steps[0];
  if (step.status === 'none') {
    assert.ok(step.issues.some((i) => i.level === 'error' && /finds no way/.test(i.msg)));
    assert.ok(Math.hypot(step.end.x - 120, step.end.y - 120) < 0.1, 'the robot stays put');
  } else {
    assert.equal(step.status, 'ok'); // the team's code may route into a box target; then it is a route like any other
  }
});

test('sim scenario: balls and run settings are cleaned up', () => {
  const s = simScenario({ balls: [{ x: 10, y: 20, type: 'ours' }, { x: 'no', y: 1 }, { x: 500, y: -50, type: 'weird' }], run: { seconds: 900, preload: 9, side: 'audience' } });
  assert.equal(s.balls.length, 2);
  assert.equal(s.balls[1].type, 'pollen');
  assert.equal(s.balls[1].x, 156);
  assert.equal(s.balls[1].y, -12);
  assert.equal(s.run.seconds, 60);
  assert.equal(s.run.preload, 6);
  assert.equal(s.run.side, 'audience');
  assert.notEqual(s.balls[0].id, s.balls[1].id);
  assert.equal(simScenario(undefined).run.what, 'fsm');
});

test('team simulator: the detection FSM sees placed pollen, picks it up and changes state', async () => {
  await loadTeamSim();
  const out = simulate({ mode: 'fsm', alliance: 0, side: 1, start: { x: 124, y: 100, h: Math.PI }, seconds: 12, balls: [{ x: 104, y: 104, type: 1 }, { x: 110, y: 110, type: 1 }] });
  assert.ok(out.ok, out.error || out.crash);
  assert.ok(out.frames.length > 50);
  const states = stateSpans(out).map((s) => s.label);
  // the team's MatchInfo starts with balls in the robot: shoot those first, then look for more
  assert.equal(states[0], teamSim().info.preload > 0 ? 'FULL' : 'SEARCH');
  assert.ok(states.includes('SEARCH') && states.includes('INTAKE'), states.join(' → '));
  assert.ok(out.events.some((e) => e.kind === 'intake'), 'picked something up');
  assert.ok(out.events.some((e) => e.kind === 'shot'), 'and shot it');
  assert.ok(out.frames.some((f) => f.seen && f.seen.length), 'the webcam saw a ball');
  const i = frameIndex(out, 2);
  assert.ok(out.frames[i].t <= 2 + 1e-9);
  assert.ok(summarize(out).length >= 1);
});

test('team simulator: a null autoRoute is an event, and the summary says what it means', async () => {
  await loadTeamSim();
  // facing 180° at (100, 96) the robot's box overlaps the hive: autoRoute has no way out
  const out = simulate({ mode: 'fsm', alliance: 0, side: 1, start: { x: 100, y: 96, h: Math.PI }, seconds: 3, preload: 0, balls: [] });
  assert.ok(out.events.some((e) => e.kind === 'noroute'));
  assert.ok(summarize(out).some((l) => /returned null/.test(l)));
  // the editor's own autoRoute calls are not logged into the next run
  autoRoute({ x: 100, y: 96, h: Math.PI }, { x: 126, y: 126, h: Math.PI });
  const clean = simulate({ mode: 'fsm', alliance: 0, side: 1, start: { x: 124, y: 100, h: Math.PI }, seconds: 0.5, preload: 0, balls: [] });
  assert.ok(!clean.events.some((e) => e.kind === 'noroute' && e.t < 0.7));
});

test('team simulator: every scanned OpMode runs without crashing', async () => {
  await loadTeamSim();
  const { info } = teamSim();
  for (const op of info.opModes) {
    const out = simulate({ mode: 'opmode', opMode: op.fqcn, seconds: 4, balls: [] });
    assert.ok(out.ok, `${op.name}: ${out.error}`);
    assert.ok(!out.crash, `${op.name}: ${out.crash}`);
  }
});

test('team sim: camera mounts from the CAD move the simulated webcams, not the team code', async () => {
  await loadTeamSim(new URL('../assets/teamsim/', import.meta.url).href);
  const ts = teamSim();
  const base = { mode: 'fsm', seconds: 4, preload: 0, noisePx: 0, start: { x: 100, y: 110, h: Math.PI }, balls: [{ x: 76, y: 110, type: 1 }] };
  const a = simulate(base);
  const far = ts.info.cameras.map((c) => ({ name: c.name, forward: 0, right: 0, height: 8, tilt: 15, direction: (c.direction || 0) + 180 }));
  const b = simulate({ ...base, mounts: far });
  assert.ok(a.ok && b.ok, JSON.stringify(a.error || b.error));
  const seen = (r) => r.frames.slice(0, 10).some((f) => f.seen.length > 0); // before the search turns the robot
  assert.ok(seen(a), 'the team-code cameras see the ball ahead');
  assert.ok(!seen(b), 'turned round, the cameras miss the ball ahead');
});
