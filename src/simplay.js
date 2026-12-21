// Playback of a team-code simulation (the Sim tab): which run is showing, and where things are at time t.

export const STATE_COLORS = ['#22d3ee', '#a3e635', '#f97316', '#c084fc', '#f472b6', '#facc15', '#34d399', '#60a5fa'];
export const FOLLOWER_COLORS = { follow: '#22d3ee', hold: '#64748b', 'hold-busy': '#94a3b8', idle: '#334155', manual: '#a78bfa', none: '#334155' };

/** The run being played back, if the Sim tab is open and has one. */
export function simPlayback(store) {
  const r = store.simResult;
  return store.state.ui.tab === 'sim' && r && r.ok && r.frames.length ? r : null;
}

export function playEnd(store) {
  const r = simPlayback(store);
  return r ? r.frames[r.frames.length - 1].t : store.derived().sim.end;
}

/** index of the last frame at or before t */
export function frameIndex(r, t) {
  const f = r.frames;
  let lo = 0;
  let hi = f.length - 1;
  if (t <= f[0].t) return 0;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (f[mid].t <= t) lo = mid; else hi = mid - 1;
  }
  return lo;
}

/** the robot's pose at t, between samples */
export function simPose(r, t) {
  const i = frameIndex(r, t);
  const a = r.frames[i];
  const b = r.frames[Math.min(i + 1, r.frames.length - 1)];
  if (b === a || b.t <= a.t) return { x: a.x, y: a.y, h: a.h };
  const u = Math.max(0, Math.min(1, (t - a.t) / (b.t - a.t)));
  const dh = Math.atan2(Math.sin(b.h - a.h), Math.cos(b.h - a.h));
  return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, h: a.h + dh * u };
}

/** runs of the same state (or, without a state machine, the same follower mode) */
export function stateSpans(r) {
  const key = (f) => f.state || `drive:${f.follower}`;
  const spans = [];
  for (const f of r.frames) {
    const k = key(f);
    const last = spans[spans.length - 1];
    if (last && last.key === k) last.t1 = f.t;
    else spans.push({ key: k, label: f.state || ({ follow: 'driving', hold: 'holding', 'hold-busy': 'settling', idle: 'stopped', manual: 'manual', none: '' }[f.follower] ?? f.follower), t0: f.t, t1: f.t, fsm: !!f.state, follower: f.follower });
  }
  for (let i = 0; i + 1 < spans.length; i++) spans[i].t1 = spans[i + 1].t0;
  return spans;
}

export function stateColor(r, label, fsmStates = []) {
  const i = fsmStates.indexOf(label);
  return i >= 0 ? STATE_COLORS[i % STATE_COLORS.length] : null;
}

/** what a run means, in a few lines (for the Sim tab) */
export function summarize(r) {
  const ev = (k) => r.events.filter((e) => e.kind === k);
  const lines = [];
  const picked = ev('intake').length;
  const shot = ev('shot').length;
  lines.push(`${(r.frames[r.frames.length - 1]?.t ?? 0).toFixed(1)} s · ${picked} picked up · ${shot} shot`);
  // the OpMode stopping at the end cancels whatever is still running: not news
  const endT = r.frames[r.frames.length - 1]?.t ?? Infinity;
  const canceled = ev('canceled').filter((c) => c.t < endT - 0.05);
  for (const c of canceled) {
    const f = r.frames[frameIndex(r, c.t)];
    lines.push(`At ${c.t.toFixed(2)} s the scheduler canceled ${c.text}${f?.state ? ` (the state machine was in ${f.state})` : ''}. A command scheduled while another holds the same subsystem cancels it: anything after that point did not run.`);
  }
  const noRoute = ev('noroute');
  if (noRoute.length) {
    const first = noRoute[0];
    lines.push(`${noRoute.length === 1 ? 'Once' : `${noRoute.length} times`} the team's autoRoute found no way and returned null (first at ${first.t.toFixed(2)} s: ${first.text}), so the GoToCmd or TrackCmd that asked did nothing. It does this when the start or the target is inside an obstacle's box with the robot's size and SAFETY_MARGIN.`);
  }
  const states = new Set(r.frames.map((f) => f.state).filter(Boolean));
  if (states.size === 1 && r.frames.some((f) => f.seen?.length)) {
    lines.push(`The webcam tracked a ball, but the state machine never left ${[...states][0]}: the team's code threw the ball out (DetectionFactory's filterForSide drops balls near the midline, on the other alliance's half).`);
  }
  // long stretches of doing nothing while balls are still out
  let idleFrom = null;
  for (const f of r.frames) {
    const idle = f.follower === 'idle' || f.follower === 'none';
    if (idle && idleFrom === null) idleFrom = f.t;
    if ((!idle || f === r.frames[r.frames.length - 1]) && idleFrom !== null) {
      if (f.t - idleFrom >= 4 && f.onField.length) lines.push(`From ${idleFrom.toFixed(1)} s the robot sat still for ${(f.t - idleFrom).toFixed(1)} s with ${f.onField.length} ball${f.onField.length === 1 ? '' : 's'} still on the field.`);
      idleFrom = null;
    }
  }
  return lines;
}
