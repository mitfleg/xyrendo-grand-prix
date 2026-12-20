import * as T from '../vendor/three.module.js';
import {TAU,canvas} from './trim.mjs';
import {clamp} from './motion.mjs';

export const readouts=v=>({
 speed:Math.round(Math.abs(v.u)*3.6),gear:v.gear<0?'R':String(v.gear),
 rpm:Math.round(v.rpm/10)*10,leds:clamp(Math.floor((v.rpm-3150)/224),0,20),
 gas:clamp(v.gas,0,1),brake:clamp(v.brake,0,1)
});
const gold='#ffcb30',ink='#f2f7ff',grey='#9ab3cd',red='#ff363a',aqua='#31dcff';
function draw(ctx){
 const box=(x,y,w,h,fill)=>{ctx.fillStyle=fill;ctx.fillRect(x,y,w,h)};
 const text=(s,x,y,px,fill=ink,weight=740,style='')=>{
  ctx.font=style+' '+weight+' '+px+'px Arial';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=fill;ctx.fillText(s,x,y)
 };
 const line=(x,y,u,v,col,w=2)=>{
  ctx.strokeStyle=col;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke()
 };
 return {box,text,line}
}
function display(parent,x,y,z,w,h,px,py){
 const map=canvas(px,py);map.generateMipmaps=false;map.minFilter=T.LinearFilter;
 const obj=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}));
 obj.position.set(x,y,z);parent.add(obj);
 return {ctx:map.image.getContext('2d'),map,obj}
}
function cluster({ctx:c,map},info,v,rain){
 const {text,box,line}=draw(c);
 const {speed,gear,rpm,leds,gas,brake}=info;
 const center=512,cy=216;
 const arc=(r,a,b,col,lw)=>{
  c.beginPath();c.arc(center,cy,r,a,b);c.strokeStyle=col;c.lineWidth=lw;c.stroke()
 };
 const grad=c.createLinearGradient(0,0,0,400);grad.addColorStop(0,'#132233');grad.addColorStop(.58,'#050a13');grad.addColorStop(1,'#0c111e');box(0,0,1024,408,grad);
 const rev=clamp(rpm/8000,0,1);
 for(let i=0;i<20;i++){
  const colour=i<9?'#40ffb0':i<15?'#ffcf31':'#ff252f';
  c.shadowBlur=leds>i?15:0;c.shadowColor=colour;
  box(47+47*i,11,37,15,leds>i?colour:'#293744')
 }
 c.shadowBlur=0;
 line(18,45,1006,45,'#658494',2);
 const start=Math.PI*.779,range=Math.PI*1.442;
 arc(158,start,start+range,'#2b3c4b',15);
 arc(158,start+range*.882,start+range,red,15);
 arc(158,start,start+range*rev,rpm>7270?red:gold,13);
 for(let i=0;i<=40;i++){
  const a=start+range*i/40,s=Math.sin(a),q=Math.cos(a);
  const r=i%5?139:129;
  line(center+148*q,cy+148*s,center+r*q,cy+r*s,i>34?red:ink,i%5?2.4:5);
  if(i%5===0)text(i/5,center+111*q,cy+111*s,29,i>34?red:ink)
 }
 const a=start+range*rev;
 c.save();c.translate(center,cy);c.rotate(a);c.fillStyle='#ff4934';
 c.beginPath();c.moveTo(77,-8);c.lineTo(162,-2);c.lineTo(162,2);c.lineTo(77,8);c.fill();c.restore();
 arc(75,0,TAU,'#4e677a',3);
 text(gear,512,212,121,v.shift>0?gold:ink,900,'italic');
 text('GEAR',512,319,23,grey);
 text(speed,218,188,128,ink,850,'italic');text('KM/H',238,271,32,grey);
 text(rpm,805,182,76,rpm>7200?red:ink,750,'italic');text('RPM',791,246,29,grey);
 text(rain?'WET':'DRY',200,82,24,rain?aqua:gold);
 text(v.skid>.15?'SLIP':'XR–01',828,82,24,v.skid>.15?red:gold);
 box(94,333,232,11,'#223249');box(94,333,232*brake,11,red);
 box(703,333,232,11,'#223249');box(703,333,232*gas,11,'#3effb0');
 text('BRAKE',210,369,23,brake>.01?red:grey);text('THROTTLE',818,369,23,gas>.01?'#75ffc3':grey);
 map.needsUpdate=true
}
function track({ctx:c,map},timer,route,fmt,clock){
 const {text,box,line}=draw(c);
 box(0,0,850,464,'#070d16');
 box(0,0,850,76,'#152230');
 text('FINAL  /  GP',167,40,33,ink,900,'italic');text('S'+timer.next,759,40,38,gold,900);
 c.drawImage(route,30,73,380,380);line(410,111,410,421,'#223343',3);
 text('LAP    '+String(timer.lap).padStart(2,'0'),608,129,32,gold);
 text(clock,619,194,61,ink,800);
 line(452,248,786,248,'#29394a',3);
 text('BEST',608,286,28,grey);
 text(timer.best?fmt(timer.best.time):'—:——.———',609,343,52,ink);
 for(let i=0;i<3;i++)box(456+i*112,402,101,12,timer.next>i+1?aqua:timer.next===i+1?gold:'#293744');
 map.needsUpdate=true
}
export function instruments(pod,consoleBox){
 const dial=display(pod,0,0,.0205,.364,.145,1024,408);
 const gps=display(consoleBox,0,0,.019,.296,.161,850,464);
 let prev='',last='';
 return (v,rain,timer,route,fmt,clock)=>{
  const data=readouts(v);
  const stamp=[data.rpm,data.speed,data.gear,data.leds,Math.round(data.gas*100),Math.round(data.brake*100),v.skid>.15,v.shift>0,rain].join(',');
  if(prev!==stamp){cluster(dial,data,v,rain);prev=stamp}
  if(last!==clock){track(gps,timer,route,fmt,clock);last=clock}
 }
}
