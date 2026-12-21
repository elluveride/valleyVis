// Java export: ValleyLib 2.0.0 PedroAutoDsl + Pedro Pathing 3.0.1 paths, in the style of
// team2844simple/autos (PoseFactory f = field(); blue design frame, mirrored for red).

import { fillTemplate, fmtNum, javaValue } from './expr.js';
import { parkJava } from './park.js';
import { namedEndPose } from './poses.js';
import { symbolTable } from './resolve.js';
import { visionSetup } from './visionJava.js';

const JAVA_KEYWORDS = new Set('abstract assert boolean break byte case catch char class const continue default do double else enum extends final finally float for goto if implements import instanceof int interface long native new package private protected public return short static strictfp super switch synchronized this throw throws transient try void volatile while true false null var record yield'.split(' '));

export function javaIdent(name, fallback = 'value') {
  const words = String(name || '').replace(/[^A-Za-z0-9_ ]+/g, ' ').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return fallback;
  let id = words.map((w, i) => (i === 0 ? w.charAt(0).toLowerCase() + w.slice(1) : w.charAt(0).toUpperCase() + w.slice(1))).join('');
  if (/^[0-9]/.test(id)) id = `_${id}`;
  if (JAVA_KEYWORDS.has(id)) id = `${id}_`;
  return id;
}

export function javaClassName(name, fallback = 'GeneratedRoutine') {
  const id = javaIdent(name, fallback);
  return id.charAt(0).toUpperCase() + id.slice(1);
}

function makeNames(reserved) {
  const used = new Set(reserved);
  return (wanted, fallback) => {
    const base = javaIdent(wanted, fallback);
    let id = base;
    let k = 2;
    while (used.has(id)) id = `${base}${k++}`;
    used.add(id);
    return id;
  };
}

function splitList(s) {
  return String(s || '').split(/[\n,;]+/).map((x) => x.trim().replace(/^import\s+/, '')).filter(Boolean);
}

function paramJava(raw, def) {
  const n = Number(raw);
  if (raw === undefined || raw === null || raw === '') return paramJava(def, def);
  if (!Number.isFinite(n)) return String(raw);
  const wantsDouble = String(def).includes('.') || !Number.isInteger(n);
  return wantsDouble ? fmtNum(n) : String(n);
}

function statements(code) {
  return String(code || '').split('\n').map((l) => l.trim()).filter(Boolean);
}

export function createContext(project, settings, resolvedBlue) {
  const { java } = symbolTable(settings);
  return {
    project,
    settings,
    resolved: resolvedBlue,
    jv: (v) => javaValue(v, java),
    imports: new Set(),
    warnings: [],
    usesMarkers: false,
    usesJointSafe: false,
    // plain AutoDsl: ValleyLib's AutoDsl.auto(...) driving Pedro's Follower directly
    plain: settings.code.builder === 'autoDsl',
    usesFollow: false,
    usesFollowSpeed: false,
    usesTurn: false,
    name: makeNames(['f', 'b', 'subsystems', 'robot', 'reached', 'jointSafe', 'start', 'startingPose', 'routine', 'field', 'alliance', 'target', 'here', 'follow', 'turnTo', 'pathDone', 'follower']),
  };
}

function useImport(ctx, ...list) {
  for (const i of list) if (i) ctx.imports.add(i);
}

function poseOf(ctx, x, y, h) {
  return `f.of(${ctx.jv(x)}, ${ctx.jv(y)}, ${ctx.jv(h)})`;
}

/** A library command as a Java expression of type Command. */
export function commandExpr(ref, ctx) {
  const lib = (ctx.settings.commands || []).find((c) => c.id === ref?.lib);
  if (!lib) {
    ctx.warnings.push(`Unknown command "${ref?.lib}" was left as a TODO.`);
    return `Commands.none() /* TODO unknown command "${ref?.lib}" */`;
  }
  useImport(ctx, ...splitList(lib.imports));
  const values = {};
  for (const p of lib.params || []) values[p.key] = paramJava(ref.params?.[p.key], p.default);
  const code = fillTemplate(lib.java, values).trim();
  if (lib.type === 'instant') {
    useImport(ctx, 'com.vcs.valleylib.core.command.Commands');
    const lines = statements(code);
    return lines.length === 1 ? `Commands.runOnce(() -> { ${lines[0]} })` : `Commands.runOnce(() -> {\n${lines.map((l) => `    ${l}`).join('\n')}\n})`;
  }
  return code;
}

function instantBody(ref, ctx) {
  const lib = (ctx.settings.commands || []).find((c) => c.id === ref?.lib);
  useImport(ctx, ...splitList(lib.imports));
  const values = {};
  for (const p of lib.params || []) values[p.key] = paramJava(ref.params?.[p.key], p.default);
  return statements(fillTemplate(lib.java, values));
}

function indentBlock(text, pad) {
  return text.split('\n').map((l, i) => (i === 0 ? l : pad + l)).join('\n');
}

function argList(args, pad) {
  return args.map((a) => `\n${pad}${indentBlock(a, pad)}`).join(',');
}

/* ---------------- headings ---------------- */

function headingPose(which, deg, pathCtx, ctx) {
  if (which === 'end') return pathCtx.endVar;
  if (which === 'custom') return poseOf(ctx, pathCtx.endX, pathCtx.endY, deg ?? 0);
  return pathCtx.startVar;
}

