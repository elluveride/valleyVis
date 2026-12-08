// Backtest for the plain AutoDsl export (team 12841's layout: AutoDsl.auto + Pedro's Follower).
//   node autodsl-check.mjs gen <work> <seed> <routines>   write the Java
//   node autodsl-check.mjs compare <work>                  check RunCheck's output against the preview
import fs from 'node:fs';
import path from 'node:path';
import { CODE_PROFILES, DEFAULT_SETTINGS, cloneDeep } from '../../../src/defaults.js';
import { generateJava } from '../../../src/codegen.js';
import { resolveProject } from '../../../src/resolve.js';
import { normalizeProject, normalizeSettings } from '../../../src/schema.js';

const [mode, work] = process.argv.slice(2);
let seed = Number(process.argv[4] || 2844);
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const r1 = (v) => Math.round(v * 10) / 10;
const TEAM = 'org.firstinspires.ftc.team12841.CompBot';
const deg = (r) => (r * 180) / Math.PI;
const angDiff = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

function baseSettings() {
  const prof = CODE_PROFILES.find((p) => p.id === 'team12841');
  const s = cloneDeep(DEFAULT_SETTINGS);
  s.code = prof.code();
  s.commands.push(...cloneDeep(prof.commands));
  Object.assign(s.robot, prof.robot);
  return normalizeSettings(s);
}

const drum = (id, power) => ({ id, type: 'action', label: '', cmds: [{ lib: 'drumPower', params: { power } }], timeout: null });

/** Drum calls mark where each step ends, so the run shows whether every step waited for the robot. */
function checkRoutine(opModeName) {
  return normalizeProject({
    name: opModeName, className: 'CheckRoutine', opModeName, start: { x: 24, y: 30, h: 0 },
    steps: [
      drum('c1', 0.1),
      { id: 'pA', type: 'path', name: 'legA', endName: 'legAEnd', segments: [{ type: 'line', controls: [], end: { x: 72, y: 30 } }], endH: 0, heading: { mode: 'linear' } },
      drum('c2', 0.2),
      { id: 't', type: 'turn', h: 90 },
      drum('c3', 0.3),
      { id: 'pB', type: 'path', name: 'legB', endName: 'legBEnd', segments: [{ type: 'curve', controls: [{ x: 100, y: 40 }], end: { x: 96, y: 80 } }], endH: 90, heading: { mode: 'constant', hold: 'end' }, maxSpeed: 0.5, markers: [{ id: 'm', at: 0.5, cmd: { lib: 'drumPower', params: { power: 0.9 } } }] },
      drum('c4', 0.4),
      { id: 'w', type: 'wait', seconds: 0.3 },
      drum('c5', 0.5),
    ],
    zones: [],
  });
}

/** The same checkpoints without a turn, for the PedroAutoDsl builder (no TurnToCmd in this stand-in). */
function markerRoutine(opModeName) {
  const p = checkRoutine(opModeName);
  p.steps = p.steps.filter((s) => s.id !== 't' && s.id !== 'c3');
  return p;
}

/** Team 12841's own UpRoutine/UpGeometry as a ValleyVis routine (357b90b). */
function upRoutine() {
  return normalizeProject({
    name: 'Up', className: 'UpRoutine', opModeName: 'Up', start: { x: '72+W/2', y: '144-L/2', h: -90 },
    steps: [
      { id: 'a1', type: 'action', label: 'spin up shooter', cmds: [{ lib: 'drumPower', params: { power: 0.5 } }] },
      { id: 'a2', type: 'action', label: 'feed pollen', cmds: [{ lib: 'feederPower', params: { power: 1 } }] },
      { id: 'w', type: 'wait', seconds: 3 },
      { id: 'a3', type: 'action', label: 'idle shooter', cmds: [{ lib: 'drumPower', params: { power: 0.2 } }] },
      { id: 'a4', type: 'action', label: 'no feed pollen', cmds: [{ lib: 'feederPower', params: { power: 0 } }] },
      { id: 'p', type: 'path', name: 'getPath', endName: 'parkPose', segments: [{ type: 'curve', controls: [{ x: 82.5, y: 25 }], end: { x: 131, y: 19.5 } }], endH: 180, heading: { mode: 'linear' } },
      drum('done', 0.01),
    ],
    zones: [],
  });
}

