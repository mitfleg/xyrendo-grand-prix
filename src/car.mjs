import * as T from '../vendor/three.module.js';
import parts from './gt.mjs';
import {texture,haze} from './art.mjs';
import {clamp,slope,elevation,road,mod,L,tunnel} from './motion.mjs';

function unpack([n,src]){
 const raw=Uint8Array.from(atob(src),s=>s.charCodeAt(0));
 const dv=new DataView(raw.buffer),g=new T.BufferGeometry();
 const p=new Float32Array(3*n),normal=new Int8Array(3*n),mat=new Uint8Array(n);
 for(let i=0;i<n;i++){
  for(let k=0;k<3;k++){
   p[3*i+k]=dv.getInt16(10*i+2*k,true)*.0001;
   normal[3*i+k]=dv.getInt8(10*i+6+k);
  }
  mat[i]=raw[10*i+9];
 }
 g.setAttribute('position',new T.BufferAttribute(p,3));
 g.setAttribute('normal',new T.BufferAttribute(normal,3,true));
 g.setAttribute('surface',new T.BufferAttribute(mat,1));
 g.setIndex(new T.BufferAttribute(new Uint16Array(raw.buffer,n*10),1));
 return g
}

const vertexShader=`
 attribute float surface;
 varying vec3 pos,W,N;
 varying float kind;
 void main(){
  pos=position;W=(modelMatrix*vec4(position,1.)).xyz;
  N=mat3(modelMatrix)*normal;kind=surface;
  gl_Position=projectionMatrix*viewMatrix*vec4(W,1.);
 }`;
const fragmentShader=`
 uniform samplerCube env;
 uniform float station,brake,wet,inside;
 uniform vec3 livery;uniform vec3 lamps[4];uniform mat3 toLocal;
 varying vec3 pos,W,N;
 varying float kind;
 float sq(float x){return x*x;}
 float grid(vec2 p){
   vec2 r=vec2(1.,1.73205);
   vec2 u=mod(p,r)-r*.5;vec2 v=mod(p+r*.5,r)-r*.5;
   u=abs(dot(u,u)<dot(v,v)?u:v);
   return smoothstep(.36,.43,max(u.x,dot(u,vec2(.5,.866))));
 }
 void main(){
  vec3 v=normalize(cameraPosition-W),n=normalize(N);
  if(dot(n,v)<0.)n=-n;
  float nv=max(dot(n,v),0.);
  vec3 R=reflect(-v,n);
  float edge=pow(1.-nv,4.);
  vec3 pigment=vec3(.014,.019,.027);
  float gloss=.15,rough=1.85;
  int k=int(kind+.5);
  vec3 loc=pos;
  float first=0.;
  if(k==0){
   pigment=livery;
   gloss=.158;rough=.42;
   float x=abs(loc.x),h=loc.y;
   float stripe=step(x,.159)*step(.019,x)+step(.182,x)*step(x,.195);
   if(h>.425&&x<.221&&(loc.z<-.8||loc.z>1.16)){
    pigment=mix(pigment,vec3(.011,.013,.017),stripe);
   }
   first=1.;
  }else if(k==1){
   float weave=sin(708.*(loc.x+loc.z))*sin(702.*(loc.y+loc.z-loc.x));
   pigment=vec3(.009,.013,.018)*(1.+.14*weave);rough=1.38;gloss=.128;
  }else if(k==2){pigment=vec3(.003,.008,.014);gloss=.26;rough=.32;}
  else if(k==3){pigment=vec3(.002,.002,.003);gloss=.007;rough=4.;}
  else if(k==4){pigment=vec3(.052,.059,.067);gloss=.51;rough=1.15;}
  else if(k==5){pigment=vec3(.016,.017,.021)*(.73+.24*abs(n.y));gloss=.028;rough=3.8;}
  else if(k==9){pigment=vec3(.08,.084,.093);gloss=.19;rough=2.7;}
  else if(k==10){pigment=vec3(.63,.24,.011);gloss=.31;rough=1.;}
  else if(k==11){pigment=vec3(.002,.002,.003)+grid(loc.xy*43.)*vec3(.024,.03,.037);gloss=.044;rough=2.56;}
  else if(k==12){pigment=vec3(.65,.006,.003);gloss=.21;rough=1.29;}
  vec3 environment=textureCube(env,R,rough).rgb;
  vec3 radiance=environment*(1.+smoothstep(.25,.78,max(environment.r,environment.b))*1.78);
  vec3 top=mix(vec3(.045,.049,.067),vec3(.43,.50,.75),smoothstep(-.4,.94,n.y));
  vec3 tint=mix(vec3(.86,.95,1.15),vec3(1.02,.82,.59),inside);
  vec3 spec=vec3(0.);
  vec3 key=vec3(.0);
  for(int j=0;j<4;j++){
    vec3 lv=lamps[j]-W;
    float rad=length(lv);
    vec3 l=lv/rad;
    float attenuation=118./(36.+rad*rad);
    key+=tint*attenuation*max(0.,dot(n,l))*.6;
    float a=clamp(dot(R,l),0.,1.);
    float spread=1./(1.+rough*rough*.6);
    spec+=tint*(pow(a,630.*spread)*6.+pow(a,44.*spread)*.5)*attenuation;
  }
  vec3 lr=toLocal*R;
  // Long luminous tubes and white track boards in the clear coat.
  float bar=exp(-sq((lr.y-.56)*19./(1.+rough*.26)))*smoothstep(.28,.92,abs(lr.x));
  float pass=fract(station/26.98+lr.z*.276);
  spec+=bar*vec3(2.,2.15,2.4)*(.48+.52*smoothstep(.04,.21,pass)*(1.-smoothstep(.82,.93,pass)));
  spec+=vec3(.59,.78,1.24)*exp(-sq((lr.y-.076)*42.))*abs(lr.x);
  float coat=gloss+(1.-gloss)*edge*.74;
  vec3 c=pigment*(top+key+vec3(.056,.045,.039))*(1.-edge*.48)+radiance*coat+spec*(gloss+.07)*min(1.,gloss*12.);
  if(first>0.){
    float facing=abs(dot(n,v));
    c+=pigment*vec3(.35,.52,.28)*(1.-facing)*smoothstep(.05,.81,n.y);
    c+=vec3(.94,.59,.19)*pow(max(0.,dot(R,normalize(vec3(-.2,.9,.4)))),25.)*.34;
  }
  if(wet>.5&&k<3&&n.y>-.025){
    vec2 g=pos.xz*106.+pos.y*vec2(29.,81.);
    vec2 id=floor(g);
    float h=fract(sin(dot(mod(id,593.),vec2(42.73,76.4)))*1196.2);
    vec2 bead=fract(g)-.27-.47*vec2(h,fract(h*13.9));
    float size=.08+.196*h;
    float d=length(bead);
    float strength=smoothstep(.23,.82,h)*(1.-smoothstep(.15,.83,length(fwidth(g))));
    c+=strength*(vec3(.61,.74,.92)*exp(-sq(length(bead-vec2(.048,.043))/(size*.37)))-.26*c*(1.-smoothstep(.28*size,size,d)));
  }
  if(k==6)c=vec3(1.03+brake*1.7,.0015+brake*.012,.004)+.035*radiance;
  if(k==7)c=vec3(3.2,.115+.53*brake,.065+.31*brake);
  if(k==8)c=vec3(1.3,1.65,2.);
  if(k==0||k==1||k==11){
   c+=vec3(.36,.001,.004)*exp(-abs(pos.y-.694)*16.-abs(pos.z-2.13)*6.)*(.44+brake);
   c*=.23+.77*smoothstep(.075,.85,pos.y);
  }
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
 }`;

