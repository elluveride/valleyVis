# Turn the meshed CAD (tris.npz + names.json from mesh.py / names.py) into src/robotcad.js:
# the top-down outline with the front bar out and in, the main parts, and each C920's mount.
#
# CAD frame (SolidWorks export): mm, y up, +z is the robot's front, +x is the robot's left.
# Robot frame written out: inches, x forward, y left, from the centre of the body with the bar in
# (as seen from above), heights from the floor.
#
#   python3 -I tools/cad/outline.py <parts dir> src/robotcad.js
import sys, json, re, math
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage
import matplotlib
matplotlib.use('Agg')
from matplotlib import contour as _c  # noqa: F401  (contour generator lives behind pyplot)
import matplotlib.pyplot as plt

MM = 25.4
d, out = sys.argv[1], sys.argv[2]
names = json.load(open(f"{d}/names.json"))
tris = np.load(f"{d}/tris.npz")
label = lambda e: ' > '.join(e['path'][1:])

def union(es):
    b = np.array([e['bbox'] for e in es])
    return np.r_[b[:, :3].min(0), b[:, 3:].max(0)]

wheels = [e for e in names if '104MW' in label(e)]
wb = union(wheels)
OX, OZ, FLOOR = (wb[0] + wb[3]) / 2, (wb[2] + wb[5]) / 2, wb[1]

def robot(x, z):  # CAD (x, z) -> robot (forward, left) in inches
    return (z - OZ) / MM, (x - OX) / MM

ramp_z = min(e['bbox'][2] for e in names if 'Flower-Ramp' in label(e))
is_arm = lambda e: 'Flower-' in label(e) or e['bbox'][2] >= ramp_z - 20

PX = 1.0  # mm per pixel
x0, z0 = min(e['bbox'][0] for e in names) - 10, min(e['bbox'][2] for e in names) - 10
x1, z1 = max(e['bbox'][3] for e in names) + 10, max(e['bbox'][5] for e in names) + 10
W, H = int((x1 - x0) / PX) + 1, int((z1 - z0) / PX) + 1

def mask(keep):
    img = Image.new('1', (W, H), 0)
    dr = ImageDraw.Draw(img)
    for e in names:
        if not keep(e): continue
        t = tris[str(e['i'])]
        if not len(t): continue
        p = np.stack([(t[:, :, 0] - x0) / PX, (t[:, :, 2] - z0) / PX], -1)
        for tri in p: dr.polygon([tuple(v) for v in tri], fill=1)
    m = np.array(img, bool)
    m = ndimage.binary_closing(m, np.ones((5, 5)), iterations=1)  # bridge sub-mm gaps between parts
    return ndimage.binary_fill_holes(m)

def dp(pts, eps):  # Douglas-Peucker on an open polyline
    if len(pts) < 3: return pts
    a, b = pts[0], pts[-1]
    ab = b - a; n = np.hypot(*ab) or 1
    r = pts - a
    dist = np.abs(ab[0] * r[:, 1] - ab[1] * r[:, 0]) / n
    i = int(dist.argmax())
    if dist[i] <= eps: return np.array([a, b])
    return np.vstack([dp(pts[:i + 1], eps)[:-1], dp(pts[i:], eps)])