function pieceInterp(p, pathCtx, ctx) {
  switch (p.mode) {
    case 'constant': return `Interpolator.constant(${headingPose(p.hold || 'start', p.deg, pathCtx, ctx)})`;
    case 'linear': {
      const fn = p.long ? 'longLinear' : 'linear';
      return `Interpolator.${fn}(${headingPose(p.from || 'start', p.fromDeg, pathCtx, ctx)}, ${headingPose(p.to || 'end', p.toDeg, pathCtx, ctx)})`;
    }
    case 'tangent': return 'Interpolator.tangent';
    case 'reverseTangent': return 'Interpolator.tangent.reverse()';
    case 'facing': return `Interpolator.facingPoint(${poseOf(ctx, p.x ?? 72, p.y ?? 72, 0)})`;
    default: return `Interpolator.constant(${pathCtx.startVar})`;
  }
}

function piecewiseSuffix(pieces, pathCtx, ctx, pad) {
  useImport(ctx, 'com.pedropathing.paths.interpolator.Interpolator');
  const inner = `${pad}        `;
  const lines = pieces.map((p) => `\n${inner}.until(${fmtNum(Number(p.until))}, ${pieceInterp(p, pathCtx, ctx)})`).join('');
  if (pathCtx.multiSegment) {
    // Pedro 3.0.1 throws on ~1 in 9 multi-segment paths with a piecewise heading (rounding at the joints)
    ctx.usesJointSafe = true;
    return `\n${pad}.heading(jointSafe(Interpolator.piecewise()${lines}))`;
  }
  return `\n${pad}.heading(Interpolator.piecewise()${lines})`;
}

export function headingSuffix(heading, pathCtx, ctx, pad) {
  const h = heading || { mode: 'linear' };
  const s = pathCtx.startVar;
  const e = pathCtx.endVar;
  switch (h.mode) {
    case 'tangent': return `\n${pad}.tangent()`;
    case 'reverseTangent': return `\n${pad}.reverseTangent()`;
    case 'constant': return `\n${pad}.constant(${headingPose(h.hold || 'start', h.deg, pathCtx, ctx)})`;
    case 'facing': return `\n${pad}.facingPoint(${poseOf(ctx, h.x ?? 72, h.y ?? 72, 0)})`;
    case 'piecewise': return piecewiseSuffix(h.pieces || [], pathCtx, ctx, pad);
    case 'linear':
    default: {
      const endT = Number(h.endT ?? 1);
      if (h.long) {
        const pieces = endT < 1 && endT > 0
          ? [{ until: endT, mode: 'linear', from: 'start', to: 'end', long: true }, { until: 1, mode: 'constant', hold: 'end' }]
          : null;
        if (pieces) return piecewiseSuffix(pieces, pathCtx, ctx, pad);
        useImport(ctx, 'com.pedropathing.paths.interpolator.Interpolator');
        return `\n${pad}.heading(Interpolator.longLinear(${s}, ${e}))`;
      }
      if (endT < 1 && endT > 0) {
        if (pathCtx.multiSegment) {
          // Path.linear(start, end, endT) builds a piecewise internally, so it needs the same guard
          return piecewiseSuffix([{ until: endT, mode: 'linear', from: 'start', to: 'end' }, { until: 1, mode: 'constant', hold: 'end' }], pathCtx, ctx, pad);
        }
        return `\n${pad}.linear(${s}, ${e}, ${fmtNum(endT)})`;
      }
      return `\n${pad}.linear(${s}, ${e})`;
    }
  }
}

/* ---------------- steps ---------------- */

const POSE_PAD = '        '; // statements inside routine()
const B_PAD = '            '; // statements inside the PedroAutoDsl lambda

/** Token for "this path" in builder lines; each layout swaps in its own way of naming a path. */
const pathRef = (name) => `\u0001${name}\u0001`;
const renderPathRefs = (text, fn) => text.replace(/\u0001(\w+)\u0001/g, (m, name) => fn(name));

function addPose(state, name, expr) {
  state.poses.push(`Pose ${name} = ${expr};`);
  state.poseDefs.push({ name, expr });
}

function ensureStartVar(ctx, state, wanted) {
  if (state.cur.var) return state.cur.var;
  const v = ctx.name(wanted, 'pathStart');
  addPose(state, v, poseOf(ctx, state.cur.x, state.cur.y, state.cur.h));
  state.cur.var = v;
  return v;
}

function markerSequence(m, step, ctx) {
  const geom = ctx.resolved?.steps.find((s) => s.id === step.id)?.geom;
  const at = Math.min(Math.max(Number(m.at) || 0, 0), 1);
  const loc = geom ? geom.localCompletion(at) : { index: 0, completion: at };
  // inches left in that segment when the marker should fire (Pedro's own segment length)
  const segLen = geom ? geom.segs[loc.index].length : 0;
  const remaining = Math.max(0, (1 - loc.completion) * segLen);
  if (at >= 0.98) ctx.warnings.push(`Marker at ${(at * 100).toFixed(0)}% of "${step.name}" may never fire: the follow can finish (and cut the marker) before completion reaches it. Use an action step after the path instead.`);
  ctx.usesMarkers = true;
  useImport(ctx, 'com.vcs.valleylib.core.command.Commands');
  const cmd = commandExpr(m.cmd, ctx);
  return `Commands.sequence(\n    Commands.waitUntil(() -> reached(${loc.index}, ${fmtNum(remaining, 2)})),\n    ${indentBlock(cmd, '    ')})`;
}

