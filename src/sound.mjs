import {clamp} from './motion.mjs';
import recordings,{sampleRate} from './recordings.mjs';

const banks=['idle','low','pull','mid','race','high'];
const centers=banks.map(key=>recordings[key][0]);
const sat=x=>clamp(x,0,1);
const blend=x=>{x=sat(x);return x*x*(3-2*x)};
const set=(p,x,t,r=.025)=>p.setTargetAtTime(x,t,r);

// Equal-power blends between adjacent, crank-synchronous recordings.
export function engineGains(rpm){
 let hi=1;
 while(hi<centers.length-1&&rpm>centers[hi])hi++;
 const lo=hi-1;
 const a=sat((rpm-centers[lo])/(centers[hi]-centers[lo]))*Math.PI/2;
 return banks.map((_,i)=>i===lo?Math.cos(a):i===hi?Math.sin(a):0)
}
export function traction(v,wet,hand){
 const speed=Math.hypot(v.u,v.v);
 const slide=blend((v.slip-.051)/.103);
 const scrub=blend((Math.abs(v.ay)-(wet?4.7:6.8))/(wet?4.2:5.7));
 const release=blend((v.brake-.73)/.27)*blend((-v.ax-5.8)/6.7);
 const locked=hand?blend((speed-1.6)/9):0;
 return blend((speed-1.7)/6)*Math.max(locked,v.skid,slide*.82,scrub*.55,release*.42)
}

function unpack(ctx,data){
 const b=atob(data),n=b.length>>1;
 const buffer=ctx.createBuffer(1,n,sampleRate),samples=buffer.getChannelData(0);
 for(let i=0;i<n;i++)samples[i]=((b.charCodeAt(2*i+1)<<24>>16)|b.charCodeAt(2*i))/32768;
 return buffer
}
const gain=(c,value,to)=>{
 const g=c.createGain();g.gain.value=value;if(to)g.connect(to);return g
};
const eq=(c,type,hz,q,db=0)=>{
 const f=c.createBiquadFilter();f.type=type;f.frequency.value=hz;f.Q.value=q;f.gain.value=db;return f
};
function pan(c,amount,to){
 const p=c.createStereoPanner();p.pan.value=amount;p.connect(to);return p
}
function delay(c,time,level,to){
 const d=c.createDelay(.4);d.delayTime.value=time;
 const g=gain(c,level,to);d.connect(g);return {input:d,level:g.gain}
}