def straighten(ring, snap_deg=12, min_mm=4.0, merge_mm=5.0, min_diag_mm=10.0):
    """Edges within snap_deg of an axis become exactly horizontal or vertical, neighbouring
    parallel edges less than merge_mm apart become one, edges shorter than min_mm go, and each
    corner is put back where its two edges' lines cross. So the outline is made of straight
    lines with square corners where the CAD has them."""
    pts = [np.array(p, float) for p in ring]
    for _ in range(80):
        n = len(pts)
        edges = []
        for i in range(n):
            a, b = pts[i], pts[(i + 1) % n]
            d = b - a; L = math.hypot(*d)
            ang = math.degrees(math.atan2(abs(d[1]), abs(d[0])))
            kind = 'h' if ang < snap_deg else 'v' if ang > 90 - snap_deg else 'd'
            edges.append({'a': a, 'b': b, 'len': L, 'kind': kind})
        # merge runs of same-kind axis edges whose positions agree
        out = []
        for e in edges:
            if out and e['kind'] in 'hv' and out[-1]['kind'] == e['kind']:
                k = 1 if e['kind'] == 'h' else 0
                if abs(out[-1]['pos'] - (e['a'][k] + e['b'][k]) / 2) < merge_mm:
                    w0, w1 = out[-1]['len'], e['len']
                    out[-1]['pos'] = (out[-1]['pos'] * w0 + (e['a'][k] + e['b'][k]) / 2 * w1) / max(w0 + w1, 1e-9)
                    out[-1]['len'] = w0 + w1; out[-1]['b'] = e['b']
                    continue
            if e['kind'] in 'hv':
                k = 1 if e['kind'] == 'h' else 0
                e['pos'] = (e['a'][k] + e['b'][k]) / 2
            out.append(e)
        if len(out) > 1 and out[0]['kind'] in 'hv' and out[0]['kind'] == out[-1]['kind']:
            k = 1 if out[0]['kind'] == 'h' else 0
            if abs(out[0]['pos'] - out[-1]['pos']) < merge_mm:
                w0, w1 = out[0]['len'], out[-1]['len']
                out[0]['pos'] = (out[0]['pos'] * w0 + out[-1]['pos'] * w1) / (w0 + w1)
                out[0]['len'] = w0 + w1; out[0]['a'] = out[-1]['a']; out.pop()
        # drop slivers, then rebuild corners from line intersections
        if len(out) > 4:
            short = min(range(len(out)), key=lambda i: out[i]['len'])
            if out[short]['len'] < min_mm:
                out.pop(short)
            else:
                # a bump of up to three short slanted edges between two edges on the same line
                # (a bolt head, a mesh step) goes, and the two edges become one
                m = len(out)
                for i in range(m):
                    if out[i]['kind'] == 'd' or out[(i + 1) % m]['kind'] != 'd':
                        continue
                    run = []
                    j = (i + 1) % m
                    while out[j]['kind'] == 'd' and len(run) < 4:
                        run.append(j); j = (j + 1) % m
                    e0, e1 = out[i], out[j]
                    if len(run) <= 3 and e0['kind'] == e1['kind'] and abs(e0['pos'] - e1['pos']) < merge_mm \
                            and sum(out[r]['len'] for r in run) < 2.5 * min_diag_mm:
                        for r in sorted(run, reverse=True): out.pop(r)
                        break
        def line(e):
            if e['kind'] == 'h': return np.array([0.0, 1.0]), e['pos']
            if e['kind'] == 'v': return np.array([1.0, 0.0]), e['pos']
            d = e['b'] - e['a']; nrm = np.array([-d[1], d[0]]) / max(math.hypot(*d), 1e-9)
            return nrm, float(nrm @ e['a'])
        new = []
        for i in range(len(out)):
            (n1, c1), (n2, c2) = line(out[i - 1]), line(out[i])
            M = np.array([n1, n2]); det = np.linalg.det(M)
            new.append(np.linalg.solve(M, [c1, c2]) if abs(det) > 1e-6 else (out[i - 1]['b'] + out[i]['a']) / 2)
        if len(new) == len(pts) and all(np.allclose(p, q, atol=1e-6) for p, q in zip(new, pts)):
            break
        pts = new
    return [p.tolist() for p in pts]

def inside(q, poly):
    c = False
    for i in range(len(poly)):
        a, b = poly[i], poly[i - 1]
        if (a[1] > q[1]) != (b[1] > q[1]) and q[0] < (b[0] - a[0]) * (q[1] - a[1]) / (b[1] - a[1]) + a[0]:
            c = not c
    return c

