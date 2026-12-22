import assets from './sizes.js'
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
export async function download(name,retry) {
 const response=await fetch('./assets/'+name+'.gz?v='+assets[name].hash,{cache:retry?'reload':'default'})
 if(!response.ok)throw Error(response.status)
 let data=await response.arrayBuffer()
 const header=new Uint8Array(data,0,2)
 if(header[0]===31&&header[1]===139&&data.byteLength!==assets[name].size){
  const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
  data=await new Response(stream).arrayBuffer()
 }
 return unpack(name,data)
}
