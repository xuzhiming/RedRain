import {world} from './physics.js'
import {route,trail} from './route.js'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {unpack} from './download.js'
import files from './sizes.js'
const read=s=>unpack(s,Uint8Array.from(gunzipSync(Buffer.concat(Array.from({length:files[s].parts},(_,i)=>fs.readFileSync('data/'+s+'-'+files[s].hash+'-'+i+'.bin'))))).buffer)
for(const name of Object.keys(files)){
 const bytes=read(name)
 if(process.argv[2]&&!name.endsWith('-lite'))assert.ok(Buffer.from(bytes).equals(fs.readFileSync(process.argv[2]+'/'+name+'.bin')),name)
}
// New leaf midribs run from a fixed base to a flexible tip in both meshes.
for(const layer of ['roots','crown','nest','wild'])for(const suffix of ['','-low']){
 const name=layer+suffix,data=read(name),[nv,ni]=new Uint32Array(data,0,2)
 const v=new Uint8Array(data,8,nv*24),p=new Float32Array(data,8,nv*6)
 const idx=new Uint32Array(data,8+nv*24,ni)
 let anchors=0,tips=0,bridge=0
 for(const i of idx){
  assert.ok(i<nv,name)
  if(v[i*24+15]!==11)continue
  const u=v[i*24+20],x=p[i*6],z=p[i*6+1],y=-p[i*6+2]
  assert.ok(Number.isFinite(x+y+z)&&v[i*24+23]===0,name)
  if(u===0)anchors++
  if(u===255)tips++
  if(layer==='crown'&&x>7&&x<10.5&&y>16&&y<19&&z>2&&z<5)bridge++
 }
 assert.ok(anchors&&tips&&(layer!=='crown'||bridge>100),name)
}
console.log('PASS  attached foliage on bridge, roots, nest and forest at both detail levels')
// Petal coordinates and anther emission must survive both mesh detail levels.
for(const name of ['roots','roots-low','crown','crown-low']){
 const data=read(name),[nv,ni]=new Uint32Array(data,0,2)
 const v=new Uint8Array(data,8,nv*24),idx=new Uint32Array(data,8+nv*24,ni)
 let petals=0,anthers=0,minU=255,maxU=0,minV=255,maxV=0
 for(const i of idx){
  assert.ok(i<nv,name)
  const k=i*24
  if(v[k+15]===8&&v[k+23]>0)anthers++
  if(v[k+15]!==7)continue
  petals++
  minU=Math.min(minU,v[k+20]);maxU=Math.max(maxU,v[k+20])
  minV=Math.min(minV,v[k+21]);maxV=Math.max(maxV,v[k+21])
 }
 assert.ok(petals&&anthers&&minU===0&&minV===0&&maxU===255&&maxV===255,name)
}
console.log('PASS  lily UVs, pollen and mesh indices at both detail levels')
// At water level below the viaduct, multiple flattened faces used to fight
// for the same depth. Probe the actual triangle interiors in both LODs.
for(const name of ['wild','wild-low']){
 const data=read(name),[nv,ni]=new Uint32Array(data,0,2)
 const p=new Float32Array(data,8,nv*6),idx=new Uint32Array(data,8+nv*24,ni)
 const probes=[[22.23,32.023],[27.03,31.823],[17.43,47.123],[12.53,54.423]]
 const hits=probes.map(()=>0)
 for(let i=0;i<ni;i+=3){
  const a=6*idx[i],b=6*idx[i+1],c=6*idx[i+2]
  if(Math.max(Math.abs(p[a+1]),Math.abs(p[b+1]),Math.abs(p[c+1]))>1e-6)continue
  const ux=p[b]-p[a],uz=p[b+2]-p[a+2],vx=p[c]-p[a],vz=p[c+2]-p[a+2]
  const det=ux*vz-uz*vx
  if(Math.abs(det)<1e-8)continue
  probes.forEach(([x,y],j)=>{
   const dx=x-p[a],dz=-y-p[a+2]
   const u=(dx*vz-dz*vx)/det,v=(ux*dz-uz*dx)/det
   if(u>0&&v>0&&u+v<1)hits[j]++
  })
 }
 assert.ok(hits.every(n=>n<=1),name+' overlapping waterline faces: '+hits)
}
const floor=route({add(){}},new Float32Array(read('height'))),nav=world(read('solid'),floor)
for(const [x,y,h] of [[0,0],[-1.1,9.9],[7.35,11.88],[11.78,13.97,9.44],[20.2,67,28.4],[0,6],[0,10],[0,16]]){
 const dest=nav.safe(x,y,h,!!h)
 assert.ok(dest && nav.free(...dest,!!h))
 assert.ok(Math.hypot(dest[0]-x,dest[1]-y)<1)
}
const origin=[0,0,1.69]
assert.equal(nav.safe(110,110,2,true),null)
assert.ok(nav.canLand(0,0,.34))
assert.ok(nav.canLand(0,0,8))
assert.equal(nav.canLand(0,16,12),false)
assert.ok(nav.slide(...origin,0,0,-3,true)[2]>=.3)
// Long displacements simulate missed frames. The camera must stop on the near side.
for(const [start,delta,air,limit] of [
 [origin,[-4,6,0],false,1.4],
 [nav.safe(-1.1,9.9,0,false),[-4.8,6,0],false,4],
 [[-3.2,12.7,3.8],[-5,7,0],true,1.6],
 [[20.2,67,28.4],[-31,0,0],true,16]
]){
 assert.ok(nav.free(...start,air))
 const end=nav.slide(...start,...delta,air)
 assert.ok(nav.free(...end,air))
 const moved=Math.hypot(...end.map((v,i)=>v-start[i]))
 assert.ok(moved>.1&&moved<limit)
}
console.log('PASS  teleport, landing, ground, root, station and tower walls')
let stair
for(let step=0;step<=400;step++){
 const i=step/100,t=.23-.14*Math.max(i-1.3,0)-.37*Math.max(i-3.25,0)
 const x=1.203-.305*i+t,y=11.013+.952*i+t*.32
 stair=stair?nav.slide(...stair,x-stair[0],y-stair[1],0,false):nav.safe(x,y,0,false)
 assert.ok(Math.hypot(stair[0]-x,stair[1]-y)<.001)
}
assert.ok(stair[2]>3.5)
console.log('PASS  rotated stairs to station deck')
for(const dt of [.016,.033,.09]){
 let p=origin,d=0
 while(d<76){
  d=Math.min(76,d+2.75*dt/Math.hypot(1,(trail(d+.12)-trail(d-.12))/.24))
  p=nav.slide(...p,trail(d)-p[0],d-p[1],0,false)
  assert.ok(nav.free(...p,false)&&Math.hypot(p[0]-trail(d),p[1]-d)<.001)
 }
 console.log('PASS  trail to tower at Y=76 with dt',dt)
}
import {walker,room,surface} from './walker.js'
const local=([x,y])=>[(x+3.97)*Math.cos(.31)+(y-13.61)*Math.sin(.31)-4.4,14-(x+3.97)*Math.sin(.31)+(y-13.61)*Math.cos(.31)]
const grate=new Uint8Array(read('grate'))
assert.equal(surface(1.2,2.5,0,grate),'water')
assert.equal(surface(1.9,4,0,grate),'steel')
assert.equal(surface(4,8,.15,grate),'soil')
for(const dt of [.01,.016,.03,.06,.09]){
 const walk=(p,k,n)=>{
  const a=-.31+k*Math.PI/2
  for(let i=0;i<n/dt;i++)p=nav.slide(...p,3.7*dt*Math.sin(a),3.7*dt*Math.cos(a),0,false)
  return p
 }
 const start=nav.safe(1.498,10.111,0,false),door=walk(start,0,3),desk=walk(door,-1,1.6)
 assert.ok(room(...door)&&room(...desk)&&local(desk)[0]<-5.8)
 const back=walk(walk(desk,1,2.5),2,3)
 assert.ok(!room(...back)&&local(back)[1]<8)
 for(const base of [origin,door,desk]){
  const avatar=walker(nav,floor)
  assert.ok(avatar.jump());assert.ok(!avatar.jump())
  let p=base,top=p[2],landings=0
  for(let i=0;i<1.5/dt;i++){
   const tick=avatar.walk(...p,0,0,dt)
   p=tick.pos;top=Math.max(top,p[2])
   if(tick.landed)landings++
   assert.ok(nav.free(...p,false))
  }
  assert.equal(landings,1)
  assert.ok(!avatar.jumping&&Math.abs(p[2]-base[2])<.001)
  if(base===origin)assert.ok(top>2.41&&top<2.53)
 }
}
console.log('PASS  enter and exit station, jump and land, wet and solid surfaces')

assert.ok(nav.free(11,14,4.3,true),'bridge closeup needs clear air')
