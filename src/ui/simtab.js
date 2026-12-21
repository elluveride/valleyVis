// Sim tab: put balls on the field and run the team's own code against them (the DetectionFactory
// state machine, or any @Autonomous OpMode), then play the run back on the field and timeline.

import { cloneDeep } from '../defaults.js';
import { displayDeg } from '../geometry.js';
import { ballField, simStartPose } from '../simrender.js';
import { cadMounts } from '../robotshape.js';
import { frameIndex, stateSpans, summarize } from '../simplay.js';
import { loadTeamSim, simulate, teamSim } from '../teamsim.js';
import { h, roundTo, toast, uid } from '../util.js';
import { checkbox, fld, numInput, selectInput } from './fields.js';

const TYPES = [['pollen', 'Pollen'], ['ours', 'Our nectar'], ['theirs', 'Their nectar']];

function mutSim(app, fn, opts) {
  app.store.update((p) => fn(p.sim), opts);
  app.store.setSimResult(null);
}

function teamCard(app) {
  const ts = teamSim();
  const m = ts.manifest;
  const body = [];
  if (ts.loading || (!ts.ready && !ts.error)) body.push(h('div.hint', { text: 'Loading the team code…' }));
  if (ts.error) body.push(h('div.warnbox', { text: `The team simulator could not load: ${ts.error}` }));
  if (m) {
    const date = new Date(m.team.date);
    body.push(h('div.stat', { text: `${m.team.repo} @ ${m.team.commit}${m.team.uncommitted ? ' + local changes' : ''} · ${isNaN(date) ? m.team.date : date.toLocaleDateString()} · “${m.team.message}”` }));
    body.push(h('div.hint', { text: `Pedro Pathing ${m.libraries.pedroCore} (revhub ${m.libraries.pedroRevhub}) · ValleyLib ${m.libraries.valleyLib} · built ${new Date(m.builtAt).toLocaleString()}` }));
    for (const w of m.warnings || []) body.push(h('div.issue.warn', {}, [h('span.dot.warn'), h('span', { text: w })]));
  }
  body.push(h('div.hint', { text: 'This runs the team\'s real Java (Team2844_Season2026), compiled for the browser, on a simulated robot. After you change the code: push, then run "Rebuild team simulator" on GitHub (Actions tab), or run teamsim/build.sh on your own checkout.' }));
  if (ts.info && Math.abs(ts.info.robot.length - app.store.state.settings.robot.length) + Math.abs(ts.info.robot.width - app.store.state.settings.robot.width) > 0.01) {
    body.push(h('div.add-row', {}, [h('button.small', { 'data-key': 'sim.robotSize', text: `Use the robot size from the code (${ts.info.robot.length} × ${ts.info.robot.width} in)`, onclick: () => app.store.updateSettings((st) => { st.robot.length = ts.info.robot.length; st.robot.width = ts.info.robot.width; }) })]));
  }
  return h('div.card', {}, [h('div.hd', {}, [h('span.chip', { style: { background: ts.ready ? '#22c55e' : ts.error ? '#ef4444' : '#64748b' } }), h('span.title', { text: 'Team code' })]), h('div.bd', {}, body)]);
}

