import * as T from '../vendor/three.module.js';
export const clamp=(v,l,h)=>Math.max(l,Math.min(h,v)),mix=(a,b,t)=>a+(b-a)*t;
export const mod=(a,b)=>((a%b)+b)%b;
export const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
export const HALF=8.5, dt=1/120;
export const anchors=[
 [0,0],[0,-174],[0,-339],[-24,-432],[-110,-498],[-191,-545],[-225,-612],
 [-199,-680],[-106,-718],[98,-720],[283,-720],[418,-692],[483,-622],
 [486,-545],[440,-451],[441,-389],[504,-325],[591,-291],[669,-211],
 [685,-88],[655,3],[568,62],[455,88],[387,144],[302,169],[214,146],
 [145,157],[100,224],[96,317],[82,351],[48,365],[14,351],[0,317],[0,202]
];
const path=new T.CatmullRomCurve3(anchors.map(([x,z])=>new T.Vector3(x,0,z)),true,'centripetal');
path.arcLengthDivisions=8000;
export const L=path.getLength(), N=Math.ceil(L/2), step=L/N;
export const samples=Array.from({length:N},(_,i)=>{
 const s=i/N,p=path.getPointAt(s),t=path.getTangentAt(s);
 return {x:p.x,z:p.z,yaw:Math.atan2(t.x,-t.z),c:-t.z,s:t.x,d:s*L}
});
// Smooth approach, crest and descent. Grade and vertical acceleration affect all cars.
function rise(s,start,length,high){
 const u=(s-start)/length;
 return u>0&&u<1?high*Math.sin(Math.PI*u)**2:0
}
export function elevation(d) {
 const s=mod(d,L);
 return rise(s,774,700,14.2)+rise(s,2300,432,6.7)
}
// A stationary shower. Sensors, tyres and surface share the same 140 metre transition.
export const front=L*.5;
export function wetAt(d){
 const x=clamp((d-front)/140,0,1);
 return x*x*(3-2*x)
}
export const friction=wet=>mix(1.32,.94,Number(wet));
export function slope(d){return (elevation(d+1)-elevation(d-1))*.5}
export function road(d,off=0){
 const f=mod(d,L)/step,i=Math.floor(f),p=samples[i%N],q=samples[(i+1)%N],a=f-i;
 const yaw=p.yaw+angle(q.yaw-p.yaw)*a,c=Math.cos(yaw),s=Math.sin(yaw);
 return {x:mix(p.x,q.x,a)+off*c,z:mix(p.z,q.z,a)+off*s,c,s,yaw,d,y:elevation(d)};
}
export function local(p,x,y,z){return new T.Vector3(p.x+p.c*x-p.s*z,y+(p.y||0),p.z+p.s*x+p.c*z)}
export function closest(x,z,d,full=false){
 let best=Infinity,idx=0,t=0;
 const j= Math.floor(d/step);
 for(let i=full?0:j-5,stop=full?N:j+6;i<stop;i++){
  const p=samples[mod(i,N)],q=samples[mod(i+1,N)],vx=q.x-p.x,vz=q.z-p.z;
  const u=clamp(((x-p.x)*vx+(z-p.z)*vz)/(vx*vx+vz*vz),0,1);
  const a=x-p.x-u*vx,b=z-p.z-u*vz;
  if(a*a+b*b<best){best=a*a+b*b;idx=i;t=u}
 }
 const at=(idx+t)*step,p=road(at);
 p.off=(x-p.x)*p.c+(z-p.z)*p.s;
 p.dist=Math.sqrt(best);return p
}
// Turn-in, end of guidance, direction, dry recommended speed, number of 50 m boards.
export const bends=[
 [385,490,-1,118,3],[610,831,1,100,3],
 [1385,1620,1,114,3],[1678,1810,-1,93,1],
 [1922,2115,1,126,2],[2230,2395,1,121,2],
 [2478,2545,-1,113,2],[2575,2710,1,112,1],
 [2760,2940,-1,90,1],[3015,3180,1,73,3]
];
export const startClearance=bends[0][0];
export const sectors=[0,1163,2326,L];
export const tunnel=[1930,2224];
export const zone=d=>{d=mod(d,L);return d<458?'Марина-Бэй':d<838?'Ночные сады':d<1430?'Мост Аврора':d<tunnel[0]?'Набережная':d<tunnel[1]?'Тоннель':d<2732?'Скайлайн':d<3000?'Порт':d<3190?'Шпилька':'Финишная прямая'};
export const ratios=[0,3.35,2.24,1.66,1.31,1.07,.89];
export class Vehicle{
 constructor(){this.reset()}
 reset(d=0){
  const p=road(d);
  Object.assign(this,{x:p.x,z:p.z,yaw:p.yaw,d,off:0,u:0,v:0,w:0,steer:0,rpm:950,gear:1,shift:0,reverse:0,gas:0,brake:0,skid:0,ax:0,ay:0,impact:0,hit:0,curb:false,slip:0,travel:0,spin:0,time:0,wrong:false});
 }
 update(input,wet){
  const h=dt;
  let {u,v,w}=this, speed=Math.abs(u),dir=u<0?-1:1;
  let brake=clamp(input.brake,0,1),gas=clamp(input.gas,0,1);
  const hand=input.hand;
  this.reverse=(brake>.4&&speed<.6&&!gas&&!hand)?this.reverse+h:0;
  if(this.reverse>.36)this.gear=-1;
  if(this.gear<0&&gas&&u>-.5){this.gear=1;this.reverse=0}
  if(this.gear<0)[brake,gas]=[gas,brake];
  this.gas=gas;this.brake=brake;
  const a=1.21,b=1.49,base=a+b,mass=1410,inertia=2270,radius=.337,final=3.64;
  let rpm=speed/radius*final*(ratios[this.gear]||3.2)*9.5493;
  this.shift=Math.max(0,this.shift-h);
  if(this.gear>0&&!this.shift){
    if(rpm>7740&&this.gear<6){this.gear++;this.shift=.115}
    else if(rpm<3650&&this.gear>1){this.gear--;this.shift=.105}
  }
  this.rpm=mix(this.rpm,clamp(Math.max(rpm,950+gas*1750),900,8160),.12);
  // Steering rack with speed-sensitive lock and a finite steering rate.
  const lock=clamp(Math.atan(33/(speed*speed+56))+.049,.055,.53);
  let desired=clamp(input.steer,-1,1)*lock;
  this.steer+=clamp((desired-this.steer)*(input.steer?7.4:10)*h,-1.62*h,1.62*h);
  let delta=this.steer;
  const edge=Math.abs(this.off);
  this.curb=edge>HALF-1.6;
  const mu=friction(wet)*(this.curb?.80:1);
  const grade=slope(this.d),heading=this.yaw-road(this.d).yaw;
  const vertical=.5*(slope(this.d+1)-slope(this.d-1))*u*u;
  const down=.93*speed*speed+mass*vertical;
  const transfer=clamp(mass*.48*this.ax/base,-2850,2600);
  const front=mass*9.81*b/base-transfer+.43*down, rear=mass*9.81*a/base+transfer+.57*down;
  const torque=clamp(414+101*Math.sin((this.rpm-2450)*.00057),300,515);
  const power=gas*torque*(ratios[this.gear]||3.2)*final*.91/radius*(this.shift?.1:1)*(this.rpm>=8060?0:1);
  const thrust=this.gear<0?(speed<12?-power*.48:0):power;
  const maxB=brake*mass*14.8;
  const fb=front*mu, rb=rear*mu;
  // ABS, limited-slip AWD, friction ellipse and reduced rear grip on handbrake.
  const Xf=clamp(thrust*.31-dir*maxB*.615,-fb*.94,fb*.94);
  const Xr=clamp(thrust*.69-dir*(maxB*.385+(hand?rb*.96:0)),-rb*.94,rb*.94);
  const af=delta*dir-Math.atan2(v+a*w,Math.max(speed,2.7));
  const ar=-Math.atan2(v-b*w,Math.max(speed,2.7));
  const FyF=Math.sqrt(Math.max(0,fb*fb-Xf*Xf))*Math.tanh(10.5*af);
  const FyR=Math.sqrt(Math.max(0,rb*rb-Xr*Xr))*Math.tanh(12.1*ar)*(hand?.5:1);
  const FX=Xf*Math.cos(delta)-FyF*Math.sin(delta);
  const FY=FyF*Math.cos(delta)+Xf*Math.sin(delta);
  const drag=.448*u*speed+Math.tanh(u*1.6)*(181+(!gas?mass*.67:0)+(this.curb?1800:0));
  let ax=(FX+Xr-drag)/mass-9.81*grade*Math.cos(heading),ay=(FY+FyR)/mass+9.81*grade*Math.sin(heading);
  let yawAcc=(a*FY-b*FyR)/inertia;
  // Blend to the kinematic bicycle at walking pace to avoid a slip singularity at rest.
  const dyn=clamp((speed-2.6)/4,0,1), kYaw=u*Math.tan(delta)/base;
  w=mix(kYaw,w+yawAcc*h,dyn);
  v=mix(b*kYaw,v+(ay-w*u)*h,dyn);
  if(!hand&&speed>5){
    const limit=1.2*mu*9.81/speed;
    w+=clamp(clamp(w,-limit,limit)-w,-.032,.032);
    v*=1-h*Math.min(3,Math.max(0,Math.abs(v)-2.5)*.8)
  }
  const prevU=u;u=clamp(u+(ax+w*v)*h,-13,82);
  if((prevU*u<=0||Math.abs(u)<.026)&&(brake>.02||hand||gas<.02))u=0;
  this.yaw=angle(this.yaw+w*h);
  const c=Math.cos(this.yaw),s=Math.sin(this.yaw);
  this.x+=h*(s*u+c*v);this.z+=h*(-c*u+s*v);
  const p=closest(this.x,this.z,this.d);
  const err=angle(this.yaw-p.yaw), sn=Math.sin(err),cs=Math.cos(err);
  const half=.98*Math.abs(cs)+2.18*Math.abs(sn), limit=HALF+.20-half;
  this.hit=Math.max(0,this.hit-2.25*h); this.impact=0;
  if(Math.abs(p.off)>limit){
    const sign=Math.sign(p.off),depth=sign*(Math.abs(p.off)-limit);
    this.x-=depth*p.c;this.z-=depth*p.s;
    const vn=(u*sn+v*cs)*sign;
    if(vn>0){
      const impulse=vn*1.16*sign;
      u-=impulse*sn;v-=impulse*cs;
      u*=1-Math.min(.4,.018*vn+h*.82);
      w*=.55;
      if(vn>1.3){this.impact=vn;this.hit=clamp(vn/9,.1,1)}
    }
    u*=Math.exp(-1.04*h);
    // Glancing collisions remove tangential speed. Steering is up to the driver.
    if(vn>2)w-=sign*clamp(vn*.045,0,.88)*Math.sign(cs)
  }
  this.time+=h;this.travel+=u*h;this.spin+=u*h/radius;
  this.ax=mix(this.ax,ax,.085);this.ay=mix(this.ay,ay,.085);
  this.slip=Math.max(Math.abs(af),Math.abs(ar));this.skid=clamp((this.slip-.095)*4,0,1)*dyn;
  this.d=p.d;this.off=clamp(p.off,-limit,limit);this.u=u;this.v=v;this.w=w;
  this.wrong=cs*Math.sign(u)<-.28&&speed>2;
 }
}

export class Timer{
 constructor(best=null){this.best=best;this.reset()}
 reset(){this.lap=1;this.current=0;this.next=1;this.times=[];this.penalty=0;this.last=null;this.lastGate=0;this.newRecord=false}
 advance(prev,d,cb){
  this.current+=dt;
  const target=(this.lap-1)*L+sectors[this.next];
  if(prev<target&&d>=target){
    const rest=(d-target)/(d-prev)*dt;
    const time=this.current-rest+this.penalty;
    this.times.push(time);this.lastGate=target;
    if(this.next===3){
     this.last={time,splits:this.times.slice(),penalty:this.penalty};
     this.newRecord=!this.best||time<this.best.time;
     cb(3,time,this.best?.time);
     if(this.newRecord)this.best=this.last;
     this.current=rest;this.times=[];this.next=1;this.lap++;this.penalty=0;
    }else{
     cb(this.next,time,this.best?.splits[this.next-1]);this.next++;
    }
  }
 }
}