function randomRoutine(i) {
  const coord = () => r1(15 + rnd() * 114);
  const heading = () => pick([{ mode: 'linear' }, { mode: 'tangent' }, { mode: 'reverseTangent' }, { mode: 'constant', hold: 'end' }, { mode: 'facing', x: 72, y: 72 }, { mode: 'linear', endT: 0.6 }, { mode: 'piecewise', pieces: [{ until: 0.3, mode: 'constant', hold: 'start' }, { until: 1, mode: 'linear', from: 'start', to: 'end' }] }]);
  const steps = [];
  for (let k = 0; k < 6; k++) {
    const type = pick(['path', 'path', 'action', 'wait', 'turn', 'java']);
    const id = `s${k}`;
    if (type === 'path') {
      const nseg = 1 + Math.floor(rnd() * 2);
      steps.push({
        id, type, name: pick(['go', 'class', 'follow', 'turnTo', 'robot', `leg ${k}`]), endName: `p${k}`,
        segments: Array.from({ length: nseg }, () => ({ type: rnd() < 0.5 ? 'curve' : 'line', controls: [{ x: coord(), y: coord() }], end: { x: coord(), y: coord() } })),
        endH: Math.round(rnd() * 360 - 180), heading: heading(), maxSpeed: pick([null, 0.6]), timeout: pick([null, 2]),
        during: pick([[], [{ lib: 'intakePower', params: { power: 1 } }]]),
        markers: pick([[], [{ id: `${id}m`, at: 0.4, cmd: { lib: 'feederPower', params: { power: 0.5 } } }]]),
      });
    } else if (type === 'action') {
      steps.push({ id, type, label: pick(['', 'shoot']), cmds: pick([[{ lib: 'drumPower', params: { power: 0.7 } }], [{ lib: 'drumPower', params: {} }, { lib: 'feederPower', params: {} }]]), timeout: pick([null, 1]) });
    } else if (type === 'wait') steps.push({ id, type, seconds: pick([0.5, 'W/10']) });
    else if (type === 'turn') steps.push({ id, type, h: Math.round(rnd() * 360 - 180) });
    else steps.push({ id, type, code: pick(['b.waitFor(0.1);', '// a note', 'b.run(() -> robot.setIntakeMotorPower(0.0));']), duration: 0 });
  }
  return normalizeProject({ name: `Rand ${i}`, className: `Rand${i}Routine`, opModeName: `Rand ${i}`, start: { x: coord(), y: coord(), h: 0 }, steps, zones: [] });
}

function write(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
}

/** Writes the routine (in the chosen layout) and its OpModes; returns the OpMode class names. */
function emit(gen, project, settings, layout) {
  const j = generateJava(project, settings, resolveProject(project, settings, 'blue'));
  const pkgDir = (pkg) => path.join(gen, ...pkg.split('.'));
  if (layout === 'team') {
    write(path.join(pkgDir(settings.code.routinePackage), `${j.className}.java`), j.teamRoutineClass);
    write(path.join(pkgDir(settings.code.geometryPackage), `${j.geometryName}.java`), j.geometryClass);
  } else {
    write(path.join(pkgDir(settings.code.routinePackage), `${j.className}.java`), j.routineClass);
  }
  const out = [];
  for (const op of [j.blueOpMode, j.redOpMode]) {
    const cls = op.match(/public class (\w+)/)[1];
    const pkg = op.match(/^package ([\w.]+);/m)[1];
    write(path.join(pkgDir(pkg), `${cls}.java`), op);
    out.push(`${pkg}.${cls}`);
  }
  return { classes: out, warnings: j.warnings };
}

function variant(name, fn) {
  const s = baseSettings();
  s.code.routinePackage = `${TEAM}.autos.pedro.${name}`;
  s.code.geometryPackage = `${TEAM}.autos.pedro.${name}.geometry`;
  s.code.bluePackage = `${TEAM}.autos.pedro.${name}.pointers`;
  s.code.redPackage = s.code.bluePackage;
  fn?.(s);
  return s;
}

