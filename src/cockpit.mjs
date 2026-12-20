import * as T from '../vendor/three.module.js';
import {V,TAU,group,steps,Trim,cabinMaterial,legend,hide,carbon,metal,black,gold,amber,white,red,cloth,ivory,cyan,rubber,navy,steel,lemon,blue} from './trim.mjs';
import {clamp,slope,elevation,road,mod,tunnel,L} from './motion.mjs';
import {driver} from './driver.mjs';
import {windscreen} from './windscreen.mjs';
import {instruments} from './instruments.mjs';

function buildShell(scene,mat){
 const car=new Trim();
 const ridge=x=>Math.exp(-((x/.266)**4));
 const top=x=>-.341+.084*ridge(x)+.021*Math.cos(x*6);
 const xRow=steps(88,t=>t*2.35-.958);
 // Dash pad curves around the instrument binnacle, returning to the door cards.
 for(const range of [xRow.filter(x=>x<-.208),xRow.filter(x=>x>.208)])car.patch(range.map(x=>{
  const h=top(x);
  return [[x,-.556,-1.34],[x,-.368,-1.122],[x,h-.028,-.991],[x,h,-.897],[x,h-.008,-.807],[x,h-.021,-.745],[x,h-.036,-.721],[x,h-.064,-.717],[x,-.676,-.751]]
 }),hide);
 for(const range of [xRow.filter(x=>x<-.208),xRow.filter(x=>x>.208)])car.patch(range.map(x=>[[x,top(x)-.094,-.709],[x,top(x)-.124,-.695],[x,-.602,-.68],[x,-.76,-.739]]),carbon);
 for(const [dy,w,k,z] of [[-.067,.005,steel,-.713],[-.078,.0024,amber,-.712],[-.086,.002,black,-.712],[-.041,.0009,gold,-.714]]){
  for(const range of [xRow.filter(x=>x<-.213),xRow.filter(x=>x>.213&&x<.36),xRow.filter(x=>x>.77)])car.line(range.map(x=>[x,top(x)+dy,z]),w,k,6)
 }
 for(let j=0;j<175;j++){
  const x=-.793+j*.011;if(Math.abs(x)<.222||x>.34&&x<.75)continue;
  car.line([[x,top(x)-.029,-.718],[x+.0065,top(x+.0065)-.029,-.718]],.00073,ivory,4)
 }
 car.box(.067,-.69,-.739,2.1,.286,.138,black,.029);
 car.box(0,-.47,-.642,.195,.087,.162,hide,.033);
 // Windshield gasket, headlining, door tops and structural A-pillars.
 const roof=steps(55,t=>{
  const x=t*1.809-.862;
  return [[x,.207-.036*x*x,-.658+.18*x*x],[x,.196-.046*x*x,-.642+.18*x*x],[x,.178-.045*x*x,-.556+.11*x*x],[x,.179,-.361],[x,.198,-.02]]
 });
 car.patch(roof,cloth);car.line(roof.map(r=>r[0]),.0091,black);car.line(roof.map(r=>r[2]),.0031,steel);
 for(const s of [-1,1]){
  const side=s<0?.694:1.126;
  const arr=steps(27,t=>[s*(side-.302*t-.043*t*t),-.327+.584*t,-1.04+.618*t]);
  car.line(arr,.058,black,14);
  car.line(arr.map(([x,y,z])=>[x+s*.018,y+.004,z+.032]),.061,hide,16);
  car.line(arr.map(([x,y,z])=>[x-s*.017,y-.006,z+.086]),.011,carbon,12);
  car.line(arr.map(([x,y,z])=>[x-s*.016,y-.006,z+.099]),.0015,gold);
  car.line(arr.map(([x,y,z])=>[x+s*.062,y+.008,z+.045]),.022,steel,12);
  const pts=steps(20,t=>[s*(side+.024-.292*t),-.308+.116*t,-1.082+1.08*t]);
  car.patch(pts.map(([x,y,z])=>[[x+s*.16,y,z],[x,y,z],[x-s*.097,y-.018,z],[x-s*.124,y-.069,z],[x-s*.095,-.51,z],[x-s*.061,-.814,z]]),hide);
  car.line(pts.map(([x,y,z])=>[x-s*.115,y-.042,z]),.0041,gold);
  car.line(pts.map(([x,y,z])=>[x-s*.122,y-.055,z]),.006,metal);
  car.line(pts.map(([x,y,z])=>[x-s*.102,y-.22,z]),.041,carbon,12);
 }
 // Leading edge of the bonnet and raised yellow front wings.
 car.patch(xRow.map(x=>{
   const crown=.041*Math.exp(-(((Math.abs(x-.275)-.71)/.165)**2));
   return [[x,-.431,-1.089],[x,-.379+crown,-1.334],[x,-.402+crown,-1.478],[x,-.496+crown*.83,-1.625]]
 }),gold);
 car.patch(xRow.map(x=>[[x,-.366,-1.271],[x,-.313,-1.12],[x,-.324,-1.043],[x,-.38,-.996]]),hide);
 car.line(xRow.map(x=>[x,-.321+.006*x*x,-1.154]),.007,black);
 for(let i of [-1,1]){
  const x=.275+i*.706;
  for(let n=0;n<3;n++)car.line(steps(16,t=>[x-.102+t*.204,-.338-.006*n-.014*(2*t-1)**2,-1.349-n*.037]),.0087,black,7);
  const a=.275+i*.019,b=.275+i*.159;
  car.patch([[a,-.377,-1.334],[a,-.398,-1.478],[a,-.493,-1.625]].map(([x,y,z])=>[[x,y,z],[b,y,z]]),carbon);
 }
 car.box(0,-.8,-.52,2.1,.55,.13,cloth);
 car.patch(xRow.map(x=>[[x,-.585,-.652],[x,-.743,-.518],[x,-.83,-.031]]),black);
 car.build(scene,mat)
}
function pod(parent,mat){
 const g=group(parent,0,-.333,-.78);g.rotation.x=-.324;
 const a=new Trim();
 a.box(0,0,-.015,.454,.206,.038,black,.047);
 a.box(0,0,.002,.412,.18,.021,steel,.033);
 a.box(0,0,.013,.401,.171,.011,black,.028);
 for(let s of [-1,1])for(let t of [-1,1]){
  a.disc(s*.19,t*.048,.02,.0043,.003,metal,8);
  a.disc(s*.19,t*.048,.022,.0026,.001,black,6)
 }
 a.patch(steps(48,t=>{
  const x=(t-.5)*.505,h=.119-.046*(x/.25)**4;
  return [[x,.05,-.143],[x,h,-.077],[x,h+.004,.014],[x,h-.005,.077],[x,h-.015,.079],[x,h-.022,.022],[x,.052,-.014]]
 }),carbon);
 a.line(steps(32,t=>{const x=(t-.5)*.501;return[x,.107-.046*(x/.25)**4,.079]}),.0032,steel);
 a.build(g,mat);
 return g
}
function vent(parent,x,y,z,mat,rot){
 const g=group(parent,x,y,z);if(x>0)g.scale.setScalar(.861);g.rotation.y=rot;g.rotation.x=-.296;
 const a=new Trim();
 a.disc(0,0,0,.073,.021,black,60);a.ring(0,0,.009,.067,.0069,metal);
 a.ring(0,0,.014,.063,.0034,steel);
 a.ring(0,0,.015,.0578,.0016,amber);
 for(let i=0;i<11;i++){
  const t=i*TAU/11;
  a.box(.038*Math.cos(t),.038*Math.sin(t),.011,.038,.006,.007,steel,.001,t+.31)
 }
 a.disc(0,0,.016,.024,.016,steel);a.disc(0,0,.024,.02,.007,black);a.box(0,0,.029,.028,.004,.004,metal,.001);
 a.build(g,mat)
}
function consoleBox(parent,mat){
 const g=group(parent,.505,-.351,-.657);g.scale.setScalar(.91);g.rotation.order='YXZ';g.rotation.y=-.45;g.rotation.x=-.315;
 const b=new Trim();
 b.box(0,-.103,-.041,.381,.443,.068,black,.021);
 b.box(0,0,0,.335,.203,.023,steel,.021);
 b.box(0,0,.011,.327,.194,.013,black,.019);
 for(let s of [-1,1])for(let t of [-1,1])b.disc(.155*s,.079*t,.019,.003,.001,metal,7);
 b.box(0,-.153,.014,.327,.085,.017,carbon,.009);
 for(const s of [-1,1]){
  const x=s*.127;
  b.disc(x,-.151,.027,.028,.023,metal);
  b.disc(x,-.151,.041,.025,.014,s<0?red:steel,24);
  b.ring(x,-.151,.048,.021,.0012,s<0?amber:cyan);
  legend(g,s<0?'START':'MODE',x,-.151,.049,.034,.01)
 }
 for(let i=0;i<5;i++){
  const x=(i-2)*.036;
  b.box(x,-.152,.027,.031,.048,.011,rubber,.005);
  b.box(x,-.138,.034,.014,.0021,.002,i===2?red:amber);
  b.box(x,-.158,.032,.024,.008,.004,steel,.002)
 }
 b.build(g,mat);return g
}

