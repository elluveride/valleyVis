# Turn the meshed CAD (tris.npz + names.json from mesh.py / names.py) into src/robotcad.js:
# the top-down outline with the front bar out and in, the main parts, and each C920's mount.
#
# CAD frame (SolidWorks export): mm, y up, +z is the robot's front, +x is the robot's left.
# Robot frame written out: inches, x forward, y left, from the centre of the four drive wheels
# (which is also the centre of the drivetrain frame), heights from the floor.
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

def outline(m, eps_mm=2.5):
    cs = plt.contour(m.astype(float), levels=[0.5])
    paths = cs.allsegs[0]; plt.close('all')
    ring = max(paths, key=len)  # outer boundary
    ring = np.c_[ring[:, 0] * PX + x0, ring[:, 1] * PX + z0]
    k = int(np.hypot(*(ring - ring[0]).T).argmax())  # closed ring: simplify the two halves
    ring = np.vstack([dp(ring[:k + 1], eps_mm)[:-1], dp(np.vstack([ring[k:], ring[:1]]), eps_mm)[:-1]])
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

ext, ret = outline(mask(lambda e: True)), outline(mask(lambda e: not is_arm(e)))
def extent(poly):
    xs, ys = [p[0] for p in poly], [p[1] for p in poly]
    return {'front': max(xs), 'back': min(xs), 'left': max(ys), 'right': min(ys)}
data = {
    'source': 'robot STEP (SolidWorks), front bar modelled out',
    'origin': 'centre of the four drive wheels, which is also the centre of the drivetrain frame',
    'frame': 'inches; x forward, y left; heights from the floor',
    'wheelbase': round((wb[5] - wb[2]) / MM - 104 / MM, 2), 'track': round((wb[3] - wb[0]) / MM - 38 / MM, 2),
    'height': round((max(e['bbox'][4] for e in names) - FLOOR) / MM, 2),
    'outline': {'out': ext, 'in': ret},
    'extent': {'out': extent(ext), 'in': extent(ret)},
    'parts': parts,
    'cameras': cams,
}
with open(out, 'w') as f:
    f.write('// Generated by tools/cad/outline.py from the robot STEP file. Do not edit by hand.\n')
    f.write('// ' + data['frame'] + '; origin: ' + data['origin'] + '.\n')
    f.write('export const ROBOT_CAD = ' + json.dumps(data, indent=1) + ';\n')
print(json.dumps({k: data[k] for k in ('wheelbase', 'track', 'height', 'extent', 'cameras')}, indent=1))
print('outline points', len(ext), len(ret))