/** AutoDsl: the Command that follows a path (the generated follow() helper, or the team's own). */
function plainFollow(ctx, ref, speed, stepName) {
  const code = ctx.settings.code;
  const tpl = String(code.followCmd || '').trim();
  if (!tpl) {
    ctx.usesFollow = true;
    if (speed) ctx.usesFollowSpeed = true;
    return speed ? `follow(${ref}, ${speed})` : `follow(${ref})`;
  }
  useImport(ctx, ...splitList(code.followImports));
  if (speed && !/\{speed\}/.test(tpl)) ctx.warnings.push(`"${stepName}" has a speed limit, but your follow command has no {speed}, so it runs at full speed.`);
  return fillTemplate(tpl, { path: ref, speed: speed ?? '1.0', follower: code.follower, drive: code.drive });
}

function genPath(step, ctx, state) {
  const segs = step.segments || [];
  if (!segs.length) {
    state.builder.push('// (skipped an empty path)');
    return;
  }
  useImport(ctx, 'com.pedropathing.api.Paths', 'com.pedropathing.paths.Path');
  const pathName = ctx.name(step.name, 'path');
  // after a pickup nobody knows where the robot is until it gets there: build the path when it starts
  const runtime = !!state.cur.runtime;
  const startVar = runtime ? 'here' : ensureStartVar(ctx, state, `${pathName}Start`);
  const last = segs[segs.length - 1];
  const endVar = ctx.name(step.endName || `${pathName}End`, 'pathEnd');
  const named = namedEndPose(step, ctx.settings);
  addPose(state, endVar, named && named.java && named.ph !== null
    ? named.java.trim().replace(/;$/, '')
    : poseOf(ctx, last.end.x, last.end.y, step.endH ?? 0));
  let prev = startVar;
  const joints = [];
  const segExprs = segs.map((seg, i) => {
    let to = endVar;
    if (i < segs.length - 1) {
      to = ctx.name(`${pathName} joint ${i + 1}`, 'joint');
      const expr = poseOf(ctx, seg.end.x, seg.end.y, 0);
      state.poses.push(`Pose ${to} = ${expr};`);
      joints.push({ name: to, expr });
    }
    const controls = seg.type === 'curve' ? seg.controls || [] : [];
    const expr = controls.length
      ? `Paths.curve(${[prev, ...controls.map((c) => poseOf(ctx, c.x, c.y, 0)), to].join(', ')})`
      : `Paths.line(${prev}, ${to})`;
    prev = to;
    return expr;
  });
  const cont = `${POSE_PAD}        `;
  const body = segExprs.length === 1
    ? segExprs[0]
    : `Paths.path(${segExprs.map((e) => `\n${cont}    ${e}`).join(',')})`;
  const pathCtx = { startVar, endVar, endX: last.end.x, endY: last.end.y, multiSegment: segs.length > 1, name: pathName };
  const suffix = headingSuffix(step.heading, pathCtx, ctx, cont);
  const drive = ctx.settings.code.drive;
  if (runtime) {
    useImport(ctx, 'java.util.function.Supplier', ctx.settings.code.goToImport);
    const deeper = (t) => t.replace(/\n/g, '\n    ');
    state.paths.push([
      `// starts wherever the robot is when it gets here (after the pickup)`,
      `${POSE_PAD}Supplier<Path> ${pathName} = () -> {`,
      `${POSE_PAD}    Pose here = ${drive}.getPose();`,
      `${POSE_PAD}    return ${deeper(body)}${deeper(suffix)};`,
      `${POSE_PAD}};`,
    ].join('\n'));
    if ((step.markers || []).some((m) => (ctx.resolved?.steps.find((st) => st.id === step.id)?.geom?.localCompletion(Number(m.at) || 0).index ?? 1) === 0)) {
      ctx.warnings.push(`"${step.name}" starts wherever the pickup left the robot, so a marker on its first segment fires by distance left as measured in the preview: close, not exact.`);
    }
  } else {
    state.paths.push(`Path ${pathName} = ${body}${suffix};`);
  }
  state.pathDefs.push({ name: pathName, start: startVar, end: endVar, joints, body, suffix, runtime });

  const speed = step.maxSpeed === null || step.maxSpeed === undefined || step.maxSpeed === '' ? null : ctx.jv(step.maxSpeed);
  const during = (step.during || []).map((r) => commandExpr(r, ctx));
  const markers = (step.markers || []).map((m) => markerSequence(m, step, ctx));
  const hasTimeout = !(step.timeout === null || step.timeout === undefined || step.timeout === '');
  const ref = pathRef(pathName);
  if (ctx.plain) {
    let expr = plainFollow(ctx, ref, speed, pathName);
    if (hasTimeout) expr += `\n        .withTimeout(${ctx.jv(step.timeout)})`;
    const parallel = [...during, ...markers];
    if (parallel.length) expr += `\n        .deadlineWith(${argList(parallel, '                ')})`;
    state.builder.push(`b.command(${expr});`);
  } else if (runtime) {
    let expr = `new GoToCmd(${drive}, ${ref}${speed ? `, ${speed}` : ''})`;
    if (hasTimeout) expr += `\n        .withTimeout(${ctx.jv(step.timeout)})`;
    const parallel = [...during, ...markers];
    if (parallel.length) expr += `\n        .deadlineWith(${argList(parallel, '                ')})`;
    state.builder.push(`b.command(${expr});`);
  } else if (!during.length && !markers.length && !hasTimeout) {
    state.builder.push(speed ? `b.follow(${ref}, ${speed});` : `b.follow(${ref});`);
  } else {
    let expr = `${drive}.follow(${ref}${speed ? `, ${speed}` : ''})`;
    if (hasTimeout) expr += `\n        .withTimeout(${ctx.jv(step.timeout)})`;
    const parallel = [...during, ...markers];
    if (parallel.length) expr += `\n        .deadlineWith(${argList(parallel, '                ')})`;
    state.builder.push(`b.command(${expr});`);
  }
  state.cur = { var: endVar, x: last.end.x, y: last.end.y, h: step.endH ?? 0 };
}

