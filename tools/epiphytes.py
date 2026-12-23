"""Identify V10 tree moss by its Blender topology before vertex merging.
Run in Blender with the original scene loaded, before building grove.py.
"""
import bpy, numpy as np
from pathlib import Path
from mathutils import Matrix
root=Path('botany/source')
C=Matrix.Rotation(-.21,4,'Z') @ Matrix.Translation((0,9,0))
layers={2:'roots',19:'nest',23:'nest',28:'crown',12:'wild',6:'wild'}
def stream(name):
 data=(root/(name+'.bin')).read_bytes()
 n,m=np.frombuffer(data,'I',2)
 xyz=np.frombuffer(data,'f',n*6,8).reshape(-1,6)[:,[0,2,1]]*[1,-1,1]
 tri=np.frombuffer(data,'I',m,8+n*24).reshape(-1,3)
 return xyz,tri
def key(t):
 a,b,c=t.astype('int64').T
 return (a<<40)+(b<<20)+c

def extract(obj,group,name,low,position):
 me=obj.data
 v=np.empty(len(me.vertices)*3,'f');me.vertices.foreach_get('co',v)
 p=v.reshape(-1,3)
 # The V10 clumps have five repeated pole vertices at each end of a 4-ring grid.
 poles=np.all(abs(np.diff(p,axis=0))<1.e-5,axis=1)
 runs=np.flatnonzero(np.diff(np.r_[0,poles,0])).reshape(-1,2)
 ends=runs[np.diff(runs).ravel()==4,0]
 if not len(ends):return
 heads=ends[::2];assert np.all(ends[1::2]-heads==15)
 radius=np.linalg.norm(p[heads+5]-p[heads+7],axis=1)*.61
 matrix=np.array(C@obj.matrix_world,'f')
 p=p@matrix[:3,:3].T+matrix[:3,3]
 centers=(p[heads]+p[heads+15])*.5
 # Reproduce export.py's quantisation independently per material, so neighbouring
 # vines sharing the same material and even welded vertices keep their faces.
 tri=np.empty(len(me.loop_triangles)*3,'i');me.loop_triangles.foreach_get('vertices',tri)
 tri=tri.reshape(-1,3)
 ball=np.zeros(len(p),bool);ball[(heads[:,None]+np.arange(20)).ravel()]=True
 remove=ball[tri[:,0]]
 assert np.all(ball[tri]==remove[:,None])
 step={'roots':.015,'crown':.045,'wild':.092,'nest':.048}[name]
 if len(tri)<3400:step=min(step,.009)
 bins=np.floor(p/(step*(3.65 if low else 1))+.5).astype('int64')
 _,rev,count=np.unique(key(bins),return_inverse=True,return_counts=True)
 rev=rev.ravel();tri=rev[tri]
 a,b,c=tri.T;keep=(a!=b)&(a!=c)&(b!=c)
 if not keep.any():return
 sel,ix=np.unique(tri[keep],return_inverse=True)
 xyz=np.array([np.bincount(rev,p[:,j])/count for j in range(3)],'f').T[sel]
 if name=='nest':
  # fit.py shifts this layer near the walkway, entirely before the road bend.
  def smooth(t):
   u=np.clip(t,0,1);return u*u*(3-2*u)
  for cloud in (xyz,centers):
   x,y,z=cloud.T
   assert y.max()<32
   road=.74*y-1.06+.36*np.sin(y*1.06)
   x-=2.8*smooth((y-23)/3)*(1-smooth((abs(x-road)-3)/5))
 candidates=np.flatnonzero(np.max(abs(position-xyz[0]),axis=1)<.00001)
 offset=next((start for start in candidates if np.allclose(position[start:start+len(xyz)],xyz,atol=.00002)),None)
 assert offset is not None,(obj.name,len(xyz),candidates[:4],xyz[0])
 # A welded triangle present in both a vine and a clump still belongs to the vine.
 indices=key(ix.reshape(-1,3)+offset)
 faces=np.setdiff1d(indices[remove[keep]],indices[~remove[keep]])
 print(name,low,group,len(heads),len(faces),np.percentile(radius,[5,50,95]).round(3),flush=True)
 return faces,np.column_stack((centers,radius,np.full(len(radius),group)))
for name in dict.fromkeys(layers.values()):
 for low in [False,True]:
  asset=name+('-low' if low else '')
  position,triangles=stream(asset)
  res=[]
  for g in bpy.context.scene.collection.children:
   if not g.name[:2].isdigit():continue
   group=int(g.name[:2])
   if layers.get(group)!=name:continue
   for o in g.objects:
    if o.type!='MESH' or o.hide_render or not o.visible_camera or o.active_material.name not in ['苔藓','轮生鳞苔','湿苔 · 地衣']:continue
    item=extract(o,group,name,low,position)
    if item is not None:res.append(item)
  delete=np.flatnonzero(np.isin(key(triangles),np.concatenate([d for d,_ in res]),kind='sort'))
  assert len(delete)>0
  print(asset,len(delete),'faces to replace',flush=True)
  np.savez(root/(asset+'.npz'),delete=delete,sites=np.vstack([q for _,q in res]))