function ballsCard(app) {
  const { project, ui } = app.store.state;
  const balls = project.sim.balls;
  const placing = ui.tool === 'ball';
  const body = [];
  body.push(h('div.add-row', {}, [
    ...TYPES.map(([t, label]) => h(`button.small${placing && ui.ballType === t ? '.on' : ''}`, {
      'data-key': `sim.place.${t}`,
      text: `+ ${label}`,
      onclick: () => app.store.setUi({ tool: placing && ui.ballType === t ? 'select' : 'ball', ballType: t }),
    })),
    balls.length ? h('button.small.ghost', { text: 'Clear', 'data-key': 'sim.clear', onclick: () => mutSim(app, (s) => { s.balls = []; }) }) : null,
  ]));
  body.push(h('div.hint', { text: placing ? 'Click the field to drop a ball (Esc to stop). Positions are in the blue frame, so the Red preview mirrors them.' : 'Drag a ball to move it; right-click removes it.' }));
  balls.forEach((b, i) => {
    const fb = ballField(b.type, ui.alliance);
    body.push(h('div.grid4', {}, [
      h('span.chip', { style: { background: fb.color, alignSelf: 'center' } }),
      selectInput(`sim.ball${i}.type`, TYPES, b.type, (v) => mutSim(app, (s) => { s.balls[i].type = v; })),
      fld('x', numInput(app, `sim.ball${i}.x`, b.x, (v, o) => mutSim(app, (s) => { s.balls[i].x = v; }, o), { step: 0.5 })),
      fld('y', numInput(app, `sim.ball${i}.y`, b.y, (v, o) => mutSim(app, (s) => { s.balls[i].y = v; }, o), { step: 0.5 })),
      h('button.ghost', { title: 'Remove', text: '✕', onclick: () => mutSim(app, (s) => { s.balls.splice(i, 1); }) }),
    ]));
  });
  return h('div.card', {}, [h('div.hd', {}, [h('span.chip', { style: { background: '#facc15' } }), h('span.title', { text: `Balls on the field · ${balls.length}` })]), h('div.bd', {}, body)]);
}

/** the run as the simulator wants it: field coordinates for the alliance on screen */
export function simConfig(app) {
  const { project, ui } = app.store.state;
  const ts = teamSim();
  const d = app.store.derived();
  const frame = d.resolved.frame;
  const run = project.sim.run;
  const alliance = ts.info?.alliances?.[ui.alliance] ?? (ui.alliance === 'red' ? 2 : 0);
  const cfg = {
    alliance,
    side: run.side === 'audience' ? 0 : 1,
    seconds: run.seconds,
    ...(run.preload === null ? {} : { preload: run.preload }),
    noisePx: run.noisePx,
    latency: run.latency,
    flywheelLag: run.flywheelLag,
    ...(run.capacity === null ? {} : { capacity: run.capacity }),
    ...(run.cameras === 'cad' ? { mounts: cadMounts(ts.info?.cameras) } : {}),
    balls: project.sim.balls.map((b) => { const p = frame.point(b.x, b.y); return { x: p.x, y: p.y, type: ballField(b.type, ui.alliance).id }; }),
  };
  if (run.what === 'fsm') {
    const s = simStartPose(app.store);
    return { ...cfg, mode: 'fsm', start: { x: s.x, y: s.y, h: s.h } };
  }
  return { ...cfg, mode: 'opmode', opMode: run.what };
}

/** the CAD mounts next to the team code's CameraBuilder numbers, when they disagree */
function cameraDiff(info, run) {
  if (run.cameras !== 'cad' || !info?.cameras?.length) return [];
  const rows = [];
  for (const m of cadMounts(info.cameras)) {
    const c = info.cameras.find((x) => x.name === m.name);
    const same = ['forward', 'right', 'tilt', 'direction'].every((k) => Math.abs((c[k] || 0) - m[k]) < 0.25) && Math.abs(c.heightOnRobot - m.height) < 0.25;
    if (!same) rows.push(`${m.name}: .heightOnRobot(${m.height}).offset(${m.forward}, ${m.right}).direction(${m.direction}).tilt(${m.tilt})   (code: ${c.heightOnRobot}, ${c.forward}, ${c.right}, ${c.direction}, ${c.tilt})`);
  }
  if (!rows.length) return [h('div.hint', { text: 'The team code\'s camera mounts match the CAD.' })];
  return [
    h('div.hint', { text: 'The webcams are simulated where the CAD has them, but the team code still turns pixels into field positions with its own numbers, so balls can show up in the wrong place, as they would on the real robot. To fix the code, set these in DetectionSubsystem\'s CameraBuilders:' }),
    h('pre.code', { text: rows.join('\n') }),
  ];
}