function genAction(step, ctx, state) {
  const cmds = step.cmds || [];
  if (step.label) state.builder.push(`// ${step.label}`);
  if (!cmds.length) {
    state.builder.push('// (empty action)');
    return;
  }
  const hasTimeout = !(step.timeout === null || step.timeout === undefined || step.timeout === '');
  const libOf = (r) => (ctx.settings.commands || []).find((c) => c.id === r.lib);
  if (cmds.length === 1 && !hasTimeout && libOf(cmds[0])?.type === 'instant') {
    const lines = instantBody(cmds[0], ctx);
    if (ctx.plain) {
      // AutoDsl's b.run(...), like hand-written routines; one statement stays on one line
      const one = lines.length === 1 && /;$/.test(lines[0]) && !/^(if|for|while|return|try|do|switch)\b/.test(lines[0]);
      state.builder.push(one ? `b.run(() -> ${lines[0].replace(/;$/, '')});` : `b.run(() -> {\n${lines.map((l) => `    ${l}`).join('\n')}\n});`);
      return;
    }
    state.builder.push(`b.doInstant(() -> {\n${lines.map((l) => `    ${l}`).join('\n')}\n});`);
    return;
  }
  const exprs = cmds.map((r) => commandExpr(r, ctx));
  if (cmds.length === 1) {
    state.builder.push(hasTimeout ? `b.command(${exprs[0]}.withTimeout(${ctx.jv(step.timeout)}));` : `b.command(${exprs[0]});`);
    return;
  }
  if (!hasTimeout) {
    state.builder.push(`b.parallel(${argList(exprs, '        ')});`);
    return;
  }
  useImport(ctx, 'com.vcs.valleylib.core.command.Commands');
  state.builder.push(`b.command(Commands.parallel(${argList(exprs, '        ')})\n        .withTimeout(${ctx.jv(step.timeout)}));`);
}

function genTurn(step, ctx, state) {
  const heading = `${poseOf(ctx, state.cur.x, state.cur.y, step.h ?? 0)}.heading()`;
  if (ctx.plain) {
    ctx.usesTurn = true;
    state.builder.push(`b.command(turnTo(${heading}));`);
    state.cur = { ...state.cur, var: null, h: step.h ?? 0 };
    return;
  }
  useImport(ctx, ...splitList(ctx.settings.code.turnImports));
  const expr = fillTemplate(ctx.settings.code.turnTemplate, { drive: ctx.settings.code.drive, heading });
  state.builder.push(`b.command(${expr});`);
  state.cur = { ...state.cur, var: null, h: step.h ?? 0 };
}

function genVision(step, ctx, state) {
  const code = ctx.settings.code;
  if (ctx.plain) {
    state.builder.push(`// TODO ${step.name || 'pickup'}: HuskyLens pickups need the PedroAutoDsl builder (a PedroSubsystem) for now`);
    ctx.warnings.push(`"${step.name || 'pickup'}" is a HuskyLens pickup, which the plain AutoDsl export does not support yet (VisionPickupCmd needs a PedroSubsystem). It is left as a TODO, and the paths after it start where it would have begun.`);
    return;
  }
  useImport(ctx, `${code.visionPackage}.VisionPickupCmd`, `${code.visionPackage}.HuskyCamera`);
  const areaName = ctx.name(`${step.name || 'pickup'} area`, 'pickupArea');
  const pts = (step.area || []).map((p) => poseOf(ctx, p.x, p.y, 0));
  state.poses.push(`Pose[] ${areaName} = {${pts.map((q) => `\n${POSE_PAD}        ${q},`).join('')}\n${POSE_PAD}};`);
  state.areaDefs.push({ name: areaName, pts });
  const ball = step.target === 'nectar' ? 'NECTAR' : 'POLLEN';
  const speed = step.maxSpeed === null || step.maxSpeed === undefined || step.maxSpeed === '' ? 'PedroSubsystem.NO_SPEED_LIMIT' : ctx.jv(step.maxSpeed);
  const ballIn = String(ctx.settings.camera?.ballInJava || '').trim();
  const args = [code.drive, code.husky, `HuskyCamera.Ball.${ball}`, 'alliance()', pathRef(areaName), ctx.jv(step.reach ?? 'L/2'), speed, ctx.jv(step.scan ?? 60), ...(ballIn ? [`() -> (${ballIn})`] : [])];
  let expr = `new VisionPickupCmd(${args.slice(0, 4).join(', ')},\n        ${args.slice(4).join(', ')})`;
  expr += `\n        .withTimeout(${ctx.jv(step.timeout ?? 4)})`;
  const during = (step.during || []).map((r) => commandExpr(r, ctx));
  if (during.length) expr += `\n        .deadlineWith(${argList(during, '                ')})`;
  state.builder.push(`// ${step.name || 'pickup'}: find ${step.target === 'nectar' ? 'our nectar' : 'pollen'} with the HuskyLens and drive to it`);
  state.builder.push(`b.command(${expr});`);
  state.cur = { var: null, runtime: true, x: 0, y: 0, h: 0 };
}

