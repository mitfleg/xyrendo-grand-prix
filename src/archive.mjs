// The last local three-car replay is kept offline, even if IndexedDB is disabled.
export class Archive{
 constructor(){this.latest=null;this.ready=this.load()}
 async load(){
  try{
   this.db=await new Promise((ok,fail)=>{
    const req=indexedDB.open('xyrendo.gp.viewer.v1',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('tapes');
    req.onerror=req.onblocked=()=>fail();req.onsuccess=()=>ok(req.result)
   });
   this.latest=await new Promise((ok,fail)=>{
    const get=this.db.transaction('tapes').objectStore('tapes').get('race');
    get.onsuccess=()=>ok(get.result);get.onerror=()=>fail()
   });
  }catch{}
 }
 async save(tape){
  this.latest=tape;
  if(!this.db)return false;
  try{
   await new Promise((ok,fail)=>{
    const tx=this.db.transaction('tapes','readwrite');
    tx.oncomplete=ok;tx.onerror=tx.onabort=fail;
    tx.objectStore('tapes').put(tape,'race')
   });return true
  }catch{return false}
 }
}
