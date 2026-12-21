// Turns a resolved routine into a timeline: when each step runs, where the robot is,
// and when markers / parallel commands fire. Speeds come from Settings → Motion; they are
// estimates (trapezoid profile + curvature cap), not a model of Pedro's Foresight controller.

import { buildPath, deg2rad, normAngle, normSigned } from './geometry.js';
import { makeInterpolator } from './heading.js';
import { planPark } from './park.js';
import { barEffect } from './robotshape.js';

const DS = 0.25; // in between profile samples

function headingVariation(geom, interp, n) {
  let total = 0;
  let prev = interp(geom.paramOfCompletion(0));
  for (let i = 1; i <= n; i++) {
    const h = interp(geom.paramOfCompletion(i / n));
    total += Math.abs(normSigned(h - prev));
    prev = h;
  }
  return total;
}

/** Speed factor (0..1) where consecutive segments meet at an angle: sharp corners ~ stop. */
function jointFactors(geom) {
  const out = [];
  for (let i = 1; i < geom.segs.length; i++) {
    const s = geom.segs[i].startLen / (geom.length || 1);
    const ta = geom.tangentAt(Math.max(0, s - 1e-4));
    const tb = geom.tangentAt(Math.min(1, s + 1e-4));
    out.push({ s, k: Math.max(0, Math.cos(Math.abs(normSigned(tb - ta)))) });
  }
  return out;
}

/**
 * Pedro's mecanum top speed for a drive direction `theta` away from the robot's nose
 * (Mecanum.interpolateVelocity): full forward speed straight ahead, strafe speed sideways,
 * and slower than either on a diagonal.
 */
export function maxAchievableVelocity(motion, theta) {
  const forward = Math.max(1, motion.maxVelForward ?? motion.maxVel ?? 60);
  const strafe = Math.max(1, motion.maxVelStrafe ?? motion.maxVel ?? forward);
  return 1 / (Math.abs(Math.cos(theta)) / forward + Math.abs(Math.sin(theta)) / strafe);
}

/** Trapezoid-ish velocity profile along the path. Returns times[i] at completion s[i]. */
export function profilePath(geom, interp, motion, speedScale = 1) {
  // follow(path, maxSpeed) caps at maxSpeed * max achievable velocity; above 1 it changes nothing
  const scale = Math.min(1, Math.max(0.01, speedScale || 1));
  const accel = Math.max(1, motion.accel);
  const decel = Math.max(1, motion.decel);
  const lateral = Math.max(1, motion.lateralAccel);
  const L = geom.length;
  const turnRate = deg2rad(Math.max(1, motion.turnRate));
  if (L < 1e-6) {
    const dh = headingVariation(geom, interp, 16);
    const dur = dh / turnRate;
    return { duration: dur, s: Float64Array.from([0, 1]), times: Float64Array.from([0, dur]) };
  }
  const n = Math.min(4000, Math.max(3, Math.ceil(L / DS) + 1));
  const ds = L / (n - 1);
  const s = new Float64Array(n);
  const v = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    s[i] = i / (n - 1);
    const theta = geom.tangentAt(s[i]) - interp(geom.paramOfCompletion(s[i]));
    const top = maxAchievableVelocity(motion, theta) * scale;
    const k = geom.curvatureAt(s[i]);
    v[i] = k > 1e-6 ? Math.min(top, Math.sqrt(lateral / k)) : top;
  }
  for (const joint of jointFactors(geom)) {
    const i = Math.round(joint.s * (n - 1));
    v[i] = Math.min(v[i], v[i] * joint.k);
  }
  v[0] = 0;
  v[n - 1] = 0;
  for (let i = 1; i < n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * accel * ds));
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * decel * ds));
  const times = new Float64Array(n);
  for (let i = 1; i < n; i++) {
    const avg = (v[i] + v[i - 1]) / 2;
    times[i] = times[i - 1] + (avg > 1e-6 ? ds / avg : 0);
  }
  // the robot can't finish before it has turned through the commanded heading change
  const minTurn = headingVariation(geom, interp, 64) / turnRate;
  if (times[n - 1] < minTurn && times[n - 1] > 0) {
    const k = minTurn / times[n - 1];
    for (let i = 0; i < n; i++) times[i] *= k;
  }
  return { duration: times[n - 1], s, times, v };
}