export class Sound{
 constructor(){this.on=true;this.active=false;this.reset()}
 reset(){
  this.gear=null;this.bump=0;this.lastGas=0;this.lift=0;this.blip=0;this.lastChange=-2;this.turn=0;
 }
 open(){
  if(!this.on)return;
  if(this.ctx){this.ctx.resume().catch(()=>{});return}
  const Engine=window.AudioContext||window.webkitAudioContext;if(!Engine)return;
  const c=this.ctx=new Engine({latencyHint:'interactive'});
  const out=this.out=gain(c,0);
  const comp=this.master=c.createDynamicsCompressor();
  comp.threshold.value=-12;comp.knee.value=9;comp.ratio.value=5;comp.attack.value=.003;comp.release.value=.14;
  const hp=eq(c,'highpass',34,.65);
  out.connect(hp);hp.connect(comp);comp.connect(c.destination);
  this.buffers=Object.fromEntries(Object.entries(recordings).map(([k,b])=>[k,unpack(c,b[1])]));
  // Engine, wheels, gearbox and airflow use separate acoustic paths.
  const motor=this.motor=gain(c,1);
  const breath=this.breath=eq(c,'lowpass',1150,.68);
  const presence=eq(c,'peaking',1650,.76,2.1);
  const body=this.body=eq(c,'peaking',158,.96,0);
  const glass=this.glass=eq(c,'lowpass',10800,.71);
  const close=this.close=gain(c,1,out);
  motor.connect(breath);breath.connect(presence);presence.connect(body);body.connect(glass);glass.connect(close);
  this.drive=gain(c,.72,out);
  this.road=eq(c,'lowpass',10000,.64);this.road.connect(out);
  const room=eq(c,'bandpass',820,.5);
  motor.connect(room);this.road.connect(room);
  this.reflections=[[-.79,.042],[.83,.071],[-.38,.118],[.32,.194]].map(([side,time])=>{
    const d=delay(c,time,0,pan(c,side,out));room.connect(d.input);return d.level
  });
  this.interior=[[-.55,.0071],[.57,.0134]].map(([side,time])=>{
    const d=delay(c,time,.01,pan(c,side,out));glass.connect(d.input);return d.level
  });
  const loop=(key,to,side=0,freq=0,type='lowpass',q=.72)=>{
   const source=c.createBufferSource(),g=gain(c,0),p=pan(c,side,to);
   const filter=freq?eq(c,type,freq,q):null;
   source.buffer=this.buffers[key];source.loop=true;
   if(filter){source.connect(filter);filter.connect(g)}else source.connect(g);
   g.connect(p);return {source,level:g.gain,rate:source.playbackRate,pan:p.pan,freq:filter?.frequency}
  };
  this.voices=banks.map(k=>loop(k,motor));
  this.grit=loop('exhaust',motor,-.18,5800);
  this.drag=loop('overrun',motor,.065,2450);
  this.squeal=loop('skate',this.road,.4,7500);
  this.scrub=loop('rub',this.road,-.4,3300);
  this.shell=loop('low',this.drive,.08,292,'lowpass');
  // Unequal noise buffers keep tyre hiss and wind stereo, including in headphones.
  const ambient=[];
  for(let i=0;i<2;i++){
   const key='air'+i,buf=c.createBuffer(1,c.sampleRate*3,c.sampleRate);
   let seed=127+i*31;
   const ch=buf.getChannelData(0);
   for(let j=0;j<ch.length;j++){seed=Math.imul(seed,1664525)+1013904223>>>0;ch[j]=seed/2147483648-1}
   this.buffers[key]=buf;
   const side=i?1:-1;
   ambient.push({wind:loop(key,this.road,side*.73,530,'lowpass'),
    roll:loop(key,this.road,side*.48,256,'bandpass',.8),
    spray:loop(key,this.road,side*.91,3650,'bandpass',.91)})
  }
  this.ambient=ambient;
  // Shared PCM, independent revs and stereo placement for each nearby rival.
  this.traffic=Array.from({length:2},()=>[
   loop('low',this.road,0,3200),loop('race',this.road,0,5700),loop('skate',this.road,0,4400)
  ]);
  const when=c.currentTime+.006;
  for(const a of [...this.voices,...this.traffic.flat(),this.grit,this.drag,this.squeal,this.scrub,this.shell,...ambient.flatMap(Object.values)])
   a.source.start(when);
 }
 volume(on,tail=0){
  this.active=on;
  if(!this.ctx)return;
  const t=this.ctx.currentTime;
  this.out.gain.cancelScheduledValues(t);
  set(this.out.gain,on&&this.on?.89:0,t+tail,.016);
  if(!on||!this.on){
   this.reset();
   for(const a of [...this.voices,...this.traffic.flat(),this.shell,this.drag,this.grit,this.squeal,this.scrub,...this.ambient.flatMap(Object.values)])set(a.level,0,t,.023)
  }
 }
 tone(hz,len=.11){
  const c=this.ctx;if(!c||!this.on||!this.active)return;
  const o=c.createOscillator(),g=gain(c,0,this.out),t=c.currentTime;
  o.frequency.value=hz;o.connect(g);
  g.gain.linearRampToValueAtTime(.154,t+.004);
  g.gain.exponentialRampToValueAtTime(.0001,t+len);o.start(t);o.stop(t+len)
 }
 // Impulses are scheduled by the audio clock, independent of render FPS.
 one(key,to,level,rate,wait=0,side=0){
  const c=this.ctx,s=c.createBufferSource(),g=gain(c,level,pan(c,side,to));
  s.buffer=this.buffers[key];s.playbackRate.value=rate;s.connect(g);s.start(c.currentTime+wait)
 }
 knock(freq,level,d=.23,wait=0){
  const c=this.ctx,s=c.createBufferSource(),f=eq(c,'lowpass',freq,.82),t=c.currentTime+wait,g=gain(c,0,this.out);
  s.buffer=this.buffers.air0;g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(level,t+.004);
  g.gain.exponentialRampToValueAtTime(.0001,t+d);s.connect(f);f.connect(g);s.start(t,.73);s.stop(t+d)
 }
 shift(from,to,inside,gas,speed){
  const up=to>from,reverse=from<0||to<0,t=this.ctx.currentTime;
  const force=reverse?.63:.6+.18*gas+.24*sat(speed/26);
  const rate=1.38+(to%3)*.035;
  this.one(up?'selector':'selectDown',this.drive,force*(inside?1.07:1.04),rate,.001,.21);
  this.one('dog',this.drive,force*(inside?.72:.69),up?1.24:1.04,.025,-.11);
  this.knock(173,force*1.63,.125,.076);
  if(!reverse){
   this.lastChange=t;
   if(!up)this.blip=t+.155;
   if(up&&gas>.3){
    // Combustion cough during interruption of torque.
    this.knock(440,inside?.41:.92,.122,.021)
   }
  }
 }
 update(v,raining,tunnel,hit,camera=0,hand=false,rivals){
  if(!this.on||!this.ctx||!this.active)return;
  const c=this.ctx,t=c.currentTime,speed=Math.hypot(v.u,v.v),gas=v.gas;
  const cabin=camera===3,nose=camera===1||camera===2;
  if(this.gear!==v.gear){
    if(this.gear!==null)this.shift(this.gear,v.gear,cabin,gas,speed);
    this.gear=v.gear
  }
  const life=t-this.lastChange;
  const cut=v.shift>0||life<.091;
  const blip=sat((this.blip-t)/.125);
  if(gas<.22&&this.lastGas>.64&&v.rpm>3810&&!cut&&t>this.lift+.42)this.lift=t+.22;
  this.lastGas=gas;
  const lift=sat((this.lift-t)/.22);
  const rpm=clamp(v.rpm+235*blip+Math.sin(22*t)*9+Math.sin(13.71*t)*6,870,8400);
  const rev=sat((rpm-900)/6810),load=clamp(gas+blip*.88,0,1);
  const growl=(.345+.26*rev+.493*load)*(cut?.146+.29*blip:1);
  const mix=engineGains(rpm);
  const drive=(a,level,rate,tau=.024)=>{
   set(a.level,level,t,tau);
   set(a.rate,clamp(rate,.125,7),t,cut?.009:.016)
  };
  for(let i=0;i<this.voices.length;i++)drive(this.voices[i],mix[i]*growl,rpm/centers[i],cut?.008:.015);
  drive(this.grit,(.032+.295*load+.22*lift)*(.15+.85*rev)*(cut?.17:1)*(cabin?.43:1),.59+.69*rev);
  drive(this.drag,(1-load)*(.11+.37*rev)+.15*lift,rpm/6180);
  drive(this.shell,(cabin?.5:.117)*(.25+.49*load+.2*rev)*(cut?.2:1),rpm/1905,.041);
  set(this.shell.freq,211+rev*183,t);
  set(this.breath.frequency,1150+load*3560+rev*3650+lift*1300,t);
  set(this.glass.frequency,cabin?1740+540*load:nose?7350:12100,t,.06);
  set(this.close.gain,cabin?.724:nose?.91:1.04,t,.055);
  set(this.body.gain,cabin?4.6:nose?1.25:.3,t,.062);
  set(this.drive.gain,cabin?.93:.77,t,.058);
  set(this.road.frequency,cabin?2720:9250,t,.068);
  for(let i=0;i<2;i++){
   const r=rivals?.[i],layers=this.traffic[i];
   const car=r?.v,dx=(car?.x??0)-v.x,dz=(car?.z??0)-v.z;
   const dist=Math.hypot(dx,dz);
   if(!r||r.hold||dist>82||r.finish&&car.d>v.d+65){
    for(const a of layers)set(a.level,0,t,.08);
    continue
   }
   const side=(dx*Math.cos(v.yaw)+dz*Math.sin(v.yaw));
   const bearing=clamp(side/Math.max(3,dist*.76),-.92,.92);
   for(const a of layers)set(a.pan,bearing,t,.06);
   const closing=(dx*(v.u*Math.sin(v.yaw)-car.u*Math.sin(car.yaw))+dz*(car.u*Math.cos(car.yaw)-v.u*Math.cos(v.yaw)))/Math.max(dist,1);
   const scaled=car.rpm*clamp(343/(343-closing),.83,1.22);
   const attenuation=(cabin?.27:.49)/(1+(dist/9)**1.55);
   const gain=attenuation*(car.shift>0?.15:.37+.54*car.gas);
   const power=blend((car.rpm-1950)/2700);
   drive(layers[0],gain*Math.sqrt(1-power),scaled/1905,.034);
   drive(layers[1],gain*Math.sqrt(power),scaled/5490,.034);
   drive(layers[2],attenuation*traction(car,raining,false)*.79,1.03+speed*.001,.044)
  }
  const slip=traction(v,raining,hand);
  const direction=clamp(v.ay*.054+v.v*.07,-.65,.65);
  this.turn+=(direction-this.turn)*.16;
  const pitch=.801+slip*.128+sat(speed/60)*.15+.019*Math.sin(t*23)+.011*Math.sin(t*37);
  const rubber=slip*(cabin?.85:1)*(raining?.74:1);
  drive(this.squeal,.94*rubber,pitch,slip>.28?.027:.081);
  drive(this.scrub,.465*rubber,.76*pitch+.016*Math.sin(t*31),.04);
  set(this.squeal.pan,.21-this.turn*.78,t,.069);set(this.scrub.pan,-.34-this.turn*.52,t,.069);
  set(this.squeal.freq,2680+slip*5400,t);
  const flow=sat(speed/56),ground=sat(speed/35);
  for(const {wind,roll,spray} of this.ambient){
   drive(wind,(cabin?.155:.39)*flow*flow,1,.115);
   set(wind.freq,350+speed*8,t,.12);
   drive(roll,ground*((cabin?.169:.228)+.043*Math.sin(v.travel*2.7)+(v.curb?.58:0)),1,.044);
   set(roll.freq,v.curb?134:168+speed*5.7,t,.028);
   const rain=raining&&!tunnel?(cabin?.009:.016)+ground*(cabin?.038:.055):0;
   drive(spray,rain+.012*flow,1,.096)
  }
  for(let i=0;i<4;i++)set(this.reflections[i],(tunnel?.69:.092)*(cabin?.31:1)*(.78-i*.158),t,.084);
  for(let p of this.interior)set(p,cabin?.212:.009,t,.057);
  if(hit>1&&t>this.bump){
   this.bump=t+.18;
   this.knock(478,clamp(hit*.26,.34,2.85));this.knock(2470,clamp(hit*.036,.07,.63),.116);
   this.one('dog',this.drive,.44,.69,.048)
  }
 }
}
