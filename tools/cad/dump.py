# Load a STEP assembly, record every leaf part instance with its world bbox, and save the shapes (BREP) for later steps.
import sys, json, time, pickle
from OCP.STEPCAFControl import STEPCAFControl_Reader
from OCP.TDocStd import TDocStd_Document
from OCP.TCollection import TCollection_ExtendedString
from OCP.XCAFDoc import XCAFDoc_DocumentTool
from OCP.TDF import TDF_LabelSequence, TDF_Label
from OCP.TDataStd import TDataStd_Name
from OCP.Bnd import Bnd_Box
from OCP.BRepBndLib import BRepBndLib
from OCP.TopLoc import TopLoc_Location
from OCP.BRepTools import BRepTools
from OCP.IFSelect import IFSelect_RetDone
src, out = sys.argv[1], sys.argv[2]
import os; os.makedirs(out, exist_ok=True)
t0 = time.time()
doc = TDocStd_Document(TCollection_ExtendedString("doc"))
r = STEPCAFControl_Reader(); r.SetNameMode(True)
assert r.ReadFile(src) == IFSelect_RetDone
print('read', time.time()-t0, flush=True)
r.Transfer(doc); print('transfer', time.time()-t0, flush=True)
st = XCAFDoc_DocumentTool.ShapeTool_s(doc.Main())
def name(l):
    a = TDataStd_Name()
    return a.Get().ToExtString() if l.FindAttribute(TDataStd_Name.GetID_s(), a) else ''
parts = []
def walk(label, loc, path):
    ref = TDF_Label()
    if st.IsReference_s(label):
        st.GetReferredShape_s(label, ref)
        loc = loc.Multiplied(st.GetLocation_s(label))
        nm = name(label); label = ref
    else: nm = name(label)
    path = path + [nm]
    if st.IsAssembly_s(label):
        kids = TDF_LabelSequence(); st.GetComponents_s(label, kids)
        for i in range(1, kids.Length()+1): walk(kids.Value(i), loc, path)
    else:
        shp = st.GetShape_s(label).Moved(loc)
        b = Bnd_Box(); BRepBndLib.Add_s(shp, b)
        if b.IsVoid(): return
        x0,y0,z0,x1,y1,z1 = b.Get()
        i = len(parts)
        BRepTools.Write_s(shp, f"{out}/p{i}.brep")
        parts.append({'i': i, 'path': path, 'bbox': [x0,y0,z0,x1,y1,z1]})
roots = TDF_LabelSequence(); st.GetFreeShapes(roots)
for i in range(1, roots.Length()+1): walk(roots.Value(i), TopLoc_Location(), [])
json.dump(parts, open(f"{out}/parts.json", 'w'))
print('parts', len(parts), time.time()-t0, flush=True)
