import assets from './sizes.js?v=5'
// Undo byte-plane packing of 24-byte vertex records and 32-bit indices.
export function unpack(name, bytes) {
 const meta=assets[name]
 if(bytes.byteLength!==meta.size)throw Error('数据大小不符 '+name)
 if(!meta.mesh)return bytes
 const [n,m]=new Uint32Array(bytes,0,2)
 if(8+n*24+m*4!==meta.size)throw Error('网格长度不符 '+name)
 const src=new Uint8Array(bytes),out=new Uint8Array(meta.size)
 out.set(src.subarray(0,8))
 let k=8
 for(const [count,stride] of [[n,24],[m,4]]){
  const start=k
  for(let b=0;b<stride;b++)for(let j=0;j<count;j++)out[start+j*stride+b]=src[k++]
 }
 return out.buffer
}
const waiting=[]
let running=0
const sent=new Map()
export function progress(names){
 let total=0,done=0
 for(const name of names){
  total+=assets[name].packed
  for(let i=0;i<assets[name].parts;i++)done+=sent.get(name+':'+i)||0
 }
 return [done,total]
}
async function part(name,i,retry){
 if(running>=6)await new Promise(resolve=>waiting.push(resolve))
 else running++
 try{
  const key=name+':'+i
  const path='./data/'+name+'-'+assets[name].hash+'-'+i+'.bin'
  for(let n=0;n<3;n++){
   const stop=new AbortController()
   let timer
   function reset(){
    clearTimeout(timer);timer=setTimeout(()=>stop.abort(),25000)
   }
   try{
    reset()
    const res=await fetch(path,{signal:stop.signal,cache:n||retry?'reload':'default'})
    if(!res.ok)throw Error(res.status)
    const reader=res.body.getReader(),chunks=[]
    let bytes=0
    while(true){
     const {done,value}=await reader.read()
     if(done)break
     chunks.push(value);bytes+=value.length;sent.set(key,bytes);reset()
    }
    if(bytes!==Math.min(491520,assets[name].packed-i*491520))throw Error('分块不完整')
    return new Blob(chunks)
   }catch(error){
    if(n===2)throw error
    await new Promise(ok=>setTimeout(ok,350*(n+1)))
   }finally{clearTimeout(timer)}
  }
 }finally{
  if(waiting.length)waiting.shift()()
  else running--
 }
}
export async function download(name,retry) {
 const pieces=await Promise.all(Array.from({length:assets[name].parts},(_,i)=>part(name,i,retry)))
 const stream=new Blob(pieces).stream().pipeThrough(new DecompressionStream('gzip'))
 return unpack(name,await new Response(stream).arrayBuffer())
}