if (mode === 'gen') {
  const n = Number(process.argv[5] || 30);
  const gen = path.join(work, 'gen');
  const runs = [];
  const expected = {};
  const add = (label, project, settings, layout) => {
    const { classes } = emit(gen, project, settings, layout);
    for (const [i, cls] of classes.entries()) {
      const alliance = i === 0 ? 'blue' : 'red';
      runs.push(cls);
      const r = resolveProject(project, settings, alliance);
      const st = (id) => r.steps.find((x) => x.id === id);
      const pB = st('pB');
      expected[cls] = {
        label, alliance,
        legA: st('pA')?.end, turn: st('t')?.end, legB: pB?.end, marker: pB ? pB.geom.pointAt(0.5) : null,
        park: st('p')?.end,
      };
    }
  };
  add('inline layout', checkRoutine('Check Inline'), variant('inline'), 'inline');
  add('team layout', checkRoutine('Check Team'), variant('team'), 'team');
  add('their FollowCmd', checkRoutine('Check FollowCmd'), variant('followcmd', (s) => {
    s.code.followCmd = 'new FollowCmd(robot, {path})';
    s.code.followImports = `${TEAM}.autos.pedro.FollowCmd`;
  }), 'inline');
  add('their UpRoutine', upRoutine(), variant('up'), 'team');
  add('PedroAutoDsl builder', markerRoutine('Check Pedro'), variant('pedrodsl', (s) => {
    s.code.builder = 'pedroAutoDsl';
    s.code.drive = 'drive';
  }), 'inline');
  let compiled = 0;
  for (let i = 0; i < n; i++) {
    const p = randomRoutine(i);
    emit(gen, p, variant('rand'), 'inline');
    emit(gen, p, variant('randteam'), 'team');
    compiled += 2;
  }
  write(path.join(work, 'runs.txt'), `${runs.join('\n')}\n`);
  write(path.join(work, 'expected.json'), JSON.stringify(expected));
  console.log(`wrote ${runs.length} OpModes to run and ${compiled} random routines (both layouts) to compile`);
} else {
  const expected = JSON.parse(fs.readFileSync(path.join(work, 'expected.json'), 'utf8'));
  const lines = fs.readFileSync(path.join(work, 'java.txt'), 'utf8').trim().split('\n');
  const byCls = {};
  for (const l of lines) {
    const a = l.split(' ');
    const rec = byCls[a[0]] || (byCls[a[0]] = { events: [], end: null });
    if (a[1] === 'EVENT') rec.events.push({ v: +a[2], t: +a[3], x: +a[4], y: +a[5], h: +a[6], peak: +a[7] });
    else if (a[1] === 'END') rec.end = { state: a[2], t: +a[3], x: +a[4], y: +a[5], h: +a[6] };
  }
  const bad = [];
  const ok = [];
  for (const [cls, e] of Object.entries(expected)) {
    const rec = byCls[cls];
    const short = `${e.label} (${e.alliance})`;
    if (!rec?.end) { bad.push(`${short}: no result`); continue; }
    const ev = (v) => rec.events.find((x) => Math.abs(x.v - v) < 1e-6);
    const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    if (e.label === 'their FollowCmd') {
      // expected to get stuck: FollowCmd calls follow() every loop and waits for idle(), which never comes
      ok.push(`${short}: ${rec.end.state === 'finished' ? 'FINISHED (unexpected)' : `still on the first path after ${rec.end.t.toFixed(1)} s`}, ${ev(0.2) ? 'reached' : 'never reached'} the step after it`);
      continue;
    }
    const problems = [];
    if (rec.end.state !== 'finished') problems.push(`did not finish (${rec.end.t.toFixed(1)} s)`);
    if (e.label === 'their UpRoutine') {
      const done = ev(0.01);
      if (!done) problems.push('never got past the path');
      else if (dist(done, e.park) > 2) problems.push(`stopped ${dist(done, e.park).toFixed(2)} in from the park pose`);
      if (problems.length) bad.push(`${short}: ${problems.join('; ')}`);
      else ok.push(`${short}: finished in ${rec.end.t.toFixed(1)} s, ${dist(done, e.park).toFixed(2)} in from the park pose`);
      continue;
    }
    const noTurn = e.label === 'PedroAutoDsl builder';
    const [c2, c3, c9, c4, c5, c1] = [ev(0.2), noTurn ? { h: e.turn?.h ?? 0 } : ev(0.3), ev(0.9), ev(0.4), ev(0.5), ev(0.1)];
    if (noTurn && e.turn === undefined) e.turn = { h: 0 };
    if (!c2 || !c3 || !c4 || !c5 || !c9) problems.push(`missing checkpoints (${rec.events.map((x) => x.v).join(', ')})`);
    else {
      const capped = 0.5 * 74.45;
      const nums = {
        legA: dist(c2, e.legA), turn: noTurn ? 0 : deg(angDiff(c3.h, e.turn.h)), marker: dist(c9, e.marker), legB: dist(c4, e.legB),
        legBh: deg(angDiff(c4.h, e.legB.h)), peakA: c2.peak, peakB: Math.max(c9.peak, c4.peak), wait: c5.t - c4.t,
      };
      if (nums.legA > 2) problems.push(`legA ended ${nums.legA.toFixed(2)} in from its end pose`);
      if (nums.turn > 3) problems.push(`the turn ended ${nums.turn.toFixed(1)}° short`);
      if (nums.marker > 5) problems.push(`the marker fired ${nums.marker.toFixed(1)} in from the 50% point`);
      if (nums.legB > 2 || nums.legBh > 5) problems.push(`legB ended ${nums.legB.toFixed(2)} in / ${nums.legBh.toFixed(1)}° off`);
      if (nums.peakB > capped * 1.15) problems.push(`legB (max speed 0.5) reached ${nums.peakB.toFixed(1)} in/s`);
      if (nums.wait < 0.28) problems.push(`the 0.3 s wait lasted ${nums.wait.toFixed(2)} s`);
      if (problems.length) bad.push(`${short}: ${problems.join('; ')}`);
      else ok.push(`${short}: legA end ${nums.legA.toFixed(2)} in, turn ${nums.turn.toFixed(1)}° off, marker ${nums.marker.toFixed(1)} in from 50%, legB end ${nums.legB.toFixed(2)} in, top speed ${nums.peakA.toFixed(0)} in/s vs ${nums.peakB.toFixed(0)} in/s capped, wait ${nums.wait.toFixed(2)} s, done in ${rec.end.t.toFixed(1)} s`);
    }
    void c1;
  }
  for (const l of ok) console.log(`  ${l}`);
  if (bad.length) {
    console.log(`${bad.length} problem(s):`);
    for (const b of bad) console.log(`  ${b}`);
    process.exitCode = 1;
  }
}
