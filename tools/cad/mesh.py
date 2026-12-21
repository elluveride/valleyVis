# Mesh every saved part and keep its triangles (world coordinates, mm) for projections.
import sys, glob, json, numpy as np
from OCP.BRepTools import BRepTools
from OCP.BRep import BRep_Builder, BRep_Tool
from OCP.TopoDS import TopoDS_Shape, TopoDS
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_FACE
from OCP.TopLoc import TopLoc_Location
d = sys.argv[1]
parts = json.load(open(f"{d}/parts.json"))
tris = {}
for p in parts:
    s = TopoDS_Shape(); BRepTools.Read_s(s, f"{d}/p{p['i']}.brep", BRep_Builder())
    BRepMesh_IncrementalMesh(s, 1.5, False, 0.5, True)
    out = []
    ex = TopExp_Explorer(s, TopAbs_FACE)
    while ex.More():
        f = TopoDS.Face_s(ex.Current()); loc = TopLoc_Location()
        t = BRep_Tool.Triangulation_s(f, loc)
        if t is not None:
            tr = loc.Transformation()
            nodes = [t.Node(i).Transformed(tr) for i in range(1, t.NbNodes() + 1)]
            xyz = np.array([[q.X(), q.Y(), q.Z()] for q in nodes])
            for i in range(1, t.NbTriangles() + 1):
                a, b, c = t.Triangle(i).Get()
                out.append(xyz[[a - 1, b - 1, c - 1]])
        ex.Next()
    tris[p['i']] = np.array(out, dtype=np.float32).reshape(-1, 3, 3) if out else np.zeros((0, 3, 3), np.float32)
np.savez_compressed(f"{d}/tris.npz", **{str(k): v for k, v in tris.items()})
print('meshed', len(tris), sum(len(v) for v in tris.values()), 'triangles')
