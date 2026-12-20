import {L,dt,angle,clamp} from './motion.mjs';

export const track='xyr-gp-3490-final-v1', hz=Math.round(1/dt);
const fields='x z yaw d off u v w steer rpm gear shift gas brake ax ay time travel spin slip skid hit impact curb hold penalty resets contacts throttle pedal rack hand'.split(' ');
const W=fields.length, chunk=2048, limit=hz*900;
const D=fields.indexOf('d'),resets=fields.indexOf('resets');
const discrete=new Set(['gear','curb','resets','contacts','hand','penalty','impact']);
const fixed=fields.map(k=>discrete.has(k));
const neutral={gas:0,brake:0,steer:0,hand:false};
export function standings(tape){
 return tape.entries.map((e,i)=>({i,time:e.finish})).filter(e=>e.time>0).sort((a,b)=>a.time-b.time)
}
export class Recorder{
 constructor(player,timer,wet,race=null){
  this.race=race;
  this.pilots=race?race.entries:[{v:player,clock:timer,slot:0}];
  this.lap=timer.lap;this.offset=(timer.lap-1)*L;this.start=timer.current;
  this.wet=wet;this.at=Date.now();this.frames=0;this.pages=[];
  this.id=this.at.toString(36)+'-'+Math.random().toString(36).slice(2,9);
  this.write(neutral)
 }
 write(input){
  if(this.frames>=limit){this.full=true;return}
  const n=this.pilots.length;
  if(this.frames%chunk===0)this.pages.push(new Float32Array(chunk*W*n));
  const data=this.pages.at(-1);
  let j=(this.frames++%chunk)*W*n;
  for(const p of this.pilots){
   const v=p.v,cmd=p.command||input;
   data[j++]=v.x;data[j++]=v.z;data[j++]=v.yaw;data[j++]=v.d-this.offset;data[j++]=v.off;
   data[j++]=v.u;data[j++]=v.v;data[j++]=v.w;data[j++]=v.steer;data[j++]=v.rpm;data[j++]=v.gear;
   data[j++]=v.shift;data[j++]=v.gas;data[j++]=v.brake;data[j++]=v.ax;data[j++]=v.ay;
   data[j++]=v.time;data[j++]=v.travel;data[j++]=v.spin;data[j++]=v.slip;data[j++]=v.skid;
   data[j++]=v.hit;data[j++]=v.impact;data[j++]=+v.curb;data[j++]=p.hold||0;
   const penalty=this.race?0:p.clock.lap===this.lap?p.clock.penalty:p.clock.last.penalty;
   data[j++]=penalty;data[j++]=p.recoveries||penalty/3;data[j++]=p.contacts||0;
   data[j++]=cmd.gas;data[j++]=cmd.brake;data[j++]=cmd.steer;data[j++]=+cmd.hand
  }
 }
 snapshot(){
  const data=new Float32Array(this.frames*W*this.pilots.length);
  let pos=0;
  for(const part of this.pages){
   const size=Math.min(part.length,data.length-pos);data.set(part.subarray(0,size),pos);pos+=size
  }
  const entries=this.pilots.map(p=>{
   const lap=p.clock.lap>this.lap&&!this.full?p.clock.last:null;
   return {finish:lap?.time||0,splits:[...(lap?.splits||p.clock.times)],slot:p.slot,
    contacts:p.contacts||0,resets:p.recoveries||((lap?.penalty??p.clock.penalty)/3)}
  });
  return {version:1,track,at:this.at,id:this.id,lap:this.lap,wet:this.wet,start:this.start,
    frames:this.frames,duration:(this.frames-1)*dt+this.start,entries,data}
 }
}

// Interpolate in world space, including across the ±π seam, but never through a recovery.
export function sample(tape,id,time){
 const n=tape.entries.length,a=tape.data,tick=clamp((time-tape.start)*hz,0,tape.frames-1);
 const first=Math.floor(tick),p=(first*n+id)*W,q=(Math.min(first+1,tape.frames-1)*n+id)*W;
 const f=a[p+resets]===a[q+resets]?tick-first:0;
 const v={};
 for(let i=0;i<W;i++){
  const diff=a[q+i]-a[p+i];
  v[fields[i]]=a[p+i]+(fixed[i]?0:f*(i===2?angle(diff):diff))
 }
 return v
}

