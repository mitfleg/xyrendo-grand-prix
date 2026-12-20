import {startClearance,wetAt,Vehicle,Timer,dt,L,N,step,HALF,road,closest,angle,mod,clamp} from './motion.mjs';

import {control,newDriver} from './field.mjs';

export const styles=[
 {name:'Ты',plate:'XYRENDO',ink:'#ffdb44',paint:[.99,.31,.004]},
 {name:'Codex',plate:'CODEX',ink:'#ff616f',paint:[.98,.012,.055]},
 {name:'Gemini',plate:'GEMINI',ink:'#55dcff',paint:[.004,.43,.98]}
];
function steerTo(v,offset){
 const u=Math.max(0,v.u);
 const look=6.7+u*.265;
 const p=road(v.d+look,offset);
 const dx=p.x-v.x,dz=p.z-v.z;
 const heading=angle(Math.atan2(dx,-dz)-v.yaw);
 const lock=clamp(Math.atan(33/(u*u+56))+.049,.055,.53);
 const curve=2*Math.sin(heading)/Math.max(4,Math.hypot(dx,dz));
 const rack=Math.atan(2.7*curve)+.0027*u*u*curve-.028*v.w+.012*v.v;
 return clamp(rack/lock,-1,1)
}
const parked={gas:0,brake:0,hand:true,steer:0};
function place(v,d,off){
 v.reset(d);
 const p=road(d,off);
 v.x=p.x;v.z=p.z;v.off=off;
}
function align(v){
 const p=closest(v.x,v.z,v.d),a=angle(v.yaw-p.yaw);
 const w=HALF+.20-.98*Math.abs(Math.cos(a))-2.18*Math.abs(Math.sin(a));
 v.off=clamp(p.off,-w,w);v.d=p.d;
 v.x+=(v.off-p.off)*p.c;v.z+=(v.off-p.off)*p.s
}
function box(v){
 const s=Math.sin(v.yaw),c=Math.cos(v.yaw);
 return {s,c,vx:s*v.u+c*v.v,vz:-c*v.u+s*v.v}
}
function radius(b,x,z){return Math.abs(b.s*x-b.c*z)*2.29+Math.abs(b.c*x+b.s*z)*1.01}
function impulse(v,b,x,z,p,torque){
 v.u=clamp(v.u+p*(x*b.s-z*b.c),-13,82);
 v.v+=p*(x*b.c+z*b.s);
 v.w=clamp(v.w+torque,-2.4,2.4);
 const force=Math.abs(p);
 if(force>.58){v.impact=Math.max(v.impact,force);v.hit=Math.max(v.hit,clamp(force/10,.08,1))}
}
// Four separating axes for two oriented car bodies. Equal masses, low restitution.
export function contact(a,b){
 const dx=b.x-a.x,dz=b.z-a.z;
 if(dx*dx+dz*dz>26)return 0;
 const A=box(a),B=box(b);
 let depth=Infinity,nx=0,nz=0;
 for(const [x,z] of [[A.c,A.s],[A.s,-A.c],[B.c,B.s],[B.s,-B.c]]){
  const dist=dx*x+dz*z;
  const overlap=radius(A,x,z)+radius(B,x,z)-Math.abs(dist);
  if(overlap<=0)return 0;
  if(overlap<depth){depth=overlap;nx=dist<0?-x:x;nz=dist<0?-z:z}
 }
 const dep=(depth+.002)*.5;
 a.x-=nx*dep;a.z-=nz*dep;b.x+=nx*dep;b.z+=nz*dep;
 align(a);align(b);
 const closing=(A.vx-B.vx)*nx+(A.vz-B.vz)*nz;
 if(closing<=0)return 0;
 const arm=clamp((dx*nz-dz*nx)*.5,-1.2,1.2);
 const j=closing*1.13/(2+arm*arm*2*1410/2270);
 const yaw=clamp(-arm*j*1410/2270,-.85,.85);
 impulse(a,A,nx,nz,-j,yaw);impulse(b,B,nx,nz,j,yaw);
 return closing
}

