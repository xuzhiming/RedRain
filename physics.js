import {clamp} from './route.js?v=5'
export function world(data,floor){
 const W=680,L=W*860+1,index=new Uint32Array(data,0,L),runs=new Uint16Array(data,L*4)
 function free(x,y,h,air){
  if(air&&h<floor.native(x,y)+.255)return false
  if(x< -29||x>36||y< -4||y>80||h>46||h<.28)return false
  const a=(30+x)*10,b=(5+y)*10,r=2.26
  const lo=(h-(air?.235:1.28))*10,hi=(h+.21)*10
  for(let i=Math.floor(a-r);i<=a+r;i++){
   let dx=Math.max(0,Math.abs(i+.5-a)-.5)
   for(let j=Math.floor(b-r);j<=b+r;j++){
    let dy=Math.max(0,Math.abs(j+.5-b)-.5)
    if(dx*dx+dy*dy>r*r)continue
    const cell=j*W+i
    for(let k=index[cell];k<index[cell+1];k+=2){
     if(runs[k]>=hi)break
     if(runs[k+1]>lo)return false
    }
   }
  }
  return true
 }
 function safe(x,y,h,air){
  for(let i=0;i<65;i++){
   let n=1+i*6
   for(let j=0;j<n;j++){
    const angle=j/n*2*Math.PI,u=x+i*.14*Math.cos(angle),v=y+i*.14*Math.sin(angle)
    const z=air?Math.max(h,floor(u,v)+.48):floor(u,v)+1.69
    if(free(u,v,z,air))return [u,v,z]
   }
  }
  return null
 }
 function slide(x,y,h,dx,dy,dz,air){
  const count=Math.max(1,Math.ceil(Math.hypot(dx,dy,dz)/.052))
  dx/=count;dy/=count;dz/=count
  function advance(a,b,c){
   const u=x+a,v=y+b,ground=floor(u,v)
   const z=air?clamp(h+c,.31,46):ground+1.69
   if(!air&&Math.abs(z-h)>.32||!free(u,v,z,air))return false
   x=u;y=v;h=z;return true
  }
  for(let i=0;i<count;i++){
   if(advance(dx,dy,dz))continue
   if(dx)advance(dx,0,0)
   if(dy)advance(0,dy,0)
   if(dz)advance(0,0,dz)
  }
  return [x,y,h]
 }
 function canLand(x,y,h){
  const z=floor(x,y)+1.69
  return free(x,y,z,false)&&Math.abs(slide(x,y,h,0,0,z-h,true)[2]-z)<.002
 }
 return {free,safe,slide,canLand}
}
