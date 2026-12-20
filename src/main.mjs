import * as T from '../vendor/three.module.js';
import {wetAt,Vehicle,Timer,dt,clamp,mix,angle,mod,road,L,samples,slope,elevation,closest,sectors,zone,bends} from './motion.mjs';
import {makeWorld} from './art.mjs';
import {Recorder,unpack} from './tape.mjs';
import {Archive} from './archive.mjs';
import {studio} from './studio.mjs';
import {cameraPose} from './director.mjs';
import {fmt} from './overlay.mjs';
import {Film,backup} from './film.mjs';
import {best,target,lineAt} from './challenge.mjs';
import {createGhost,createCar} from './car.mjs';
import {optics} from './optics.mjs';
import {createCockpit} from './cockpit.mjs';
import {Sound} from './sound.mjs';
import {Race,styles} from './race.mjs';
import {raceDisplay} from './tower.mjs';
const $=s=>document.getElementById(s);
const renderer=new T.WebGLRenderer({canvas:$('screen'),antialias:true,powerPreference:'high-performance',alpha:false});
renderer.info.autoReset=false;
const display=optics(renderer);
const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1,.065,1090);
const world=makeWorld(scene),model=createCar(scene,styles[0]),car=model.car;
const traffic=new T.Group(),cars=[];
scene.add(traffic);
const ghost=createGhost(traffic);ghost.car.visible=false;
let race=null,recorder=null,tape=null,solo=false,showGhost=false,beforePause,previousScreen,padRear=false;
let cabin=null;
const inSeat=()=>view===3&&state!=='menu'&&!held.has('KeyV')&&!padRear;
const v=new Vehicle(), timer=new Timer(),sound=new Sound();
let rain=false,view=0,state='menu',hudTime=-10,camYaw=0,sceneTime=0,noticeUntil=0,notice='',count=0,quality=-1,scale=1,actual=1,bank=0,last=0;
const held=new Set(),gameKeys=new Set(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','KeyW','KeyS','KeyA','KeyD','Space','KeyV']);
const inputs={gas:0,steer:0,brake:0,hand:false};

const archive=new Archive(),film=new Film(sound,leaveFilm,projectFilm);
new ResizeObserver(()=>document.body.style.setProperty('--deck-h',$('deck').offsetHeight+'px')).observe($('deck'));
const showroom=studio(renderer,display);
function resize(){
 const wide=state==='film';
 const px=wide?1920:innerWidth,py=wide?1080:innerHeight;
 camera.aspect=px/py;camera.updateProjectionMatrix();
 const max=quality===-1?1750000*scale:[840000,1720000,3380000][quality];
 const dpr=wide?1:Math.min(devicePixelRatio||1,Math.sqrt(max/(px*py)));
 actual=quality===-1?(scale<.76?0:1):quality;
 renderer.setSize(Math.round(px*dpr),Math.round(py*dpr),false);
 if(wide)film.dirty=true
}
addEventListener('resize',resize);resize();
function follow(d,v,view,race){
 const portrait=camera.aspect<.87;
 {
   const rear=state!=='film'&&(held.has('KeyV')||padRear), mode=rear?3:view;
   const speed=Math.abs(v.u);
   camYaw=angle(camYaw+angle(v.yaw-camYaw)*(1-Math.exp(-d*6.8)));
   let a=(mode===0?camYaw:v.yaw)+(rear?Math.PI:0);
   let s=Math.sin(a),c=Math.cos(a);
   let dist=mode===0?(portrait?9:6.42)+speed*.009:mode===1?-1.07:mode===2?-2.34:6.75;
   let y=[2.25,1.09,.72,2.1][mode]+(mode===0?speed*.0055:0);
   const grid=race&&mode===0?clamp(1-race.time/4,0,1):0;
   dist+=grid*(portrait?5.2:2.9);y+=grid*.99;
   let shake=(v.hit*.092+(v.curb?.018:0))*Math.sin(v.time*99);
   const height=elevation(v.d),tilt=slope(v.d)*Math.cos(a-road(v.d).yaw);
   camera.position.set(v.x-s*dist-v.off*grid*.92,y+shake+height-dist*tilt,v.z+c*dist);
   if(dist>1){
    const sample=closest(camera.position.x,camera.position.z,v.d);
    const excess=sample.off-clamp(sample.off,-7.82,7.82);
    camera.position.x-=excess*sample.c;camera.position.z-=excess*sample.s;
    camera.position.y+=Math.min(.85,Math.abs(excess)*.25)
   }
   let yaw=a+(!rear&&mode===0?angle(v.yaw-a)*.52:0);
   const lookY=mode===0?.73:mode===1?.4:mode===2?.35:.98;
   camera.lookAt(v.x+Math.sin(yaw)*12-v.off*grid*.92,lookY+height+tilt*12+v.ax*.011+shake*.45,v.z-Math.cos(yaw)*12);
   camera.rotateZ(-v.ay*.0017+shake*.12);
   camera.fov=(portrait?78:mode===0?60:68)+Math.min(11,speed*.18);
 }
 camera.updateProjectionMatrix();camera.updateMatrixWorld()
}
function render(d){
 const inside=inSeat();
 $('hud').classList.toggle('cockpit',inside);
 $('hud').classList.toggle('grid',!!race&&state==='count');
 model.update(v,sceneTime,rain);
 const others=[];
 ghost.car.visible=false;
 if(solo&&showGhost&&race){
  const g=lineAt(race.time),dist=Math.hypot(g.x-v.x,g.z-v.z);
  ghost.car.visible=!g.done&&dist<350&&dist>1;
  if(ghost.car.visible)ghost.update(g,clamp((dist-1)/5,.12,.87));
 }
 for(const [i,m] of cars.entries()){
  const entry=race?.rivals[i];
  m.car.visible=!!entry&&(!entry.finish||race.time-entry.doneAt<4)&&(!entry.hold||Math.floor(sceneTime*7)%2===0)&&Math.hypot(entry.v.x-v.x,entry.v.z-v.z)<405;
  if(m.car.visible){m.update(entry.v,sceneTime,wetAt(entry.v.d)>.02);others.push(entry.v)}
 }
 if(inside){
  if(!cabin)cabin=createCockpit();
  cabin.sight(camera,v)
 }else follow(d,v,view,race);
 car.visible=view<=1||held.has('KeyV')||padRear;
 renderer.info.reset();
 world.update(renderer,camera,v,car,rain,actual,sceneTime,model,traffic,others);
 if(inside)cabin.update(renderer,scene,v,rain,sceneTime,actual,timer,$('map'),fmt,$('clock').textContent);
 display(scene,camera,actual,inside?cabin:null)
}

function otherCars(){
 if(!cars.length)for(const s of styles.slice(1))cars.push(createCar(traffic,s,model))
}

function projectFilm(f,d,changed){
 const {t,id,cam,all}=f,focus=all[id],wet=wetAt(focus.d)>.02;
 const fleet=[model,...cars],inside=cam===1,near=[];
 for(const [i,m] of fleet.entries()){
  const a=all[i],finish=film.tape.entries[i].finish;
  const shown=i===id||(!finish||t<finish+3.98)&&Math.hypot(a.x-focus.x,a.z-focus.z)<405;
  m.car.visible=shown&&(i!==id||(!inside&&cam!==6));
  if(!shown)continue;
  m.update(a,t,wetAt(a.d)>.02);
  if(i!==id)near.push({id:i,v:a,hold:a.hold,finish:finish&&finish<=t?finish:0})
 }
 if(changed)camYaw=focus.yaw;
 if(inside){
  cabin??=createCockpit();cabin.sight(camera,focus)
 }else if(cam===0||cam>=5)follow(d,focus,cam===0?0:cam-4,null);
 else{
  const {from,look,fov}=cameraPose(focus,cam,t,{...f.cut,id},film.tape,all);
  camera.position.set(...from);camera.lookAt(...look);camera.fov=fov;
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
 }
 const marker=film.tape.entries[id],displayTime=Math.min(t,marker.finish||Infinity);
 const hud={lap:1,next:1+marker.splits.slice(0,2).filter(s=>s<=displayTime).length,best:null};
 renderer.info.reset();
 world.update(renderer,camera,focus,fleet[id].car,wet,actual,t,model,traffic,near.map(r=>r.v));
 if(inside){
  drawMap(focus,near,id);
  cabin.update(renderer,scene,focus,wet,t,actual,hud,$('map'),fmt,fmt(displayTime))
 }
 display(scene,camera,actual,inside?cabin:null);
 if(film.playing&&!f.s.board)sound.update(focus,wet,zone(focus.d)==='Тоннель',focus.impact,inside?3:cam===5?1:cam===6?2:0,focus.hand,near);
 return renderer.domElement
}
const ctx=$('map').getContext('2d');
const mapCache=document.createElement('canvas');mapCache.width=mapCache.height=440;
const bounds=['x','z'].map(k=>{const a=samples.map(p=>p[k]);return [Math.min(...a),Math.max(...a)]});
const factor=380/Math.max(...bounds.map(([a,b])=>b-a));
function mapP(x,z){return [x,z].map((x,i)=>220+(x-(bounds[i][0]+bounds[i][1])*.5)*factor)}
{
 const g=mapCache.getContext('2d');g.lineCap='round';g.lineJoin='round';
 for(let j=0;j<2;j++){
   g.lineWidth=j?9:22;g.strokeStyle=j?'#e9f1fb':'#070d1dce';g.beginPath();
   for(let p of samples)g.lineTo(...mapP(p.x,p.z));
   g.closePath();g.stroke()
 }
 for(let d of sectors.slice(0,3)){
  let p=road(d),[x,y]=mapP(p.x,p.z);g.fillStyle=d?'#5adffb':'#ffdd45';g.fillRect(x-9,y-9,18,18)
 }
}
function drawMap(subject=v,rivals=race?.rivals,id=0){
 ctx.clearRect(0,0,440,440);ctx.drawImage(mapCache,0,0);ctx.save();
 if(rivals)for(const r of rivals){
  if(r.finish)continue;
  const [x,y]=mapP(r.v.x,r.v.z);
  ctx.beginPath();ctx.arc(x,y,13,0,2*Math.PI);
  ctx.fillStyle=styles[r.id].ink;ctx.fill();ctx.strokeStyle='#070d1d';ctx.lineWidth=5;ctx.stroke()
 }
 if(solo&&showGhost&&state!=='film'&&race){
  const g=lineAt(race.time);if(!g.done){
   const [x,y]=mapP(g.x,g.z);ctx.beginPath();ctx.arc(x,y,13,0,Math.PI*2);ctx.fillStyle='#73fff9';ctx.fill()
  }
 }
 ctx.translate(...mapP(subject.x,subject.z));ctx.rotate(subject.yaw);
 ctx.beginPath();ctx.moveTo(0,-25);ctx.lineTo(17,18);ctx.lineTo(0,12);ctx.lineTo(-17,18);ctx.closePath();
 ctx.lineJoin='round';ctx.lineWidth=7;ctx.strokeStyle='#0a0c18';ctx.stroke();ctx.fillStyle=styles[id].ink;ctx.fill();ctx.restore()
}
const set=(key,s)=>{if($(key).textContent!==s)$(key).textContent=s};
function alert0(str,duration=3){notice=str;noticeUntil=sceneTime+duration}

function gate(idx,split){
 if(idx===3)sound.tone(910,.48);else alert0('S'+idx+'　'+fmt(split),1.85)
}
function updateHUD(){
 const at=mod(v.d,L),speed=Math.round(Math.abs(v.u)*3.6),rpm=v.rpm;
 set('zone',zone(at));raceDisplay(race,fmt,false,held.has('KeyV')||padRear);
 if(solo){
  set('lap','ТРЕНИРОВКА　·　S'+timer.next);
  if(showGhost){
   const g=lineAt(race.time),delta=Math.round(v.d-g.d);
   set('ghostStatus',g.done?'Xyrendo　'+target:'К Xyrendo　'+(delta>0?'+':'')+delta+' м')
  }
 }
 set('mode',rain?'ДОЖДЬ':'СУХО');set('kmh',String(speed).padStart(3,'0'));set('gear',v.gear===-1?'R':String(v.gear));
 set('revs',Math.round(rpm/10)*10+' ОБ/МИН');
 let bar=$('rpm').firstElementChild;bar.style.width=clamp(rpm/80,1,100)+'%';bar.style.background=rpm>7150?'#ff3e53':'#ffdf4a';
 for(let j=0;j<3;j++)$('sector').children[j].classList.toggle('pass',timer.next>j+1);
 set('notice',race?.me.hold?'Возврат　'+Math.ceil(race.me.hold)+' с':v.wrong?'НЕВЕРНОЕ НАПРАВЛЕНИЕ':sceneTime<noticeUntil?notice:Math.abs(v.off)>6.35&&speed<9?'↺   ·   Возврат на трассу (+3 с)':'');
 const curve=bends.find(([start,end])=>at>=start-180&&at<=end);
 $('next').hidden=!curve||v.wrong;
 if(curve){
  const [start,,sign,normal]=curve,dist=Math.max(0,start-at),safe=Math.round(normal*(1-.16*wetAt(Math.max(start,at)))/5)*5;
  const brakeNow=(Math.abs(v.u)**2-(safe/3.6)**2)/(rain?15:21)+Math.abs(v.u)*.46>dist&&speed>safe+8;
  set('arrow',sign>0?'↱':'↰');set('distance',dist>10?Math.round(dist/10)*10+' м':(sign>0?'Вправо':'Влево'));
  set('target',brakeNow?'ТОРМОЗИ':'≈ '+safe+' км/ч');
  $('next').classList.toggle('warn',brakeNow)
 }
 set('count',state==='count'?String(Math.ceil(count)):state==='drive'&&count>-.66?'СТАРТ':'');
 $('foothelp').hidden=timer.current>11||timer.lap>1;drawMap()
}
function clear(){
 held.clear();document.querySelectorAll('[data-drive]').forEach(x=>x.classList.remove('active'))
}
function unlock(){
 try{sound.open();sound.volume(true)}catch(e){console.warn("Web Audio",e)}
}
function resetCar(){
 if(state!=='drive')return;
 if(race){
  if(race.recover()){sound.reset();camYaw=v.yaw}
  return
 }
}
function mute(){
 sound.on=!sound.on;
 if(sound.on){try{sound.open()}catch(e){console.warn("Web Audio",e)}}
 sound.volume(state==='drive'||state==='count'||(state==='film'&&film.playing));$('audio').setAttribute('aria-pressed',String(sound.on));set('audio',sound.on?'Звук　◖))':'Звук　×')
}
function setCamera(id){
 if(state!=='drive'&&state!=='count')return;
 view=id;camYaw=v.yaw;
 if(state==='drive'&&count<=-.66)alert0(['За машиной','С капота','Бампер','Из салона'][view],1.05)
}
function changeCam(){setCamera([3,2,0,1][view])}
$('recover').onclick=resetCar;$('view').onclick=changeCam;$('pause').onclick=pause;$('audio').onclick=mute;
$('quality').onclick=()=>{quality=quality===2?-1:quality+1;scale=1;set('quality','Графика · '+['Авто','Низкая','Средняя','Высокая'][quality+1]);resize()};
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{set('full','Полный экран недоступен')}};
document.addEventListener('fullscreenchange',()=>set('full',document.fullscreenElement?'Выйти из полного экрана':'На весь экран'));
$('instructions').onclick=()=>$('how').showModal();$('close').onclick=()=>$('how').close();
for(let el of document.querySelectorAll('[data-drive]')){
 const key=el.dataset.drive;
 el.onpointerdown=e=>{e.preventDefault();el.setPointerCapture(e.pointerId);held.add(key);el.classList.add('active')};
 el.onpointerup=el.onlostpointercapture=el.onpointercancel=()=>{held.delete(key);el.classList.remove('active')}
}
let oldPad=[];
function read(){

 const pad=Array.from(navigator.getGamepads?.()||[]).find(p=>p&&p.mapping==='standard');
 const b=i=>pad?.buttons[i]?.value||0;
 if(b(9)>.5&&!oldPad[9]&&!$('how').open)pause();
 if(b(3)>.5&&!oldPad[3])changeCam();if(b(2)>.5&&!oldPad[2])resetCar();
 oldPad=pad?.buttons.map(k=>k.pressed)||[];
 const axis=pad?.axes?.[0]||0,steer=Math.sign(axis)*clamp((Math.abs(axis)-.085)/.915,0,1);
 const down=(a,b)=>held.has(a)||held.has(b)?1:0;
 inputs.steer=down('KeyD','ArrowRight')-down('KeyA','ArrowLeft')||steer;
 inputs.gas=Math.max(down('KeyW','ArrowUp'),b(7));
 inputs.brake=Math.max(down('KeyS','ArrowDown'),b(6));
 inputs.hand=held.has('Space')||b(0)>.5;
 padRear=b(5)>.5;
}