function searchSorted(arr, x) {
  let lo = 0;
  let hi = arr.length - 1;
  if (x <= arr[0]) return 0;
  if (x >= arr[hi]) return hi;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (arr[mid] <= x) lo = mid; else hi = mid;
  }
  return lo;
}

export function completionAtTime(prof, tau) {
  const { times, s } = prof;
  const i = searchSorted(times, tau);
  if (i >= times.length - 1) return s[s.length - 1];
  const span = times[i + 1] - times[i];
  const f = span > 0 ? (tau - times[i]) / span : 0;
  return s[i] + f * (s[i + 1] - s[i]);
}

export function timeAtCompletion(prof, c) {
  const { times, s } = prof;
  const i = searchSorted(s, c);
  if (i >= s.length - 1) return times[times.length - 1];
  const span = s[i + 1] - s[i];
  const f = span > 0 ? (c - s[i]) / span : 0;
  return times[i] + f * (times[i + 1] - times[i]);
}

function pathItem(step, pose, t0, settings) {
  // the previous step may have left the robot with a different heading than declared;
  // the follower starts from where the robot really is
  const motion = settings.motion;
  const prof = profilePath(step.geom, step.interp, motion, step.maxSpeed ?? 1);
  let dur = prof.duration + motion.settle;
  let cut = false;
  if (step.timeout !== null && step.timeout !== undefined && dur > step.timeout) {
    dur = step.timeout;
    cut = true;
  }
  const t1 = t0 + dur;
  const endS = cut ? completionAtTime(prof, step.timeout) : 1;
  const endPt = step.geom.pointAt(endS);
  const endPose = { x: endPt.x, y: endPt.y, h: step.interp(step.geom.paramOfCompletion(endS)) };
  const spans = [];
  for (const c of step.during) {
    // DeadlineCommand: a command that finishes early just ends; the rest are cut when the follow ends
    spans.push({ name: c.name, color: c.color, t0, t1: Number.isFinite(c.duration) ? Math.min(t1, t0 + c.duration) : t1, kind: 'during' });
  }
  for (const m of step.markers) {
    const tm = t0 + timeAtCompletion(prof, m.at);
    if (tm >= t1) continue;
    const end = Math.min(t1, tm + (Number.isFinite(m.cmd.duration) ? m.cmd.duration : Infinity));
    spans.push({ name: m.cmd.name, color: m.cmd.color, t0: tm, t1: end, kind: 'marker', markerId: m.id, at: m.at });
  }
  return {
    item: { stepId: step.id, index: step.index, type: 'path', t0, t1, motion: { kind: 'path', geom: step.geom, interp: step.interp, prof, startPose: pose }, spans, cut },
    pose: endPose,
  };
}

function turnItem(step, pose, t0, settings) {
  const delta = normSigned(step.end.h - pose.h);
  const moveDur = Math.abs(delta) / deg2rad(Math.max(1, settings.motion.turnRate));
  const t1 = t0 + moveDur + settings.motion.settle;
  return {
    item: { stepId: step.id, index: step.index, type: 'turn', t0, t1, motion: { kind: 'turn', from: { ...pose }, delta, moveDur }, spans: [] },
    pose: { x: pose.x, y: pose.y, h: normAngle(pose.h + delta) },
  };
}

/** [{ t, s, bar }]: when a step moves the front bar (flowerRampDown / flowerRampUp), in order */
function barChanges(step, item) {
  const out = [];
  const add = (java, t, s) => { const b = barEffect(java); if (b) out.push({ t, s, bar: b }); };
  const java = (c) => (c && c.ok ? c.lib.java : '');
  for (const c of step.cmds || []) add(java(c), item.t0, 0);
  for (const c of step.during || []) add(java(c), item.t0, 0);
  if (step.type === 'java') add(step.raw?.code ?? step.code ?? '', item.t0, 0);
  const prof = item.motion?.prof;
  for (const m of step.markers || []) {
    const t = prof ? item.t0 + timeAtCompletion(prof, m.at) : item.t0;
    if (t < item.t1 + 1e-9) add(java(m.cmd), t, m.at);
  }
  return out.sort((a, b) => a.t - b.t);
}