const shapes=new Map();
function shape(name){
 if(!shapes.has(name))shapes.set(name,unpack(parts[name]));
 return shapes.get(name)
}
export function createCar(scene,style,owner=null){
 const car=new T.Group(),body=new T.Group();scene.add(car);car.add(body);
 const target=owner?.target||new T.WebGLCubeRenderTarget(192,{generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter});
 const probe=owner?null:new T.CubeCamera(.15,850,target);
 const uniforms={livery:{value:new T.Vector3(...style.paint)},env:{value:target.texture},station:{value:0},inside:{value:0},brake:{value:0},wet:{value:0},lamps:{value:Array.from({length:4},()=>new T.Vector3())},toLocal:{value:new T.Matrix3()}};
 const paint=new T.ShaderMaterial({side:T.DoubleSide,uniforms,vertexShader,fragmentShader});
 const mesh=(g,m,p)=>{const a=new T.Mesh(g,m);p.add(a);return a};
 mesh(shape('Shell'),paint,body);
 const wheels=[],wheel=shape('Wheel'),caliper=shape('Caliper');
 const glow=haze(body),stops=haze(body);
 for(const side of [-1,1]){
  for(const z of [-1.34,1.36]){
   const piv=new T.Group();piv.position.set(side*.925,.354,z);piv.scale.x=side;car.add(piv);
   const roll=mesh(wheel,paint,piv);mesh(caliper,paint,piv);wheels.push({piv,roll,front:z<0});
  }
  for(const x of [.32,.58,.82]){
   const p=new T.Vector3(side*x,.71,2.267-.196*x**4);
   glow.add(p,.5,0xff0721,.85);stops.add(p,1.01,0xff130b,1.51);
  }
  glow.add(new T.Vector3(side*.63,.43,-2.36),1.25,0xadceff,1.04)
 }
 glow.build();const brakeGlow=stops.build();
 const plate=texture(512,128,(c,w,h)=>{
 c.fillStyle='#0a0c12';c.fillRect(0,0,w,h);c.lineWidth=5;c.strokeStyle='#656a77';c.strokeRect(4,4,w-8,h-8);
 c.fillStyle='#e6e9f4';c.font='italic 1000 87px Arial';c.textAlign='center';c.fillText(style.plate,w/2,95,432);
 c.fillStyle=style.ink;c.fillRect(12,13,9,101);c.fillRect(w-21,13,9,101)});
 const logo=mesh(new T.PlaneGeometry(.543,.14),new T.MeshBasicMaterial({map:plate}),body);logo.position.set(0,.394,2.245);
 let face=0,last=new T.Vector3(1e4,0,0);
 const rot=new T.Matrix4();
 return {car,target,probe(renderer,rain,quality,ground,traffic,origin=car.position){
   uniforms.wet.value=rain?1:0;
   const shift=origin.distanceTo(last);
   if(shift<(quality===0?5:1.55)&&rain===last.rain)return;
   const v=car.visible;car.visible=false;ground.visible=false;
   if(traffic)traffic.visible=false; // All cars sample this probe. Never render its own texture into it.
   probe.position.copy(origin);probe.position.y+=1.24;
   if(shift>14||last.rain!==rain){
    probe.update(renderer,scene)
   }else{
    probe.updateMatrixWorld();
    renderer.setRenderTarget(target,face);
    renderer.render(scene,probe.children[face]);
    renderer.setRenderTarget(null);
    face=(face+1)%6
   }
   if(traffic)traffic.visible=true;
   car.visible=v;ground.visible=true;last.copy(origin);last.rain=rain
 },update(a,t,rain){
   uniforms.wet.value=rain?1:0;
   car.position.set(a.x,elevation(a.d),a.z);
   const phi=a.yaw-road(a.d).yaw;
   car.rotation.set(slope(a.d)*Math.cos(phi),-a.yaw,slope(a.d)*Math.sin(phi),'YXZ');
   uniforms.toLocal.value.setFromMatrix4(rot.makeRotationFromEuler(car.rotation)).transpose();
   body.rotation.z=clamp(a.ay*.004,-.055,.055);
   body.rotation.x=clamp(a.ax*.0026,-.035,.035);
   body.position.y=(a.curb?.012*Math.sin(68*t):0)+.002*Math.sin(a.travel);
   for(let w of wheels){w.piv.rotation.y=w.front?-a.steer:0;w.roll.rotation.x=-a.spin}
   const at=mod(a.d,L),inTunnel=clamp(Math.min(at-tunnel[0],tunnel[1]-at)*.18,0,1);
   uniforms.station.value=at;uniforms.brake.value=a.brake;uniforms.inside.value=inTunnel;
   brakeGlow.visible=a.brake>.03;
   const spacing=inTunnel>.65?9:9*L/Math.round(L/3),d0=spacing*Math.floor((at-3)/spacing)+3;
   for(let i=0;i<4;i++){const p=road(d0+(i>>1)*spacing,(i%2?1:-1)*6.06);uniforms.lamps.value[i].set(p.x,p.y+7.61-1.6*inTunnel,p.z)}
 }}
}

