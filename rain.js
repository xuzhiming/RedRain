import * as T from './three.module.min.js'
import {uniforms,rnd} from './shaders.js?v=5'

const attr=(g,name,values,n)=>g.setAttribute(name,new T.Float32BufferAttribute(values,n))
export function rainfallMask(data){
 const n=680*860,idx=new Uint32Array(data,0,n+1),spans=new Uint16Array(data,4*(n+1))
 const h=new Uint8Array(n)
 for(let i=0;i<n;i++)if(idx[i]!==idx[i+1])h[i]=Math.round(spans[idx[i+1]-1]*255/470)
 const tex=new T.DataTexture(h,680,860,T.RedFormat)
 tex.needsUpdate=true
 uniforms.ceiling={value:tex}
}
export function makeRain(){
 const g=new T.BufferGeometry(),pos=[],info=[],ix=[]
 for(let i=0;i<20800;i++){
  const x=rnd()*28,y=rnd()*15,z=rnd()*28,seed=rnd(),size=rnd()**2
  for(let j=0;j<4;j++){
   pos.push(x,y,z)
   info.push(j%2-.5,j>>1,seed,size)
  }
  const k=i*4
  ix.push(k,k+1,k+2,k+1,k+3,k+2)
 }
 attr(g,'position',pos,3);attr(g,'info',info,4);g.setIndex(ix)
 const rain=new T.Mesh(g,new T.ShaderMaterial({
  transparent:true,side:T.DoubleSide,forceSinglePass:true,depthWrite:false,uniforms,
  vertexShader:`
   uniform float clock;
   uniform bool reflectedPass;
   uniform sampler2D ceiling;
   attribute vec4 info;
   varying vec2 coords;
   varying vec4 tint;
   void main(){
    coords=info.xy;
    float seed=info.z, size=info.w;
    vec3 drift=vec3(.28+seed*.68,6.6+size*3.9,.19);
    vec3 delta=position-clock*drift-cameraPosition;
    vec3 q=mod(delta+vec3(14.,4.,14.),vec3(28.,15.,28.))-vec3(14.,4.,14.);
    vec3 world=cameraPosition+q;
    world.x+=.18*sin(clock*1.3+world.z*.45+world.x*.53);
    float dist=length(q);
    float gust=.5+.29*sin(world.z*.85+world.x*1.21+clock*.77)+.21*sin(world.x*2.8+world.z*.69+clock*.22);
    float a=smoothstep(.72,2.7,dist)*(1.-smoothstep(11.,15.,dist));
    a*=smoothstep(-.03,.28,world.y)*(.27+.92*gust)*(.5+.72*size);
    vec2 cell=(vec2(world.x,-world.z)+vec2(30.,5.))/vec2(68.,86.);
    if(all(greaterThan(cell,vec2(.0)))&&all(lessThan(cell,vec2(1.)))){
      float roof=texture2D(ceiling,cell).r*47.;
      if(world.y<roof)a*=.32;
    }
    vec2 lab=mat2(.952,-.305,.305,.952)*(vec2(world.x,-world.z)-vec2(-3.97,13.61));
    if((lab.x> -5.8&&lab.x<5.7&&lab.y>.18&&lab.y<5.3&&world.y<5.2)||reflectedPass)a=0.;
    vec3 tail=normalize(drift)*info.y*(.061+size*.266);
    vec4 p=viewMatrix*vec4(world+tail,1.);
    vec3 axis=mat3(viewMatrix)*drift;
    vec2 across=normalize(vec2(axis.y,-axis.x)+vec2(.001));
    p.xy+=across*info.x*(.0026+(.0012+.00161*size)*max(.01,-p.z));
    gl_Position=projectionMatrix*p;
    tint=vec4(mix(vec3(.91,.141,.062),vec3(1.,.886,.71),seed*seed*.84),a);
   }`,
  fragmentShader:`
   varying vec2 coords;varying vec4 tint;
   void main(){
    float w=1.-smoothstep(.03,.5,abs(coords.x));
    float fade=smoothstep(0.,.09,coords.y)*(1.-smoothstep(.12,1.,coords.y));
    gl_FragColor=vec4(tint.rgb,tint.a*w*fade);
   }`
 }))
 rain.frustumCulled=false
 return rain
}

// Sample the actual upper faces of the water film and steel deck.
// Rebound droplets in each cluster share their origin and impact time.
export function impacts(obj){
 const g=obj.geometry,a=g.attributes,pos=[],info=[],used=new Set()
 const water=obj.name==='pool',id=water?4:1
 const u=new T.Vector3(),v=new T.Vector3(),w=new T.Vector3(),tmp=new T.Vector3()
 const indices=g.index.array
 let seed=water?345:246
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 for(let j=0;j<indices.length;j+=3){
  let i=indices[j]
  if(Math.round(a.pigment.getW(i)*255)!==id)continue
  u.fromBufferAttribute(a.position,i)
  if(u.y<-.01||u.y>.137||u.z>-.1)continue
  v.fromBufferAttribute(a.position,indices[j+1]).sub(u)
  w.fromBufferAttribute(a.position,indices[j+2]).sub(u)
  tmp.crossVectors(v,w)
  if(Math.abs(tmp.y)<.7*tmp.length())continue
  const n=Math.min(12,Math.ceil(tmp.length()*18))
  for(let sample=0;sample<n;sample++){
   const b=rand(),c=rand()*(1-b)
   tmp.copy(u).addScaledVector(v,b).addScaledVector(w,c)
   const cell=Math.floor(tmp.x*6)+512*Math.floor(tmp.z*6)
   if(used.has(cell)||rand()>.38)continue
   used.add(cell)
   let phase=rand(),speed=.36+rand()*.81
   for(let k=0;k<5;k++){
    pos.push(tmp.x,tmp.y+.007,tmp.z)
    info.push(phase,speed,rand()*6.283,rand())
   }
  }
 }
 const points=new T.BufferGeometry()
 attr(points,'position',pos,3);attr(points,'info',info,4)
 const drops=new T.Points(points,new T.ShaderMaterial({
  uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
  vertexShader:`
  uniform float clock; uniform bool reflectedPass;
  attribute vec4 info;varying float opacity;
  void main(){
   float phase=fract(clock*info.y+info.x);
   float t=phase*3.8;
   vec3 p=position;
   p.xz+=vec2(cos(info.z),sin(info.z))*t*(.017+.079*info.w);
   p.y+=max(0.,t*(1.-t))*(.07+.26*info.w);
   vec4 cam=viewMatrix*vec4(p,1.);
   opacity=(1.-smoothstep(.2,1.,t))*(1.-smoothstep(6.,16.,-cam.z));
   if(reflectedPass)opacity=0.;
   gl_Position=projectionMatrix*cam;
   gl_PointSize=clamp((4.+info.w*7.)/max(.35,-cam.z),1.5,6.);
  }`,
  fragmentShader:`
  varying float opacity;
  void main(){
   float r=length(gl_PointCoord-.5);
   gl_FragColor=vec4(1.,.69,.58,opacity*(1.-smoothstep(.04,.47,r))*.78);
  }`
 }))
 obj.add(drops)
}