function actionItem(step, pose, t0) {
  // Commands.parallel ends when every command has ended; withTimeout ends at whichever comes first
  const durations = step.cmds.map((c) => c.duration);
  const natural = durations.length ? Math.max(...durations) : 0;
  let dur = step.timeout === null || step.timeout === undefined ? natural : Math.min(natural, Math.max(0, step.timeout));
  const forever = !Number.isFinite(dur);
  if (forever) dur = 0;
  const t1 = t0 + dur;
  const spans = step.cmds.map((c) => ({ name: c.name, color: c.color, t0, t1: Number.isFinite(c.duration) ? Math.min(t1, t0 + c.duration) : t1, kind: 'action' }));
  return { item: { stepId: step.id, index: step.index, type: 'action', t0, t1, forever, motion: { kind: 'hold', pose: { ...pose } }, spans }, pose };
}

/** A vision pickup: look, turn and scan, then drive at the ball (see vision.js), as timed parts. */
function visionItem(step, pose, t0, settings) {
  const motion = settings.motion;
  const cam = settings.camera;
  const turnRate = deg2rad(Math.max(1, motion.turnRate));
  const parts = [];
  let t = t0;
  for (const ph of step.plan.phases) {
    if (ph.kind === 'look') {
      const dur = ph.timed ? Math.max(0, cam.lookTime) : 0;
      parts.push({ t0: t, t1: t + dur, motion: { kind: 'hold', pose: { ...ph.pose } } });
      t += dur;
    } else if (ph.kind === 'turn') {
      const moveDur = Math.abs(ph.delta) / turnRate;
      const dur = moveDur + (ph.settle ? motion.settle : 0);
      parts.push({ t0: t, t1: t + dur, motion: { kind: 'turn', from: { ...ph.from }, delta: ph.delta, moveDur } });
      t += dur;
    } else {
      const geom = buildPath([[{ x: ph.from.x, y: ph.from.y }, { x: ph.to.x, y: ph.to.y }]]);
      // facing the ball; with no reach that is undefined at the end, so VisionPickupCmd holds the heading
      const interp = step.reach >= 1 ? makeInterpolator({ k: 'facing', p: ph.target }, geom) : makeInterpolator({ k: 'constant', h: ph.to.h }, geom);
      const prof = profilePath(geom, interp, motion, step.maxSpeed ?? 1);
      const dur = prof.duration + motion.settle;
      parts.push({ t0: t, t1: t + dur, motion: { kind: 'path', geom, interp, prof } });
      t += dur;
    }
  }
  const natural = t - t0;
  const cut = natural > step.timeout;
  const t1 = t0 + Math.min(natural, step.timeout);
  const item = { stepId: step.id, index: step.index, type: 'vision', t0, t1, worstT1: t0 + step.timeout, cut, found: step.plan.found, motion: { kind: 'seq', parts }, spans: [] };
  for (const c of step.during) item.spans.push({ name: c.name, color: c.color, t0, t1: Number.isFinite(c.duration) ? Math.min(t1, t0 + c.duration) : t1, kind: 'during' });
  const endPose = motionPose(item, t1);
  return { item, pose: { x: endPose.x, y: endPose.y, h: endPose.h } };
}

function holdItem(step, pose, t0, dur) {
  return { item: { stepId: step.id, index: step.index, type: step.type, t0, t1: t0 + dur, motion: { kind: 'hold', pose: { ...pose } }, spans: [] }, pose };
}

/** The park legs as [from, to] pairs (see park.js). */
export function parkLegs(from, alliance, settings) {
  return planPark(from, alliance, settings).pairs;
}

