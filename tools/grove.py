"""Build the two wetland plant LODs in Blender. Units are metres, Z up.
Run from RedRain using blender -b -t 4 --factory-startup -P pages/tools/grove.py.
Run epiphytes.py first on the V10 scene to index the pre-botany streams.
"""
import bpy, random, numpy as np
from pathlib import Path
from math import sin,cos,pi,atan2
from mathutils import Vector as V
from mathutils.noise import noise_vector

root=Path('botany')
src=root/'source'
dest=Path('roam/assets')
bpy.ops.wm.read_factory_settings(use_empty=True)
Z=V((0,0,1))
tau=pi*2
# Web vertex data: packed pigment and family, then irradiance and emission.
oak=(67,38,31,2); wine=(94,34,45,2); soot=(47,29,31,2); moss=(68,80,39,3)
thread=(254,160,128,8); pearl=(255,212,175,8); dew=(151,185,195,10)
resin=(236,148,108,9)
def reset(seed):
 global rng,U,R,pick
 rng=random.Random(seed);U=rng.uniform;R=rng.random;pick=rng.choice
def vert(p,c,gl=(0,0,0,0)):
 points.append(p);colors.append((*c,*gl))
 return len(points)-1
def quad(a,b,c,d):
 faces.extend([(a,b,c),(a,c,d)])
def path(ctrl,sub):
 pts=list(map(V,ctrl));samples=[]
 for i in range(len(pts)-1):
  a,b,c,d=pts[max(i-1,0)],pts[i],pts[i+1],pts[min(len(pts)-1,i+2)]
  for j in range(sub):
   t=j/sub
   samples.append(b+.5*t*((c-a)+t*((2*a-5*b+4*c-d)+t*(3*(b-c)+d-a))))
 return samples+[pts[-1]]