def square_up(pts, snap_deg=12, short_mm=15.0, flat_mm=1.5):
    """Short slanted edges (bolt heads, wall-wheel bumps, mesh steps) become square steps that
    keep the outermost point, so every small feature is drawn with straight horizontal and
    vertical lines and nothing that sticks out is lost."""
    pts = [np.array(p, float) for p in pts]
    kind = lambda a, b: (lambda ang: 'h' if ang < snap_deg else 'v' if ang > 90 - snap_deg else 'd')(
        math.degrees(math.atan2(abs(b[1] - a[1]), abs(b[0] - a[0]))))
    area = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(pts, pts[1:] + pts[:1]))
    orient = 1.0 if area > 0 else -1.0  # counter-clockwise: the outside is to the right of each edge
    changed, rounds = True, 0
    while changed and rounds < 500:
        changed, rounds = False, rounds + 1
        n = len(pts)
        for i in range(n):
            # a run of slanted edges i..j-1 between edge i-1 and edge j
            if kind(pts[i - 1], pts[i]) == 'd' or kind(pts[i], pts[(i + 1) % n]) != 'd':
                continue
            j = i
            while kind(pts[j % n], pts[(j + 1) % n]) == 'd' and j - i < 6:
                j += 1
            run = [pts[k % n] for k in range(i, j + 1)]  # vertices from the run's start to its end
            length = sum(math.hypot(*(run[k + 1] - run[k])) for k in range(len(run) - 1))
            if length > short_mm * max(1, len(run) - 1):
                continue
            a, b = run[0], run[-1]
            d = b - a
            nrm = np.array([d[1], -d[0]]) * orient  # points out of the robot
            k0 = kind(pts[i - 1], pts[i])
            k1 = kind(pts[j % n], pts[(j + 1) % n])
            if k0 == k1:
                ax = 1 if k0 == 'h' else 0  # the coordinate that is constant along the side
                sgn = 1.0 if nrm[ax] > 0 else -1.0
                base = max(a[ax] * sgn, b[ax] * sgn)
                far = max(run, key=lambda q: q[ax] * sgn)
                if far[ax] * sgn - base < flat_mm:
                    c = a.copy(); c[1 - ax] = b[1 - ax]
                    new = [c]  # nothing sticks out: straight across, with a square step if the sides differ
                else:
                    c1 = a.copy(); c1[ax] = far[ax]
                    c2 = b.copy(); c2[ax] = far[ax]
                    new = [c1, c2]
            else:
                c1 = np.array([a[0], b[1]]); c2 = np.array([b[0], a[1]])
                new = [c1 if (c1 - a) @ nrm >= (c2 - a) @ nrm else c2]
            idx = [k % n for k in range(i, j + 1)]
            drop = set(idx[1:-1])
            out = []
            for k, q in enumerate(pts):
                if k in drop: continue
                out.append(q)
                if k == idx[0]: out.extend(new)
            pts = out
            changed = True
            break
    return [p.tolist() for p in pts]

def outline(m, eps_mm=3.5):
    cs = plt.contour(m.astype(float), levels=[0.5])
    paths = cs.allsegs[0]; plt.close('all')
    ring = max(paths, key=len)  # outer boundary
    ring = np.c_[ring[:, 0] * PX + x0, ring[:, 1] * PX + z0]
    k = int(np.hypot(*(ring - ring[0]).T).argmax())  # closed ring: simplify the two halves
    ring = np.vstack([dp(ring[:k + 1], eps_mm)[:-1], dp(np.vstack([ring[k:], ring[:1]]), eps_mm)[:-1]])
    ring = straighten(square_up(straighten(ring)), merge_mm=0.05, min_mm=0.05, min_diag_mm=0)  # last pass only joins collinear edges
    pts = [robot(x, z) for x, z in ring]
    # counter-clockwise in the robot frame
    area = sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(pts, pts[1:] + pts[:1]))
    if area < 0: pts.reverse()
    return [[round(a, 2), round(b, 2)] for a, b in pts]

def box(es, name, kind):
    b = union(es)
    (fa, la), (fb, lb) = robot(b[0], b[2]), robot(b[3], b[5])
    return {'name': name, 'kind': kind, 'x0': round(min(fa, fb), 2), 'x1': round(max(fa, fb), 2),
            'y0': round(min(la, lb), 2), 'y1': round(max(la, lb), 2), 'z1': round((b[4] - FLOOR) / MM, 2)}