function parkPlan(fromPose, t0, settings, alliance) {
  const plan = planPark(fromPose, alliance, settings);
  const legs = plan.pairs.map(([a, b], i) => {
    const geom = buildPath([[{ x: a.x, y: a.y }, { x: b.x, y: b.y }]]);
    const interp = makeInterpolator({ k: 'linear', a: a.h, b: b.h }, geom);
    const prof = profilePath(geom, interp, settings.motion, plan.speeds?.[i] ?? 1);
    return { geom, interp, prof, from: a, to: b };
  });
  let t = t0;
  for (const leg of legs) {
    leg.t0 = t;
    t += leg.prof.duration;
    leg.t1 = t;
  }
  const end = Math.min(t + settings.motion.settle, t0 + settings.match.parkTimeout);
  return { t0, t1: end, cut: t > t0 + settings.match.parkTimeout, legs, jump: plan.jump, corridor: plan.corridor, corners: plan.corners, threshold: plan.threshold, edited: plan.params.edited, errors: plan.params.errors };
}

function motionPose(item, t) {
  const m = item.motion;
  if (m.kind === 'seq') {
    const part = m.parts.find((p) => t < p.t1) || m.parts[m.parts.length - 1];
    return part ? motionPose(part, Math.max(part.t0, Math.min(t, part.t1))) : { ...item.motion.parts?.[0]?.motion?.pose };
  }
  const tau = t - item.t0;
  if (m.kind === 'path') {
    const s = completionAtTime(m.prof, Math.min(tau, m.prof.duration));
    const p = m.geom.pointAt(s);
    return { x: p.x, y: p.y, h: m.interp(m.geom.paramOfCompletion(s)), s };
  }
  if (m.kind === 'turn') {
    const f = m.moveDur > 0 ? Math.min(1, tau / m.moveDur) : 1;
    const e = f * f * (3 - 2 * f);
    return { x: m.from.x, y: m.from.y, h: normAngle(m.from.h + m.delta * e) };
  }
  return { ...m.pose };
}

function parkPose(park, t) {
  const leg = park.legs.find((l) => t < l.t1) || park.legs[park.legs.length - 1];
  const tau = Math.max(0, Math.min(t - leg.t0, leg.prof.duration));
  const s = completionAtTime(leg.prof, tau);
  const p = leg.geom.pointAt(s);
  return { x: p.x, y: p.y, h: leg.interp(leg.geom.paramOfCompletion(s)) };
}

