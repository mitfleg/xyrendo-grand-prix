import {programme,names,angles} from './director.mjs';
import {overlay,fmt} from './overlay.mjs';
import {Clip} from './clip.mjs';
import {clamp} from './motion.mjs';
import {pack} from './tape.mjs';
const $=id=>document.getElementById(id);
export function download(blob,name){
 const link=document.createElement('a');
 link.download=name;link.href=URL.createObjectURL(blob);link.click();
 setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
export function backup(tape){download(pack(tape),'Xyrendo-'+(tape.partial?'Interrupted-':tape.official?'Final-':'Practice-')+tape.at+'.mnr')}
export class Film{
 constructor(sound,leave,shot){
  this.sound=sound;this.leave=leave;this.shot=shot;
  this.screen=$('tv');this.ctx=this.screen.getContext('2d',{alpha:false});
  $('toggle').onclick=()=>this.play(!this.playing);
  $('timeline').oninput=e=>this.seek(+e.target.value);
  $('angle').onchange=()=>this.dirty=true;
  $('focus').onchange=()=>this.dirty=true;
  $('auto').onclick=()=>this.auto();
  $('events').onchange=e=>{if(e.target.value!==''){this.auto();this.seek(+e.target.value);this.play(true);e.target.value=''}};
  $('backup').onclick=()=>backup(this.tape);
  $('recordTV').onclick=()=>this.record();
  $('closeTV').onclick=()=>this.close();
  $('stopRec').onclick=()=>this.finishRecording(true);
  $('showTV').onclick=()=>this.controls();
  for(const [i,n] of names.entries())$('focus').add(new Option(n,i));
  for(const [i,n] of angles.entries())$('angle').add(new Option(n,i));
 }
 open(tape){
  this.tape=tape;this.show=programme(tape);$('pace').value='1';this.pos=0;this.clip=null;
  this.screen.hidden=false;this.controls(true);this.auto();
  const menu=$('events');menu.length=1;
  menu.add(new Option('Старт',0));
  const jumps=[];
  for(const s of this.show.segments){
   if(s.mark)jumps.push([s.start,'Повтор · '+s.mark.kind+' · '+names[s.mark.id]]);
   else if(!s.board){
    for(const m of this.show.marks)if(m.t>=s.from&&m.t<s.to){
     jumps.push([Math.max(s.start,s.start+m.t-s.from-2),fmt(m.t).slice(0,-4)+' · '+m.kind+' · '+names[m.id]])
    }
   }else jumps.push([s.start,'Результаты'])
  }
  for(const [time,title] of jumps)menu.add(new Option(title,time));
  $('timeline').max=this.show.length;
  this.msg('');this.seek(0);this.play(true)
 }
 controls(on=$('deck').hidden){document.body.classList.toggle('panel',on);$('deck').hidden=!on;$('showTV').hidden=on||!!this.clip}
 auto(){$('angle').value=$('focus').value='-1';this.dirty=true}
 msg(t){$('message').textContent=t;$('message').hidden=!t}
 close(){
  if(this.clip){this.finishRecording(true);return}
  this.play(false);this.screen.hidden=$('deck').hidden=$('showTV').hidden=true;this.msg('');this.leave()
 }
 play(on){
  if(on&&this.pos>=this.show.length)this.seek(0);
  this.playing=on;if(on){try{this.sound.open()}catch{}}
  this.sound.volume(on);$('toggle').textContent=on?'Пауза':'Смотреть';
 }
 seek(n){this.pos=clamp(n,0,this.show.length);this.dirty=true;this.sound.reset();this.prev=null}
 key(e){
  const k=e.code;
  if(this.clip){if(k==='Escape')this.finishRecording(true);return}
  if(k==='Escape'){this.close();return}
  if(k==='Space'){e.preventDefault();if(!e.repeat)this.play(!this.playing);return}
  if(e.target.tagName==='SELECT'&&k.startsWith('Arrow'))return;
  if(k==='ArrowRight'||k==='ArrowLeft'){e.preventDefault();this.seek(this.pos+(k==='ArrowLeft'?-5:5));return}
  if(e.repeat)return;
  if(k==='KeyH')this.controls();
  if(k==='KeyC')$('angle').value=(+$('angle').value+1)%angles.length;
  if(k==='KeyA')this.auto();
  if(/^Digit[123]$/.test(k))$('focus').value=+k.slice(-1)-1;
  this.dirty=true
 }
 record(){
  if(this.clip)return;
  try{
   if(!this.sound.on)throw Error('Для записи со звуком включи звук клавишей M.');
   this.sound.open();
   if(!this.sound.master)throw Error('Недоступен звук. Открой игру в Chrome.');
   if(!window.MediaRecorder||!this.screen.captureStream)throw Error('Браузер не поддерживает запись. Сохрани .mnr и открой в Chrome.');
   this.msg('');$('pace').value='1';this.auto();this.seek(0);this.play(true);
   this.draw(0);
   this.clip=new Clip(this.sound,this.screen,(blob,ext)=>{
    download(blob,'Xyrendo-GP-'+this.tape.at+'.'+ext);
    this.msg('Видео готово · '+ext.toUpperCase()+' · '+(blob.size/1048576).toFixed(1)+' МБ')
   },message=>{this.finishRecording(true);this.msg(message)});
   this.controls(false);$('stopRec').hidden=false
  }catch(e){this.msg(e.message)}
 }
 finishRecording(cancel){
  if(!this.clip)return;
  const clip=this.clip;this.clip=null;clip.failed=cancel;clip.stop();this.play(false);
  $('stopRec').hidden=true;this.controls(true);
  this.msg(cancel?'Запись остановлена. Повтор доступен целиком.':'Сохраняю видео…')
 }
 blur(){
  if(this.clip)this.finishRecording(true);
  else this.play(false)
 }
 draw(dt){
  if(!this.playing&&!this.dirty)return;
  if(this.playing&&!this.dirty)this.pos=Math.min(this.show.length,this.pos+dt*Number($('pace').value));
  const f=this.show.at(this.pos);
  if(+$('angle').value>=0)f.cam=+$('angle').value;
  if(+$('focus').value>=0)f.id=+$('focus').value;
  const changed=this.dirty||this.prev?.id!==f.id||this.prev?.cam!==f.cam||this.prev?.s!==f.s;
  this.prev=f;this.dirty=false;
  if(changed)this.sound.reset();
  if(f.s.board){if(this.sound.active)this.sound.volume(false)}
  else if(this.playing&&!this.sound.active)this.sound.volume(true);
  const source=this.shot(f,dt,changed);
  this.ctx.drawImage(source,0,0,1920,1080);
  overlay(this.ctx,f,this.tape);
  $('timeline').value=this.pos;
  const time=fmt(this.pos).slice(0,-4)+' / '+fmt(this.show.length).slice(0,-4);
  $('tvTime').textContent=time;
  if(this.clip)$('stopRec').textContent='●   '+time+'     Отменить запись';
  if(this.pos>=this.show.length){
   this.play(false);if(this.clip)this.finishRecording(false);this.controls(true)
  }
 }
}