function runCard(app) {
  const { project, ui } = app.store.state;
  const run = project.sim.run;
  const ts = teamSim();
  const info = ts.info;
  const set = (fn) => (v, o) => mutSim(app, (s) => fn(s.run, v), o);
  const allianceOpModes = (info?.opModes || []).filter((o) => (ui.alliance === 'red' ? /red/i : /blue/i).test(`${o.group} ${o.name} ${o.fqcn}`));
  const options = [
    ...(info?.fsm?.available ? [['fsm', `${info.fsm.name} state machine (inside AutoBase)`]] : [['fsm', 'Detection state machine']]),
    ...allianceOpModes.map((o) => [o.fqcn, `OpMode: ${o.name}`]),
  ];
  const body = [];
  body.push(fld('Run', selectInput('sim.what', options, run.what, (v) => mutSim(app, (s) => { s.run.what = v; }))));
  if (run.what === 'fsm') {
    const s = simStartPose(app.store);
    const blue = s ? app.store.derived().resolved.frame.pose(s.x, s.y, displayDeg(s.h)) : null; // the frame is its own inverse
    body.push(h('div.hint', { text: `It runs inside the team's AutoBase, like an auto whose routine() is ${info?.fsm?.name || 'the state machine'}.getStateMachine(): the 25 s routine timeout and the park still apply. States: ${(info?.fsm?.states || []).join(' → ')}` }));
    body.push(h('div.grid3', {}, [
      fld('Start x', numInput(app, 'sim.sx', roundTo(blue ? blue.x : 72, 0.01), set((r, v) => { r.start = { ...(r.start || cur(app)), x: v }; }), { step: 0.5 })),
      fld('Start y', numInput(app, 'sim.sy', roundTo(blue ? blue.y : 72, 0.01), set((r, v) => { r.start = { ...(r.start || cur(app)), y: v }; }), { step: 0.5 })),
      fld('heading °', numInput(app, 'sim.sh', roundTo(blue ? displayDeg(blue.h) : 0, 0.1), set((r, v) => { r.start = { ...(r.start || cur(app)), h: v }; }), { step: 5 })),
    ]));
    body.push(h('div.add-row', {}, [
      run.start ? h('button.small', { text: 'Start where the routine starts', 'data-key': 'sim.startRoutine', onclick: () => mutSim(app, (s2) => { s2.run.start = null; }) }) : h('span.hint', { text: 'Starting where the routine starts. Drag the start on the field to change it.' }),
    ]));
    body.push(fld('Shoots at', selectInput('sim.side', [['back', 'Back cell'], ['audience', 'Audience cell']], run.side, (v) => mutSim(app, (s2) => { s2.run.side = v; }))));
  }
  body.push(h('div.grid2', {}, [
    fld('Seconds', numInput(app, 'sim.seconds', run.seconds, set((r, v) => { r.seconds = v; }), { step: 1, min: 1, max: 60 })),
    fld(`Preloaded pollen${run.preload === null && info ? ` (team code: ${info.preload ?? 0})` : ''}`, numInput(app, 'sim.preload', run.preload ?? info?.preload ?? 0, set((r, v) => { r.preload = Math.round(v); }), { step: 1, min: 0, max: 6 })),
  ]));
  body.push(h('details', {}, [
    h('summary', { text: 'Simulated robot' }),
    h('div.grid2', {}, [
      fld('Camera pixel noise (px)', numInput(app, 'sim.noise', run.noisePx, set((r, v) => { r.noisePx = v; }), { step: 0.1, min: 0 })),
      fld('Camera delay (s)', numInput(app, 'sim.latency', run.latency, set((r, v) => { r.latency = v; }), { step: 0.01, min: 0 })),
      fld('Flywheel lag (s)', numInput(app, 'sim.flywheel', run.flywheelLag, set((r, v) => { r.flywheelLag = v; }), { step: 0.05, min: 0.05 }), 'How long the shooter takes to get most of the way to a new speed. The team\'s PIDF runs against this.'),
      fld('Balls the robot holds', numInput(app, 'sim.capacity', run.capacity ?? Math.max(3, info?.preload ?? 0), set((r, v) => { r.capacity = Math.round(v); }), { step: 1, min: 1, max: 8 })),
    ]),
    fld('Where the webcams are', selectInput('sim.cameras', [['cad', 'Where the CAD puts the C920s'], ['code', 'Where the team code says']], run.cameras, (v) => mutSim(app, (s2) => { s2.run.cameras = v; }))),
    ...cameraDiff(info, run),
    h('div.hint', { text: 'Odometry is perfect, the webcam sees every ball in view whose colour is inside the team\'s ColorRange and whose blob passes the area filter, the intake grabs a ball touching the front bumper, and a ball leaves the shooter every 0.35 s while the transfer runs with the gates open.' }),
  ]));
  body.push(h('div.add-row', {}, [
    h('button.primary', { 'data-key': 'sim.run', text: 'Run simulation', disabled: !ts.ready, onclick: () => runNow(app) }),
  ]));
  const r = app.store.simResult;
  if (r) body.push(resultView(app, r));
  return h('div.card', {}, [h('div.hd', {}, [h('span.chip', { style: { background: '#22d3ee' } }), h('span.title', { text: 'Run the team code' })]), h('div.bd', {}, body)]);
}