function mirrors(parent,mat){
 const rear=new T.PerspectiveCamera(20,3.8,.135,970);
 const rt=new T.WebGLRenderTarget(544,144,{depthBuffer:true});
 rt.texture.repeat.x=-1;rt.texture.offset.x=1;
 const mount=group(parent,.267,.139,-.749);
 mount.rotation.y=-.212;mount.rotation.x=.103;mount.scale.setScalar(.91);
 const trim=new Trim();
 trim.box(0,.068,-.018,.032,.069,.036,black,.007);
 trim.box(0,0,-.013,.331,.094,.035,black,.02);
 trim.box(0,0,.005,.317,.085,.003,steel,.009);
 trim.box(.128,-.046,.003,.009,.002,.003,cyan);
 trim.build(mount,mat);
 const glass=new T.Mesh(new T.PlaneGeometry(.305,.076),new T.MeshBasicMaterial({map:rt.texture,color:0xdfebff}));
 glass.position.z=.008;mount.add(glass);
 const side=group(parent,-.756,-.123,-.844);side.scale.setScalar(.955);side.rotation.y=.62;side.rotation.z=-.048;
 const shell=new Trim();
 shell.box(.082,-.05,-.015,.141,.032,.037,black,.011,.036);
 shell.box(0,0,-.012,.21,.103,.057,gold,.04);
 shell.box(0,-.005,.014,.194,.092,.01,black,.031);
 shell.build(side,mat);
 const sg=new T.PlaneGeometry(.159,.066,12,8),p=sg.attributes.position,uv=sg.attributes.uv;
 for(let i=0;i<p.count;i++){
  const u=uv.getX(i),v=uv.getY(i);uv.setXY(i,.50+u*.44,.054+.88*v);
  p.setY(i,p.getY(i)*(1-.19*(u*2-1)**6));p.setX(i,p.getX(i)*(1-.071*(v*2-1)**6))
 }
 const wing=new T.Mesh(sg,glass.material);wing.position.set(0,-.004,.022);side.add(wing);
 let last=-100;
 return (renderer,scene,a,t,quality)=>{
  if(Math.abs(t-last)<(quality===0?.092:.038))return;
  last=t;
  const h=elevation(a.d),tilt=slope(a.d)*Math.cos(a.yaw-road(a.d).yaw),sx=Math.sin(a.yaw),cz=Math.cos(a.yaw);
  rear.position.set(a.x-1.6*sx,h+1.24-1.6*tilt,a.z+1.6*cz);
  rear.lookAt(a.x-18*sx,h+.49-18*tilt,a.z+18*cz);
  renderer.setRenderTarget(rt);renderer.render(scene,rear);renderer.setRenderTarget(null)
 }
}

