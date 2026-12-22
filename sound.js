// Local stereo soundscape. All samples are synthesised in memory.
const random=(min,max)=>min+Math.random()*(max-min)
const noise=()=>2*Math.random()-1

function rainBuffer(ctx){
 const rate=24000,n=rate*12,buf=ctx.createBuffer(2,n,rate)
 for(let side=0;side<2;side++){
  const d=buf.getChannelData(side)
  let lo=0,soft=0,air=0
  for(let i=0;i<n;i++){
   const t=i/n*2*Math.PI,r=noise()
   lo+=.063*(r-lo);soft+=.34*(r-soft);air+=.81*(r-air)
   d[i]=(.125*(soft-lo)+.053*lo+.033*(air-soft))*(.86+.086*Math.sin(3*t)+.054*Math.sin(7*t+side))
  }
  // Independent small drops hitting foliage and harder pattering on metal.
  for(let i=0;i<2650;i++){
   const start=Math.floor(Math.random()*n),life=random(.009,.096),freq=random(650,5900)
   const amp=.018+.225*Math.random()**6,decay=random(4,9)
   let smooth=0
   for(let k=0;k<rate*life;k++){
    let t=k/rate,p=t/life
    smooth+=.52*(noise()-smooth)
    const sound=smooth+.34*Math.sin(6.283*t*freq*(1-.095*p))
    d[(start+k)%n]+=sound*amp*Math.exp(-decay*p)*Math.min(1,t*2700)
   }
  }
 }
 return buf
}
function stepBuffer(ctx,material){
 const rate=24000,len=Math.round(rate*.58),b=ctx.createBuffer(1,len,rate),d=b.getChannelData(0)
 const steel=material==='steel',water=material==='water'
 let low=0,bass=0,grain=0
 for(let i=0;i<len;i++){
  const t=i/rate,s=noise()
  low+=.19*(s-low);bass+=.036*(s-bass);grain+=.74*(s-grain)
  const hit=Math.min(1,t*560)*Math.exp(-t*29)
  d[i]=hit*(.68*bass+.27*low+.085*Math.sin(t*6.283*(107-220*t)))
  if(steel){
   d[i]+=(.061*Math.sin(6.283*t*529)+.046*Math.sin(6.283*t*892)+.074*Math.sin(6.283*t*189))*Math.exp(-t*21)*Math.min(1,t*870)
   d[i]+=.27*(grain-low)*Math.exp(-t*69)
  }else if(water){
   const splash=Math.exp(-Math.abs(t-.045)*21)+.47*Math.exp(-Math.abs(t-.156)*31)
   d[i]+=splash*(.26*(low-bass)+.115*(grain-low))*(.84+.16*Math.sin(222*t))
  }else d[i]+=.13*low*Math.exp(-Math.abs(t-.092)*19)
 }
 if(water)for(let i=0;i<40;i++){
  const start=random(.012,.321),hz=random(330,2300),amp=random(.008,.047)*(1.1-2.4*start)
  const at=Math.floor(start*rate),life=random(.015,.092)
  for(let j=0;j<life*rate;j++){
   const t=j/rate,p=t/life
   d[at+j]+=amp*Math.min(1,t*830)*Math.exp(-5*p)*(.6*noise()+Math.sin(6.283*t*hz*(1+.31*p)))
  }
 }
 return b
}
export function ambience(button){
 let ctx,master,rain,filter,buffers,inside=false,muted=false,foot=-1,ready=false
 const sync=()=>{
  button.textContent=muted?'开启声音':ready?'静音':'开启声音'
  button.title=muted||!ready?'开启小雨声和脚步声':'关闭小雨声和脚步声'
  button.setAttribute('aria-pressed',String(ready&&!muted))
 }
 function gain(){
  if(!ctx)return
  master.gain.setTargetAtTime(muted||document.hidden?0:.72,ctx.currentTime,.045)
 }
 function shelter(value){
  inside=value
  if(!ctx)return
  filter.frequency.setTargetAtTime(inside?1150:10400,ctx.currentTime,.24)
  rain.gain.setTargetAtTime(inside?.26:.61,ctx.currentTime,.28)
 }
 function unlock(e){
  if(muted||e?.target===button||e?.repeat)return
  try{
   if(!ctx){
    ctx=new AudioContext()
    master=ctx.createGain();master.gain.value=0;master.connect(ctx.destination)
    const bed=ctx.createBufferSource();bed.buffer=rainBuffer(ctx);bed.loop=true
    filter=ctx.createBiquadFilter();filter.type='lowpass';filter.Q.value=.24
    rain=ctx.createGain();rain.gain.value=0
    bed.connect(filter).connect(rain).connect(master);bed.start()
    buffers={}
    for(const type of ['steel','water','soil'])buffers[type]=Array.from({length:5},()=>stepBuffer(ctx,type))
    ctx.onstatechange=()=>{ready=ctx.state==='running';sync()}
    gain();shelter(inside)
   }
   ready=ctx.state==='running'
   if(!ready)ctx.resume().then(()=>{ready=ctx.state==='running';sync()}).catch(()=>{ready=false;sync()})
   sync()
  }catch{button.textContent='音频不可用'}
 }
 button.onclick=()=>{
  muted=ready&&!muted
  if(!muted)unlock()
  gain();sync()
 }
 function step(type,landing=false){
  if(!ready||muted||document.hidden)return
  const source=ctx.createBufferSource(),level=ctx.createGain(),pan=ctx.createStereoPanner()
  source.buffer=buffers[type][Math.floor(Math.random()*5)]
  source.playbackRate.value=random(.89,1.1)*(landing?.84:1)
  pan.pan.value=(foot*=-1)*random(.085,.195)
  level.gain.value=random(.75,.92)*(landing?1.36:1)
  source.connect(level).connect(pan).connect(master);source.start()
 }
 for(const ev of ['pointerdown','keydown'])window.addEventListener(ev,e=>{
  if(!ready&&!muted&&(!e.key||[' ','Shift','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)||e.key.length===1))unlock(e)
 },true)
 document.addEventListener('visibilitychange',gain)
 sync()
 return {step,update:val=>{if(inside!==val)shelter(val)}}
}