function cur(app) {
  const s = simStartPose(app.store);
  const b = app.store.derived().resolved.frame.pose(s.x, s.y, displayDeg(s.h));
  return { x: roundTo(b.x, 0.01), y: roundTo(b.y, 0.01), h: roundTo(displayDeg(b.h), 0.1) };
}

export function runNow(app) {
  try {
    const t0 = performance.now();
    const r = simulate(simConfig(app));
    r.ms = performance.now() - t0;
    app.store.setSimResult(r);
    if (!r.ok) toast(`Simulation failed: ${r.error}`);
  } catch (e) {
    app.store.setSimResult({ ok: false, error: e.message });
  }
}

const EVENT_LABEL = { state: 'state', intake: 'picked up', shot: 'shot', outtake: 'pushed out', canceled: 'canceled', crash: 'crashed', start: 'start' };

function resultView(app, r) {
  if (!r.ok) return h('div.warnbox', { text: `${r.stage ? `${r.stage}: ` : ''}${r.error}` });
  const out = [h('div.section-title', { text: `Result · simulated in ${Math.round(r.ms || 0)} ms` })];
  for (const line of summarize(r)) out.push(h('div.stat', { text: line }));
  if (r.crash) out.push(h('div.warnbox', {}, [h('b', { text: 'The code threw an exception: ' }), h('pre.code.small', { text: r.crash })]));
  if (r.missingHardware?.length) out.push(h('div.issue.warn', {}, [h('span.dot.warn'), h('span', { text: `The simulator has no stand-in for: ${r.missingHardware.join(', ')}` })]));
  const spans = stateSpans(r).filter((s) => s.fsm);
  if (spans.length) out.push(h('div.hint', { text: `States: ${spans.map((s) => `${s.label} ${s.t0.toFixed(1)}–${s.t1.toFixed(1)} s`).join(' · ')}` }));
  const shown = r.events.filter((e) => e.kind in EVENT_LABEL);
  const list = h('div.events');
  for (const e of shown) {
    list.append(h(`button.event.${e.kind}`, { 'data-t': e.t, onclick: () => app.seek(e.t) }, [h('span.t', { text: `${e.t.toFixed(2)} s` }), h('span.k', { text: EVENT_LABEL[e.kind] }), h('span.x', { text: e.text })]));
  }
  out.push(list);
  const f = r.frames[frameIndex(r, app.store.playback.time)];
  if (f) out.push(h('div.hint.mono', { 'data-key': 'sim.now', text: `${f.t.toFixed(2)} s · ${f.state || f.follower} · intake ${f.intake} · transfer ${f.transfer} · ${f.rpm} rpm · ${f.held} held · camera tracks ${f.seen.length}` }));
  return h('div', {}, out);
}

export function renderSimTab(container, app) {
  const ts = teamSim();
  if (!ts.ready && !ts.error && !ts.loading) loadTeamSim();
  container.append(teamCard(app), ballsCard(app), runCard(app));
}

/** a ball dropped by clicking the field (blue frame) */
export function addBallAt(app, x, y) {
  app.store.update((p) => { p.sim.balls.push({ id: uid('ball'), type: app.store.state.ui.ballType || 'pollen', x: roundTo(x, 0.5), y: roundTo(y, 0.5) }); });
  app.store.setSimResult(null);
}

export { cloneDeep };
