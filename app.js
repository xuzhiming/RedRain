import {download,progress} from './download.js?v=5'
import {walker,room,surface} from './walker.js?v=5'
import {ambience} from './sound.js'
import {pipeline} from "./pipeline.js?v=5"
import {makeRain,impacts,rainfallMask} from "./rain.js?v=5"
import {world} from './physics.js?v=5'
import * as T from './three.module.min.js'
import {dome,mat,tick,useBark,halos} from './shaders.js?v=5'
import {clamp,route,trail,deck} from './route.js?v=5'
const $=id=>document.getElementById(id),canvas=$('scene'),ctx=$('map').getContext('2d')
const scene=new T.Scene(),cam=new T.PerspectiveCamera(62,1,.032,225),p=cam.position
const err=e=>{
 $('wait').hidden=false;$('wait').classList.remove('ready')
 $('message').textContent='场景加载失败，请刷新重试'
 $('retry').hidden=false;console.error(e)
}
$('retry').onclick=()=>location.reload()
window.addEventListener('error',e=>err(e.error||e));window.addEventListener('unhandledrejection',e=>err(e.reason))
const renderer=new T.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance'})
let scale=1
function resize(){
 renderer.setPixelRatio(Math.min(devicePixelRatio,1.55,Math.sqrt(2200000/(innerWidth*innerHeight)))*scale)
 renderer.setSize(innerWidth,innerHeight,false);cam.aspect=innerWidth/innerHeight
 cam.fov=clamp(2*Math.atan(18/17/cam.aspect)*180/Math.PI,55,83)
 cam.updateProjectionMatrix()
}
resize();window.onresize=resize
scene.add(dome,makeRain())
const base=new Map,active=new Map,requests=new Map
const queue=[],retryAt=new Map()
let inFlight=0
async function read(name){
 if(inFlight>=6)await new Promise(ready=>queue.push(ready))
 else inFlight++
 try{
  for(let i=0;i<4;i++){
   try{
    return await download(name,i)
   }catch(e){
    if(i===3)throw Error(name+' · '+e.message)
    await new Promise(ok=>setTimeout(ok,180*2**i))
   }
  }
 }finally{
  if(queue.length)queue.shift()()
  else inFlight--
 }
}
async function load(name){
 const data=await read(name),[nv,ni]=new Uint32Array(data,0,2)
 if(data.byteLength!=8+24*nv+ni*4)throw Error('模型数据不完整 '+name)
 let geo=new T.BufferGeometry(),coord=new T.InterleavedBuffer(new Float32Array(data,8,nv*6),6)
 geo.setAttribute('position',new T.InterleavedBufferAttribute(coord,3,0))
 const bytes=new Uint8Array(data,8,nv*24),colors=new Uint8Array(nv*12)
 for(let j=0;j<nv;j++)for(let i=0;i<12;i++)colors[j*12+i]=bytes[j*24+12+i]
 let packed=new T.InterleavedBuffer(colors,12)
 for(let [i,key] of ['pigment','shade','glow'].entries())geo.setAttribute(key,new T.InterleavedBufferAttribute(packed,4,i*4,true))
 geo.setIndex(new T.BufferAttribute(new Uint32Array(data,8+24*nv,ni),1))
 if(name==='basin'){
  // Submit only tiles intersecting the camera frustum. All tiles share vertex storage.
  const bank=new T.Group(),tiles=new Map(),a=geo.attributes.position,ix=geo.index.array
  const point=new T.Vector3()
  for(let j=0;j<ix.length;j+=3){
   const i=ix[j],cell=Math.floor(a.getX(i)/16)+128*Math.floor(a.getZ(i)/16)
   if(!tiles.has(cell))tiles.set(cell,{faces:[],bounds:new T.Box3()})
   const block=tiles.get(cell)
   for(let k=j;k<j+3;k++){
    block.faces.push(ix[k])
    block.bounds.expandByPoint(point.fromBufferAttribute(a,ix[k]))
   }
  }
  for(const {faces,bounds} of tiles.values()){
   const g=new T.BufferGeometry()
   g.attributes=geo.attributes;g.setIndex(faces);g.boundingSphere=bounds.getBoundingSphere(new T.Sphere())
   bank.add(new T.Mesh(g,mat))
  }
  halos({geometry:geo,add:m=>bank.add(m)})
  return bank
 }
 let obj=new T.Mesh(geo,mat);obj.name=name;obj.frustumCulled=true;halos(obj);if(name==="pool"||name==="trail")impacts(obj);return obj
}
const sound=ambience($('sound'))
let avatar,grate,stride=0
let draw,solid,nav,floor,angle=0,pitch=.026,flight=false,journey=false,travel=0,drag=null
const keys=new Set,dist=Math.hypot,spots=[
 ['原机位',0,0,0,.026],['观测站',1.498,10.111,-.31,.105],['树根拱桥',7.35,11.88,.65,.21],['巢殿',11.78,13.97,.245,.153,9.44],['环塔',20.2,67,-2.19,-.54,28.4],['工作站内',-6.00,16.23,2.54,-.34]
]
const startView=new URLSearchParams(location.search).get('view')==='bridge-leaves'?['桥冠近景',11,14,-.445,-.103,4.3]:spots[0]
const layers={
 roots:[-4,4,1,6,8],moss:[-3,4,2,5,5.6],pool:[.2,4,2,8,4.8],
 trail:[1,23,3,34,8],herbs:[0,11,2,13,6],lab:[-10,1,11,19,16],
 nest:[4,24,17,27,17.7],crown:[2,24,17,27,17.7],wild:[-22,33,30,56,9],city:[-19,21,34,78,24]
}
const zone=()=>{let y=-p.z;return room(p.x,y,p.y)?'观测站 · 工作舱':y<8?'母树湿地':p.x<3&&y<21?'观测站':y<20?(p.y>6?'巢殿山谷':'树根拱桥'):y<30?'巢殿山谷':y<43?'高架栈道':y<56?'环塔外环':'环塔内城'}
function near(key,h,x=p.x,y=-p.z){
 let [l,r,b,t,d]=layers[key]
 return dist(x-clamp(x,l,r),y-clamp(y,b,t))<d+h
}
let lastLayer=0,refreshUI=true
function stream(){
 for(let k of Object.keys(layers)){
  if(near(k,active.has(k)?3:0)){
   if(!active.has(k)&&!requests.has(k)&&performance.now()>=(retryAt.get(k)||0)){
    retryAt.delete(k)
    requests.set(k,load(k).then(o=>{
     requests.delete(k)
     if(!near(k,3)){o.traverse(m=>m.geometry.dispose());return}
     active.set(k,o);scene.add(o)
     if(base.has(k))base.get(k).visible=false
     refreshUI=true
    }).catch(error=>{
     requests.delete(k)
     retryAt.set(k,performance.now()+9000)
     console.warn(error)
     refreshUI=true
    }))
   }
  }else if(active.has(k)){
   const m=active.get(k);scene.remove(m);m.traverse(o=>o.geometry.dispose());active.delete(k);if(base.has(k))base.get(k).visible=true;refreshUI=true
  }
 }
}
function place(x,y,h,air){
 const pos=nav.safe(x,y,h,air)
 if(!pos)return false
 p.set(pos[0],pos[2],-pos[1])
 avatar.reset();stride=0;flight=air;refreshUI=true
 $('fly').classList.toggle('on',air)
 $('fly').textContent=air?'返回步行':'飞行'
 return true
}
function fly(v){
 if(!nav)return
 if(!v&&flight){
  if(!nav.canLand(p.x,-p.z,p.y)){
   $('fly').textContent='此处无法降落'
   setTimeout(()=>{if(flight)$('fly').textContent='返回步行'},1450);return
  }
 }
 if(v&&!nav.free(p.x,-p.z,p.y,true))return
 place(p.x,-p.z,p.y,v)
}
function jump(){
 if(!avatar||flight)return
 if(journey)cruise(false)
 if(avatar.jump())refreshUI=true
}
$('jump').onclick=jump
function cruise(v){
 if(!nav)return
 journey=v;$('tour').classList.toggle('on',v);$('tour').textContent=v?'Ⅱ 暂停':'▷ 巡游'
 if(v){travel=clamp(-p.z,0,76);if(travel>75||Math.abs(p.x-trail(travel))>4)travel=0;place(trail(travel),travel,0,false)}
}
function go(i){moveToView(spots[i])}
function moveToView([,x,y,a,b,h]){
 if(!nav)return;cruise(false);angle=a;pitch=b;place(x,y,h||0,!!h);stream();refreshUI=true
}
spots.forEach(([name],i)=>{
 let btn=document.createElement('button')
 btn.innerHTML='<small>'+(i+1)+'</small>'+name;btn.onclick=()=>go(i);$('spots').append(btn)
})
$('tour').onclick=()=>cruise(!journey)
$('fly').onclick=()=>{cruise(false);fly(!flight)}
$('help').onclick=()=>{$('tips').hidden=!$('tips').hidden}
$('full').onclick=async()=>{
 try{
  if(document.fullscreenElement)await document.exitFullscreen()
  else await document.documentElement.requestFullscreen()
 }catch{
  $('full').textContent='请放大窗口'
  setTimeout(()=>$('full').textContent='全屏',1600)
 }
}
document.onfullscreenchange=()=>$('full').textContent=document.fullscreenElement?'退出全屏':'全屏'
function toggleMap(){ $('panel').hidden=!$('panel').hidden;$('show').hidden=!$('panel').hidden }
$('hide').onclick=$('show').onclick=toggleMap
function press(code){if(journey)cruise(false);keys.add(code)}
let hidden=false
window.onkeydown=e=>{
 if(!$('wait').hidden)return
 if(e.code==='Space'){
  e.preventDefault()
  if(!e.repeat)jump()
  return
 }
 if(!nav||e.metaKey||e.ctrlKey||e.altKey||e.repeat)return
 const code=e.code
 if(code.startsWith('Arrow'))e.preventDefault()
 if(/^Digit[1-6]$/.test(code))go(Number(code.slice(-1))-1)
 else if(code=='KeyR')go(0)
 else if(code=='KeyF')$('fly').click()
 else if(code=='KeyM')toggleMap()
 else if(code=='KeyH'){hidden=!hidden;for(let el of document.querySelectorAll('header,aside,footer,nav,#tools,#show,#tips,#pad'))el.style.visibility=hidden?'hidden':''}
 else if(code=='Escape'){$('tips').hidden=true;cruise(false)}
 else press(code)
}
window.onkeyup=e=>keys.delete(e.code);window.onblur=()=>{keys.clear();drag=null}
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY];cruise(false)}
canvas.onpointermove=e=>{
 if(!drag)return
 angle-=(e.clientX-drag[0])*.004;pitch=clamp(pitch+(e.clientY-drag[1])*.004,-1.53,1.53)
 drag=[e.clientX,e.clientY]
}
canvas.onlostpointercapture=()=>drag=null
for(let b of document.querySelectorAll('[data-k]')){
 let k='Key'+b.dataset.k
 b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);if('QE'.includes(b.dataset.k))fly(true);press(k);b.classList.add('on')}
 b.onlostpointercapture=()=>{keys.delete(k);b.classList.remove('on')}
}
const X=x=>94+x*2.45,Y=y=>200-y*2.37
$('map').onpointerdown=e=>{
 if(!nav)return
 let r=e.target.getBoundingClientRect()
 let x=clamp(((e.clientX-r.left)/r.width*200-94)/2.45,-29,36),y=clamp((200-(e.clientY-r.top)/r.height*220)/2.37,-4,80)
 for(let i of [0,5,1,2,3,4])if(dist(x-spots[i][1],y-spots[i][2])<3.6){go(i);return}
 cruise(false);place(x,y,p.y,flight);stream()
}
let backdrop=document.createElement('canvas');backdrop.width=400;backdrop.height=440
function mapBase(height){
 let g=backdrop.getContext('2d');g.scale(2,2)
 for(let x=-30;x<38;x+=.5)for(let y=-5;y<82;y+=.5){
  let z=height[Math.round((y+5)*10)*681+Math.round((x+30)*10)]
  g.fillStyle='rgba(110,157,128,'+(.095+.088*Math.floor(z*1.4))+')'
  g.fillRect(X(x),Y(y),1.29,1.26)
 }
 g.strokeStyle='#98cabc24';g.lineWidth=.55;g.beginPath()
 for(let j=-30;j<=80;j+=10){g.moveTo(9,Y(j));g.lineTo(188,Y(j));g.moveTo(X(j),4);g.lineTo(X(j),214)}g.stroke()
 g.strokeStyle='#75b8be88';g.lineWidth=1.2
 for(let [a,b,w,h] of [[0,62,19,16],[.55,50.8,13.8,14.7]]){g.beginPath();g.ellipse(X(a),Y(b),w*2.45,h*2.37,0,0,6.29);g.stroke()}
 g.fillStyle='#6a8787';g.fillRect(X(-10),Y(19),26,13)
 g.beginPath();for(let j=0;j<=76;j+=.25)g.lineTo(X(trail(j)),Y(j));g.strokeStyle='#ffc28c';g.lineWidth=1.65;g.stroke()
 g.strokeStyle='#e7caa7aa';g.setLineDash([2,2]);g.beginPath();g.moveTo(X(3),Y(5));g.lineTo(X(-1),Y(10));g.lineTo(X(-1),Y(15));g.stroke()
 g.font='11.5px sans-serif';g.fillStyle='#c2d8dd';g.fillText('N',10,18)
 for(let [i,[name,x,y]] of spots.entries()){
  g.fillStyle='#fc875b';g.fillRect(X(x)-2.5,Y(y)-2.5,5,5);g.fillStyle='#f4eee6'
  g.shadowColor='#000';g.shadowBlur=5
  g.fillText(name,X(x)+[-46,-60,9,8,9,-59][i],Y(y)+[5,3,13,-6,4,-3][i])
 }
}
function hud(){
 ctx.clearRect(0,0,400,440);ctx.drawImage(backdrop,0,0);ctx.save();ctx.scale(2,2);ctx.translate(X(p.x),Y(-p.z));ctx.rotate(angle)
 ctx.fillStyle='#72fbea35';ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,30,-2.29,-.85);ctx.fill()
 ctx.fillStyle='#7efff2';ctx.strokeStyle='#09292c';ctx.lineWidth=1.3;ctx.beginPath();ctx.moveTo(0,-9);ctx.lineTo(-6,6);ctx.lineTo(0,3);ctx.lineTo(6,6);ctx.closePath();ctx.fill();ctx.stroke();ctx.restore()
 $('pos').textContent='X '+p.x.toFixed(1)+'　Y '+(-p.z).toFixed(1)+'　↑'+p.y.toFixed(1)
 $('where').textContent=zone()
 $('status').textContent=(flight?'飞行':avatar.jumping?'跳跃':'步行')+' · '+(requests.size?'载入中':active.size+' 层精细模型')+([...retryAt.keys()].some(k=>near(k,0))?' · 等待重试':'')
 Array.from($('spots').children).forEach((el,i)=>el.classList.toggle('on',dist(p.x-spots[i][1],p.z+spots[i][2])<2))
}
const smoothEnd=y=>clamp((y-70)/6,0,1)
function move(dt){
 let k=a=>Number(keys.has(a)),x=p.x,y=-p.z,dz=0,auto=journey
 if(journey){
  const pace=2.75*dt/Math.hypot(1,(trail(travel+.12)-trail(travel-.12))/.24)
  travel+=pace;y=Math.min(76,travel);x=trail(y)
  let a=Math.atan2(trail(y+3)-x,3)
  if(y>47)a-=.53*clamp((y-47)/11,0,1)+1.96*smoothEnd(y)
  angle+=Math.atan2(Math.sin(a-angle),Math.cos(a-angle))*Math.min(1,dt*3.2)
  pitch+=((y>46?.18+.26*smoothEnd(y):y>22&&y<36?.21:-.038)-pitch)*Math.min(1,3*dt)
  if(y>=76)cruise(false)
 }else{
  angle+=(k('ArrowRight')-k('ArrowLeft'))*dt*1.6
  pitch=clamp(pitch+(k('ArrowUp')-k('ArrowDown'))*dt,-1.53,1.53)
  let f=k('KeyW')-k('KeyS'),r=k('KeyD')-k('KeyA'),speed=(k('ShiftLeft')||k('ShiftRight')?11:3.7)*dt/Math.max(1,dist(f,r))
  x+=speed*(Math.sin(angle)*f+Math.cos(angle)*r)
  y+=speed*(Math.cos(angle)*f-Math.sin(angle)*r)
  if(flight)dz=speed*(k('KeyE')-k('KeyQ'))
 }
 const result=flight?{pos:nav.slide(p.x,-p.z,p.y,x-p.x,y+p.z,dz,true)}:
  avatar.walk(p.x,-p.z,p.y,x-p.x,y+p.z,dt)
 const next=result.pos
 const indoors=room(...next)
 sound.update(indoors)
 if(!flight&&!avatar.jumping){
  stride+=dist(next[0]-p.x,next[1]+p.z)
  const sprint=k('ShiftLeft')||k('ShiftRight')
  if(result.landed||stride>=(sprint?2.45:1.19)){
   const ground=floor(next[0],next[1])
   sound.step(indoors?'steel':surface(next[0],next[1],ground,grate),result.landed)
   stride=0
  }
 }else stride=0
 if(auto&&dist(next[0]-x,next[1]-y)>.095)cruise(false)
 p.set(next[0],next[2],-next[1])
 cam.rotation.set(pitch,-angle,0,'YXZ');dome.position.copy(p)
}
let last=0,frames=0,stamp=0,fast=0
function frame(t){
 const dt=Math.min(.09,(t-last)*.001);last=t
 move(dt);tick(t*.001)
 if(t-lastLayer>100||refreshUI){stream();hud();lastLayer=t;refreshUI=false}
 draw(t);frames++
 if(t-stamp>2300){
  let fps=frames*1000/(t-stamp)
  if(stamp&&fps<24&&scale>.68){scale-=.12;resize()}
  fast=fps>45?fast+1:0
  if(fast>=3&&scale<.99){scale=Math.min(1,scale+.12);resize();fast=0}
  $('perf').textContent=Math.round(fps)+' FPS · '+canvas.width+' × '+canvas.height
  stamp=t;frames=0
 }
 requestAnimationFrame(frame)
}
// Use the same distance test as stream(), evaluated at the initial spawn.
function entryLayers(){
 const [,x,y]=startView
 return Object.keys(layers).filter(k=>near(k,0,x,y))
}
async function prepare(name){
 if(name==='grate')grate=new Uint8Array(await read(name))
 else if(name==='fissure')useBark(await read(name))
 else if(name==='solid'){solid=await read(name);rainfallMask(solid)}
 else if(name==='height'){
  const h=new Float32Array(await read(name));floor=route(scene,h);mapBase(h)
 }else{
  const obj=await load(name),key=name.split('-')[0]
  if(name in layers)active.set(name,obj)
  else base.set(key,obj)
  scene.add(obj)
 }
}
function showProgress(fraction,label){
 const pct=Math.min(98,Math.floor(98*fraction))
 if($('load').value!==pct){$('load').value=pct;$('percent').textContent=pct+'%'}
 if($('message').textContent!==label)$('message').textContent=label
}
async function reveal(){
 if(!$('retry').hidden)return
 // Resolve visibility after all requests settle, regardless of completion order.
 for(const [key,obj] of base)obj.visible=!active.has(key)
 showProgress(1,'正在准备光影与反射')
 await new Promise(requestAnimationFrame)
 draw=pipeline(renderer,scene,cam,base,active)
 nav=world(solid,floor);avatar=walker(nav,floor)
 moveToView(startView)
 // Render the real view and its reflection behind the cover before the fade.
 move(0);tick(performance.now()*.001);hud();draw(performance.now())
 await new Promise(requestAnimationFrame)
 if(!$('retry').hidden)return
 $('load').value=100;$('percent').textContent='100%';$('message').textContent='母树湿地'
 last=stamp=performance.now();frame(last)
 $('wait').classList.add('ready')
 await Promise.all($('wait').getAnimations().map(a=>a.finished.catch(()=>{})))
 if($('retry').hidden){$('wait').hidden=true;$('viewer').inert=false}
}
// These proxies are used only for reflections and distant views at entry.
const core=['land','fissure','city-low','wild-low','solid','height','grate','trail-lite','roots-lite','nest-lite','crown-lite']
async function upgrade(name){
 try{
  const key=name.split('-')[0],obj=await load(name),old=base.get(key)
  if(old){scene.remove(old);old.traverse(o=>o.geometry.dispose())}
  base.set(key,obj);obj.visible=!active.has(key);scene.add(obj)
 }catch(error){
  console.warn(error)
  setTimeout(()=>upgrade(name),15000)
 }
}
async function boot(){
 const names=[...core,...entryLayers()]
 let timer
 function update(){
  const [done,total]=progress(names)
  showProgress(done/total,'正在加载湿地场景')
  timer=requestAnimationFrame(update)
 }
 update()
 try{
  await Promise.all(names.map(prepare))
 }finally{cancelAnimationFrame(timer)}
 await reveal()
 for(const k of ['basin','trail-low','nest-low','roots-low','crown-low'])upgrade(k)
}
boot().catch(err)
