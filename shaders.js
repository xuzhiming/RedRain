import * as T from './three.module.min.js'
let seed=8672
export function rnd(){return (seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296}
let N=512,bytes=new Uint8Array(N*N*4)
for(let k=0;k<4;k++){
 let a=new Float32Array(N*N)
 for(let j=4;j<=512;j*=2){
  let h=Float32Array.from({length:j*j},()=>rnd()-.5),at=(i,l)=>h[(i%j)+j*(l%j)]
  for(let i=0;i<N*N;i++){
   let x=(i%N)*j/N,y=Math.floor(i/N)*j/N,u=x|0,v=y|0
   x-=u;y-=v;x*=x*(3-2*x);y*=y*(3-2*y)
   a[i]+=((at(u,v)*(1-x)+at(u+1,v)*x)*(1-y)+(at(u,v+1)*(1-x)+at(u+1,v+1)*x)*y)*(k===0?Math.pow(4/j,.44):k===1?.31:Math.pow(j/512,.53))
  }
 }
 for(let i=0;i<a.length;i++)bytes[4*i+k]=Math.max(0,Math.min(255,128+a[i]*(k===1?155:119)))
}
let tex=new T.DataTexture(bytes,N,N);tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;tex.needsUpdate=true
const uniforms={noiseTex:{value:tex},clock:{value:0}}
export function useBark(data){
 const bark=new T.DataTexture(new Uint8Array(data),Math.sqrt(data.byteLength/4),Math.sqrt(data.byteLength/4));bark.wrapS=bark.wrapT=T.RepeatWrapping
 bark.generateMipmaps=true;bark.minFilter=T.LinearMipmapLinearFilter;bark.magFilter=T.LinearFilter;bark.anisotropy=4;bark.needsUpdate=true
 uniforms.fissures?.value.dispose();uniforms.fissures={value:bark}
}
export function tick(t){uniforms.clock.value=t}
const common=`
uniform sampler2D noiseTex;
uniform float clock;
varying vec3 wp;
vec3 sky(vec3 d){
 vec2 p=d.xz/(max(0.,d.y)+.19)*.35;
 vec4 n=texture2D(noiseTex,p+vec2(clock*.001,0.));
 float t=smoothstep(.0,.7,d.y);
 vec3 c=mix(vec3(.52,.657,.72),vec3(.196,.318,.398),t);
 c+=vec3(.29,.25,.235)*(n.x-.51+.64*(n.y-.5))*smoothstep(.0,.29,d.y);
 vec3 axis=normalize(vec3(.25,.515,-1.));
 float rad=distance(d,axis);
 c+=vec3(.21,.226,.25)*exp(-rad*5.);
 c+=vec3(.177,.165,.155)*(1.-smoothstep(.069,.074,rad))*(.48+texture2D(noiseTex,d.xy*4.).y+n.x-.5);
 float cloud=texture2D(noiseTex,d.xy*1.85+vec2(.004*clock,0.)).g;
 c=mix(c,vec3(.31,.422,.475),.55*smoothstep(.44,.98,cloud));
 return c;
}`
export const dome=new T.Mesh(new T.SphereGeometry(195,40,25),new T.ShaderMaterial({side:T.BackSide,depthWrite:false,uniforms,vertexShader:`varying vec3 wp;void main(){wp=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:common+`
void main(){gl_FragColor=vec4(sky(normalize(wp)),1.);}`}))
dome.renderOrder=-100
export const mat=new T.ShaderMaterial({uniforms,side:T.DoubleSide,vertexShader:`
uniform float clock;
attribute vec4 pigment,shade,glow;
varying vec3 wp,N,light,base;
varying float tag,ao,em;
void main(){
 wp=position;
 N=shade.xyz*2.-1.;
 ao=shade.w;
 tag=floor(pigment.a*255.+.5);
 if(tag==11.){
  // Hold the attachment point still as each blade bends in the rain.
  wp.x+=.006*glow.x*glow.x*sin(clock*1.85+wp.x*3.+wp.z*2.);
 }
 if(tag==3. && shade.w>.25){
  float bend=sin(clock*1.73+position.x*2.9+position.z*1.7)+.4*sin(clock*3.1+position.z*6.);
  wp.x+=bend*min(.012,max(0.,wp.y)*.03)*smoothstep(.12,.4,pigment.g);
 }
 base=pigment.rgb*pigment.rgb;
 light=(tag==7.||tag==11.)?glow.rgb:glow.rgb*glow.rgb*8.8;
 em=glow.w*5.31;
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`,fragmentShader:common+`
uniform sampler2D fissures,mirrorMap;
uniform mat4 mirrorVP;
uniform bool reflectedPass;
varying vec3 N,light,base;
varying float tag,ao,em;
vec3 planar(vec3 p,vec2 distortion){
 vec4 clip=mirrorVP*vec4(p.x,0.,p.z,1.);
 vec2 m=clip.xy/max(.01,clip.w)*.5+.5+distortion;
 float edge=min(min(m.x,m.y),min(1.-m.x,1.-m.y));
 vec3 reflected=texture2D(mirrorMap,clamp(m,.001,.999)).rgb;
 float vis=smoothstep(.0,.04,edge)*(1.-smoothstep(7.,9.,cameraPosition.y))*smoothstep(-39.,-36.,cameraPosition.z)*step(.02,clip.w);
 return reflected*reflected*vis;
}
// UV coordinates are per petal, so veins stay attached to its folds.
vec3 lace(vec2 uv,float seed){
 vec2 g=uv*vec2(21.,10.)+vec2(seed*37.,seed*19.);
 g+=.22*vec2(sin(g.y*1.35+g.x*.45),sin(g.x*1.08+seed*3.));
 vec2 ij=floor(g),xy=fract(g);
 float first=9.,second=9.,tone=0.;
 for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
  vec2 offset=vec2(float(x),float(y));
  vec3 h=fract(vec3((ij+offset).xyx)*vec3(.1031,.11369,.13787));
  h+=dot(h,h.yzx+19.19);h=fract((h.xxy+h.yxx)*h.zyx);
  vec2 d=offset+.16+.68*h.xy-xy;
  float f=dot(d,d);
  if(f<first){second=first;first=f;tone=h.z;}else second=min(second,f);
 }
 return vec3(sqrt(max(first,0.)),sqrt(second)-sqrt(max(first,0.)),tone);
}
vec2 ripple(vec2 xy,float phase){
 vec2 cell=floor(xy),d=fract(xy)-.5;
 vec3 rnd=fract(vec3(cell.xyx)*vec3(.1031,.11369,.13787));
 rnd+=dot(rnd,rnd.yzx+19.19);
 rnd=fract((rnd.xxy+rnd.yxx)*rnd.zyx);
 d-=(rnd.xy-.5)*.34;
 float age=fract(phase+rnd.z);
 float l=length(d);
 float a=(l-.34*age);
 return d/max(.001,l)*sin(a*97.)*exp(-abs(a)*16.)*(1.-age)*(1.-smoothstep(.31,.43,l));
}
void main(){
 if(reflectedPass&&(wp.y<.018||tag==4.))discard;
 vec3 eye=cameraPosition-wp;float depth=length(eye);vec3 V=eye/depth;
 vec3 fn=normalize(cross(dFdx(wp),dFdy(wp)));
 vec3 norm=length(N)<.1?fn:normalize(N);if(dot(norm,V)<0.)norm*=-1.;
 int id=int(tag+.5);
 bool frond=id==11;
 vec2 leafUV=light.xy;
 if(frond)id=3;
 vec3 n=normalize(mix(norm,fn,id==1?(wp.z> -10.&&wp.x<1.&&wp.y>.16?.25:.94):.15));
 vec2 uv=wp.xz+wp.y*vec2(.447,.86);
 vec4 grain=texture2D(noiseTex,uv*.344);
 vec4 stain=texture2D(noiseTex,uv*.075+grain.xy*.016);
 vec3 col=base;
 if(id==2&&em>.2)col*=.3+.74*grain.y;
 if(id==3)col*=vec3(.54,.57,.57);
 if(id==1)col*=.45;
 if(id==2)col*=.6;
 if(id==1 && wp.z< -32. && wp.y>1.8 && abs(fn.y)<.18){
  vec2 q=vec2(abs(fn.x)>.6?wp.z:wp.x,wp.y)*vec2(3.8,1.8);
  vec2 st=fract(q);
  float mask=step(.16,st.x)*step(st.x,.8)*step(.27,st.y)*step(st.y,.73);
  float lit=fract(sin(dot(floor(q),vec2(17.534,37.26)))*4134.872);
  col*=.54+.31*step(.055,st.x)+.24*step(.915,st.y);
  col=mix(col,mix(vec3(.009,.021,.03),vec3(.068,.49,.55),step(.86,lit)),mask);
  if(lit>.967)col+=mask*vec3(.86,.41,.13);
 }
 float wet=.16+.71*smoothstep(.27,.66,stain.g);
 vec3 blend=pow(abs(n),vec3(4.));blend/=max(.001,blend.x+blend.y+blend.z);
 vec3 v=wp*(id==2?vec3(.57,.56,.69):vec3(1.5))+stain.x*.032;
 vec4 tx=texture2D(fissures,v.zy),ty=texture2D(fissures,v.xz),tz=texture2D(fissures,v.xy);
 vec4 surf=tx*blend.x+ty*blend.y+tz*blend.z;
 vec3 bn=vec3(0.,tx.b-.5,tx.g-.5)*blend.x+vec3(ty.g-.5,0.,ty.b-.5)*blend.y+vec3(tz.g-.5,tz.b-.5,0.)*blend.z;
 float fleck=surf.a;
 if(id==2){
  float moss=smoothstep(.54,.81,.43*fleck+.55*stain.r+.23*n.y);
  col=mix(col,vec3(.042,.058,.024),moss*.72);
  col*=.094+1.91*surf.r*surf.r+.16*fleck;
  n=normalize(n+bn*.85);
  wet=(.18+.8*smoothstep(.18,.68,grain.y))*(1.-.79*moss);
 }
 if(id==1){
  float rust=smoothstep(.51,.74,.46*stain.g+.54*fleck);
  if(wp.z< -12.&&wp.z> -20.&&wp.x<1.2&&wp.y>1.8&&wp.y<5.1)rust*=.49;
  col=mix(col,vec3(.123,.031,.008),rust*.84)*(.49+.89*surf.r);
  n=normalize(n+bn*(.047+.24*rust));
  wet=.96-.42*rust;
  if(wp.y>.3&&wp.z> -10. && wp.x<.4){
   float pits=smoothstep(.67,.8,grain.z+.3*(surf.a-.5));
   col*=1.-.78*pits;
   wet*=.37+.9*smoothstep(.23,.78,grain.g);
   n=normalize(n+vec3(grain.zw-.5,0.)*(.06+.25*pits));
  }
 }
 if(id==5){wet=.52;col*=vec3(.56,.54,.64)*(.67+.48*grain.g);}
 if(id==3){
  wet=.15+.34*surf.a;col*=.38+1.25*fleck;
  n=normalize(n+.34*bn);
 }
 if(id==0){n=normalize(n+.17*bn);col*=.64+.69*fleck;}
 vec2 rip=vec2(0.);
 if(id==4){
  rip=ripple(wp.xz*2.9,clock*1.18)+ripple(wp.zx*3.8+1.62,clock*1.49).yx;
  vec2 wave=(texture2D(noiseTex,wp.xz*vec2(.12,.26)+vec2(.0,clock*.003)).zw-.5);
  n=normalize(vec3(.0,1.,.0)+vec3(wave.x,0.,wave.y)*.112+vec3(rip.x,0.,rip.y)*.149+.23*norm*vec3(1.,0.,1.));
  wet=1.;
 }
 vec3 L=normalize(vec3(.36,.8,-.57));
 float dotL=max(0.,dot(n,L));
 float f=clamp(1.-dot(n,V),0.,1.);
 vec3 illumination=frond?vec3(0.):light;
 vec3 irradiance=vec3(.086,.11,.133)*(.72+.51*n.y)+vec3(.8,.907,1.02)*dotL*ao+illumination*vec3(.72,.54,.56);
 irradiance*=.28+.84*ao;
 if(id==5||id==3)irradiance+=vec3(.45,.26,.178)*abs(dot(n,L));
 float variation=clamp(.95+1.91*(grain.y-.5)+1.18*(stain.x-.5)+.44*(grain.w-.5),.27,1.81);
 vec3 c=col*variation*irradiance;
 // A broad opening above the path casts a cool rim on the wet side of the tree.
 float opening=smoothstep(-4.,-.3,wp.x)*(1.-smoothstep(9.,16.,-wp.z));
 float skylight=max(0.,dot(n,normalize(vec3(.85,.51,-.23))));
 if(id==2||id==3||id==1)c+=col*variation*vec3(.75,1.,1.19)*skylight*opening*.58;
 vec3 refl=reflect(-V,n);
 if(id==1&&wp.z> -10.&&wp.y>.16&&wp.x<.4)c*=.62+.39*fleck;
 if(id==3)c+=col*vec3(.65,.75,.43)*pow(max(dot(V,-L),0.),3.)*ao;
 float gloss=pow(max(dot(refl,L),0.),id==1?65.:36.);
 c+=wet*vec3(.69,.79,.93)*(.012+.55*pow(f,5.)+.84*gloss)*max(0.,refl.y)*ao;
 c+=illumination*(.005+.056*pow(f,3.))*wet*ao;
 if(id==1||id==2||id==3||id==0){
  float rim=pow(max(0.,dot(refl,normalize(vec3(.72,.69,-.23)))),18.);
  c+=vec3(.64,.83,1.)*(.16+1.35*opening)*wet*rim*(.12+.88*surf.r)*(.33+ao);
  float slit=pow(max(0.,dot(refl,normalize(vec3(.22,.94,.28)))),21.);
  c+=vec3(.7,.82,1.)*wet*slit*(.09+.41*opening)*(.22+.78*grain.b);
  float film=smoothstep(.18,.73,grain.x*.4+.33*fleck+.27*stain.g);
  float path=1.-smoothstep(.05,.16,abs(wp.y));
  float horizon=pow(max(0.,refl.y),.58)*exp(-2.8*max(0.,refl.y));
  float longGlint=pow(max(0.,dot(refl,normalize(vec3(.49,.18,-.84)))),17.);
  c+=vec3(.59,.87,.99)*path*(.13+film*1.45)*(horizon+.43*longGlint)*wet*smoothstep(.44,.93,n.y);
  c+=vec3(.81,.24,.155)*wet*pow(max(0.,dot(refl,normalize(vec3(-.42,.56,-.71)))),13.)*film*.49;
 }
 if(id==4){
  vec3 h=sky(refl);
  float streak=texture2D(noiseTex,wp.xz*vec2(.82,.091)+grain.xy*.078).y;
  c=col*.36+h*h*vec3(.42,.32,.34)*(.25+pow(f,2.))*streak;
  c+=light*vec3(.058,.016,.012)*streak;
  vec3 beam=normalize(vec3(1.09,.53,-4.06)-wp);
  c+=vec3(1.,.084,.046)*pow(max(0.,dot(refl,beam)),102.)*2.1;
 }
 if(id==4){
   c+=planar(wp,n.xz*.39)*vec3(1.34,.55,.58)*(.45+1.21*f*f);
   c+=vec3(.109,.017,.013)*max(0.,.8-grain.x)*(.8+2.*length(rip));
   c+=vec3(.87,.41,.37)*pow(length(rip),2.)*.62;
  }
 if(id==1&&wp.z> -10.&&wp.y>.16&&wp.x<.4)c*=.52+.8*smoothstep(.22,.8,grain.y);
 if(id==6)c*=.13+.87*pow(max(0.,sin(clock*8.+wp.x*34.+wp.z*18.)),3.);
 if(em<.1 && wp.z< -13.7 && wp.z> -19.6 && wp.y<4.75 && wp.y>1.86 && wp.x< -.8 && wp.x> -9.) c+=vec3(1.54,.61,.255)*(.024+col*1.56);
 if(id==2&&em>.7){
  float membrane=smoothstep(.64,.79,grain.y*.55+.45*surf.r);
  c=c*vec3(.41,.14,.09)+vec3(.168,.022,.014)*grain.r+vec3(1.8,.35,.09)*membrane;
 }else if(em>2.7&&base.g<.018){
  c+=vec3(6.,.45,.36);
 }else if(em>1.5&&base.b<.33&&base.g>.18){
  c+=vec3(1.,.52,.3)*em*(wp.x<.3&&wp.z> -10.?vec3(1.79,.32,.21):vec3(3.3,2.6,2.8));
 }else c+=base*em*1.53*(id==0?.24+1.33*stain.g:1.);
 if(id==1&&wp.y<.25&&wp.z> -27.){
  float film=smoothstep(.18,.71,grain.y*.33+fleck*.41+stain.g*.26);
  vec2 scattered=n.xz*.13+(grain.zw-.5)*.041;
  if(!reflectedPass)c+=planar(wp,scattered)*vec3(.75,.78,.83)*smoothstep(.77,.97,n.y)*(.13+.92*film);

  c+=vec3(.48,.66,.83)*(.25+1.24*film)*smoothstep(.74,.95,n.y)*pow(max(0.,dot(refl,normalize(vec3(.51,.21,-.84)))),13.)*grain.y;
 }
 if(id==3&&em>1.)c+=vec3(1.3,.49,.29);
 if(id==2 && em<.2){
  float ridge=smoothstep(.22,.73,surf.r)*(.29+.85*grain.y);
  float arch=smoothstep(1.9,3.3,wp.y)*(1.-smoothstep(5.,11.,-wp.z));
  c+=vec3(.119,.094,.088)*arch*ridge*(.14+.86*abs(n.x));
  c*=.4+.66*ridge;
  float furrow=texture2D(fissures,wp.xy*vec2(1.43,.49)+grain.xy*.034).r;
  float humus=smoothstep(.51,.78,stain.g*.42+fleck*.55+.23*n.y);
  vec3 patina=mix(vec3(.018,.006,.007),vec3(.021,.033,.007),humus);
  c+=patina*(.44+1.51*ridge)*(.23+furrow)*(.25+.75*ao);
  c*=.29+.82*furrow+.32*fleck;
  vec3 rimDir=normalize(vec3(-.52,.31,-.8));
  c+=vec3(.85,.211,.24)*wet*pow(max(0.,dot(refl,rimDir)),19.)*ridge;
  c+=vec3(.142,.067,.104)*pow(f,3.)*wet*ridge;
  c+=vec3(.43,.58,.68)*pow(max(0.,dot(refl,normalize(vec3(.18,.92,-.31)))),52.)*wet*ridge;
 }
 if(id==3 && em<.2){
  c*=.72+grain.g*.59;
  c+=vec3(.29,.37,.44)*pow(max(0.,dot(refl,normalize(vec3(.38,.67,-.485)))),24.)*max(0.,n.y)*surf.r;
 }
 if(frond){
  float u=leafUV.x,across=abs(2.*leafUV.y-1.);
  float width=max(.015,fwidth(across));
  float rib=1.-smoothstep(.01,.047+width,across);
  float ribs=pow(max(0.,cos(39.*u-5.3*across)),9.)*(1.-smoothstep(.05,.22,fwidth(u)));
  float backlit=abs(dot(n,L));
  c+=base*(.15+.38*backlit)*(.35+.65*u);
  c+=vec3(.105,.128,.036)*(.74*rib+.32*ribs)*(.2+.8*backlit)*(1.-smoothstep(.09,.6,width));
  c+=vec3(.21,.26,.28)*gloss*ao;
 }
 if(id==5)c+=vec3(.14,.051,.056)*pow(max(0.,1.-abs(dot(V,n))),3.)*base.r;

 c+=vec3(.64,.88,1.)*pow(max(0.,dot(refl,normalize(vec3(-.22,.53,.76)))),48.)*wet*variation*.48;
 c+=vec3(1.,.215,.096)*pow(max(0.,dot(refl,normalize(vec3(.64,.45,-.34)))),33.)*wet*.42;

 if(em<.25&&id!=4){
  c*=.48+.71*smoothstep(.15,.87,ao);
  if(id==1&&wp.y>3.95&&wp.z< -11.&&wp.x<2.)c*=.51;
  if(id==3)c*=vec3(.98,.94,1.);
 }
 // The three material channels used for light on bark carry blade coordinates
 // on lilies. Keep the pollen glow confined to the throat and anthers.
 if(id==7){
  vec2 blade=light.xy;
  float t=blade.x,edge=abs(blade.y*2.-1.);
  vec3 cell=lace(blade,light.z);
  float open=smoothstep(.19,.64,t)*(1.-smoothstep(.86,.99,edge))*(1.-smoothstep(.94,1.,t));
  float fine=1.-smoothstep(.36,.97,length(fwidth(blade)*vec2(21.,10.)));
  float pore=(.106+.228*cell.z)*open*fine;
  if(cell.x<pore&&cell.y>.061)discard;
  float wire=1.-smoothstep(.012,.103,cell.y);
  float border=smoothstep(.86,.995,edge)+1.-smoothstep(.0,.028,edge);
  float veins=max(wire*open*fine,border*.85);
  float thickness=smoothstep(.03,1.,t*.77+.37*edge+.14*(grain.g-.5));
  vec3 skin=mix(vec3(.075,.002,.009),vec3(.384,.101,.136),thickness*thickness);
  skin*=.64+.47*cell.z+.16*surf.r;
  float through=.25+.49*abs(dot(n,L))+.34*max(0.,n.y);
  vec3 pearl=vec3(.97,.594,.52)*(.54+.72*t);
  c=mix(skin,pearl,veins*(.25+.58*thickness))*through;
  c+=vec3(.61,.194,.155)*pow(f,3.)*(.2+.8*thickness);
  c+=vec3(1.14,.128,.072)*exp(-7.2*t)*(.95+.24*edge);
  c+=vec3(1.,.87,.86)*gloss*.69;
  c+=vec3(.66,.72,.86)*pow(max(refl.y,0.),13.)*(.09+.37*veins)*grain.b;
  c+=vec3(1.53,.62,.54)*smoothstep(6.,15.,depth)*exp(-3.55*t);
  c+=vec3(.51,.63,.83)*pow(max(dot(refl,normalize(vec3(-.4,.64,.5))),0.),53.)*.74;
 }
 if(id==8)c=base*em*vec3(1.76,1.19,1.26)+vec3(.51,.085,.043)*max(n.y,0.);
 if(id==9){
  float flecks=smoothstep(.26,.81,.47*surf.r+.53*grain.g);
  c=vec3(.054,.008,.012)+vec3(3.6,1.23,.728)*pow(flecks,3.);
  c+=vec3(.89,.95,1.15)*(gloss+.34*pow(f,4.));
 }
 if(id==10)c=vec3(.08,.042,.065)+vec3(.69,.81,.93)*(.84*pow(f,3.)+3.2*gloss+.66*pow(max(refl.y,0.),7.));
 c=pow(max(vec3(.0001),c/(c+.78)),vec3(.532));
 if(id==2||id==1||id==3){
  float skySpec=pow(max(0.,refl.y),6.)+.67*pow(max(dot(refl,normalize(vec3(-.37,.76,-.21))),0.),12.);
  c+=vec3(.53,.7,.82)*wet*skySpec*(.035+.12*f+.12*ao);
  }
 float haze=1.-exp(-max(depth-2.,0.)*(.017+.006*stain.x)*(.74+.48*exp(-abs(wp.y)*.32)));
 vec3 mist=mix(vec3(.281,.368,.404),vec3(.377,.507,.592),smoothstep(11.,51.,depth));
 float bank=texture2D(noiseTex,wp.xz*.032+vec2(.006*clock,wp.y*.075)).x;
 haze+=.25*(1.-haze)*smoothstep(7.,24.,depth)*exp(-.18*abs(wp.y-3.))*(.26+bank);
 mist+=(bank-.5)*.283;
 float layers=texture2D(noiseTex,wp.xy*.038+vec2(clock*.005,wp.z*.018)).g;
 mist+=(layers-.5)*smoothstep(11.,30.,depth)*.29;
 if(em>1.4)haze*=.47;
 if(id==2&&em<.1&&wp.y>3.){
  float side=smoothstep(1.,5.,wp.y)*smoothstep(6.,16.,depth);
  mist+=vec3(.084,.063,.079)*side;
  haze+=.082*side;
 }
 if(wp.y<1.5&&wp.z< -14.)mist+=vec3(.092,.128,.134)*smoothstep(17.,32.,depth);

 // Separate the dark lower boughs from the high tree line behind them.
 float gap=smoothstep(8.,13.,wp.x)*smoothstep(4.,7.,wp.y);
 float veil=gap*smoothstep(17.,24.,-wp.z);
 haze=mix(haze, .72, veil*.61);
 mist=mix(mist,vec3(.42,.566,.594),veil*.58);
 if(id==2)haze*=1.-gap*(1.-smoothstep(16.75,19.,-wp.z))*.47;
 if(id==7||id==8||id==9)haze*=.56;
 if(id==2&&wp.z< -12.&&wp.z> -17.6&&wp.x>8.){
  float rim=pow(max(0.,dot(refl,normalize(vec3(.74,.41,-.59)))),26.);
  c+=vec3(.48,.19,.22)*rim*(.29+grain.b);
 }
 mist+=vec3(.072,.014,.005)*smoothstep(.54,.93,bank);
 if(id==2||id==3){
  float bankLight=1.-smoothstep(3.,9.,-wp.z);
  c*=mix(vec3(1.),vec3(.72,.76,.76),bankLight);
  c+=vec3(.64,.83,.86)*pow(max(0.,dot(refl,normalize(vec3(.15,.71,-.69)))),36.)*wet*bankLight*smoothstep(.39,.69,surf.r);
 }
 gl_FragColor=vec4(mix(c,mist,haze),1.);
}`})
export {uniforms}
const lampMat=new T.ShaderMaterial({transparent:true,blending:T.AdditiveBlending,depthWrite:false,vertexShader:`
attribute vec4 tint;varying vec3 c;
void main(){
 vec4 q=viewMatrix*vec4(position,1.);
 c=tint.rgb*clamp(1.2+q.z*.022,.17,1.);
 q.z+=min(.14,tint.a*.06);
 gl_Position=projectionMatrix*q;
 gl_PointSize=clamp(tint.a*600./max(.1,-q.z),2.,160.);
}`,fragmentShader:`
varying vec3 c;
void main(){float f=1.-smoothstep(.0,.5,length(gl_PointCoord-.5));gl_FragColor=vec4(c,f*f*f);}
`})
export function halos(obj){
 const a=obj.geometry.attributes,arr=[],t=[],set=new Set()
 for(let i=0;i<a.position.count;i++){
  if(a.glow.getW(i)<.23)continue
  const p=new T.Vector3().fromBufferAttribute(a.position,i),r=a.pigment.getX(i),g=a.pigment.getY(i),b=a.pigment.getZ(i)
  let size=b>.8?.076:r>.96&&g<.17?.54:g>.62?.34:.21
  let cell=size*.49
  let k=[p.x,p.y,p.z].map(v=>Math.round(v/cell)).join('/')
  if(set.has(k))continue
  set.add(k);arr.push(p.x,p.y,p.z);t.push(r*r*.14,g*g*.116,b*b*.105,size*.95)
 }
 if(!t.length)return
 let geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(arr,3));geo.setAttribute('tint',new T.Float32BufferAttribute(t,4))
 obj.add(new T.Points(geo,lampMat))
}
