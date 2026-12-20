import * as T from '../vendor/three.module.js';
import {createCar} from './car.mjs';
import {styles} from './race.mjs';
import {Vehicle} from './motion.mjs';
import {texture,haze} from './art.mjs';

// A closed photography stage. No circuit geometry or old race can appear in the lobby.
export function studio(renderer,display){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(42,1,.05,110);
 scene.background=new T.Color(0x0b1120);scene.fog=new T.FogExp2(0x090f22,.032);
 const model=createCar(scene,styles[0]),hero=new Vehicle(),glow=haze(scene);
 const box=new T.BoxGeometry();
 function light(x,y,z,w,h,d,ink,lean=0){
  const mesh=new T.Mesh(box,new T.MeshBasicMaterial({color:ink}));
  mesh.position.set(x,y,z);mesh.scale.set(w,h,d);mesh.rotation.z=lean;scene.add(mesh);return mesh
 }
 const ground=light(0,-.045,0,85,.08,85,0x151d2b);
 const glass=texture(1024,1024,(c,w,h)=>{
  const g=c.createRadialGradient(512,512,0,512,512,500);
  g.addColorStop(0,'#00020aff');g.addColorStop(.57,'#00030af0');g.addColorStop(.86,'#00030a80');g.addColorStop(1,'#00030a00');
  c.fillStyle=g;c.fillRect(0,0,w,h)
 });
 const shadow=new T.Mesh(new T.PlaneGeometry(3.65,7.3),new T.MeshBasicMaterial({map:glass,transparent:true,depthWrite:false}));
 shadow.rotation.x=-Math.PI*.5;shadow.position.y=.006;scene.add(shadow);
 for(const side of [-1,1]){
  for(let i=0;i<17;i++){
   const z=-19+i*2.35;
   light(9*side,3.8,z,.3,9,.94,0x172339);
   light(8.82*side,3.8,z,.08,9,.084,i%3===0?0xffba55:0x9fe5ff);
   light(0,7.6,z,17.9,.05,.79,i%3===0?0xb7eaff:0x344c6c)
  }
  light(3.5*side,.02,0,.032,.015,42,0xffd75e);
  light(5.5*side,.02,0,.026,.015,42,0x438ab1);
  light(3*side,4,0,1.05,.08,9,0xc0eaff)
 }
 for(let i=0;i<23;i++){
  const x=i*.95-10,accent=i>8&&i<13;
  light(x,4,9,.73,10,.27,0x14233b,-.34);
  light(x,4,8.805,accent?.26:.055,10,.08,accent?0xffca39:0x4995dd,-.34);
  glow.add(new T.Vector3(x-1.08,1.1,8.6),4,accent?0xffb52b:0x6ab9ff,.84)
 }
 for(let i=0;i<12;i++){
  light(0,.01,i*2.6-15,19,.007,.012,0x3c4656);
  light(0,3,-10+i*.1,5,.25,.12,0x91ceff)
 }
 glow.build();model.update(hero,0,false);
 model.probe(renderer,false,1,ground);
 return function show(t,aspect){
  camera.aspect=aspect;
  const tall=aspect<1.17,theta=.88+Math.sin(.19*t)*.102;
  camera.position.set(7.53*Math.sin(theta),1.2+.11*Math.cos(.32*t),-7.53*Math.cos(theta));
  camera.fov=tall?Math.max(46,45/aspect):Math.max(26,52/aspect);
  camera.lookAt(0,.84,0);
  camera.setViewOffset(aspect*1000,1000,tall?0:-aspect*169,tall?165:25,aspect*1000,1000);
  camera.updateProjectionMatrix();camera.updateMatrixWorld();display(scene,camera,1,null)
 }
}
