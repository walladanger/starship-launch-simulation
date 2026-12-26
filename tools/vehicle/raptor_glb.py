"""Standalone Raptor models (raptor-close.glb, raptor-far.glb) for Blender or Unity.

    python tools/vehicle/raptor_glb.py path/to/raptor.blend output_folder     (needs pip install bpy)

Source licence unknown: keep the results private. The game itself uses raptor.py.
"""
import bpy,sys
from mathutils import Matrix,Vector
src,out=sys.argv[-2:]
bpy.ops.wm.open_mainfile(filepath=src,use_scripts=False,load_ui=False)
dg=bpy.context.evaluated_depsgraph_get()
K=.65; M=Matrix.Scale(K,4)@Matrix.Translation((0,0,-5.6))
parts=[]
for o in list(bpy.data.objects):
    if o.type!='MESH' or o.hide_render: continue
    me=bpy.data.meshes.new_from_object(o.evaluated_get(dg)); me.transform(M@o.matrix_world)
    if o.matrix_world.determinant()<0: me.flip_normals()
    parts.append((o.name,me))
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
sc=bpy.data.scenes.new('x'); bpy.context.window.scene=sc
def mat(n,c,r):
    m=bpy.data.materials.new(n); m.use_nodes=True; b=[x for x in m.node_tree.nodes if x.type=='BSDF_PRINCIPLED'][0]
    b.inputs['Base Color'].default_value=(*c,1); b.inputs['Metallic'].default_value=1; b.inputs['Roughness'].default_value=r; return m
steel=mat('RaptorSteel',(.42,.41,.40),.35); bell=mat('RaptorBell',(.16,.155,.16),.42)
def join(sel,name,m,ratio):
    obs=[]
    for n,me in sel:
        x=bpy.data.objects.new(n,me.copy()); sc.collection.objects.link(x); obs.append(x)
    bpy.ops.object.select_all(action='DESELECT')
    for x in obs: x.select_set(True)
    bpy.context.view_layer.objects.active=obs[0]
    if len(obs)>1: bpy.ops.object.join()
    o=bpy.context.view_layer.objects.active; o.name=o.data.name=name; o.data.materials.clear(); o.data.materials.append(m)
    for p in o.data.polygons: p.material_index=0
    if ratio<1:
        d=o.modifiers.new('d','DECIMATE'); d.ratio=ratio; bpy.ops.object.modifier_apply(modifier='d')
    bpy.ops.object.shade_auto_smooth(angle=.6) if hasattr(bpy.ops.object,'shade_auto_smooth') else None
    return o
tri=lambda o:sum(len(p.vertices)-2 for p in o.data.polygons)
import bmesh
main=[p for p in parts if p[0]=='Cylinder.001']; rest=[p for p in parts if p[0]!='Cylinder.001']
# split the bell (below the throat) from the engine body
zc=(1.2-5.6)*K
def cut(me,keep_low):
    me=me.copy(); b=bmesh.new(); b.from_mesh(me)
    bmesh.ops.bisect_plane(b,geom=b.verts[:]+b.edges[:]+b.faces[:],plane_co=(0,0,zc),plane_no=(0,0,1),clear_outer=keep_low,clear_inner=not keep_low); b.to_mesh(me); return me
lowbell=cut(main[0][1],True); upper=cut(main[0][1],False)
for tag,rb,ru in (('close',1,.22),('far',.35,.12)):
    b=join([('b',lowbell)],'Raptor_Bell_'+tag,bell,rb); u=join([('u',upper)]+(rest if tag=='close' else [r for r in rest if (max(v.co.z for v in r[1].vertices)-min(v.co.z for v in r[1].vertices))>.55 and r[0].startswith('Cylinder') and max(v.co.z for v in r[1].vertices)<.2]),'Raptor_Body_'+tag,steel,ru)
    e=bpy.data.objects.new('Raptor_Gimbal',None); sc.collection.objects.link(e); b.parent=u.parent=e
    bpy.ops.object.select_all(action='DESELECT')
    for x in(e,b,u): x.select_set(True)
    bpy.ops.export_scene.gltf(filepath=f'{out}/raptor-{tag}.glb',export_format='GLB',use_selection=True,export_apply=True,export_yup=True)
    v=[w.co for o in(b,u) for w in o.data.vertices]
    print(tag,'bell',tri(b),'body',tri(u),'z',min(q.z for q in v),max(q.z for q in v),'bell r',max(q.co.xy.length for q in b.data.vertices))
    e.name='old'+tag