function lobby(){
 const paused=state==='pause';
 $('vault').hidden=paused||!archive.latest;
 $('play').disabled=false;
 set('play',paused?'Продолжить　⟶':'Гонка из видео　⟶');
 set('train',paused?'В меню':'Тренировка');
 $('withGhost').hidden=paused;
 set('about',paused?'Гонка на паузе':'3,49 км　/　1 круг　/　сухо и дождь');
 set('record',paused?'При выходе текущий заезд прервётся.':'Лучшее время　·　Гонка '+best(false)+'　/　Тренировка '+best(true));
 $('menu').hidden=false
}
function home(){
 state='menu';clear();sound.volume(false);$('results').hidden=$('hud').hidden=true;
 $('menu').classList.remove('paused');lobby();last=0
}
function start(training=false){
 if(state!=='menu')return;
 clear();document.activeElement?.blur();padRear=false;sound.reset();view=0;camYaw=0;rain=false;
 otherCars();
 solo=training;showGhost=solo&&$('ghost').checked;
 // The actual first take used the grid [1, 0, -1]. Preserve the exact lane and physics.
 race=new Race(v,timer,true,5);
 if(solo){race.entries=[race.me];race.rivals=[]}
 recorder=solo?null:new Recorder(v,timer,true,race);
 $('watch').hidden=$('save').hidden=solo;
 $('ghostStatus').hidden=!showGhost;
 sceneTime=0;state='count';frames=0;noticeUntil=0;hudTime=-10;
 $('menu').hidden=$('results').hidden=true;$('hud').hidden=false;$('ranking').hidden=solo;
 $('hud').classList.add('sprint');$('best').hidden=$('previous').hidden=true;
 $('blindLeft').hidden=$('blindRight').hidden=true;
 count=3;bank=0;unlock();updateHUD();render(1/60);
 sound.tone(535,.18);last=performance.now()
}
function pause(){
 if($('how').open)return;
 if(state==='pause'){
  state=beforePause;$('menu').hidden=true;$('menu').classList.remove('paused');
  $('hud').hidden=false;document.activeElement?.blur();last=performance.now();
  clear();unlock();return
 }
 if(state!=='drive'&&state!=='count')return;
 beforePause=state;state='pause';clear();sound.volume(false);
 $('hud').hidden=true;$('menu').classList.add('paused');lobby()
}
function openFilm(source){
 if(!source||!['menu','finish'].includes(state))return;
 ghost.car.visible=false;previousScreen=state;state='film';clear();padRear=false;otherCars();
 $('menu').hidden=$('results').hidden=$('hud').hidden=true;document.body.classList.add('tv');
 resize();film.open(source);last=performance.now()
}
function leaveFilm(){
 state=previousScreen;document.body.classList.remove('tv','panel');resize();
 if(state==='menu')home();
 else{$('results').hidden=false;render(0)}
}
let saving=false;
function saveRun(){
 tape={...recorder.snapshot(),official:false,grid:race.entries.map(r=>r.slot)};
 recorder=null;state='finish';raceDisplay(race,fmt,true);
 set('eventName','СИНГАПУР　/　РЕКОРД　'+best(false,race.me.finish));
 $('watch').disabled=$('save').disabled=$('exitRace').disabled=false;
 const current=tape;saving=true;
 archive.save(tape).then(ok=>{
  saving=false;if(current===tape)set('resultNote',ok?'Запись сохранена в браузере. Скачай .mnr для резервной копии.':'Запись в памяти вкладки. Скачай .mnr до выхода.')
 })
}
const coast={gas:0,brake:0,steer:0,hand:false};
function settle(){
 // Continue the same race after the local finish, without running a new grid or resampling the AI.
 const until=performance.now()+12;
 do{
  const done=race.entries.every(r=>r.finish);
  if(!done&&race.tick>=180*120||done&&race.time>=Math.max(...race.entries.map(r=>r.doneAt))+1.25){
   saveRun();return
  }
  race.step(coast);recorder.write(coast)
 }while(performance.now()<until)
 raceDisplay(race,fmt,true)
}
function endDrive(){
 if(solo){
  state='finish';clear();sound.volume(false,.12);$('hud').hidden=true;$('results').hidden=false;
  raceDisplay(race,fmt,true);
  set('eventName','ТРЕНИРОВКА　/　СИНГАПУР');
  set('outcome',race.me.finish?fmt(race.me.finish):'Лимит времени');
  set('resultNote','Твой рекорд: '+best(true,race.me.finish)+'　/　Xyrendo: '+target);
  $('exitRace').disabled=false;return
 }
 state='settle';clear();sound.volume(false,.12);
 $('hud').hidden=true;$('results').hidden=false;
 $('watch').disabled=$('save').disabled=$('exitRace').disabled=true;
 set('eventName','ФИНИШ　/　ЗАВЕРШАЕМ ЗАПИСЬ');raceDisplay(race,fmt,true);
 settle()
}
$('play').onclick=()=>state==='pause'?pause():start();
$('train').onclick=()=>state==='pause'?home():start(true);
$('watch').onclick=()=>openFilm(tape);$('exitRace').onclick=home;
$('save').onclick=()=>backup(tape);
$('recent').onclick=()=>openFilm(archive.latest);
$('hide').onclick=()=>film.controls(false);
$('restore').onclick=()=>{$('how').close();$('file').click()};
$('import').onclick=()=>$('file').click();
$('file').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;
 try{
  const data=await unpack(file);
  if(data.entries.length!==3||!data.wet||data.duration>183||data.entries.some(r=>r.finish>data.duration)||!Number.isSafeInteger(data.at))
   throw Error('Выбери запись финальной трассы');
  openFilm(data)
 }catch(error){set('record',error.message)}
 finally{e.target.value=''}
};
addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||$('how').open)return;
 const key=e.code;
 if(key==='KeyM'&&!e.repeat&&!film.clip){mute();return}
 if(state==='film'){film.key(e);return}
 if(state==='finish'){
  if(key==='KeyT'&&!solo)openFilm(tape);
  if(key==='Escape')home();
  return
 }
 if(state==='menu'||state==='settle')return;
 if(!e.repeat&&(key==='Escape'||key==='KeyP')){pause();return}
 if(state==='pause')return;
 if(gameKeys.has(key)){e.preventDefault();held.add(key)}
 if(e.repeat)return;
 if(key==='Digit1')setCamera(3);
 if(key==='KeyR')resetCar();if(key==='KeyC')changeCam()
});
addEventListener('keyup',e=>held.delete(e.code));
function loseFocus(){
 if(state==='film'&&!film.clip)film.blur();
 if(state==='drive'||state==='count')pause();clear()
}
addEventListener('blur',loseFocus);
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){loseFocus();if(state==='film'&&film.clip)film.blur()}
});
addEventListener('beforeunload',e=>{
 if(saving||film.clip){
  e.preventDefault();e.returnValue=true
 }
});
let frames=0,performanceStart=0;
function frame(now){
 requestAnimationFrame(frame);
 if(document.hidden||state==='finish')return;
 if(state==='settle'){settle();return}
 const realDelta=(now-last)/1000;
 if(state==='menu'&&realDelta<.04||state==='pause'&&realDelta<.11)return;
 const d=Math.min(.18,Math.max(0,realDelta));last=now;
 if(state==='film'){film.draw(d);return}
 if(state==='menu'){showroom(now*.001,camera.aspect);return}
 read();
 if(state==='pause'){render(0);return}
 sceneTime+=d;
 let driveTime=d;
 if(state==='count'){
  const n=Math.ceil(count);count-=d;
  if(count<=1e-10){driveTime=Math.max(0,-count);state='drive';sound.tone(1050,.36)}
  else if(Math.ceil(count)!==n)sound.tone(535,.145)
 }else count-=d;
 let hit=0;
 if(state==='drive'){
  bank+=driveTime;
  while(bank+1e-10>=dt){
   hit=Math.max(hit,race.step(inputs,gate));
   recorder?.write(inputs);bank-=dt;

   if(race.me.finish||race.tick>=180*120){render(d);endDrive();return}
  }
 }
 rain=wetAt(v.d)>.02;
 sound.update(v,rain,zone(v.d)==='Тоннель',hit,held.has('KeyV')||padRear?0:view,inputs.hand,race.rivals);
 if(sceneTime-hudTime>.022){updateHUD();hudTime=sceneTime}
 if(quality===-1&&state==='drive'){
  if(!frames)performanceStart=now;
  if(++frames===75){
   const fps=74000/(now-performanceStart);frames=0;
   if(fps<42&&scale>.46){scale=Math.max(.44,scale*.76);resize()}
  }
 }
 render(d)
}
showroom(0,camera.aspect);
archive.ready.then(()=>{$('load').hidden=true;home();requestAnimationFrame(frame)})