export function simulate(resolved, settings) {
  const items = [];
  const issues = [];
  let pose = { ...resolved.start };
  let t = 0;
  let bar = settings.robot.bar === 'out' ? 'out' : 'in';
  const barStart = bar;
  for (const step of resolved.steps) {
    let r;
    if (step.type === 'path' || step.type === 'autoroute') r = pathItem(step, pose, t, settings);
    else if (step.type === 'turn') r = turnItem(step, pose, t, settings);
    else if (step.type === 'action') r = actionItem(step, pose, t);
    else if (step.type === 'vision') r = visionItem(step, pose, t, settings);
    else if (step.type === 'wait') r = holdItem(step, pose, t, step.seconds);
    else r = holdItem(step, pose, t, step.duration);
    // the front bar: what this step's commands do to it, and from where along the step
    const changes = barChanges(step, r.item);
    r.item.bar = { start: bar, changes };
    for (const c of changes) bar = c.bar;
    items.push(r.item);
    if (r.item.forever) {
      issues.push({ level: 'error', stepId: step.id, msg: 'This action never finishes on its own (a command that runs forever and no timeout). The routine would stall here until the AutoBase timeout — give it a timeout or run it "during" a path.' });
    }
    if (step.type === 'path' && step.geom.length > 0) {
      const jump = Math.hypot(step.start.x - pose.x, step.start.y - pose.y);
      if (jump > 0.5) issues.push({ level: 'warn', stepId: step.id, msg: `Path starts ${jump.toFixed(1)} in from where the robot is.` });
    }
    pose = r.pose;
    t = r.item.t1;
  }
  const routineTotal = t;
  // pickups can take their whole timeout (nothing seen, or a slow approach)
  const worstExtra = items.reduce((a, it) => a + (it.type === 'vision' ? Math.max(0, it.worstT1 - it.t1) : 0), 0);
  const worstTotal = routineTotal + worstExtra;
  if (worstExtra > 0 && worstTotal > settings.match.routineTimeout + 1e-9 && routineTotal <= settings.match.routineTimeout) {
    const first = items.find((it) => it.type === 'vision' && it.worstT1 > it.t1);
    issues.push({ level: 'warn', stepId: first?.stepId ?? null, msg: `If the pickups take their full timeout, the routine runs ${worstTotal.toFixed(2)} s and AutoBase cuts it at ${settings.match.routineTimeout} s.` });
  }
  if (items.some((it) => it.type === 'vision') && !settings.camera.calibrated) {
    issues.push({ level: 'info', stepId: items.find((it) => it.type === 'vision').stepId, msg: 'The camera numbers in Settings → Camera have not been checked yet (the HuskyLens field of view is not published). Run the HuskyLensCheck OpMode from Export → Vision setup, then tick "checked".' });
  }
  const timeout = settings.match.routineTimeout;
  const enforce = settings.match.enforceTimeout !== false;
  const cutAt = enforce ? Math.min(routineTotal, timeout) : routineTotal;
  if (routineTotal > timeout + 1e-9) {
    issues.push({ level: 'warn', stepId: null, msg: `Routine runs ${routineTotal.toFixed(2)} s but AutoBase cuts routine() at ${timeout} s.` });
  }
  const routinePoseAt = (tt) => {
    if (!items.length) return { ...resolved.start, itemIndex: -1 };
    const idx = items.findIndex((it) => tt < it.t1);
    const item = idx < 0 ? items[items.length - 1] : items[idx];
    const tc = Math.max(item.t0, Math.min(tt, item.t1));
    return { ...motionPose(item, tc), itemIndex: idx < 0 ? items.length - 1 : idx };
  };
  let park = null;
  if (settings.match.showPark) {
    const from = routinePoseAt(cutAt);
    park = parkPlan(from, cutAt, settings, resolved.alliance);
    if (park.jump > 1) {
      issues.push({ level: 'warn', stepId: '__park', msg: `The park route starts ${park.jump.toFixed(1)} in away from the robot.` });
    }
    for (const msg of park.errors) issues.push({ level: 'error', stepId: '__park', msg });
    if (park.cut) {
      issues.push({ level: 'warn', stepId: '__park', msg: `The park route needs more than AutoBase's ${settings.match.parkTimeout} s, so the robot stops before it gets there.` });
    }
    if (park.edited) {
      issues.push({ level: 'info', stepId: '__park', msg: 'The park route is edited here. Export → "Park route" and paste it into AutoPaths.java, or the robot keeps driving the old one.' });
    }
  }
  const end = park ? park.t1 : cutAt;
  if (park && end > settings.match.autoLength) {
    issues.push({ level: 'warn', stepId: null, msg: `Routine + park ends at ${end.toFixed(2)} s, past the ${settings.match.autoLength} s autonomous period.` });
  }
  const poseAt = (tt) => {
    if (park && tt >= cutAt) return { ...parkPose(park, tt), itemIndex: -2 };
    return routinePoseAt(Math.min(tt, cutAt));
  };
  /** What is happening at time tt: the step on screen and the commands running right then. */
  const activeAt = (tt) => {
    if (tt >= cutAt - 1e-9) {
      if (park && tt < park.t1) return { phase: 'park', item: null, spans: [] };
      return { phase: 'done', item: null, spans: [] };
    }
    const item = items.find((it) => tt < it.t1) || null;
    if (!item) return { phase: 'done', item: null, spans: [] };
    return { phase: 'routine', item, spans: (item.spans || []).filter((sp) => tt >= sp.t0 && tt < sp.t1) };
  };
  /** 'out' or 'in': where the front bar is at time tt */
  const barAt = (tt) => {
    let b = barStart;
    for (const it of items) {
      if (it.t0 > tt) break;
      b = it.bar.start;
      for (const c of it.bar.changes) if (c.t <= tt) b = c.bar;
    }
    return b;
  };
  return { items, routineTotal, worstTotal, cutAt, park, end, poseAt, activeAt, barAt, barStart, barEnd: bar, issues };
}
