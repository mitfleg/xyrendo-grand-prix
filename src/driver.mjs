import * as T from '../vendor/three.module.js';
import {V,TAU,steps,Trim,group,legend,hide,carbon,metal,black,gold,amber,white,red,cloth,ivory,cyan,rubber,navy,steel,lemon,blue} from './trim.mjs';

export const rackAngle=steer=>-1.29*Math.atan(9.4*steer);
const rad=.176;
function rimPoint(a,b,extra=0){
 const x=Math.cos(a),y=Math.sin(a);
 const thick=.0175+.003*Math.abs(x)**6+.003*Math.exp(-((y-.4)**2)/.009)+extra;
 const r=rad+Math.cos(b)*thick;
 return [x*r,y<-.789?-.139+(y+.789)*.033-Math.cos(b)*thick:y*r,Math.sin(b)*thick*1.16]
}
function tiller(node,mat){
 const rim=new Trim();
 rim.patch(steps(180,t=>steps(20,i=>rimPoint(t*TAU,i*TAU))),hide);
 for(const [a,w,k] of [[0,.047,lemon],[-.062,.006,ivory],[.062,.006,ivory]]){
  rim.patch(steps(10,t=>steps(23,i=>rimPoint(Math.PI*.5+a+w*(t*2-1),i*TAU,.00086))),k)
 }
 for(let s of [-1,1]){
  const R=(a,b,h)=>rimPoint(s===1?a:Math.PI-a,b,h);
  for(const [start,len] of [[-.83,1.51],[.81,.69]]){
   for(let j=0;j<Math.floor(len*32);j++){
    const a=start+j/32;
    rim.line([R(a,2.1,.00038),R(a+.022,2.21,.00038)],.00055,lemon,4)
   }
  }
  for(const a of [-.867,.73]){
   rim.line(steps(30,t=>R(a,t*TAU,.0003)),.0013,black)
  }
  rim.box(.095*s,-.029,-.001,.148,.053,.021,carbon,.009,.025*s);
  rim.box(.062*s,-.103,-.002,.027,.118,.015,steel,.009,.41*s);
  rim.box(.063*s,-.107,.007,.015,.098,.005,carbon,.006,.41*s);
  rim.box(.103*s,-.029,.012,.073,.062,.015,black,.012);
  rim.box(.103*s,-.028,.021,.065,.054,.005,carbon,.008);
  for(let i=0;i<2;i++){
   const x=(.09+i*.026)*s,y=-.014;
   rim.disc(x,y,.026,.0094,.007,metal);
   rim.disc(x,y,.03,.0089,.006,i===0?s<0?red:blue:rubber);
   rim.box(x,y,.0335,.0067,.00129,.0008,white);if(i===0)rim.box(x,y,.0336,.00129,.0065,.0009,white)
  }
  rim.disc(.106*s,-.042,.027,.0126,.012,black);
  rim.disc(.106*s,-.042,.033,.0115,.009,s<0?blue:gold,18);
  rim.disc(.106*s,-.042,.038,.0076,.002,rubber);
  rim.box(.106*s,-.035,.04,.0018,.008,.0013,white);
  for(let j=0;j<7;j++){
   const a=j*Math.PI/6;
   rim.disc(s*.106+.015*Math.cos(a),-.042+.015*Math.sin(a),.0248,.00088,.001,white,6)
  }
  rim.box(s*.147,-.023,.008,.015,.034,.008,steel,.005);
  rim.box(s*.142,-.02,.013,.004,.025,.002,amber,.002)
 }
 rim.disc(0,-.035,-.028,.071,.052,black,56);
 rim.box(0,-.034,.009,.154,.107,.041,carbon,.036);
 rim.box(0,-.034,.03,.145,.096,.006,hide,.031);
 rim.disc(0,-.034,.035,.041,.009,steel,56);
 rim.ring(0,-.034,.04,.039,.0013,metal);
 rim.disc(0,-.034,.041,.036,.004,carbon,56);
 rim.disc(0,-.034,.043,.027,.002,black,48);
 for(let i=0;i<6;i++){
  const a=i*TAU/6;
  rim.disc(.032*Math.cos(a),-.034+.032*Math.sin(a),.045,.0031,.004,metal,8);
  rim.disc(.032*Math.cos(a),-.034+.032*Math.sin(a),.047,.0016,.001,black,6)
 }
 for(let s of [-1,1])rim.box(0,-.034,.046,.008,.042,.004,s<0?gold:lemon,.001,.823*s);
 rim.build(node,mat);
 legend(node,'XR–01',0,-.075,.037,.047,.012);
 for(let s of [-1,1])legend(node,s===1?'TC':'ABS',s*.082,-.042,.025,.014,.006);
}