// The ghost only participates in rendering. No light probe, tyre contact or audio.
export function createGhost(parent){
 const car=new T.Group();parent.add(car);
 const glow={value:.5};
 const mat=new T.ShaderMaterial({
  transparent:true,depthWrite:false,uniforms:{glow},
  vertexShader:`varying vec3 eye,n;
   void main(){
    vec4 pos=modelViewMatrix*vec4(position,1.);
    n=normalize(normalMatrix*normal);eye=-pos.xyz;
    gl_Position=projectionMatrix*pos;
   }`,
  fragmentShader:`varying vec3 eye,n;uniform float glow;
   void main(){
    float rim=pow(1.-abs(dot(normalize(n),normalize(eye))),2.);
    gl_FragColor=vec4(.036+rim*.43,.84+rim,.83+rim*.76,(.15+.66*rim)*glow);
    #include <colorspace_fragment>
   }`
 });
 car.add(new T.Mesh(shape('Shell'),mat));
 const wheels=[];
 for(const x of [-1,1])for(const z of [-1.34,1.36]){
  const wheel=new T.Mesh(shape('Wheel'),mat);wheel.position.set(x*.925,.354,z);wheel.scale.x=x;
  car.add(wheel);wheels.push(wheel)
 }
 return {car,update(a,opacity){
  glow.value=opacity;car.position.set(a.x,elevation(a.d),a.z);
  car.rotation.set(slope(a.d)+a.ax*.0026,-a.yaw,clamp(a.ay*.004,-.055,.055),'YXZ');
  for(const w of wheels)w.rotation.set(-a.spin,w.position.z<0?-a.steer:0,0,'YXZ')
 }}
}
