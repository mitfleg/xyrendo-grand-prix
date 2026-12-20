import {places,names} from './director.mjs';
import {styles} from './race.mjs';
import {L,clamp,wetAt,sectors} from './motion.mjs';
export const fmt=t=>{const ms=Math.round(1000*t);return Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0')+'.'+String(ms%1000).padStart(3,'0')};
const callSigns=['XYRENDO','CODEX   /   ASTRA','GEMINI   /   CARBON'];
const gold='#ffdc42',white='#ffffff',ink='#080f20',pale='#b5c8dc',dark='#060b19eb';
export function overlay(c,frame,tape){
 const {t,s,id,all}=frame,order=places(tape,all,t),v=all[id],lead=order[0];
 function rect(x,y,w,h,fill){c.fillStyle=fill;c.fillRect(x,y,w,h)}
 function text(str,x,y,size,color=white,weight=750,align='left',mono=false){
  c.textAlign=align;c.fillStyle=color;c.font=weight+' '+size+'px '+(mono?'Menlo, Consolas, monospace':'Arial, sans-serif');c.fillText(String(str),x,y)
 }
 function slash(x,y,num=3){
  c.save();c.translate(x,y);c.transform(1,0,-.32,1,0,0);
  for(let i=0;i<num;i++)rect(i*12,0,8,24,gold);c.restore()
 }
 c.save();
 if(s.board){
  rect(0,0,1920,1080,'#030915a6');
  rect(352,201,1216,671,dark);rect(352,201,1216,6,gold);
  slash(415,266);text('XYRENDO  GP     /     SINGAPORE',466,287,24,gold,'italic 900');
  text(tape.partial?'ЗАЕЗД ПРЕРВАН':tape.official?'ФИНАЛ':'ВНЕ ЗАЧЁТА',410,397,84,white,'italic 900');
  text(tape.partial?'':'РЕЗУЛЬТАТЫ',1508,391,29,pale,700,'right');
  text('ПОЗ.',411,471,19,pale);text('ПИЛОТ',544,471,19,pale);
  text('ВОЗВРАТЫ',901,471,19,pale,700,'center');text('ОТСТАВАНИЕ',1179,471,19,pale,700,'right');text('ВРЕМЯ',1507,471,19,pale,700,'right');
  order.forEach((p,i)=>{
   const y=495+104*i;
   rect(401,y,1118,92,i===0?'#344150':'#141f30');rect(500,y,8,92,styles[p.id].ink);
   text(p.finish?i+1:'–',447,y+62,44,i?white:gold,'italic 900','center');
   text(callSigns[p.id],544,y+60,30,white,'italic 900');
   text(tape.entries[p.id].resets,901,y+60,31,pale,700,'center',true);
   text(p.finish&&i?'+'+(p.finish-lead.finish).toFixed(3):'—',1179,y+60,32,pale,600,'right',true);
   text(p.finish?fmt(p.finish):tape.partial?'—':'СХОД',1507,y+60,36,i?white:gold,800,'right',true)
  });
  c.restore();return
 }
 const mark=s.mark;
 rect(59,50,428,49,dark);rect(59,50,6,49,gold);
 text('XYRENDO  GP',82,84,25,gold,'italic 900');
 text(fmt(t),465,84,24,white,700,'right',true);
 for(const [i,p] of order.entries()){
  const y=102+i*46;
  rect(59,y,428,44,p.id===id?'#24364ef2':'#071023da');
  rect(59,y,46,44,p.id===id?gold:'#182334');
  text(i+1,82,y+31,24,p.id===id?ink:white,'italic 900','center');
  rect(111,y+6,5,32,styles[p.id].ink);
  text(names[p.id].toUpperCase(),130,y+30,22);
  const gap=p.finish?fmt(p.finish):lead.finish?Math.ceil(Math.max(0,L-p.d))+' м':i?'+'+Math.round(Math.max(0,lead.d-p.d))+' м':'ЛИДЕР';
  text(gap,465,y+30,22,p.finish?gold:pale,700,'right',true)
 }
 rect(59,242,428,5,'#182431');rect(59,242,428*clamp(lead.d/L,0,1),5,gold);
 const label=mark?'ПОВТОР    ×'+String(s.pace).replace('.',','):tape.partial?'ДО ОБРЫВА':tape.official?'ФИНАЛ    /    1 КРУГ':'ВНЕ ЗАЧЁТА';
 rect(1542,50,319,50,mark?gold:dark);
 if(!mark)slash(1573,63);
 text(label,1838,84,24,mark?ink:white,'italic 900','right');
 if(mark){
  const msg=mark.kind.toUpperCase();
  rect(1611,103,250,42,dark);text(msg,1838,132,22,white,850,'right')
 }
 const x=60,y=916,color=styles[id].ink;
 rect(x,y,565,106,dark);rect(x,y,8,106,color);
 text(callSigns[id],x+27,y+45,31,white,'italic 900');
 text((wetAt(v.d)>.03?'ДОЖДЬ':'СУХО')+'   /   СЕКТОР '+(v.d<sectors[1]?1:v.d<sectors[2]?2:3),x+27,y+82,20,pale);
 rect(x+345,y+16,2,74,'#48566b');
 text(Math.round(Math.abs(v.u)*3.6),x+444,y+56,44,white,850,'right',true);
 text('КМ/Ч',x+444,y+83,18,pale,700,'right');
 rect(x+466,y+16,78,74,color);text(v.gear<0?'R':v.gear,x+505,y+70,45,ink,'italic 900','center');
 rect(x+8,y+102,557*clamp(v.rpm/8100,0,1),4,v.rpm>7400?'#ff5362':color);
 c.restore()
}