// Right glove model, mirrored on the left. Cross sections follow the metacarpals
// towards the cuff. Each finger curls independently around the back of the rim.
function gauntlet(node,mat){
 const g=new Trim();
 const sections=[
 // longitudinal, palm centre, height, half-thickness, half-width
 [-.013,.191,.006,.012,.035],[-.001,.194,.006,.018,.046],
 [.016,.191,.004,.026,.051],[.033,.186,.001,.034,.051],
 [.05,.189,-.004,.036,.048],[.068,.2,-.01,.036,.044],
 [.081,.205,-.015,.035,.041],[.097,.21,-.022,.032,.039],[.115,.218,-.027,.034,.038]
 ];
 const pt=([z,x,y,w,h],a,k=0)=>[x+Math.cos(a)*(w+k),y+Math.sin(a)*(h+k),z];
 g.patch(sections.map(row=>steps(28,t=>pt(row,t*TAU))),cloth);
 g.patch(sections.slice(1,8).map(row=>steps(25,t=>pt(row,-1.05+t*2.35,.00068))),ivory);
 for(let a of [-1.03,1.3]){
  g.line(sections.slice(1,8).map(r=>pt(r,a,.00083)),.00132,lemon);
 }
 // Knuckle cushions, seams and four jointed digits.
 for(let i=0;i<4;i++){
  const y=.0385-i*.023+(i===3?.002:0),r=[.0118,.0119,.011,.0101][i];
  const offset=(i===3?-.006:i===0?-.003:0);
  const pts=[[.206+offset,y,.033],[.208+offset,y,.01],[.206+offset,y,-.008],[.197+offset,y,-.026],[.177,y,-.034],[.159,y,-.027],[.151,y,-.008],[.153,y,.001]];
  g.line(pts,r,cloth,10,28);
  g.line(pts.slice(1,4).map(([x,y,z])=>[x+.001,y,z]),r+.00095,i===0?lemon:ivory,10,14);
  g.line(pts.slice(4,7),r+.00038,rubber,8,8);
  const x=.21+offset;
  g.line([[x,y,.011],[x+.006,y,.028],[x+.01,y-.004,.047]],r*.74,i===0?lemon:navy,9,10);
  g.line([[x+.009,y,.021],[x+.012,y,.033],[x+.013,y-.003,.039]],.001,steel,5);
 }
 // Thenar eminence and the index-side thumb rest on the inner bevel.
 const thumb=[[.19,-.009,.055],[.171,.005,.046],[.155,.017,.041],[.147,.031,.034],[.145,.048,.022],[.146,.053,.01]];
 g.line(thumb,.0169,cloth,16,24);
 g.line(thumb.slice(1,5),.0179,ivory,16,18);
 g.add(new T.SphereGeometry(.0178,18,14),cloth,m=>m.translate(.145,.048,.022));
 g.add(new T.SphereGeometry(.0178,18,14),ivory,m=>m.translate(.171,.005,.046));
 g.line([[.158,.013,.058],[.15,.027,.054],[.143,.047,.041]],.0022,lemon,6,9);
 g.line([[.144,.047,.024],[.148,.054,.01]],.0164,cloth,14,6);
 g.disc(.147,.054,.01,.015,.013,cloth,16);
 g.line([[.137,.038,.037],[.142,.042,.038],[.154,.047,.034]],.0012,black,5);
 g.line([[.156,.01,.054],[.153,.016,.056],[.143,.033,.049]],.0021,lemon,7,9);
 g.line([[.157,.013,.055],[.153,.019,.056],[.147,.03,.052]],.00074,cloth,6,6);
 for(let y of [.018,.024,.030])g.line([[.146,y,.048],[.151,y+.003,.053]],.00086,navy,5);
 // Elastic wrist, woven strap and high contrast cuff.
 const cuff=[[.078,.204,-.013,.038,.044],[.09,.21,-.019,.039,.044],[.107,.215,-.024,.039,.044],[.124,.222,-.031,.041,.044],[.135,.225,-.035,.044,.048]];
 g.patch(cuff.map(row=>steps(28,t=>pt(row,t*TAU))),navy);
 g.patch([cuff[4],[.134,.223,-.035,.038,.041],[.132,.222,-.035,.035,.038],[.126,.218,-.032,.026,.032],[.122,.218,-.032,0,0]].map(row=>steps(28,t=>pt(row,t*TAU))),cloth);
 g.patch([cuff[3],cuff[4]].map(row=>steps(34,t=>pt(row,t*TAU,.0004))),ivory);
 for(let i of [0,2,4])g.line(steps(28,t=>pt(cuff[i],t*TAU,.00042)),i===4?.003:.0013,i===2?black:lemon);
 g.patch(cuff.slice(1,4).map(r=>steps(16,t=>pt(r,1.69+t*2.08,.001))),cloth);
 for(let s of [-1,1])g.line([[.177,-.023+s*.012,.086],[.177,-.02,.104],[.183,-.021-s*.012,.119]],.0033,s<0?lemon:ivory,6,8);
 g.add(new T.SphereGeometry(.0385,20,12),cloth,m=>m.scale(1.05,1.12,1.04).translate(.226,-.037,.132));
 g.build(node,mat)
}