export function createCockpit(){
 const scene=new T.Scene(),eye=new T.PerspectiveCamera(56,1,.031,7);
 const mat=cabinMaterial();buildShell(scene,mat);
 const binnacle=pod(scene,mat),screen=consoleBox(scene,mat);
 const panels=instruments(binnacle,screen);
 vent(scene,-.389,-.398,-.641,mat,.34);vent(scene,.288,-.392,-.722,mat,-.218);
 const steer=driver(scene,mat),reflect=mirrors(scene,mat),wipe=windscreen(scene,mat);
 function sight(camera,v){
  const k=camera.aspect,at=road(v.d),s=Math.sin(v.yaw),c=Math.cos(v.yaw);
  const tilt=slope(v.d)*Math.cos(v.yaw-at.yaw),height=at.y;
  const twitch=(v.curb?.0023:0)*Math.sin(v.time*64)+v.hit*.012*Math.cos(v.time*57);
  const dx=-.00137*v.ay,dy=-.00042*Math.abs(v.ay)+twitch,dz=v.ax*.00087;
  const pitch=-.166+.00089*v.ax,roll=-v.ay*.00128+twitch*.17;
  const aspectCorrection=clamp(1.59/k,1,2.02);
  eye.aspect=k;eye.fov=2*Math.atan(.552*aspectCorrection**.81)*180/Math.PI;
  eye.position.set(dx,dy,dz+.028);eye.rotation.set(pitch,0,roll,'YXZ');
  eye.updateProjectionMatrix();eye.updateMatrixWorld();
  const x=-.319+dx;
  camera.position.set(v.x+c*x-s*dz,height+1.089+dy,v.z+s*x+c*dz);
  camera.rotation.set(pitch+Math.atan(tilt),-v.yaw,roll,'YXZ');
  camera.fov=eye.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld()
 }
 return {scene,eye,sight,update(renderer,world,v,rain,t,quality,timer,map,fmt,clock){
   const d=mod(v.d,L),inTunnel=clamp(Math.min(d-tunnel[0],tunnel[1]-d)*.19,0,1);
   mat.uniforms.light.value=(1.13+.24*Math.cos((d-3)*.233))*(rain?.94:1)+.26*inTunnel;
   mat.uniforms.azimuth.value=Math.sin((d-3)*.2326)*.86;
   mat.uniforms.warm.value=inTunnel;
   wipe(rain,inTunnel,t);steer(v.steer);panels(v,rain,timer,map,fmt,clock);reflect(renderer,world,v,t,quality)
 }}
}