function genAutoRoute(step, ctx, state) {
  const code = ctx.settings.code;
  const name = step.name || 'autoRoute';
  const target = ctx.name(`${name} target`, 'routeTarget');
  addPose(state, target, poseOf(ctx, step.end?.x ?? 72, step.end?.y ?? 72, 0));
  const speed = step.maxSpeed === null || step.maxSpeed === undefined || step.maxSpeed === '' ? null : ctx.jv(step.maxSpeed);
  const hasTimeout = !(step.timeout === null || step.timeout === undefined || step.timeout === '');
  const during = (step.during || []).map((r) => commandExpr(r, ctx));
  const route = `() -> ${code.drive}.autoRoute(${code.drive}.getPose(), ${target})`;
  let expr;
  if (ctx.plain) {
    state.builder.push(`// TODO ${name}: autoRoute lives in the team's DriveSubsystem; the plain AutoDsl export has no drive subsystem`);
    ctx.warnings.push(`"${name}" is an auto route, which needs the team's DriveSubsystem.autoRoute(). The plain AutoDsl export leaves it as a TODO.`);
    state.cur = { var: null, runtime: true, x: 0, y: 0, h: 0 };
    return;
  }
  useImport(ctx, code.goToImport);
  expr = `new GoToCmd(${code.drive}, ${route}${speed ? `, ${speed}` : ''})`;
  if (hasTimeout) expr += `\n        .withTimeout(${ctx.jv(step.timeout)})`;
  if (during.length) expr += `\n        .deadlineWith(${argList(during, '                ')})`;
  state.builder.push(`// ${name}: the drive subsystem plans around the hives and flowers when this starts`);
  state.builder.push(`b.command(${expr});`);
  state.cur = { var: null, runtime: true, x: 0, y: 0, h: 0 };
}

