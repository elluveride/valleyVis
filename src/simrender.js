// Field drawing for the Sim tab: the balls you placed, the team's obstacles, and a run of the
// team's own code (robot, the path the follower is on, what the webcam tracked).

import { frameIndex, simPlayback, simPose } from './simplay.js';
import { teamSim } from './teamsim.js';
import { cadMounts, usesCad } from './robotshape.js';

const BALL_COLOR = { pollen: '#facc15', ours: null, theirs: null };
const TYPE_ID = { 1: 'pollen', 2: 'blue', 3: 'red' };
const RADIUS = { pollen: 1.4, nectar: 1.8 };

/** ball type in the scenario → what it is on the field for this alliance */
export function ballField(type, alliance) {
  if (type === 'pollen') return { id: 1, color: '#facc15', r: RADIUS.pollen };
  const blue = (type === 'ours') === (alliance === 'blue');
  return { id: blue ? 2 : 3, color: blue ? '#3b82f6' : '#ef4444', r: RADIUS.nectar };
}

function ballFill(id) {
  return id === 1 ? '#facc15' : id === 2 ? '#3b82f6' : '#ef4444';
}

function drawBall(ctx, view, p, r, fill, opts = {}) {
  const s = view.toScreen(p);
  const rp = Math.max(3.5, r * view.k);
  ctx.save();
  ctx.globalAlpha = opts.alpha ?? 1;
  ctx.fillStyle = fill;
  ctx.strokeStyle = opts.stroke || '#0b0f17';
  ctx.lineWidth = opts.width || 1.25;
  ctx.beginPath();
  ctx.arc(s.x, s.y, rp, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  return { s, rp };
}

/** what the webcam can see from a pose: the floor patch where a pollen ball is big enough to pass the area filter */
export function webcamFootprint(cam, pose) {
  if (!cam) return [];
  const rad = (d) => (d * Math.PI) / 180;
  const W = cam.width || 640;
  const H = cam.height || 360; // image height in pixels (heightOnRobot is the mount height)
  const ballZ = RADIUS.pollen;
  const fx = W / 2 / Math.tan(rad(cam.hFov) / 2);
  const fy = H / 2 / Math.tan(rad(cam.vFov) / 2);
  const maxDepth = cam.minArea ? (fy * ballZ) / Math.sqrt(cam.minArea / Math.PI) : 120;
  const h = pose.h;
  const cx = pose.x + cam.forward * Math.cos(h) + cam.right * Math.sin(h);
  const cy = pose.y + cam.forward * Math.sin(h) - cam.right * Math.cos(h);
  const yaw = h + rad(cam.direction);
  const tilt = rad(cam.tilt);
  const f = [Math.cos(yaw) * Math.cos(tilt), Math.sin(yaw) * Math.cos(tilt), -Math.sin(tilt)];
  const r = [Math.sin(yaw), -Math.cos(yaw), 0];
  const dn = [-Math.cos(yaw) * Math.sin(tilt), -Math.sin(yaw) * Math.sin(tilt), -Math.cos(tilt)];
  const border = [];
  const n = 12;
  for (let i = 0; i <= n; i++) border.push([(W * i) / n, H]);
  for (let i = n; i >= 0; i--) border.push([W, (H * i) / n]);
  for (let i = n; i >= 0; i--) border.push([(W * i) / n, 0]);
  for (let i = 0; i <= n; i++) border.push([0, (H * i) / n]);
  const pts = [];
  for (const [u, v] of border) {
    const a = (u - W / 2) / fx;
    const b = (v - H / 2) / fy;
    const d = [f[0] + a * r[0] + b * dn[0], f[1] + a * r[1] + b * dn[1], f[2] + a * r[2] + b * dn[2]];
    let t = d[2] < -1e-9 ? (ballZ - cam.heightOnRobot) / d[2] : Infinity;
    t = Math.min(t, maxDepth);
    pts.push({ x: cx + d[0] * t, y: cy + d[1] * t });
  }
  return pts;
}

export function drawSimScene(ctx, view, store, handles, H) {
  const { state, playback } = store;
  const { ui } = state;
  const d = store.derived();
  const frame = d.resolved.frame;
  const ts = teamSim();
  const info = ts.info;
  const robot = usesCad(state.settings) ? state.settings : { robot: { shape: 'box', length: info?.robot.length ?? state.settings.robot.length, width: info?.robot.width ?? state.settings.robot.width } };
  const cams = simCameras(info, state.project.sim.run);
  const scenario = state.project.sim;
  const run = simPlayback(store);
  const allianceColor = H.ALLIANCE[ui.alliance];

  // the team's obstacles (what autoRoute steers around) and the corners it aims for
  if (info?.obstacles) {
    ctx.save();
    for (const box of info.obstacles.collisions) {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
      ctx.strokeStyle = 'rgba(248, 113, 113, 0.9)';
      ctx.lineWidth = 1.5;
      H.poly(ctx, view, box.map(([x, y]) => ({ x, y })));
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(248, 113, 113, 0.7)';
    for (const box of info.obstacles.safe) {
      for (const [x, y] of box) {
        const s = view.toScreen({ x, y });
        ctx.beginPath();
        ctx.arc(s.x, s.y, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  if (run) {
    const t = playback.time;
    const i = frameIndex(run, t);
    const fr = run.frames[i];
    // where it went, and where it is going
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    run.frames.forEach((f, k) => { const s = view.toScreen(f); if (k === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y); });
    ctx.stroke();
    ctx.strokeStyle = allianceColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let k = 0; k <= i; k++) { const s = view.toScreen(run.frames[k]); if (k === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y); }
    ctx.stroke();
    if (fr.seg >= 0 && run.segments[fr.seg]) {
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      run.segments[fr.seg].forEach(([x, y], k) => { const s = view.toScreen({ x, y }); if (k === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y); });
      ctx.stroke();
    }
    ctx.restore();
    // balls still on the field at this moment
    const on = new Set(fr.onField);
    for (const b of run.balls) {
      if (!on.has(b.id)) continue;
      drawBall(ctx, view, b, b.type === 1 ? RADIUS.pollen : RADIUS.nectar, ballFill(b.type));
    }
    // what the camera pipeline thinks is there (getFilteredBalls)
    for (const [x, y, id, color] of fr.seen) {
      const { s, rp } = drawBall(ctx, view, { x, y }, color === 1 ? RADIUS.pollen : RADIUS.nectar, 'rgba(0,0,0,0)', { stroke: '#ffffff', width: 2 });
      if (ui.view.labels) H.drawLabel(ctx, { x: s.x + rp - 6, y: s.y }, `#${id}`, '#e5e7eb');
    }
    const pose = simPose(run, t);
    for (const cam of cams) drawCamera(ctx, view, cam, pose, H);
    H.drawRobot(ctx, view, pose, robot, { stroke: '#ffffff', fill: `${allianceColor}66`, width: 2, nose: true });
    if (fr.held) {
      const s = view.toScreen(pose);
      H.drawLabel(ctx, s, `${fr.held} held`, '#facc15', 18);
    }
    return;
  }

  // no run yet: the scenario you are setting up
  scenario.balls.forEach((b, idx) => {
    const fb = ballField(b.type, ui.alliance);
    const p = frame.point(b.x, b.y);
    const { s, rp } = drawBall(ctx, view, p, fb.r, fb.color);
    handles.push({ kind: 'simBall', index: idx, x: s.x, y: s.y, r: Math.max(9, rp + 3) });
  });
  const start = simStartPose(store);
  if (start) {
    for (const cam of cams) drawCamera(ctx, view, cam, start, H);
    H.drawRobot(ctx, view, start, robot, { stroke: allianceColor, dash: [4, 3], width: 1.5, nose: true });
    if (scenario.run.what === 'fsm') {
      const s = view.toScreen(start);
      H.handle(ctx, s, 'circle', allianceColor, 6);
      handles.push({ kind: 'simStart', x: s.x, y: s.y, r: 9 });
      const knob = H.headingKnob(view, start, robot);
      H.drawKnob(ctx, knob, allianceColor);
      handles.push({ kind: 'simStartHeading', x: knob.x, y: knob.y, r: 8 });
      if (ui.view.labels) H.drawLabel(ctx, s, 'start', '#e5e7eb');
    }
  }
}

/** the team code's webcams, moved to where the CAD puts them when the run says so */
export function simCameras(info, run) {
  const code = (info?.cameras || [info?.camera]).filter(Boolean);
  if (run?.cameras === 'code') return code;
  const mounts = cadMounts(code);
  return code.map((c) => {
    const m = mounts.find((x) => x.name === c.name);
    return m ? { ...c, forward: m.forward, right: m.right, heightOnRobot: m.height, tilt: m.tilt, direction: m.direction } : c;
  });
}

function drawCamera(ctx, view, cam, pose, H) {
  const pts = webcamFootprint(cam, pose);
  if (pts.length < 3) return;
  ctx.save();
  ctx.fillStyle = 'rgba(34, 211, 238, 0.10)';
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)';
  ctx.setLineDash([4, 3]);
  ctx.lineWidth = 1;
  H.poly(ctx, view, pts);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** field-frame start pose for the Sim tab: the scenario's own, or the routine's start (FSM runs) */
export function simStartPose(store) {
  const { project } = store.state;
  const d = store.derived();
  const run = project.sim.run;
  if (run.what !== 'fsm') return null;
  if (run.start) return d.resolved.frame.pose(run.start.x, run.start.y, run.start.h);
  return d.resolved.start;
}

export { TYPE_ID };