def tube(pts,r,end,c,n=6,rough=0,gl=(0,0,0,0)):
 n=max(3,n//2) if low else n
 side=None
 for i,p in enumerate(pts):
  t=i/(len(pts)-1);tan=(pts[min(i+1,len(pts)-1)]-pts[max(0,i-1)]).normalized()
  if side is None:side=tan.orthogonal().normalized()
  else:side=(side-tan*side.dot(tan)).normalized()
  up=tan.cross(side)
  rad=(end+(r-end)*(1-t)**1.16)*(1+rough*(.27*sin(t*27)+.22*cos(t*45)))
  start=len(points)
  for j in range(n):
   a=tau*j/n
   wr=1+rough*(.54*sin(5*a+t*7)+.36*sin(3*a-t*9)+.25*cos(7*a+t*13))
   pt=p+(side*cos(a)+up*sin(a))*rad*wr
   if rough>.17 and not low:pt+=noise_vector(pt*7.83)*rad*.108
   k=vert(pt,c,gl(t) if callable(gl) else gl)
   if i:
    nxt=start+(j+1)%n;quad(k-n,nxt-n,nxt,k)
def bead(p,r,h,c,n=7,gl=(0,0,0,0),w=1):
 n=max(4,n//2) if low else n
 m=max(3,n*2//3);base=len(points)
 for i in range(m+1):
  a=pi*(i/m-.5)
  for j in range(n):
   t=tau*j/n
   k=vert(p+V((cos(a)*r*cos(t),cos(a)*r*w*sin(t),sin(a)*h)),c,gl)
   if i:
    l=base+i*n+(j+1)%n;quad(k-n,l-n,l,k)
def lily(x,y,z,r,seed,focus=False,tilt=.1,count=7):
 reset(seed)
 p=V((x,y,z)); close=focus and not low
 anchor={78:(3.3,16.59,3.2),79:(15.72,16.72,6.22),80:(13.03,16.22,6.17),81:(10.41,17.28,3.85),82:(17.79,20.32,4.17)}.get(seed,(x-.19*r,y+.23*r,z-1.37*r))
 # Every peduncle ends inside its limb.
 tube(path([anchor,V(anchor).lerp(p,.52)+V((.071,.043,-.09))*r,(x-.06*r,y+.065*r,z-.22*r),p],5),.106*r,.057*r,wine,9,.18)
 bead(p-Z*.034*r,.182*r,.104*r,(111,30,41,2),13,(52,12,5,0))
 # The throat, blade and recurved tip share a continuous UV domain.
 for i in range(count):
  reset(1750+seed*13+i)
  a=tau*i/count+U(-.117,.117)+.23
  d=V((cos(a),sin(a),0));s=V((-d.y,d.x,0))
  L=r*U(.89,1.19);arch=U(.23,.39);fall=U(.153,.35)
  width=U(.29,.382);turn=U(-.29,.25);curl=U(-.17,.17);phase=U(0,tau)
  if d.y<-.47:arch*=.57;fall*=.83;L*=.88
  if seed==825 and i in (0,7):L*=1.07
  if seed==825 and i==7:fall=.49;arch=.21;turn=-.04
  if seed==825 and i==6:arch=.19;fall=.11;L*=.83
  if seed==825 and i==0:arch=.245;fall=.18;turn=-.013
  def point(t,k):
   bell=max(.0001,sin(pi*t))**.68
   span=width*(.024+bell**.78)*(1+.065*sin(16*t+phase)+.022*sin(41*t+phase))
   stretch=t+.122*sin(t*pi)-.137*t**4+.006*k*k*bell
   crest=arch*sin(t*pi*.974)-fall*t**4+tilt*t*d.y
   curlZ=.068*k*k*bell+.054*k*bell*sin(5*t+phase)+curl*k*t*bell
   hem=.022*k**3*bell*(sin(25*t+phase)+.46*sin(53*t+phase))
   return p+L*(d*stretch+s*(k*span+turn*t*t)+Z*(crest+curlZ+hem))
  m,n=(39,16) if close else ((14,7) if not low else (8,4))
  shift=rng.randrange(240)
  for j in range(m+1):
   t=j/m
   for l in range(n+1):
    k=2*l/n-1
    v=vert(point(t,k),(int(142+99*t),int(34+117*t),int(54+95*t),7),(round(t*255),round(255*l/n),shift,0))
    if j and l:quad(v-n-2,v-1,v,v-n-1)
  if not low:
   for k in [-1,1,0]:
    tube([point(j/m,k) for j in range(m+1)],r*(.003 if k else .006),.001*r,(218,145,143,5) if k else (143,54,70,5),4)
   if close:
    for j in range(13):
     k=U(-1,1) if j<5 else pick([-1,1])
     t=U(.35,.99);rad=U(.0028,.0105)*r
     bead(point(t,k)+Z*rad*.31,rad,rad*U(1.,1.71),dew,6)
    if i%3==0:
     drop=point(1,0)
     tube([drop,drop-Z*r*.044],.004*r,.007*r,dew,5)
     bead(drop-Z*r*.05,.011*r,.021*r,dew)
 reset(seed+295)
 # Splayed filaments with a recurved tip and one pearl anther each.
 for i in range(10 if focus else 8):
  a=i*2.399+.11;w=U(.198,.572);h=U(.44,.989);dip=U(.046,.169)
  if i==0:w=.2;h=.94
  d=V((cos(a),sin(a),0))
  if seed==825:d.x+=.136
  m=22 if close else (6 if low else 12)
  q=[p+r*(d*w*(.084+.285*t+.631*t**1.89)+Z*(h*(1-(1-t)**2.24)-dip*t**6)) for t in [j/m for j in range(m+1)]]
  tube(q,.0082*r,.0036*r,thread,6,0,lambda t:(0,0,0,int(39+23*t)))
  bead(q[-1],r*.016,r*.022,pearl,8,(0,0,0,105))
 bead(p+Z*.035*r,.077*r,.061*r,thread,11,(0,0,0,60))
# Shared folded blade profile. UV.x follows the midrib and UV.y crosses the blade.
# A narrow base and a tapered tip let foliage render from either side without alpha.
palette=[(82,111,56),(57,93,63),(98,117,57),(70,97,49),(68,106,74),(114,114,54)]
def blade(base,axis,normal,w,color,u,detail=True):
 length=axis.length
 side=axis.cross(normal).normalized()
 if side.length<.1:side=axis.orthogonal().normalized()
 face=side.cross(axis).normalized()
 arch=u.uniform(.09,.31)*length
 twist=u.uniform(-.29,.29)
 curl=side*(length*u.uniform(-.16,.16))-Z*(length*u.uniform(.08,.37))
 def point(t,s):
  mid=base+axis*t+face*(arch*sin(pi*t))+curl*t*t
  wide=w*abs(sin(pi*t))**.81
  tint=.66+.47*t+.09*abs(s)
  rgb=tuple(round(k*tint) for k in color)
  return vert(mid+wide*(side*s+face*(twist*t*s-.26*abs(s))),(*rgb,11),(round(t*255),round(127.5*(s+1)),0,0))
 i=point(0,0)
 if not detail:
  point(.46,-1);point(1,0);point(.46,1);quad(i,i+1,i+2,i+3)
  return
 for t in (.34,.68):
  for s in (-1,0,1):point(t,s)
 point(1,0)
 faces.extend([(i,i+1,i+2),(i,i+2,i+3)])
 quad(i+1,i+4,i+5,i+2);quad(i+2,i+5,i+6,i+3)
 faces.extend([(i+4,i+7,i+5),(i+5,i+7,i+6)])

def spray(anchor,normal,size,seed,fern=False):
 u=random.Random(seed)
 side=normal.orthogonal().normalized()
 plane=normal.cross(side)
 phase=u.uniform(0,tau)
 color=u.choice(palette)
 if fern and not low:
  out=normal*.63+(side*cos(phase)+plane*sin(phase))*.72
  across=out.cross(Z+normal*.3).normalized()
  stem=[anchor+size*(out*t+Z*(.29*t-.75*t*t)) for t in [i/8 for i in range(9)]]
  tube(stem,.022*size,.004*size,(62,84,36,3),4)
  for j in range(2,8):
   s=(-1)**j
   d=(out*.52+across*s*.79-Z*.36)*size*(1.-.061*j)*u.uniform(.38,.64)
   blade(stem[j],d,Z+normal*.64,d.length*u.uniform(.16,.25),color,u)
  blade(stem[-1],(out-Z*.81)*size*.24,Z+normal*.55,size*.049,color,u)
  return
 count=1 if low else (u.randint(3,6) if size>.115 else u.randint(2,4))
 for j in range(count):
  a=phase+2.4*j+u.uniform(-.27,.27)
  spread=side*cos(a)+plane*sin(a)
  d=(spread*u.uniform(.57,1.05)+normal*u.uniform(.36,.85)+Z*.11)*size*u.uniform(.65,1.16)
  blade(anchor,d,normal+Z*.47,d.length*u.uniform(.124,.261),color,u,not low and size>.091)

def colonize(asset,sites,v,tri):
 from mathutils.bvhtree import BVHTree
 # Project each original moss site onto the closest surviving trunk or vine.
 # Even neighbouring pieces with shared vertices have an actual point of contact.
 pos=v[:,:12].copy().view('f')[:,[0,2,1]]*[1,-1,1]
 woodFaces=tri[np.isin(v[tri[:,0],15],[2,3])]
 used,remap=np.unique(woodFaces,return_inverse=True)
 accel=BVHTree.FromPolygons(pos[used].tolist(),remap.reshape(-1,3).tolist(),all_triangles=True)
 seen=set()
 for i,(x,y,z,r,group) in enumerate(sites):
  seed=1901+i*3+int(group)*41531
  u=random.Random(seed)
  if r<(.082 if low else .022) or z<.15:continue
  if low and u.random()<.38:continue
  p=V((x,y,z))
  hit,n,_,distance=accel.find_nearest(p)
  if distance>max(.11,r*2.6) or n.length<.1:continue
  if (p-hit).dot(n)<0:n=-n
  if distance<.014 and n.z<-.25:n=-n
  grid=.07 if group==28 else min(.147,max(.04,r))
  key=tuple(round(k/grid) for k in hit)
  if key in seen:continue
  seen.add(key)
  size=float(r)*u.uniform(.86,1.74)
  fern=group==28 and u.random()<.32
  if fern:size*=1.58
  if asset.startswith('wild'):size*=.65
  spray(hit-n*min(.003,.024*size),n,size,seed,fern)
 print(asset,'attached leaf sprays',len(seen),flush=True)

def wood(ctrl,r,end,seed,coils=3,c=oak,flute=.235):
 reset(seed)
 q=path(ctrl,3 if low else 6)
 for i in range(1,len(q)-1):
  q[i]+=noise_vector(q[i]*2.7+V((seed%13,2,3)))*r*.19*sin(pi*i/(len(q)-1))
 tube(q,r,end,c,21 if r>.15 else 11,flute)
 # Small shoots growing out of the bark, independent of the root curl seed.
 sprout=random.Random(941+seed)
 if not low:
  for k in range(1,len(q)-1):
   if sprout.random()>.42:continue
   t=k/(len(q)-1);radius=end+(r-end)*(1-t)**1.16
   tan=(q[k+1]-q[k-1]).normalized()
   vec=V((sprout.uniform(-.6,.6),sprout.uniform(-1.,.15),sprout.uniform(.2,1)))
   out=(vec-tan*vec.dot(tan)).normalized();side=out.cross(tan)
   origin=q[k]+out*radius*.82
   size=min(.256,radius*sprout.uniform(.26,.67))
   spray(origin,out,size,seed*131+k)
 for j in range(coils):
  a=j*2.4+U(-.38,.38);b=U(-4.8,4.8);f=U(.74,1.1)
  tendril=[]
  for i,p in enumerate(q):
   t=i/(len(q)-1)
   tangent=(q[min(i+1,len(q)-1)]-q[max(0,i-1)]).normalized()
   shift=a+b*t+.34*sin(t*9+j)
   if i==0:normal=tangent.orthogonal().normalized()
   normal=(normal-tangent*tangent.dot(normal)).normalized()
   off=normal*cos(shift)+tangent.cross(normal)*sin(shift)
   tendril.append(p+off*(r*(1-t)+end*t)*f*(.96+.087*cos(t*11+a)))
  color=pick([wine,oak,soot,wine,moss]);size=r*U(.068,.226)
  # Return the strands to the parent instead of leaving floating tube ends.
  for k in (0,1,-1,-2):tendril[k]=tendril[k].lerp(q[k],.93 if k in (0,-1) else .38)
  if not low or j<2:
   tube(tendril,size,end*.126,color,6,.22)
   if not low and j%2==0:
    line=[v+noise_vector(v*3.76)*size*.63 for v in tendril]
    tube(line,size*.41,end*.07,wine,5,.14)
def twig(p,ang,L,r,depth,seed):
 rand=random.Random(seed);u=rand.uniform
 q=[p];turn=u(-.48,.48);az=ang
 for j in range(5):
  az+=u(-.37,.37)+turn*.35-az*.037
  q.append(q[-1]+V((sin(az),u(-.43,.43),cos(az)))*L*u(.146,.245))
 tube(q,r,r*(.31 if depth else .02),pick([soot,oak,wine]),6,.17)
 if depth:
  for j,k in enumerate((2,4,5)):
   if j==1 and u(0,1)<.39:continue
   v=q[k]-q[k-1];a=atan2(v.x,v.z)
   twig(q[k],a*.71+(-1)**j*u(.38,1.12),L*u(.45,.77),r*u(.35,.62),depth-1,seed*3+j)
def beard(x,y,z,L,seed):
 reset(seed)
 p=V((x,y,z))
 for j in range(2 if low else 6):
  a=U(0,tau);length=L*(1 if j==0 else U(.28,1.15));radius=U(.009,.034)*L
  m=6 if low else 14
  q=[p+V((.088*cos(t*6+a)+t*.053,.077*sin(t*5+a),-t*length)) for t in [i/m for i in range(m+1)]]
  tube(q,radius,.002,pick([soot,moss,wine]),5,.19)
  if not low and j%2==0:
   for k in range(4,13,2):
    w=U(.014,.047)
    spray(q[k],V((sin(k+a),cos(k+a),-.36)).normalized(),w*2.56,seed*271+j*19+k)
   bead(q[-1],.013,.031,dew,6)
def foreground():
 # Route around the steam pipe and burrow into the damp soil.
 wood([(-2.38,2.68,1.69),(-1.99,2.33,1.39),(-1.81,2.16,1.24),(-1.44,1.93,1.07),(-1.24,1.77,.97),(-1.06,1.71,.64),(-.86,1.85,.38),(-.52,2.36,.19)],.116,.019,18,5)
 wood([(-2.47,3.24,2.03),(-2.03,3.32,1.68),(-1.61,3.39,1.47),(-1.15,3.56,1.35),(-.84,3.61,1.03),(-.64,3.48,.83),(-.42,3.4,.37)],.097,.017,231,5,wine)
 wood([(-1.72,2.73,1.16),(-1.53,2.59,1.06),(-1.21,2.41,.94),(-1.13,2.36,.72),(-1.15,2.43,.46),(-.88,2.34,.2)],.062,.009,214,4,oak)
 for j in range(3):
  wood([(-2.76,3.07,2.32),(-2.32,3.16,2.06),(-1.86,3.34,1.7+j*.04),(-1.31,3.39+j*.05,1.52),(-.93,3.42,1.26),(-.78+j*.08,3.27,.98),(-.64+j*.08,3.15,.46)],.071,.012,851+j,3,wine if j!=1 else moss)
 for k,rec in enumerate([
 (-1.80,2.15,1.463,.423,True,.145,8),(-.754,1.13,1.015,.182,True,.13,7),(2.05,2.31,.731,.234,True,.17,8),
 (-2.83,3.94,2.54,.286),(-1.55,4.58,1.43,.349),(-1.09,5.53,.82,.216),
 (2.67,5.51,.53,.164),(1.16,7.03,.68,.26),(.86,7.32,.42,.173)]):
  lily(*rec[:4],825+k,*rec[4:])
def ridge():
 # Old pollarded hornbeam. Limbs grow out of the right bank and fork back over the opening.
 branches=[
 ([(18.3,18.3,2.18),(16.62,17.8,4.13),(15.68,17.12,5.21),(15.84,16.67,6.1),(15.39,16.28,7.09),(15.84,16.61,8.34),(15.58,16.81,9.55),(15.92,17.,10.74),(15.52,17.27,12.45)],.92,.119),
 ([(15.55,16.5,6.56),(14.75,16.32,7.14),(14.34,16.1,7.09),(13.73,15.98,7.56),(13.07,16.18,7.42),(12.23,16.34,7.86),(11.78,16.12,8.88)],.426,.056),
 ([(14.3,16.12,7.1),(14.19,16.,7.78),(13.83,16.2,8.42),(14.05,16.44,8.96),(14.55,16.6,9.2),(14.92,16.72,8.77),(14.79,16.7,8.49)],.245,.033),
 ([(15.68,16.76,9.44),(15.23,16.66,10.34),(14.33,16.62,10.16),(13.76,16.24,10.98),(13.19,16.52,10.99),(12.64,16.87,11.74)],.38,.054),
 ([(15.47,16.35,7.21),(16.55,16.75,7.58),(17.13,16.44,8.28),(17.81,16.26,8.35),(18.2,16.53,9.21)],.49,.073),
 ([(15.7,16.6,8.5),(16.1,16.51,9.32),(16.84,16.4,9.71),(17.12,16.3,10.57),(17.54,16.61,11.14)],.282,.032),
 ([(15.89,17.,5.81),(15.18,16.44,5.32),(14.17,16.28,5.48),(13.12,16.62,5.02),(12.38,17.1,5.29),(11.28,17.49,4.53)],.398,.036),
 ([(10.1,22.7,6.16),(10.88,22.78,7.47),(10.2,22.34,9.24),(9.57,22.13,9.96),(8.65,22.,10.28),(8.11,21.9,11.4)],.59,.079),
 ([(10.2,22.34,9.24),(10.88,22.12,10.03),(11.12,22.13,10.93),(11.75,22.5,11.44),(11.55,22.4,12.68)],.413,.057),
 ([(10.46,22.61,8.1),(9.18,22.34,8.7),(8.4,22.14,8.56),(7.59,22.32,8.92),(7.21,22.27,9.46)],.295,.036)]
 for i,(q,r,end) in enumerate(branches):
  wood(q,r,end,142+i,7 if i==0 else 4,soot,.31)
  if i in (1,2,3,4,5,7,8):
   for k in range(1,len(q)-1):
    u=random.Random(906+i*78+k)
    if u.random()<.22:continue
    sign=(-1 if k%2 else 1)
    twig(V(q[k]),sign*u.uniform(.48,1.43),u.uniform(.57,1.19),.058,0 if low else 2,692+i*81+k)
  if i not in (2,6):
   for j in range(1,4):
    twig(V(q[-j]),(-1 if i in [1,3,7,9] else 1)*(.47+j*.19),1.28-j*.12,.103 if j<3 else .072,1 if low else 3,64+i*20+j)
 wood([(8.06,17.29,2.69),(9.67,16.78,3.29),(10.51,16.46,3.79),(11.32,16.63,3.85),(12.17,16.68,4.33),(13.13,16.31,4.76),(14.07,16.05,4.34),(15.07,16.29,4.03),(16.88,17.02,2.44)],.21,.037,412,7,wine,.32)
 wood([(15.72,16.61,6.27),(15.26,16.32,5.78),(14.15,16.03,5.95),(13.12,16.21,6.26),(12.34,16.38,5.99),(11.69,16.91,5.16)],.161,.025,178,5)
 for j in range(3):
  wood([(14.41,16.93,4.5),(14.21+j*.28,16.67,4.09),(14.51+j*.18,16.7,3.7),(14.67+j*.08,16.77,3.26),(15.04+j*.12,17.16,2.61)],.123,.025,773+j,3)
 # Young growth winds around the crown and sprouts in interrupted patches.
 for i in range(8):
  reset(481+i)
  ctrl=[(8.53,17.1,2.54),(9.84,16.74,3.58),(10.61,16.49,3.98),(11.55,16.68,4.05),(12.2,16.5,4.59),(13.03,16.32,4.95),(13.99,16.21,4.51),(14.89,16.21,4.12),(15.48,16.59,3.88),(16.31,16.91,3.03)]
  line=path(ctrl,3 if low else 7);a=i*2.4
  for j,v in enumerate(line):
   v.y+=.15*sin(a+j*.47)+U(-.037,.037)
   v.z+=.116*cos(a+j*.33)+U(-.054,.059)+.06
  tube(line,U(.038,.091),.012,moss if i%3==0 else pick([oak,soot,wine]),6,.22)
  if not low:
   for j,v in enumerate(line[4:-4]):
    if R()>.49:continue
    angle=U(0,tau);length=U(.05,.26)
    for k in range(11):
     a=angle+k*2.4
     stem=v+V((U(-.06,.06),U(-.07,.05),.0))
     dr=V((cos(a),sin(a),U(-1.08,1.7)))*length*U(.34,1.15)
     side=V((-sin(a),cos(a),.35))*length*.143
     col=pick([moss,(58,75,45,3),(42,65,51,3),(79,41,39,3)])
     q=vert(stem,col)
     mid=stem+dr*.51+Z*(length*.16)
     vert(mid+side,col);vert(stem+dr,col);vert(mid-side,col)
     quad(q,q+1,q+2,q+3)
    if R()<.29:bead(v+V((0,-.1,.03)),.014,.021,(84,233,211,0),5,(0,0,0,81))
 # A low foreground arch of interleaved sapwood, a thinner upper crest and drooping roots.
 for i,ctrl in enumerate([
 [(6.7,18.7,1.07),(8.34,18.21,2.27),(9.75,17.5,3.46),(11.31,17.14,4.24),(12.28,16.98,4.12),(13.56,16.88,4.77),(15.34,16.92,4.6),(16.37,16.94,3.89),(17.4,17.67,2.13),(18.44,18.39,1.21)],
 [(7.68,18.28,1.24),(9.72,17.67,3.29),(10.5,17.22,3.75),(12.41,16.72,4.64),(13.87,16.66,4.12),(14.63,16.49,4.28),(16,16.75,3.67),(16.77,17.56,1.61)],
 [(10.26,18.14,4.04),(11.02,17.94,4.68),(12.19,17.65,4.91),(13.27,17.29,5.44),(14.17,17.32,5.21),(15.23,17.57,5.68),(16.73,17.28,5.14)]]):
  wood(ctrl,[.4,.285,.15][i],.09,317+i,6,[oak,wine,moss][i],.286)
 for i,(x,y,z,l) in enumerate([(9.8,17.6,3.51,1.55),(10.31,17.38,3.64,.74),(11.6,17.2,4.21,1.29),(12.46,17.48,4.12,.84),(13.3,17.24,4.62,1.84),(14.31,16.65,4.29,1.38),(15.65,16.86,3.92,1.99),(14.26,16.08,7.22,1.23),(13.01,16.21,7.45,1.81),(12.19,16.31,7.94,.99),(16.17,16.69,7.46,1.6)]):
  beard(x,y,z,l,821+i)
 for i,(x,y,z,r) in enumerate([(11.59,16.69,4.01,.43),(14.66,16.61,3.14,.392),(10.13,22.15,8.6,.49)]):
  reset(i+19);p=V((x,y,z))
  bead(p,r*.94,r*(.62+i*.16),resin,17,(0,0,0,72),.76)
  for j in range(25 if not low else 5):
   a=U(0,tau);v=U(.15,.93);size=r*U(.021,.167)
   bead(p+V((cos(a)*r*.91*v,-r*.745*(1-v*v)**.5,sin(a)*r*v*.6)),size,size*1.34,resin,6,(0,0,0,68))
  for j in (-2,-1,1,2):
   phase=U(-2,2);a=j*.57+U(-.33,.32)
   q=[p+V((sin(a+t*.68+.19*sin(t*5+phase))*r*cos(t),-r*.77*cos(a+t*.31)*cos(t),r*sin(t)*1.11)) for t in [-1.36+k*.21 for k in range(15)]]
   tube(q,r*U(.04,.19),r*.021,wine,6,.32)
 for i,(x,y,z,r) in enumerate([(3.41,15.72,3.99,.952),(15.36,15.87,6.67,.791),(12.94,16.24,6.48,.689),(10.24,16.82,4.31,.59),(17.95,19.94,4.91,.945)]):
  lily(x,y,z,r,78+i,False,.16,8)
def build(name):
 global points,colors,faces,low
 points=[];colors=[];faces=[];low=name.endswith('-low')
 isRoot=name.startswith('roots')
 with (src/(name+'.bin')).open('rb') as file:
  n,m=np.fromfile(file,'I',2);v=np.fromfile(file,'B',n*24).reshape(-1,24);tri=np.fromfile(file,'I').reshape(-1,3)
 with np.load(src/(name+'.npz')) as mossData:
  tri=np.delete(tri,mossData['delete'],axis=0)
  colonize(name,mossData['sites'],v,tri)
 if isRoot:
  foreground()
  # V10 group 33 starts with the silk material. Keep its existing woody stalks.
  cut=np.flatnonzero((v[:,15]==5)&(v[:,23]==0))[0]
  assert np.all(v[cut,12:16]==[252,161,141,5]) and not np.any((tri.min(1)<cut)&(tri.max(1)>=cut))
  keep=(np.arange(n)<cut)|((v[:,15]==2)&(v[:,23]==0))
  tri=(np.cumsum(keep)-1)[tri[keep[tri].all(1)]].astype('I')
  v=v[keep]
 elif name.startswith('crown'):ridge()
 # Compact the streams after removing the old clumps.
 keep,remap=np.unique(tri,return_inverse=True)
 tri=remap.reshape(-1,3).astype('I');v=v[keep]
 mesh=bpy.data.meshes.new(name)
 mesh.from_pydata(points,[],faces);mesh.update()
 obj=bpy.data.objects.new(name,mesh);bpy.context.scene.collection.objects.link(obj)
 mesh.polygons.foreach_set('use_smooth',np.ones(len(faces),'?'))
 c=np.array(colors,'B')
 xyz=np.array(points,'f')
 norm=np.empty_like(xyz);mesh.vertices.foreach_get('normal',norm.ravel())
 q=np.zeros((len(c),24),'B')
 q[:,:12]=(xyz[:,[0,2,1]]*np.array([1,1,-1],'f')).copy(order='C').view('B')
 q[:,12:16]=c[:,:4];q[:,16:19]=np.clip(127+127*norm[:,[0,2,1]]*[1,1,-1],0,254)
 q[:,19]=np.clip(172+norm[:,2]*43,60,230);q[:,20:]=c[:,4:]
 if not low:
  # Keep an editable collection with the UVs and vertex tints used by the viewer.
  uv=mesh.uv_layers.new(name='Petal')
  uv.data.foreach_set('uv',np.ascontiguousarray(c[np.array(faces).ravel(),4:6]/255,'f').ravel())
  attr=mesh.color_attributes.new(name='Tint',type='FLOAT_COLOR',domain='POINT')
  attr.data.foreach_set('color',np.column_stack(((c[:,:3]/255)**2,np.ones(len(c)))).astype('f').ravel())
  ids=c[np.array(faces)[:,0],3]
  for j,family in enumerate(np.unique(ids)):
   mat=bpy.data.materials.new({0:'孢子',2:'湿皮',3:'苔衣',5:'丝脉',7:'绡瓣',8:'花蕊',9:'树脂',10:'露滴',11:'附生小叶'}[family])
   mat.use_nodes=True
   bs=mat.node_tree.nodes.get('Principled BSDF')
   tint=mat.node_tree.nodes.new('ShaderNodeVertexColor');tint.layer_name='Tint'
   mat.node_tree.links.new(tint.outputs['Color'],bs.inputs['Base Color'])
   bs.inputs['Roughness'].default_value=.29
   if family in (7,10):bs.inputs['Transmission Weight'].default_value=.28 if family==7 else .83
   if family in (0,8,9):
    mat.node_tree.links.new(tint.outputs['Color'],bs.inputs['Emission Color'])
    bs.inputs['Emission Strength'].default_value=1.55 if family==8 else .45
   mesh.materials.append(mat)
  mesh.polygons.foreach_set('material_index',np.unique(ids,return_inverse=True)[1].ravel().astype('i'))
 else:bpy.data.objects.remove(obj,do_unlink=True)
 with (dest/(name+'.bin')).open('wb') as f:
  f.write(np.array([len(v)+len(q),tri.size+len(faces)*3],'I').tobytes())
  for a in (v,q,tri,np.array(faces,'I')+len(v)):f.write(a.tobytes())
 print(name,len(points),len(faces),flush=True)
for key in ['roots','roots-low','crown','crown-low','nest','nest-low','wild','wild-low']:build(key)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str((root/'听澜·母树和绡瓣百合.blend').resolve()),compress=True)
