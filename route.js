import * as T from './three.module.min.js'
import {mat,rnd} from './shaders.js?v=2'
export const clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),smooth=t=>(t=clamp(t,0,1),t*t*(3-2*t))
export const trail=y=>{
 const road=.74*y-1.06+.36*Math.sin(y*1.06)
 if(y<4.26)return .48*y
 if(y<6)return 2.04+(y-4.26)*1.03+.12*Math.sin((y-4.26)*Math.PI/1.74)
 if(y<9.7)return 3.83+.48*(y-6)
 if(y<32)return road
 const end=23.5-11*smooth((y-34)/22)
 return y<34?road+(end-road)*smooth((y-32)/2):end+.57*Math.sin(.4*(y-55))*smooth((y-55)/7)
}
export const deck=y=>.08+6.4*smooth((y-23)/14)-2.4*smooth((y-55)/15)
export function route(scene,height){
 function native(x,y){
  let a=clamp((x+30)*10,0,679),b=clamp((y+5)*10,0,879),i=(a|0)+681*(b|0)
  a%=1;b%=1
  return (height[i]*(1-a)+height[i+1]*a)*(1-b)+(height[i+681]*(1-a)+height[i+682]*a)*b
 }
 function floor(x,y){
  const X=x+3.97,Y=y-13.61,u=X*Math.cos(.31)+Y*Math.sin(.31)-4.4,v=14-X*Math.sin(.31)+Y*Math.cos(.31)
  if(v>10.1&&v<13.78&&Math.abs(u+.26)<.88)return Math.max(native(x,y),Math.min(1.841,(v-10.24)*.522))
  if(v>=13.59&&v<19.64&&u>-10&&u<1.39)return 1.841
  let z=native(x,y)
  if(y>23&&y<77&&Math.abs(x-trail(y))<(y>74?2.85:1.1))return deck(y)
  return z
 }
 const rgba=[],norms=[],lum=[],meshes=[],cube=new T.BoxGeometry()
 function box(x,y,h,w,d,z,a,slope,col,tag=1,em=0){
  let m=new T.Matrix4().makeRotationFromEuler(new T.Euler(slope,-a,0,'YXZ')).scale(new T.Vector3(w,z,d)).setPosition(x,h,-y)
  meshes.push([m,col,tag,em])
 }
 // Rear terrain and an elevated service catwalk continuing the original track
 box(0,37,-.23,168,171,.31,0,0,[54,21,25],4)
 for(let y=23.06;y<76.7;y+=.45){
  let x=trail(y),z=deck(y),dx=trail(y+.225)-trail(y-.225),a=Math.atan2(dx,.45),d=Math.hypot(dx,.45),s=Math.atan2(deck(y+.225)-deck(y-.225),d)
  let w=y>74?5.7:2.18
  box(x,y,z-.091,w,d/Math.cos(s)+.067,.16,a,s,[61,58,58])
  for(let k of [-1,1]){
   let X=x+k*(w/2-.085)*Math.cos(a),Y=y-k*(w/2-.085)*Math.sin(a)
   box(X,Y,z,.083,d+.24,.09,a,s,[134,76,52])
   if(Math.floor((y-23)/.45+.01)%5===0){
    box(X,Y,z+.49,.055,.055,1.02,0,0,[52,49,54])
    box(X,Y,z+.96,.069,.069,.22,0,0,[255,55,35],0,3)
    box(X,Y,z-3.7,.18,.16,7.22,0,0,[66,60,52])
   }
  }
  for(let k=-3;k<=3;k++)box(x+k*.22*Math.cos(a),y-k*.22*Math.sin(a),z+.003,.045,d*.84,.027,a,s,[86,79,74])
 }
 // Pipe conduits along the city approaches
 for(let i=0;i<2;i++)for(let y=42;y<75;y+=2){
  let x=trail(y)+(i?1.33:1.51)
  box(x,y,deck(y)-.51,.136,2.13,.14,Math.atan((trail(y+1)-trail(y-1))/2),Math.atan((deck(y+1)-deck(y-1))/2),[87,44,32])
 }
 let v=[],f=[],a=cube.attributes.position,n=cube.attributes.normal
 for(let [m,col,id,em] of meshes){
  let offset=v.length/3
  for(let j=0;j<a.count;j++){
   let p=new T.Vector3().fromBufferAttribute(a,j).applyMatrix4(m)
   let norm=new T.Vector3().fromBufferAttribute(n,j).transformDirection(m)
   v.push(...p.toArray());rgba.push(...col,id);norms.push(...norm.toArray().map(t=>127+127*t),188);lum.push(48,47,57,48*em)
  }
  for(let j of cube.index.array)f.push(offset+j)
 }
 let g=new T.BufferGeometry();g.setIndex(f);g.setAttribute('position',new T.Float32BufferAttribute(v,3))
 for(let [key,arr] of Object.entries({pigment:rgba,shade:norms,glow:lum}))g.setAttribute(key,new T.Uint8BufferAttribute(arr,4,true))
 scene.add(new T.Mesh(g,mat));floor.native=native;return floor
}