// Keep the first crossing of each distance, so reversing or resetting cannot
// send the comparison cursor back to a later passage at the same marker.
export class Trace{
 constructor(tape,id=0){
  this.tape=tape;this.id=id;this.entry=tape.entries[id];
  const idx=this.index=[],a=tape.data,n=tape.entries.length;
  let max=-Infinity,last=0;
  this.contacts=[];
  for(let i=0;i<tape.frames;i++){
   const k=(i*n+id)*W,d=a[k+D],c=a[k+resets+1];
   if(c>last)this.contacts.push(tape.start+i*dt);
   last=c;
   if(d>max){max=d;idx.push(i)}
   if(this.entry.finish&&d>=L-.0005)break
  }
  this.max=Math.min(L,max);
 }
 distance(i){return this.tape.data[(i*this.tape.entries.length+this.id)*W+D]}
 timeAt(d){
  if(d<=0)return 0;
  if(d>=L-.001&&this.entry.finish)return this.entry.finish-(this.tape.entries.length===1?this.entry.resets*3:0);
  if(d>this.max)return null;
  let a=0,b=this.index.length-1;
  while(a<b){
   const m=(a+b)>>1;
   if(this.distance(this.index[m])<d)a=m+1;else b=m
  }
  const k=this.index[a],prev=Math.max(0,k-1),lo=this.distance(prev),hi=this.distance(k);
  return this.tape.start+dt*(prev+(k===prev?0:clamp((d-lo)/(hi-lo),0,1)))
 }
 at(d){
  const t=this.timeAt(d);
  return t===null?null:sample(this.tape,this.id,t)
 }
 clockAt(d){
  const t=this.timeAt(d);
  return t===null?null:t+sample(this.tape,this.id,t).penalty
 }
}
export function csv(tape){
 const rows=['track,wet,tick,elapsed_s,driver,'+fields.join(',')],n=tape.entries.length;
 for(let tick=0;tick<tape.frames;tick+=4){
  for(let i=0;i<n;i++){
   const k=(tick*n+i)*W;
   rows.push([track,Number(tape.wet),tick,(tape.start+dt*tick).toFixed(5),i,...Array.from(tape.data.subarray(k,k+W),x=>+x.toFixed(5))].join(','))
  }
 }
 return rows.join('\n')
}
export function pack(tape){
 const {data,...header}=tape;
 return new Blob([JSON.stringify(header)+'\n',data],{type:'application/octet-stream'})
}
export async function unpack(file){
 const bad=()=>{throw Error('Файл повтора повреждён или от другой трассы')};
 if(file.size>48000000)bad();
 const bytes=new Uint8Array(await file.arrayBuffer()),nl=bytes.indexOf(10);
 if(nl<0||nl>4096)bad();
 let h;
 try{h=JSON.parse(new TextDecoder().decode(bytes.subarray(0,nl)))}catch{bad()}
 const num=x=>Number.isFinite(x)&&x>=0&&x<=10000;
 if(h?.version!==1||h.track!==track||!Number.isInteger(h.frames)||h.frames<1||h.frames>limit||
  !Array.isArray(h.entries)||![1,2,3].includes(h.entries.length)||typeof h.wet!=='boolean'||
  !num(h.lap)||!num(h.start)||h.start>dt+.0001||!num(h.duration)||Math.abs(h.duration-h.start-(h.frames-1)*dt)>.001||
  bytes.length-nl-1!==4*W*h.frames*h.entries.length)bad();
 for(const e of h.entries){
  if(!e||!num(e.finish)||!num(e.contacts)||!num(e.resets)||!Array.isArray(e.splits)||
     e.splits.length>3||!e.splits.every(num)||e.finish&&e.splits.length!==3)bad()
 }
 const data=new Float32Array(bytes.slice(nl+1).buffer);
 if(!data.every(x=>Number.isFinite(x)&&Math.abs(x)<1e7))bad();
 return {...h,id:'file',data}
}
