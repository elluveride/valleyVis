// The team's own robot code, compiled to JavaScript (teamsim/build.sh), loaded on demand.
// It answers three questions: what the code says (info), where autoRoute() goes, and what the
// robot does on a field with balls on it (simulate).

const BASE = new URL('../assets/teamsim/', import.meta.url);

let mod = null;
let info = null;
let manifest = null;
let error = null;
let loading = null;
const listeners = new Set();
const routes = new Map();

export function teamSim() {
  return { ready: !!mod, loading: !!loading && !mod && !error, error, info, manifest };
}

export function onTeamSim(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function loadTeamSim() {
  if (!loading) {
    loading = (async () => {
      // the manifest is small and says which build is current; the module is named by that build
      const res = await fetch(new URL('manifest.json', BASE), { cache: 'no-cache' });
      if (!res.ok) throw new Error(`no team simulator on this site (${res.status})`);
      manifest = await res.json();
      const build = encodeURIComponent(`${manifest.team?.commit ?? ''}-${manifest.builtAt ?? ''}`);
      mod = await import(new URL(`teamsim.js?b=${build}`, BASE).href);
      info = JSON.parse(mod.info());
      if (!info.ok) throw new Error(info.error);
    })().catch((e) => {
      error = e.message || String(e);
      mod = null;
    }).finally(() => {
      routes.clear();
      for (const fn of listeners) fn();
    });
  }
  return loading;
}

/**
 * DriveSubsystem.autoRoute(start, end) from the team's code, in field coordinates (radians).
 * undefined while the simulator is not loaded; { route: null } when autoRoute finds no way.
 */
export function autoRoute(start, end) {
  if (!mod) return undefined;
  const r6 = (v) => Math.round(v * 1e4) / 1e4;
  const key = [start.x, start.y, start.h, end.x, end.y, end.h].map(r6).join(',');
  if (!routes.has(key)) {
    const out = JSON.parse(mod.autoRoute(JSON.stringify({ sx: start.x, sy: start.y, sh: start.h, ex: end.x, ey: end.y, eh: end.h })));
    routes.set(key, out.ok ? { route: out.route } : { route: null, error: out.error });
    if (routes.size > 400) routes.delete(routes.keys().next().value);
  }
  return routes.get(key);
}

export function simulate(config) {
  if (!mod) throw new Error('the team simulator is not loaded');
  return JSON.parse(mod.simulate(JSON.stringify(config)));
}
