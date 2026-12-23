import {trail} from "./route.js?v=4"
// Heights are eye elevations in metres. Sample the full body on the way up
// and down, including the clearance above the head under the station canopy.
export function walker(nav,floor){
 let vy=0,airborne=false,raised=false
 function reset(){vy=0;airborne=false;raised=false}
 function jump(){
  if(airborne)return false
  vy=4.55;airborne=true
  return true
 }
 function walk(x,y,h,dx,dy,dt){
  if(!airborne&&!raised)return {pos:nav.slide(x,y,h,dx,dy,0,false),landed:false}
  let landed=false
  const steps=Math.max(1,Math.ceil(dt*120),Math.ceil(Math.hypot(dx,dy)/.037))
  const t=dt/steps
  for(let i=0;i<steps;i++){
   function move(a,b){
    const u=x+a,v=y+b,ground=floor(u,v)+1.69
    if(ground>h+.05||!nav.free(u,v,Math.max(h,ground),false))return false
    x=u;y=v;h=Math.max(h,ground)
    return true
   }
   if(!move(dx/steps,dy/steps)){
    if(dx)move(dx/steps,0)
    if(dy)move(0,dy/steps)
   }
   const z=floor(x,y)+1.69
   vy=Math.max(-15,vy-t*12.8)
   const goal=Math.max(z,h+vy*t)
   const n=Math.max(1,Math.ceil(Math.abs(goal-h)/.035)),delta=(goal-h)/n
   let hit=false
   for(let j=0;j<n;j++){
    if(!nav.free(x,y,h+delta,false)){hit=true;break}
    h+=delta
   }
   if(vy<=0&&(hit||h<=z+.0001)){
    landed=landed||airborne
    vy=0;airborne=false;raised=h>z+.0001
   }else if(hit)vy=0
   else if(h>z+.04)airborne=true
  }
  return {pos:[x,y,h],landed}
 }
 return {reset,jump,walk,get jumping(){return airborne}}
}
export function room(x,y,h){
 const X=x+3.97,Y=y-13.61
 const u=X*.952334+Y*.305059-4.4,v=14-X*.305059+Y*.952334
 return v>14.53&&v<19.1&&u>-7.35&&u<1.16&&h>1.84&&h<4.94
}
export function surface(x,y,ground,grate){
 const i=Math.floor((x+3)*20),j=Math.floor((y+1)*20)
 if((y<20&&y>10&&x<2.1&&ground>.47)||(y>23&&y<77&&Math.abs(x-trail(y))<(y>74?2.85:1.1))||
    (ground<.1&&i>=0&&i<600&&j>=0&&j<720&&grate[j*600+i]))return 'steel'
 return ground<.018?'water':'soil'
}
