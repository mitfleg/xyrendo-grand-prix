import {road,dt,angle,HALF,friction,wetAt} from './motion.mjs';
import {codexPilot,geminiPilot} from './submissions.mjs';

export const newDriver=id=>(id===1?codexPilot:geminiPilot)();

// Same local sensors as the standalone track, with the other live cars as traffic.
export function readField(r,race){
 const v=r.v,c=Math.cos(v.yaw),s=Math.sin(v.yaw),samples=[],nearby=[];
 const project=p=>({x:(p.x-v.x)*c+(p.z-v.z)*s,z:(p.x-v.x)*s-(p.z-v.z)*c});
 const gripAt=d=>race.wet?friction(wetAt(d))/1.32:1,grip=gripAt(v.d);
 for(let ahead=0;ahead<=120;ahead+=5){
  const pos=road(v.d+ahead);
  samples.push({ahead,...project(pos),halfWidth:HALF,grip:gripAt(v.d+ahead)})
 }
 for(const other of race.entries){
  const o=other.v;
  if(other===r||other.finish||other.hold>0||o.d-v.d< -15||o.d-v.d>100)continue;
  const a=o.yaw-v.yaw,cs=Math.cos(a),sn=Math.sin(a);
  nearby.push({kind:'car',...project(o),vx:o.u*sn+o.v*cs-v.v,vz:o.u*cs-o.v*sn-v.u,
   halfWidth:1.04*Math.abs(cs)+2.31*Math.abs(sn),halfLength:2.31*Math.abs(cs)+1.04*Math.abs(sn)})
 }
 return {dt:4*dt,speed:v.u,lateralSpeed:v.v,yawRate:v.w,offset:v.off,headingError:angle(v.yaw-road(v.d).yaw),
  grip,grounded:true,road:samples,nearby}
}

export function control(r,race){
 if(!r.lastInput||race.tick%4===0){
  const {steer,throttle,brake}=r.pilot.drive(readField(r,race));
  if(![steer,throttle,brake].every(Number.isFinite)||Math.abs(steer)>1||throttle<0||throttle>1||brake<0||brake>1)
   throw Error('Некорректная команда машины '+r.id);
  r.lastInput={steer,gas:throttle,brake,hand:false}
 }
 return r.lastInput
}
