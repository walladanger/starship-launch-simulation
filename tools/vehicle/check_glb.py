"""Check an exported GLB in Blender: names, engine count, three Cycles stills.

    python tools/vehicle/check_glb.py scene.glb output_folder     (needs pip install bpy)
"""
import bpy,sys,math
from mathutils import Vector
glb,out=sys.argv[-2:]
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=glb)
O=bpy.data.objects
print('names',[n for n in('Booster','Ship','FlapAftA','GridFin1') if n in O], sum(o.name.startswith('RaptorBody') for o in O))
for o in O:
    if o.name.startswith('tileShell'): o.hide_render=True
sc=bpy.context.scene;w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True
bg=w.node_tree.nodes['Background'];bg.inputs[0].default_value=(.45,.6,.85,1);bg.inputs[1].default_value=.8
l=bpy.data.lights.new('s','SUN');l.energy=4;lo=O.new('s',l);sc.collection.objects.link(lo);lo.rotation_euler=(math.radians(62),0,math.radians(60))
# hide everything but the vehicle
keep=set()
for r in('Booster','Ship'): keep|={O[r]}|set(O[r].children_recursive)
for o in O:
    if o.type=='MESH' and o not in keep: o.hide_render=True
c=bpy.data.cameras.new('c');co=O.new('c',c);sc.collection.objects.link(co);sc.camera=co;c.clip_end=5000
sc.render.engine='CYCLES';sc.cycles.samples=24;sc.cycles.use_denoising=False;sc.render.resolution_x=900;sc.render.resolution_y=720
for n,e,t,f in(('engines',(4,-5,5),(0,0,18.5),30),('ship',(34,-40,112),(0,0,108),50),('fins',(16,-14,92),(0,0,84),40)):
    e=Vector(e);t=Vector(t);co.location=e;co.rotation_euler=(t-e).to_track_quat('-Z','Y').to_euler();c.angle=math.radians(f if n!='engines' else 70)
    sc.render.filepath=f'{out}/{n}.png';bpy.ops.render.render(write_still=True)