def find(rx):
    return [e for e in names if re.search(rx, label(e))]

parts = []
cells = {}
for e in wheels:
    b = e['bbox']; k = ((b[0] + b[3]) / 2 > OX, (b[2] + b[5]) / 2 > OZ)
    cells.setdefault(k, []).append(e)
for (left, front), es in sorted(cells.items()):
    parts.append(box(es, f"{'front' if front else 'back'} {'left' if left else 'right'} wheel", 'wheel'))
for rx, name, kind in [
    (r'^Intake Funnel$', 'intake funnel (left)', 'intake'),
    (r'^Intake Funnel Right Mirror$', 'intake funnel (right)', 'intake'),
    (r'^Transfer Funnel Thingy$', 'transfer funnel', 'intake'),
    (r'UNDER-Pollen > Turret \(3208', 'pollen turret', 'turret'),
    (r'UNDER-Nectar > Turret \(3208', 'nectar turret', 'turret'),
    (r'UNDER-Pollen > Flywheel', 'pollen flywheels', 'shooter'),
    (r'UNDER-Nectar > Flywheel', 'nectar flywheels', 'shooter'),
    (r'Limelight', 'Limelight 3A', 'sensor'),
    (r'^Flower-Arm$|^Flower-Ramp$|^Omni 32mm', 'front bar (out)', 'arm'),
]:
    es = find(rx)
    if es: parts.append(box(es, name, kind))

# C920: the lens is the stack of coaxial round faces; the cone's axis is the optical axis.
from OCP.BRepTools import BRepTools
from OCP.BRep import BRep_Builder
from OCP.TopoDS import TopoDS_Shape, TopoDS
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_FACE
from OCP.BRepAdaptor import BRepAdaptor_Surface
from OCP.GeomAbs import GeomAbs_Cone
from OCP.GProp import GProp_GProps
from OCP.BRepGProp import BRepGProp

def lens(i):
    s = TopoDS_Shape(); BRepTools.Read_s(s, f"{d}/p{i}.brep", BRep_Builder())
    g = GProp_GProps(); BRepGProp.VolumeProperties_s(s, g); c = g.CentreOfMass()
    ex = TopExp_Explorer(s, TopAbs_FACE)
    while ex.More():
        a = BRepAdaptor_Surface(TopoDS.Face_s(ex.Current()))
        if a.GetType() == GeomAbs_Cone:
            ax = a.Cone().Axis(); l, v = ax.Location(), ax.Direction()
            p = np.array([l.X(), l.Y(), l.Z()]); v = np.array([v.X(), v.Y(), v.Z()])
            if np.dot(p - np.array([c.X(), c.Y(), c.Z()]), v) < 0: v = -v
            return p, v
        ex.Next()
    raise SystemExit(f'no lens found on part {i}')

cams = []
for e in find(r'C920'):
    p, v = lens(e['i'])
    fwd, left = robot(p[0], p[2])
    yaw = math.degrees(math.atan2(v[0], v[2]))  # left of straight ahead
    tilt = math.degrees(math.asin(-v[1]))      # down from level
    side = 'front' if abs(yaw) < 45 else ('left' if yaw > 0 else 'right')
    cams.append({'name': side, 'forward': round(fwd, 2), 'right': round(-left, 2), 'height': round((p[1] - FLOOR) / MM, 2),
                 'direction': round(yaw, 1), 'tilt': round(tilt, 1)})
cams.sort(key=lambda c: ['front', 'left', 'right'].index(c['name']))

