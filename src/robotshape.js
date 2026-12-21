// The robot's footprint on the field: the CAD outline (front bar out or in) or the plain L x W box.
import { ROBOT_CAD } from './robotcad.js';

export { ROBOT_CAD };

function place(pose, local) {
  const c = Math.cos(pose.h);
  const s = Math.sin(pose.h);
  return local.map(([fx, fy]) => ({ x: pose.x + fx * c - fy * s, y: pose.y + fx * s + fy * c }));
}

export function boxLocal(L, W) {
  return [[L / 2, W / 2], [L / 2, -W / 2], [-L / 2, -W / 2], [-L / 2, W / 2]];
}

export const usesCad = (settings) => settings.robot.shape === 'cad';

/** what a piece of Java does to the front bar: 'out' (flowerRampDown), 'in' (flowerRampUp) or null */
export function barEffect(java) {
  const src = String(java || '');
  const down = src.lastIndexOf('flowerRampDown');
  const up = src.lastIndexOf('flowerRampUp');
  if (down < 0 && up < 0) return null;
  return down > up ? 'out' : 'in';
}

/** the outline in the robot frame (x forward, y left, inches) */
export function footprintLocal(settings, bar = settings.robot.bar) {
  if (!usesCad(settings)) return boxLocal(settings.robot.length, settings.robot.width);
  return ROBOT_CAD.outline[bar === 'out' ? 'out' : 'in'];
}

export function robotFootprint(pose, settings, bar) {
  return place(pose, footprintLocal(settings, bar));
}

function hull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => {
    const out = [];
    for (const q of list) {
      while (out.length > 1 && cr(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop();
      out.push(q);
    }
    return out.slice(0, -1);
  };
  return [...half(p), ...half(p.reverse())];
}

const HULLS = { out: hull(ROBOT_CAD.outline.out), in: hull(ROBOT_CAD.outline.in) };

/**
 * What the keep-out and wall checks test: the outline's convex hull (the robot can't be closer
 * than that to anything that fits in a notch), which keeps an 80-step check fast.
 */
export function robotCheckPoly(pose, settings, bar = settings.robot.bar) {
  if (!usesCad(settings)) return place(pose, boxLocal(settings.robot.length, settings.robot.width));
  return place(pose, HULLS[bar === 'out' ? 'out' : 'in']);
}

/** how far the footprint reaches in front of the robot centre */
export function frontReach(settings, bar = settings.robot.bar) {
  return usesCad(settings) ? ROBOT_CAD.extent[bar === 'out' ? 'out' : 'in'].front : settings.robot.length / 2;
}

/** one CAD part's rectangle on the field */
export function partPoly(pose, p) {
  return place(pose, [[p.x1, p.y1], [p.x1, p.y0], [p.x0, p.y0], [p.x0, p.y1]]);
}

/**
 * The CAD's camera mounts matched to the team code's cameras by which way they face, as the
 * simulator takes them: [{ name, forward, right, height, tilt, direction }].
 */
export function cadMounts(codeCameras) {
  const out = [];
  const diff = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
  for (const cam of codeCameras || []) {
    const best = [...ROBOT_CAD.cameras].sort((a, b) => diff(a.direction, cam.direction || 0) - diff(b.direction, cam.direction || 0))[0];
    if (best && diff(best.direction, cam.direction || 0) < 45) out.push({ name: cam.name, forward: best.forward, right: best.right, height: best.height, tilt: best.tilt, direction: best.direction });
  }
  return out;
}