function sleeve(parent,mat,hand,s){
 const geom=new T.BufferGeometry(),n=24,m=38,idx=[],style=[],pos=new T.BufferAttribute(new Float32Array((n+1)*(m+1)*3),3).setUsage(T.DynamicDrawUsage);
 const root=V(),end=V(s*.375,-.565,-.067),mid=V(),dir=V(),u=V(),v=V(),o=V(),pt=V(),up=V(0,1,0);
 for(let i=0;i<=m;i++)for(let j=0;j<=n;j++){
  const id=i*(n+1)+j;
  if(i<m&&j<n)idx.push(id,id+1,id+n+1,id+1,id+n+2,id+n+1);
  const stripe=(s===1?j:24-j);
  const xMark=i>=11&&i<19&&Math.abs(Math.abs(stripe-6)-Math.abs(i-14.5)*.81)<.94;
  style.push(xMark?ivory:i===6||i===9?lemon:i===7||i===8?ivory:stripe===11?lemon:stripe===12||i===3?navy:cloth)
 }
 geom.setIndex(idx);geom.setAttribute('position',pos);geom.setAttribute('finish',new T.Float32BufferAttribute(style,1));
 const sleeve=new T.Mesh(geom,mat);sleeve.frustumCulled=false;parent.add(sleeve);
 return ()=>{
  root.set(.224,-.035,.127).applyMatrix4(hand.matrixWorld);
  mid.copy(root).lerp(end,.51);mid.x+=s*.111;mid.y-=.016;mid.z-=.054;
  for(let i=0;i<=m;i++){
   const t=i/m;
   o.copy(root).multiplyScalar((1-t)**2).addScaledVector(mid,2*t*(1-t)).addScaledVector(end,t*t);
   dir.copy(mid).sub(root).multiplyScalar(1-t).addScaledVector(end,t).addScaledVector(mid,-t).normalize();
   u.crossVectors(dir,up).normalize();v.crossVectors(u,dir).normalize();
   for(let j=0;j<=n;j++){
    const a=j/n*TAU;
    const r=.039+Math.min(t*2.3,1)*.023+.005*t+.0045*Math.sin(i*1.23+1.65*Math.cos(a+1.54*t))*Math.min(1,4*t)+.0023*Math.sin(i*1.72+3.1*Math.sin(a));
    pt.copy(o).addScaledVector(u,r*Math.cos(a)).addScaledVector(v,r*1.051*Math.sin(a));
    pos.setXYZ(i*(n+1)+j,pt.x,pt.y,pt.z)
   }
  }
  pos.needsUpdate=true;geom.computeVertexNormals()
 }
}
export function driver(parent,mat){
 const col=group(parent,0,-.322,-.554);col.rotation.x=-.29;
 const rotor=group(col);tiller(rotor,mat);
 const arms=[];
 for(let s of [-1,1]){
  const hand=group(rotor);hand.scale.x=s;gauntlet(hand,mat);arms.push(sleeve(parent,mat,hand,s));
  const paddle=new Trim();
  paddle.box(s*.139,-.017,-.052,.024,.102,.012,steel,.01,-s*.124);
  paddle.box(s*.139,-.017,-.044,.019,.098,.003,carbon,.008,-s*.124);
  paddle.build(col,mat);legend(col,s>0?'+':'−',s*.143,.019,-.039,.014,.014)
 }
 return angle=>{
  rotor.rotation.z=rackAngle(angle);
  col.updateMatrixWorld(true);
  for(let move of arms)move()
 }
}