# Limelight 3A: the optical axis is the normal of its window (Glass), pointing away from the enclosure.
from OCP.GeomAbs import GeomAbs_Plane
def window(i, body):
    s = TopoDS_Shape(); BRepTools.Read_s(s, f"{d}/p{i}.brep", BRep_Builder())
    best, ex = None, TopExp_Explorer(s, TopAbs_FACE)
    while ex.More():
        fc = TopoDS.Face_s(ex.Current()); a = BRepAdaptor_Surface(fc)
        if a.GetType() == GeomAbs_Plane:
            g = GProp_GProps(); BRepGProp.SurfaceProperties_s(fc, g)
            if best is None or g.Mass() > best[0]:
                c, v = g.CentreOfMass(), a.Plane().Axis().Direction()
                best = (g.Mass(), np.array([c.X(), c.Y(), c.Z()]), np.array([v.X(), v.Y(), v.Z()]))
        ex.Next()
    _, p, v = best
    if np.dot(p - body, v) < 0: v = -v
    return p, v

limelight = None
glass = [e for e in names if 'Limelight' in ' '.join(e['path']) and e['path'][-1].startswith('Glass')]
if glass:
    shell = [e for e in names if 'Limelight' in ' '.join(e['path']) and 'Enclosure' in e['path'][-1]]
    bb = np.array([e['bbox'] for e in shell])
    body = (bb[:, :3].min(0) + bb[:, 3:].max(0)) / 2
    p, v = window(glass[0]['i'], body)
    fwd, left = robot(p[0], p[2])
    limelight = {'name': 'limelight', 'forward': round(fwd, 2), 'right': round(-left, 2), 'height': round((p[1] - FLOOR) / MM, 2),
                 'direction': round(math.degrees(math.atan2(v[0], v[2])), 1), 'tilt': round(math.degrees(math.asin(-v[1])), 1),
                 'mount': ' / '.join(glass[0]['path'][1:3])}

ext, ret = outline(mask(lambda e: True)), outline(mask(lambda e: not is_arm(e)))

# The pose is the centre of the body (bar in), like the team's 144 - ROBOT_LENGTH / 2 poses
# against the walls assume, not the wheel centre: everything shifts by that offset.
dx = round((max(p[0] for p in ret) + min(p[0] for p in ret)) / 2, 2)
dy = round((max(p[1] for p in ret) + min(p[1] for p in ret)) / 2, 2)
shift = lambda poly: [[round(a - dx, 2), round(b - dy, 2)] for a, b in poly]
ext, ret = shift(ext), shift(ret)
for p in parts:
    p['x0'], p['x1'] = round(p['x0'] - dx, 2), round(p['x1'] - dx, 2)
    p['y0'], p['y1'] = round(p['y0'] - dy, 2), round(p['y1'] - dy, 2)
for c in cams + ([limelight] if limelight else []):
    c['forward'] = round(c['forward'] - dx, 2)
    c['right'] = round(c['right'] + dy, 2)
def extent(poly):
    xs, ys = [p[0] for p in poly], [p[1] for p in poly]
    return {'front': max(xs), 'back': min(xs), 'left': max(ys), 'right': min(ys)}
data = {
    'source': 'robot STEP (SolidWorks), front bar modelled out',
    'origin': 'centre of the body with the bar in (its bounding box seen from above)',
    'wheelCentre': {'forward': -dx, 'left': -dy},  # where the centre of the four wheels is from the origin
    'frame': 'inches; x forward, y left; heights from the floor',
    'wheelbase': round((wb[5] - wb[2]) / MM - 104 / MM, 2), 'track': round((wb[3] - wb[0]) / MM - 38 / MM, 2),
    'height': round((max(e['bbox'][4] for e in names) - FLOOR) / MM, 2),
    'outline': {'out': ext, 'in': ret},
    'extent': {'out': extent(ext), 'in': extent(ret)},
    'parts': parts,
    'cameras': cams,
    'limelight': limelight,  # on the turret: this is the turret as modelled
}
with open(out, 'w') as f:
    f.write('// Generated by tools/cad/outline.py from the robot STEP file. Do not edit by hand.\n')
    f.write('// ' + data['frame'] + '; origin: ' + data['origin'] + '.\n')
    f.write('export const ROBOT_CAD = ' + json.dumps(data, indent=1) + ';\n')
print(json.dumps({k: data[k] for k in ('wheelbase', 'track', 'height', 'extent', 'cameras', 'limelight')}, indent=1))
print('outline points', len(ext), len(ret))
