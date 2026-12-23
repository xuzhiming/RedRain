import * as T from './three.module.min.js'
import {mat} from './shaders.js?v=5'
export function pipeline(renderer,scene,camera,base,active){
 const mirror=new T.PerspectiveCamera(),projection=new T.Matrix4()
 const reflected=new T.WebGLRenderTarget(544,306,{depthBuffer:true})
 const target=new T.WebGLRenderTarget(32,32,{depthTexture:new T.DepthTexture(32,32,T.UnsignedIntType)})
 target.samples=2
 const u=mat.uniforms
 u.mirrorMap={value:null};u.mirrorVP={value:projection};u.reflectedPass={value:false}
 const pass=new T.Scene(),ortho=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const grading=new T.ShaderMaterial({
 uniforms:{rgb:{value:target.texture},depthBuf:{value:target.depthTexture},px:{value:new T.Vector2()},range:{value:new T.Vector2(camera.near,camera.far)}},
 vertexShader:`varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`,
 fragmentShader:`
 uniform sampler2D rgb,depthBuf;
 uniform vec2 px,range;
 varying vec2 v;
 float zAt(vec2 t){float d=texture2D(depthBuf,t).x;return range.x*range.y/(range.y-d*(range.y-range.x));}
 void main(){
  float z=zAt(v);
  vec3 c=texture2D(rgb,v).rgb;
  vec2 ax=vec2(px.x,0),ay=vec2(0,px.y);
  vec3 blur=.25*(texture2D(rgb,v-ax).rgb+texture2D(rgb,v+ax).rgb+texture2D(rgb,v-ay).rgb+texture2D(rgb,v+ay).rgb);
  float occ=0.;vec3 bloom=vec3(0.);
  float angle=6.283*fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  for(int i=0;i<10;i++){
   float r=float(i)+1.;
   vec2 d=vec2(cos(angle),sin(angle))*px;
   vec2 offset=d*(1.+r*clamp(7./z,.6,2.4));
   float a=(z-zAt(v+offset)),b=(z-zAt(v-offset));
   float scale=.013*z+.092;
   float bias=.0018*z+.0006;
   vec2 dif=vec2(a,b);
   vec2 f=smoothstep(vec2(bias),vec2(bias+scale*.28),dif)*(1.-smoothstep(vec2(scale),vec2(3.*scale),dif));
   occ+=(f.x+f.y)*smoothstep(.001,.024,(a+b)/max(z,.7));
   vec3 h=texture2D(rgb,v+d*r*1.19).rgb;
   bloom+=h*smoothstep(.64,.94,max(h.r,max(h.g,h.b)));
   angle+=2.39996;
  }
  c+=clamp((c-blur)*.38,-.045,.045);
  c*=1.-min(.47,occ*.058)*(1.-smoothstep(12.,46.,z));
  c+=.027*bloom;
  float lum=dot(c,vec3(.24,.66,.1));
  c=mix(vec3(lum),c,1.075);
  c=(c-.25)*1.197+.25;
  c+=vec3(.003,.01,.015)*(1.-smoothstep(.07,.38,lum));
  c*=1.-.163*pow(length((v-.5)*1.37),2.);
  gl_FragColor=vec4(c,1.);
 }`
 })
 pass.add(new T.Mesh(new T.PlaneGeometry(2,2),grading))
 let last=-1e4
 return function draw(t){
  const w=renderer.domElement.width,h=renderer.domElement.height
  if(w!==target.width||h!==target.height){
   target.setSize(w,h);grading.uniforms.px.value.set(1/w,1/h)
   reflected.setSize(528,Math.round(528*h/w));last=-1e4
  }
  if((t-last>920 || t-last>90 && (!mirror.position.equals(camera.position.clone().setY(-camera.position.y)) || mirror.rotation.y!==camera.rotation.y || mirror.rotation.x!==-camera.rotation.x))&&camera.position.y<9&&camera.position.z> -39){
   const old=[]
   for(let [key,obj] of active){
    if(key==='lab')continue
    old.push(obj);obj.visible=false
    if(base.has(key))base.get(key).visible=true
   }
   mirror.copy(camera);mirror.position.y*=-1
   mirror.rotation.set(-camera.rotation.x,camera.rotation.y,0,'YXZ')
   mirror.updateMatrixWorld()
   projection.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse)
   u.reflectedPass.value=true;u.mirrorMap.value=null
   renderer.setRenderTarget(reflected);renderer.render(scene,mirror)
   u.reflectedPass.value=false;u.mirrorMap.value=reflected.texture
   for(let obj of old){obj.visible=true;if(base.has(obj.name))base.get(obj.name).visible=false}
   last=t
  }
  renderer.setRenderTarget(target);renderer.render(scene,camera)
  renderer.setRenderTarget(null);renderer.render(pass,ortho)
 }
}
