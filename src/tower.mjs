import {styles} from './race.mjs';
import {L} from './motion.mjs';

const $=id=>document.getElementById(id);
function field(root,tag){
 const el=document.createElement(tag);root.appendChild(el);return el
}
const rows=styles.map(()=>{
 const bar=field($('ranking'),'div'),num=field(bar,'b');
 field(bar,'i');
 const who=field(bar,'span'),gap=field(bar,'strong');
 const tr=field($('podium'),'tr'),pos=field(tr,'td'),driver=field(tr,'td');
 field(driver,'i');
 const title=field(driver,'span'),hits=field(tr,'td'),resets=field(tr,'td'),time=field(tr,'td');
 return {bar,num,who,gap,tr,pos,title,hits,resets,time}
});
const put=(el,text)=>{if(el.textContent!==String(text))el.textContent=text};
export function raceDisplay(race,fmt,finished,rear){
 const order=race.order(),me=race.me;
 for(const [i,row] of rows.entries()) row.tr.hidden=row.bar.hidden=i>=order.length;
 const rank=order.indexOf(me)+1;
 const onGrid=race.time<.02;
 if(finished){
  put($('outcome'),!me.finish?'Лимит времени':rank===1?'Победа':rank+'-е место');
  put($('resultNote'),'Готовим трансляцию…')
 }else{
  put($('lap'),(onGrid?'СТАРТ':rank+' / 3')+'　·　S'+me.clock.next);
  put($('clock'),fmt(race.time));
  for(const sign of [-1,1]){
   const el=$(sign>0?'blindRight':'blindLeft'),v=me.v;
   const near=race.rivals.find(r=>{
    const dx=r.v.x-v.x,dz=r.v.z-v.z;
    const c=Math.cos(v.yaw),s=Math.sin(v.yaw),x=(dx*c+dz*s)*(rear?-1:1),z=(dx*s-dz*c)*(rear?-1:1);
    return !r.finish&&!r.hold&&Math.abs(x)<7&&x*sign>0&&z<2.8&&z>-6
   });
   el.hidden=!near||onGrid;
   if(near)el.style.color=styles[near.id].ink
  }
 }
 for(const [i,r] of order.entries()){
  const row=rows[i],s=styles[r.id],el=finished?row.tr:row.bar;
  if(el.dataset.id!==String(r.id)){
   el.dataset.id=r.id;el.style.setProperty('--team',s.ink);
   el.classList.toggle('mine',!r.id);
   if(!finished)el.classList.add('rank');
   put(finished?row.title:row.who,s.name)
  }
  if(finished){
   put(row.pos,r.finish?i+1:'·');put(row.hits,r.contacts);put(row.resets,r.recoveries);
   put(row.time,r.finish?fmt(r.finish):race.tick>=21600?'Сход':Math.max(1,Math.ceil(L-r.v.d))+' м')
  }else{
   const diff=Math.round(r.v.d-me.v.d);
   put(row.num,onGrid?'·':i+1);
   put(row.gap,r.finish?'Финиш':r.hold?'↺ '+Math.ceil(r.hold)+' с':onGrid?['Слева','Центр','Справа'][r.slot+1]:r.id?(diff>0?'+':'')+diff+' м':'XR-01')
  }
 }
}