function genStep(step, ctx, state) {
  if (step.type === 'path') genPath(step, ctx, state);
  else if (step.type === 'autoroute') genAutoRoute(step, ctx, state);
  else if (step.type === 'action') genAction(step, ctx, state);
  else if (step.type === 'turn') genTurn(step, ctx, state);
  else if (step.type === 'vision') genVision(step, ctx, state);
  else if (step.type === 'wait') state.builder.push(`b.waitFor(${ctx.jv(step.seconds ?? 0)});`);
  else if (step.type === 'java') {
    if (ctx.plain && /\bb\.(follow|waitUntilDriveIdle|action)\(/.test(String(step.code))) {
      ctx.warnings.push('A Java step calls b.follow(), b.action() or b.waitUntilDriveIdle(), which only PedroAutoDsl\'s builder has. Change it for the AutoDsl export.');
    }
    state.builder.push(...statements(step.code).length ? [String(step.code).trim()] : ['// (empty Java step)']);
  }
}

function reachedHelper(ctx) {
  useImport(ctx, 'com.pedropathing.follower.Follower', 'com.pedropathing.paths.curves.Curve', 'com.pedropathing.math.Vector2D');
  return [
    '    /**',
    '     * True once the follower is on path segment {@code segment} with at most {@code inchesLeft}',
    '     * to go in it, or is already past that segment. The distance is measured here from the',
    '     * robot\'s pose: follower.remainingDistance() is only refreshed by update(), so right after',
    '     * follow() it still holds the previous path\'s value, and completion() mixes the segment t',
    '     * with the whole path on multi-segment paths (Pedro 3.0.1).',
    '     */',
    '    private boolean reached(int segment, double inchesLeft) {',
    `        Follower follower = ${followerExpr(ctx)};`,
    '        int index = follower.pathIndex();',
    '        if (index != segment) return index > segment;',
    '        Curve curve = follower.currentSegment().curve;',
    '        Vector2D here = follower.pose().toVector2D();',
    '        double guess = 0.0;',
    '        for (int i = 1; i <= 20; i++) {',
    '            if (curve.get(i / 20.0).distanceSquared(here) < curve.get(guess).distanceSquared(here)) guess = i / 20.0;',
    '        }',
    '        return curve.remainingDistance(curve.closestParameter(here, guess)) <= inchesLeft;',
    '    }',
  ].join('\n');
}

function followerExpr(ctx) {
  return ctx.plain ? ctx.settings.code.follower : `${ctx.settings.code.drive}.getFollower()`;
}

/** AutoDsl: follow a path with Pedro's Follower and wait until it has settled at the end. */
function followHelper(ctx) {
  const F = followerExpr(ctx);
  return [
    '    /**',
    '     * Follow a path with Pedro\'s follower and finish once it has stopped at the end (Pedro then',
    '     * holds the end pose). The follower\'s update() must run every loop, as AutoBase does.',
    '     */',
    '    private Command follow(Path path) {',
    '        return Commands.sequence(',
    `                Commands.runOnce(() -> ${F}.follow(path)),`,
    '                Commands.waitUntil(this::pathDone));',
    '    }',
    ...(ctx.usesFollowSpeed ? [
      '',
      '    /** The same at a fraction of top speed: Foresight\'s maxPathSpeed, for this path only. */',
      '    private Command follow(Path path, double maxSpeed) {',
      '        return Commands.sequence(',
      '                Commands.runOnce(() -> {',
      `                    Follower follower = ${F};`,
      '                    follower.follow(follower.algorithm() instanceof Foresight',
      '                            ? path.with(((Foresight) follower.algorithm()).config.maxPathSpeed.at(maxSpeed))',
      '                            : path);',
      '                }),',
      '                Commands.waitUntil(this::pathDone));',
      '    }',
    ] : []),
    '',
    '    /** Done following and settled on the end pose. */',
    '    private boolean pathDone() {',
    `        Follower follower = ${F};`,
    '        return !follower.following() && !(follower.holding() && follower.isBusy());',
    '    }',
  ].join('\n');
}

/** AutoDsl: turn on the spot and wait until the heading is there. */
function turnHelper(ctx) {
  const F = followerExpr(ctx);
  return [
    '    /** A turn counts as done within this of its heading (radians). */',
    '    private static final double TURN_TOLERANCE = Math.toRadians(2.0);',
    '',
    '    /**',
    '     * Turn on the spot to {@code heading} (radians) and finish once within TURN_TOLERANCE. The',
    '     * heading is checked here because Pedro\'s hold() never reports busy: waiting on isBusy()',
    '     * would end the turn the moment it starts.',
    '     */',
    '    private Command turnTo(double heading) {',
    '        return Commands.sequence(',
    '                Commands.runOnce(() -> {',
    `                    Follower follower = ${F};`,
    '                    Pose here = follower.pose();',
    '                    follower.hold(new Pose(here.x(), here.y(), heading));',
    '                }),',
    '                Commands.waitUntil(() -> {',
    `                    double error = heading - ${F}.pose().heading();`,
    '                    return Math.abs(Math.atan2(Math.sin(error), Math.cos(error))) < TURN_TOLERANCE;',
    '                }));',
    '    }',
  ].join('\n');
}

function jointSafeHelper(ctx) {
  useImport(ctx, 'com.pedropathing.paths.interpolator.Interpolator');
  return [
    '    /**',
    '     * Pedro 3.0.1 can throw when a piecewise heading sits on a multi-segment path: rounding at',
    '     * the segment joints makes it look up the wrong piece. Evaluating a hair earlier avoids it.',
    '     */',
    '    private static Interpolator jointSafe(Interpolator heading) {',
    '        return (curve, t) -> heading.interpolate(curve, Math.max(0.0, t - 1e-9));',
    '    }',
  ].join('\n');
}

function padLines(text, pad) {
  return text.split('\n').map((l) => (l ? pad + l : l)).join('\n');
}

/** Simple class name -> import, for every class the export or the command library knows about. */
function knownClasses(settings) {
  const fq = [
    'com.pedropathing.api.Paths', 'com.pedropathing.api.PoseFactory', 'com.pedropathing.math.Pose',
    'com.pedropathing.paths.Path', 'com.pedropathing.paths.interpolator.Interpolator', 'com.pedropathing.follower.Follower',
    'com.vcs.valleylib.core.command.Command', 'com.vcs.valleylib.core.command.Commands', 'com.vcs.valleylib.ftc.pedro.PedroAutoDsl',
    'com.vcs.valleylib.ftc.pedro.PedroSubsystem', 'java.util.function.Supplier',
    'com.vcs.valleylib.core.auto.AutoDsl', 'com.pedropathing.algorithm.Foresight',
    'com.pedropathing.paths.curves.Curve', 'com.pedropathing.math.Vector2D',
    ...splitList(settings.code.followImports),
    settings.code.constantsImport, settings.code.goToImport,
    `${settings.code.visionPackage}.VisionPickupCmd`, `${settings.code.visionPackage}.HuskyCamera`,
    ...splitList(settings.code.turnImports),
    ...splitList(settings.code.extraImports),
    ...(settings.commands || []).flatMap((c) => splitList(c.imports)),
  ];
  const out = {};
  for (const name of fq) {
    const simple = String(name || '').split('.').pop();
    if (/^[A-Z]\w*$/.test(simple) && !(simple in out)) out[simple] = name;
  }
  return out;
}

/** Body pieces shared by every export flavour. */
export function generateBody(project, settings, resolvedBlue) {
  const ctx = createContext(project, settings, resolvedBlue);
  useImport(ctx, 'com.pedropathing.api.PoseFactory', 'com.pedropathing.math.Pose', 'com.vcs.valleylib.core.command.Command', ctx.plain ? 'com.vcs.valleylib.core.auto.AutoDsl' : 'com.vcs.valleylib.ftc.pedro.PedroAutoDsl');
  const s = project.start || { x: 72, y: 72, h: 0 };
  const state = { poses: ['Pose start = startingPose();'], paths: [], builder: [], poseDefs: [], pathDefs: [], areaDefs: [], cur: { var: 'start', x: s.x, y: s.y, h: s.h ?? 0 } };
  if (ctx.plain && settings.code.setStartPose !== false) {
    state.builder.push('// Pedro\'s follower starts where the routine starts', `b.run(() -> ${settings.code.follower}.setPose(startingPose()));`);
  }
  for (const step of project.steps || []) genStep(step, ctx, state);
  const open = ctx.plain ? 'return AutoDsl.auto(b -> {' : `return PedroAutoDsl.auto(${settings.code.drive}, b -> {`;
  const startExpr = `.of(${ctx.jv(s.x)}, ${ctx.jv(s.y)}, ${ctx.jv(s.h ?? 0)})`;

  const startingPose = [
    '    @Override',
    '    public Pose startingPose() {',
    `        return ${settings.code.poseFactory}.of(${ctx.jv(s.x)}, ${ctx.jv(s.y)}, ${ctx.jv(s.h ?? 0)});`,
    '    }',
  ].join('\n');

  const routine = [
    '    @Override',
    '    protected Command routine() {',
    `        PoseFactory f = ${settings.code.poseFactory};`,
    '',
    '        /* ----- Poses ----- */',
    ...state.poses.map((l) => POSE_PAD + l),
    ...(state.paths.length ? ['', '        /* ----- Paths ----- */', ...state.paths.map((l) => POSE_PAD + l)] : []),
    '',
    `        ${open}`,
    ...state.builder.map((l) => padLines(renderPathRefs(l, (name) => name), B_PAD)),
    '        });',
    '    }',
  ].join('\n');

  // helpers the routine calls (the team layout keeps jointSafe in the Geometry class instead)
  const routineHelpers = [ctx.usesMarkers ? reachedHelper(ctx) : null, ctx.usesFollow ? followHelper(ctx) : null, ctx.usesTurn ? turnHelper(ctx) : null].filter(Boolean);
  const helpers = [...routineHelpers, ctx.usesJointSafe ? jointSafeHelper(ctx) : null].filter(Boolean);
  const helper = helpers.length ? helpers.join('\n\n') : null;
  if (ctx.plain && (ctx.usesFollow || ctx.usesTurn || ctx.usesMarkers)) {
    ctx.warnings.push(`AutoDsl export: paths, turns and markers drive Pedro's Follower through ${settings.code.follower}, and something must call its update() every loop (like robot.updatePose() in AutoBase.run()). Keep the helper methods when you paste.`);
  }
  if (ctx.usesJointSafe) ctx.warnings.push('Multi-segment paths with a piecewise heading are wrapped in jointSafe(): Pedro 3.0.1 throws on about 1 in 9 of them otherwise. Keep the helper when you paste.');
  const all = [startingPose, routine, helper].filter(Boolean).join('\n');
  // hand-written Java steps and command templates can mention classes nothing else imported
  for (const [simple, fqcn] of Object.entries(knownClasses(settings))) {
    if (new RegExp(`(^|[^\\w.])${simple}\\b`).test(all)) useImport(ctx, fqcn);
  }
  if (state.areaDefs.length) {
    ctx.warnings.push(`Pickups need the HuskyLens files once: Export → Vision setup (${settings.code.visionPackage}), the Constants lines, and "${settings.code.husky}" in Subsystems.java.`);
    if (!settings.camera?.calibrated) ctx.warnings.push('The camera numbers have not been checked on the robot yet (Settings → Camera). Run HuskyLensCheck first, or the robot will drive to the wrong spot.');
  }
  const model = { startExpr, poseDefs: state.poseDefs, pathDefs: state.pathDefs, areaDefs: state.areaDefs, builder: state.builder, open, routineHelpers, usesMarkers: ctx.usesMarkers, usesJointSafe: ctx.usesJointSafe, ctx };
  return { startingPose, routine, helper, imports: [...ctx.imports].sort(), warnings: ctx.warnings, model };
}

/** Imports a piece of generated Java needs, found by the class names it mentions. */
function importsFor(text, settings, extra = {}) {
  const out = new Set();
  for (const [simple, fqcn] of Object.entries({ ...knownClasses(settings), ...extra })) {
    if (fqcn && new RegExp(`(^|[^\\w.])${simple}\\b`).test(text)) out.add(fqcn);
  }
  return [...out].sort();
}

/**
 * The team's file layout: a Geometry class of static poses and paths (like UpGeometry),
 * and a routine class that follows them (like UpRoutine).
 */
function generateTeamLayout(project, settings, body, className) {
  const { model } = body;
  const geometryName = /Routine$/.test(className) ? className.replace(/Routine$/, 'Geometry') : `${className}Geometry`;
  const geometryPackage = settings.code.geometryPackage || settings.code.routinePackage;
  const pad = '        ';
  const runtimeNames = new Set(model.pathDefs.filter((d) => d.runtime).map((d) => d.name));

  const poseMethods = [
    `    public static Pose startingPose(PoseFactory f) {\n        return f${model.startExpr};\n    }`,
    ...model.poseDefs.map((d) => `    public static Pose ${d.name}(PoseFactory f) {\n        return ${d.expr};\n    }`),
  ];
  const poseCall = (name) => (name === 'start' ? 'startingPose(f)' : `${name}(f)`);
  const areaMethods = model.areaDefs.map((a) => [
    '    /** Search area for a pickup: balls outside it are ignored. */',
    `    public static Pose[] ${a.name}(PoseFactory f) {`,
    `${pad}return new Pose[] {${a.pts.map((q) => `\n${pad}        ${q},`).join('')}\n${pad}};`,
    '    }',
  ].join('\n'));
  const pathMethods = model.pathDefs.map((d) => [
    ...(d.runtime ? ['    /** Starts at {@code here}: wherever the robot is after the pickup before it. */'] : []),
    `    public static Path ${d.name}(PoseFactory f${d.runtime ? ', Pose here' : ''}) {`,
    ...(d.runtime ? [] : [`${pad}Pose ${d.start} = ${poseCall(d.start)};`]),
    `${pad}Pose ${d.end} = ${poseCall(d.end)};`,
    ...d.joints.map((j) => `${pad}Pose ${j.name} = ${j.expr};`),
    `${pad}return ${d.body}${d.suffix};`,
    '    }',
  ].join('\n'));
  const geometryMembers = [
    `    private ${geometryName}() {}`,
    '',
    '    /* ----- Poses ----- */',
    poseMethods.join('\n\n'),
    ...(areaMethods.length ? ['', '    /* ----- Pickup search areas ----- */', areaMethods.join('\n\n')] : []),
    ...(pathMethods.length ? ['', '    /* ----- Paths ----- */', pathMethods.join('\n\n')] : []),
    ...(model.usesJointSafe ? ['', jointSafeHelper(model.ctx)] : []),
  ].join('\n');
  const geometry = [
    `package ${geometryPackage};`,
    '',
    importLines(importsFor(geometryMembers, settings)),
    '',
    '/**',
    ` * Generated by ValleyVis from "${project.name}".`,
    ' * Poses and paths are written in the blue frame; pass field() to get the right alliance.',
    ' */',
    `public final class ${geometryName} {`,
    geometryMembers,
    '}',
    '',
  ].join('\n');

  const routineMembers = [
    '    @Override',
    '    public Pose startingPose() {',
    `        return ${geometryName}.startingPose(${settings.code.poseFactory});`,
    '    }',
    '',
    '    @Override',
    '    protected Command routine() {',
    `        PoseFactory f = ${settings.code.poseFactory};`,
    `        ${model.open}`,
    ...model.builder.map((l) => padLines(renderPathRefs(l, (name) => (runtimeNames.has(name) ? `() -> ${geometryName}.${name}(f, ${settings.code.drive}.getPose())` : `${geometryName}.${name}(f)`)), B_PAD)),
    '        });',
    '    }',
    ...model.routineHelpers.flatMap((hp) => ['', hp]),
  ].join('\n');
  const routineImports = importsFor(routineMembers, settings, {
    [geometryName]: geometryPackage === settings.code.routinePackage ? null : `${geometryPackage}.${geometryName}`,
  });
  const routine = [
    `package ${settings.code.routinePackage};`,
    '',
    importLines([...new Set([...routineImports, settings.code.baseImport])].sort()),
    '',
    '/**',
    ` * Generated by ValleyVis from "${project.name}". Paths live in ${geometryName}.`,
    ' */',
    `public abstract class ${className} extends ${settings.code.baseClass} {`,
    routineMembers,
    '}',
    '',
  ].join('\n');
  return { geometryName, geometry, routine };
}

function importLines(imports) {
  return imports.map((i) => `import ${i};`).join('\n');
}

export function generateJava(project, settings, resolvedBlue) {
  const body = generateBody(project, settings, resolvedBlue);
  const className = javaClassName(project.className || `${project.name} Routine`);
  const members = [body.startingPose, body.routine, body.helper].filter(Boolean).join('\n\n');
  const methods = [
    `// ----- ValleyVis: ${project.name} -----`,
    `// Paste inside a class that extends ${settings.code.baseClass}. Imports it needs:`,
    ...body.imports.map((i) => `// import ${i};`),
    '',
    members,
  ].join('\n');

  const classImports = [...new Set([...body.imports, settings.code.baseImport])].sort();
  const routineClass = [
    `package ${settings.code.routinePackage};`,
    '',
    importLines(classImports),
    '',
    '/**',
    ` * Generated by ValleyVis from "${project.name}".`,
    ' * Poses are written in the blue frame; field() mirrors them for red.',
    ' */',
    `public abstract class ${className} extends ${settings.code.baseClass} {`,
    members,
    '}',
    '',
  ].join('\n');

  const opMode = (alliance) => {
    const blue = alliance === 'blue';
    const pkg = blue ? settings.code.bluePackage : settings.code.redPackage;
    const prefix = blue ? 'Blue' : 'Red';
    const opName = `${project.opModeName || project.name} ${prefix}`;
    const cls = `${prefix}${javaClassName(project.opModeName || project.name, 'Auto')}`;
    const target = blue ? project.blueTarget || 'GlobalConstants.BACK_SIDE' : project.redTarget || 'GlobalConstants.AUDIENCE_SIDE';
    const uses = `${blue ? settings.code.blueAlliance : settings.code.redAlliance} ${settings.code.hasTarget === false ? '' : target}`;
    return [
      `package ${pkg};`,
      '',
      importLines(['com.qualcomm.robotcore.eventloop.opmode.Autonomous', `${settings.code.routinePackage}.${className}`, ...importsFor(uses, settings)].sort()),
      '',
      `@Autonomous(name = "${opName.replace(/"/g, "'")}", group = "${prefix}")`,
      `public class ${cls} extends ${className} {`,
      '    @Override',
      '    public int alliance() {',
      `        return ${blue ? settings.code.blueAlliance : settings.code.redAlliance};`,
      '    }',
      ...(settings.code.hasTarget === false ? [] : [
        '',
        '    @Override',
        '    public int target() {',
        `        return ${target};`,
        '    }',
      ]),
      '}',
      '',
    ].join('\n');
  };

  const team = generateTeamLayout(project, settings, body, className);
  return {
    className,
    methods,
    routineClass,
    geometryName: team.geometryName,
    geometryClass: team.geometry,
    teamRoutineClass: team.routine,
    blueOpMode: opMode('blue'),
    redOpMode: opMode('red'),
    parkRoute: parkJava(settings),
    vision: visionSetup(settings),
    usesVision: body.model.areaDefs.length > 0,
    imports: body.imports,
    warnings: body.warnings,
  };
}
