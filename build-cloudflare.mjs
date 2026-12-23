// Cloudflare static assets. Keep the GitHub Pages source tree usable as-is.
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import assets from './sizes.js'
import './verify.mjs'

const root='dist'
fs.mkdirSync(root+'/data',{recursive:true})
const write=(name,data)=>fs.writeFileSync(root+'/'+name,data)
const read=name=>fs.readFileSync(name,'utf8')
const core=JSON.parse(read('app.js').match(/const core=(\[[^\n]+\])/)[1].replaceAll("'",'"'))
const preload=[]
// Merge small transport chunks into cacheable layers, capped to keep retries cheap.
const stride=2*1024*1024
for(const [name,meta] of Object.entries(assets)){
 const path=i=>'data/'+name+'-'+meta.hash+'-'+i+'.bin'
 const bytes=Buffer.concat(Array.from({length:meta.parts},(_,i)=>fs.readFileSync(path(i))))
 assert.equal(bytes.length,meta.packed)
 assert.equal(createHash('sha256').update(bytes).digest('hex').slice(0,12),meta.hash)
 meta.parts=Math.ceil(bytes.length/stride)
 for(let i=0;i<meta.parts;i++){
  write(path(i),bytes.subarray(i*stride,(i+1)*stride))
  if(core.includes(name))preload.push('<link rel="preload" as="fetch" crossorigin href="./'+path(i)+'">')
 }
}
const download=read('download.js')
assert.ok(download.includes('Math.min(491520,'))
write('download.js',download.replaceAll('491520',String(stride)))
write('sizes.js','export default '+JSON.stringify(assets)+'\n')
const modules=['app.js','walker.js','route.js','rain.js','sound.js','physics.js','pipeline.js','shaders.js','THREE-LICENSE.txt','three.core.min.js','three.module.min.js']
for(const f of modules)write(f,read(f))
const hints=['three.module.min.js','three.core.min.js','download.js?v=5','sizes.js?v=5'].map(f=>'<link rel="modulepreload" href="./'+f+'">')
write('index.html',read('index.html').replace('</head>',[...hints,...preload,'</head>'].join('\n')))
fs.copyFileSync('arrival.jpg',root+'/arrival.jpg')
write('_headers',read('_headers'))
console.log('Cloudflare build ready:',Object.keys(assets).length,'layers,',fs.readdirSync(root+'/data').length,'parts')

// Exercise the generated downloader before publishing, including multipart layers.
const {download:loadLayer}=await import('./dist/download.js')
const originalFetch=globalThis.fetch
try{
 globalThis.fetch=async path=>new Response(fs.readFileSync(new URL(path, new URL('./dist/',import.meta.url))))
 for(const [name,meta] of Object.entries(assets)){
  const bytes=await loadLayer(name,0)
  assert.equal(bytes.byteLength,meta.size,name)
 }
 console.log('Verified all Cloudflare layer downloads')
}finally{
 globalThis.fetch=originalFetch
}

// Publish the revision only after the complete asset bundle passes verification.
const revision=process.env.CF_PAGES_COMMIT_SHA || 'local'
if(process.env.CF_PAGES)assert.match(revision,/^[a-f0-9]{40}$/)
write('deployment.txt',revision+'\n')
