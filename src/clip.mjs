// Record only the game canvas and the post-compressor audio bus.
// No microphone, desktop capture or race-mode DOM controls are involved.
export class Clip{
 constructor(sound,frame,done,fail){
  const formats=['video/mp4;codecs=avc1.42002a,mp4a.40.2','video/webm;codecs=vp8,opus','video/webm'];
  const mimeType=formats.find(type=>MediaRecorder.isTypeSupported(type));
  if(!mimeType)throw Error('Для записи видео открой игру в Chrome');
  this.frame=frame;
  this.bus=sound.master;
  const stream=this.frame.captureStream(30);
  const chunks=[];
  const release=()=>{
   if(this.tap)this.bus.disconnect(this.tap);
   for(const t of stream.getTracks())t.stop()
  };
  try{
   if(this.bus){
    this.tap=this.bus.context.createMediaStreamDestination();this.bus.connect(this.tap);
    stream.addTrack(this.tap.stream.getAudioTracks()[0])
   }
   const rec=this.rec=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:16000000,audioBitsPerSecond:192000});
   rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
   rec.onerror=()=>{this.failed=true;fail('Браузер прервал запись видео')};
   rec.onstop=()=>{
    release();
    if(!this.failed&&!chunks.length)fail('Видеофайл пуст. Сохрани файл повтора и повтори экспорт в Chrome.');
    if(!this.failed&&chunks.length)done(new Blob(chunks,{type:mimeType}),mimeType.startsWith('video/mp4')?'mp4':'webm')
   }
   rec.start(1000)
  }catch(e){release();throw e}
 }
 stop(){if(this.rec.state!=='inactive')this.rec.stop()}
}
