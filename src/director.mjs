import {L,startClearance,clamp,road,elevation,tunnel} from './motion.mjs';
import {sample,standings} from './tape.mjs';
export const names=['Xyrendo','Codex','Gemini'];
export const angles=['Погоня','Салон','У трассы','Дрон','Встречная','Капот','Бампер'];
export const framesAt=(tape,t)=>tape.entries.map((_,i)=>sample(tape,i,t));
export function places(tape,all,t){
 return tape.entries.map(({finish},id)=>({id,finish:finish&&finish<=t?finish:0,d:all[id].d}))
  .sort((a,b)=>(a.finish||Infinity)-(b.finish||Infinity)||b.d-a.d||a.id-b.id)
}
function pairs(all,entries,t){
 const list=[];
 for(let a=0;a<3;a++)for(let b=0;b<a;b++){
  if([a,b].some(i=>all[i].hold>0||entries[i].finish&&entries[i].finish<=t))continue;
  const delta=all[a].d-all[b].d;
  list.push({a,b,gap:Math.abs(delta),behind:delta>0?b:a})
 }
 return list.sort((a,b)=>a.gap-b.gap)
}
// Require a stable change of order. Teleports, momentary overlaps and the grid do not count.
export function moments(tape){
 const marks=[],{entries,duration}=tape;
 let prev=framesAt(tape,0),lastFight=-10;
 for(let tick=1;tick<duration*20;tick++){
  const t=tick/20,all=framesAt(tape,t);
  for(const [id,v] of all.entries()){
   if(entries[id].finish&&entries[id].finish<=t)continue;
   if(v.contacts>prev[id].contacts&&!marks.some(m=>m.kind==='Контакт'&&t-m.t<1))
    marks.push({t,id,kind:'Контакт',weight:3,cam:3});
   else if(v.hit>.64&&prev[id].hit<.45&&!marks.some(m=>m.kind==='Удар'&&t-m.t<2))
    marks.push({t,id,kind:'Удар',weight:2,cam:4})
  }
  for(const {a,b,gap,behind} of pairs(all,entries,t)){
   if(Math.min(all[a].d,all[b].d)<startClearance)continue;
   if(gap>0&&(all[a].d-all[b].d)*(prev[a].d-prev[b].d)<=0&&gap<2&&t+1<duration){
    const id=behind===a?b:a,other=behind;
    const before=[id,other].map(i=>sample(tape,i,t-.85));
    const after=[id,other].map(i=>sample(tape,i,t+.95));
    if(before[1].d-before[0].d>1.3&&after[0].d-after[1].d>1.3&&
     [id,other].every((i,j)=>before[j].resets===after[j].resets&&!before[j].hold&&!after[j].hold&&(!entries[i].finish||entries[i].finish>t+.95))){
     marks.push({t,id,other,kind:'Обгон',weight:id===0||other===0?8:7,cam:3})
    }
   }else if(gap<5&&t-lastFight>13&&Math.abs(all[a].off-all[b].off)>1.9){
    lastFight=t;
    marks.push({t,id:behind,kind:'Борьба',weight:1,cam:3})
   }
  }
  prev=all
 }
 return marks
}
export function programme(tape){
 const {duration}=tape,finishers=standings(tape);
 const win=finishers[0],last=finishers.at(-1),marks=moments(tape);
 const selected=[];
 for(const m of [...marks].sort((a,b)=>b.weight-a.weight||a.t-b.t)){
  if(m.t<6||m.t+6>=(win?.time??duration)||selected.some(n=>Math.abs(n.t-m.t)<12))continue;
  if((m.weight>1&&selected.length<3)||!selected.length)selected.push(m)
 }
 if(win)selected.push({t:win.time,id:win.i,kind:'Финиш',cam:2,finish:true});
 else if(duration>3)selected.push({t:2,id:0,kind:'Старт',cam:4});
 selected.sort((a,b)=>a.t-b.t);
 // Vocabulary of wide, trackside, reverse and onboard views, with cuts on real action.
 const cuts=[{t:0,id:0,cam:4},{t:2.65,id:0,cam:3}];
 const cameras=[0,2,1,3,4,0,3,2,5];
 for(let t=6,j=0;t<duration;t+= [4.1,3.55,4.7,3.8,4.45][j++%5]){
  const all=framesAt(tape,t),order=places(tape,all,t).filter(r=>!r.finish);
  if(!order.length)break;
  const pair=pairs(all,tape.entries,t)[0],car=order.find(r=>r.id===0);
  const target=j%3===0&&car?car.id:pair&&pair.gap<21?pair.behind:order[j%2?0:order.length-1].id;
  cuts.push({t,id:target,cam:cameras[j%cameras.length]})
 }
 const priority=[];
 for(const m of selected.filter(m=>!m.finish)){
  priority.push({t:m.t-1.85,id:m.id,cam:0,end:m.t+1.6})
 }
 for(const f of finishers){
  const start=Math.max(0,f.time-2.6,priority.at(-1)?.end||0);
  if(start>=f.time-.2)continue;
  priority.push({t:start,id:f.i,cam:f===win?4:3,end:f.time+.55})
 }
 for(const c of priority){
  for(let i=cuts.length-1;i>=1;i--)if(cuts[i].t>c.t-1.05&&cuts[i].t<c.end+.6)cuts.splice(i,1);
  cuts.push(c)
 }
 cuts.sort((a,b)=>a.t-b.t);
 const segments=[];let cursor=0,clock=0;
 function add(from,to,pace,mark=null,board=false){
  if(to<=from)return;
  const length=(to-from)/pace;
  segments.push({from,to,pace,mark,board,start:clock,end:clock+length});clock+=length
 }
 for(const m of selected){
  const end=m.finish?duration:Math.min(duration,m.t+1.55);
  add(cursor,end,1);cursor=end;
  add(Math.max(0,m.t-1.72),Math.min(duration,m.t+1.05),m.finish?.4:.5,m)
 }
 add(cursor,duration,1);
 add(duration,duration+6,1,null,true);
 function at(pos){
  const s=segments.find(s=>pos<s.end)||segments.at(-1);
  const t=s.board?duration:clamp(s.from+(pos-s.start)*s.pace,s.from,s.to);
  const cut=s.mark||cuts.findLast(c=>c.t<=t)||cuts[0];
  return {s,cut,t,id:cut.id,cam:cut.cam,all:framesAt(tape,t)}
 }
 return {segments,cuts,marks,at,length:clock,last}
}
// For trackside shots the lens stays on a fixed post while the car passes.
// The finish replay has its own post, so it never cuts on the stripe.
export function cameraPose(focus,cam,t,cut,tape,all){
 const v=focus,h=elevation(v.d),s=Math.sin(v.yaw),c=Math.cos(v.yaw);
 const under=v.d>=tunnel[0]-20&&v.d<tunnel[1]+24;
 let from,look=[v.x,h+.74,v.z],fov;
 if(cam===2){
  const span=under?50:84;
  const origin=sample(tape,cut.id,Math.min(tape.duration,cut.t+.78)).d;
  const index=Math.round((v.d-origin)/span);
  const anchor=cut.finish?L+7:origin+index*span;
  const post=road(anchor,(Math.floor(cut.t)+index)%2?7.95:-7.95);
  const dist=Math.hypot(post.x-v.x,post.z-v.z);
  from=[post.x,post.y+(under?3.7:4.65),post.z];
  fov=clamp(2*Math.atan((cut.finish?6.1:5.25)/Math.max(3,dist))*180/Math.PI,12,82)
 }else if(cam===3){
  const other=cut.other===undefined?null:all[cut.other];
  const mid=other?clamp((other.d-v.d)*.5,-4,4):0;
  const pos=road(v.d+mid-(under?7:10),clamp(v.off*.48+Math.sin(.54*t)*3.1,-6,6));
  from=[pos.x,pos.y+(under?4.8:15.5+Math.sin(.62*t)*2.1),pos.z];
  const p=road(v.d+mid+3,other?(v.off+other.off)*.5:v.off*.8);
  look=[p.x,p.y+.35,p.z];fov=under?74:58
 }else{
  const side=Math.sin(t*.63)*2.8;
  const wide=t<2.66;
  const pos=road(v.d+(wide?10:7.8),wide?0:clamp(v.off+side,-7,7));
  from=[pos.x,pos.y+(wide?2.45:1.04),pos.z];
  if(wide)look=[0,.8,v.z];else look=[v.x+s*.65,h+.72,v.z-c*.65];
  fov=wide?46:37
 }
 return {from,look,fov}
}