export class Race{
 constructor(player,timer,wet,seed){
  this.wet=wet;this.time=0;this.tick=0;
  const slots=[[-1,0,1],[-1,1,0],[0,-1,1],[0,1,-1],[1,-1,0],[1,0,-1]][mod(seed,6)];
  this.entries=slots.map((slot,id)=>{
    const v=id?new Vehicle():player,clock=id?new Timer():timer;
    clock.reset();place(v,0,slot*3.55);
    return {id,v,clock,slot,line:v.off,pilot:id?newDriver(id):null,lastInput:null,finish:0,hold:0,recoveries:0,
     contacts:0,quiet:0,stuck:0,doneAt:null}
  });
  this.me=this.entries[0];this.rivals=this.entries.slice(1);
 }
 order(){
  return [...this.entries].sort((a,b)=>(a.finish||Infinity)-(b.finish||Infinity)||b.v.d-a.v.d||a.id-b.id)
 }
 recover(r=this.me){
  if(r.finish||r.hold>0)return false;
  const d=Math.max(r.clock.lastGate,Math.min(r.v.d-2,L-.05));
  let off=0,space=-1;
  for(const x of [0,-3.6,3.6,-5.5,5.5]){
   const gap=Math.min(...this.entries.filter(o=>o!==r&&!o.finish).map(o=>Math.hypot((o.v.d-d)*.16,o.v.off-x)));
   if(gap>space){space=gap;off=x}
  }
  place(r.v,d,off);
  r.line=off;r.lastInput=null;r.hold=3;r.stuck=0;r.recoveries++;
  return true
 }
 step(input,onGate=()=>{}){
  const pack=this.entries;
  const commands=[input,...this.rivals.map(r=>r.finish||r.hold>0?parked:control(r,this))];
  const before=pack.map(r=>r.v.d);
  for(const r of pack){
   if(r.finish){
    // Leave the line under power so a close finisher never vanishes in front of the player.
    if(this.time-r.doneAt<4)r.v.update({gas:.28,brake:0,hand:false,steer:steerTo(r.v,r.line)},this.wet?wetAt(r.v.d):0);
    continue
   }
   r.command=commands[r.id];
   if(r.hold>0){
    r.command=parked;
    r.hold=Math.max(0,r.hold-dt);
    if(r.hold<1e-8){
     const blocked=pack.some(o=>o!==r&&!o.finish&&!o.hold&&Math.abs(o.v.d-r.v.d)<5.2&&Math.abs(o.v.off-r.v.off)<2.6);
     r.hold=blocked?dt:0
    }
    continue
   }
   r.v.update(commands[r.id],this.wet?wetAt(r.v.d):0)
  }
  for(let i=0;i<pack.length;i++)for(let j=i+1;j<pack.length;j++){
    const a=pack[i],b=pack[j];
    if(a.finish||b.finish||a.hold||b.hold||Math.min(a.v.d,b.v.d)<startClearance)continue;
    // Resolve geometric ties by the grid lane, independent of the model name.
    if((a.slot<b.slot?contact(a.v,b.v):contact(b.v,a.v))>1.3){
     for(const r of [a,b]){if(this.time>=r.quiet)r.contacts++;r.quiet=this.time+.45}
    }
  }
  this.time=++this.tick*dt;
  for(const r of pack){
   if(r.finish)continue;
   r.clock.advance(before[r.id],r.v.d,(s,t)=>{
    if(s===3){r.finish=t;r.doneAt=this.time}
    if(r===this.me)onGate(s,t)
   });
   if(!r.id||r.hold||r.finish)continue;
   r.stuck=r.v.u<2||r.v.wrong||Math.abs(r.v.off)>7.1?r.stuck+dt:0;
   if(r.stuck>2.65)this.recover(r)
  }
  return this.me.v.impact
 }
}
