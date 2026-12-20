import {line,finish} from './line.mjs';
import {angle,mix,clamp} from './motion.mjs';
import {fmt} from './overlay.mjs';
export const target=fmt(finish);
const records=new Map();
export function best(solo,t=0){
 const key='xyrendo.singapore.v1.'+(solo?'practice':'race');
 let b=records.get(key)||0;
 try{const saved=Number(localStorage.getItem(key));if(saved>0&&saved<=180&&(!b||saved<b))b=saved}catch{}
 if(t>0&&(!b||t<b)){
  b=t;records.set(key,t);
  try{localStorage.setItem(key,String(t))}catch{}
 }
 return b?fmt(b):'—'
}
export function lineAt(t){
 const frame=clamp(t*24,0,line.length-1),i=Math.floor(frame);
 const a=line[i],b=line[Math.min(i+1,line.length-1)],f=frame-i;
 return {x:mix(a[0],b[0],f),z:mix(a[1],b[1],f),yaw:a[2]+angle(b[2]-a[2])*f,
   d:mix(a[3],b[3],f),spin:mix(a[4],b[4],f),steer:mix(a[5],b[5],f),ax:0,ay:0,done:t>=finish};
}
