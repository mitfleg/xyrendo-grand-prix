import * as T from '../vendor/three.module.js';
import {local,road,L,HALF,clamp,closest,angle,mod,step,tunnel,bends,wetAt,front} from './motion.mjs';
let seed=198;
export function rand(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296}
const V=(...a)=>new T.Vector3(...a);
const make=(geometry,mat,parent)=>{let mesh=new T.Mesh(geometry,mat);parent.add(mesh);return mesh};
export function texture(w,h,draw){
 const c=document.createElement('canvas');c.width=w;c.height=h;
 draw(c.getContext('2d'),w,h);
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;
 tex.anisotropy=4;return tex
}
const base=(arg={})=>new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true,...arg});
const white=0xffffff, pi=Math.PI;
class Batch{
 constructor(parent,mat){this.parent=parent;this.mat=mat;this.v=[];this.c=[];this.uv=[];this.idx=[]}
 quad(a,b,c,d,col,uv=[0,0,1,1],intensity=1){
  let n=this.v.length/3,cc=new T.Color(col).multiplyScalar(intensity);
  for(let p of [a,b,c,d]){this.v.push(p.x,p.y,p.z);this.c.push(cc.r,cc.g,cc.b)}
  let [u,v,r,t]=uv;this.uv.push(u,v,r,v,r,t,u,t);
  this.idx.push(n,n+1,n+2,n,n+2,n+3)
 }
 box(p,x,y,z,w,h,b,col,shade=true){
  const pt=(i,j,k)=>local(p,x+w*i*.5,y+h*j*.5,z+b*k*.5);
  const a=pt(-1,-1,1),v=pt(1,-1,1),c=pt(1,1,1),d=pt(-1,1,1),e=pt(-1,-1,-1),f=pt(1,-1,-1),g=pt(1,1,-1),h0=pt(-1,1,-1);
  this.quad(a,v,c,d,col);
  this.quad(f,e,h0,g,col);
  this.quad(v,f,g,c,col,undefined,shade?.58:1);this.quad(e,a,d,h0,col,undefined,shade?.78:1);
  this.quad(d,c,g,h0,col,undefined,shade?1.32:1);this.quad(e,f,v,a,col,undefined,shade?.55:1)
 }
 beam(a,b,w,col,sides=5){
  const u=b.clone().sub(a).normalize(),q=V().crossVectors(u,Math.abs(u.y)>.9?V(1,0,0):V(0,1,0)).normalize().multiplyScalar(w*.5),r=V().crossVectors(q,u);
  let prevA=a.clone().add(q),prevB=b.clone().add(q);
  for(let i=1;i<=sides;i++){
   let x=2*pi*i/sides,k=q.clone().multiplyScalar(Math.cos(x)).addScaledVector(r,Math.sin(x)),na=a.clone().add(k),nb=b.clone().add(k);
   this.quad(prevA,prevB,nb,na,col,undefined,.8+.2*Math.cos(x));prevA=na;prevB=nb
  }
 }
 finish(){
  if(!this.v.length)return;
  const g=new T.BufferGeometry();
  for(let [key,data,len] of [['position',this.v,3],['color',this.c,3],['uv',this.uv,2]])g.setAttribute(key,new T.Float32BufferAttribute(data,len));
  g.setIndex(this.idx);
  return make(g,this.mat,this.parent)
 }
}
export function haze(parent){
 const data=[];
 const add=(p,size,col,strength=1)=>{const c=new T.Color(col);data.push([p,size,c.r*strength,c.g*strength,c.b*strength])};
 const build=()=>{
  const pos=[],rgb=[],uv=[],sz=[],ids=[];
  data.forEach(([p,s,r,g,b],i)=>{
    for(let n=0;n<4;n++){pos.push(...p.toArray());rgb.push(r,g,b);sz.push(s)}
    uv.push(-1,-1,1,-1,1,1,-1,1);const j=i*4;ids.push(j,j+1,j+2,j,j+2,j+3)
  });
  const geo=new T.BufferGeometry();for(let [k,d,n]of[['position',pos,3],['rgb',rgb,3],['uv',uv,2],['diam',sz,1]])geo.setAttribute(k,new T.Float32BufferAttribute(d,n));
  geo.setIndex(ids);
  const mat=new T.ShaderMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending,vertexShader:`
    attribute float diam;attribute vec3 rgb;varying vec2 v;varying vec3 c;
    void main(){vec4 p=modelViewMatrix*vec4(position,1.);v=uv;c=rgb*exp(-abs(p.z)*.0026)*smoothstep(0.,2.,-p.z);
    p.xy+=uv*diam*.5;gl_Position=projectionMatrix*p;}`,fragmentShader:`
    varying vec2 v;varying vec3 c;
    void main(){float a=max(0.,1.-length(v));float streak=exp(-abs(v.y)*94.)*pow(max(.0,1.-abs(v.x)),3.);gl_FragColor=vec4(c*(a*a*a*.24+pow(a,14.)*.72+streak*.32),1.);}`});
  if(pos.length){const m=make(geo,mat,parent);m.frustumCulled=false;m.renderOrder=3;return m}
 };
 return {add,build}
}
function skylineTexture(type){
 return texture(1024,1536,(c,w,h)=>{
 const n=[16,18,22,12,15][type],ww=w/n;
 const tile=(x,y,w,h,ink)=>{c.fillStyle=ink;c.fillRect(x,y,w,h)};
 tile(0,0,w,h,['#0d1626','#141621','#091629','#122136','#15132b'][type]);
 const shades=['#c5e1fc','#85b6d2','#ffeece','#ffc688','#9cdcef','#eceaff'];
 for(let j=0;j<32;j++){
  const y=j*48,level=rand();
  const zone=type===1?2:Math.floor(rand()*6);
  let on=false;
  for(let i=0;i<n;i++){
   let x=i*ww;
   if(i===0||rand()>.59)on=rand()<.26+level*.59;
   const shade=shades[(rand()<.81?zone:Math.floor(rand()*6))];
   const lum=on?(.36+rand()*.63)*(.39+.61*level):.024+.072*rand();
   const grad=c.createLinearGradient(0,y,0,y+48);
   grad.addColorStop(0,'#1c2031');grad.addColorStop(.21,shade);grad.addColorStop(.75,'#8797ad');grad.addColorStop(1,'#111821');
   c.globalAlpha=lum;
   tile(x+1.6,y+3,ww-3.2,38,grad);
   if(on){
    tile(x+ww*.12,y+7,ww*(.3+rand()*.48),2.6,'#ffffff');
    if(rand()>.46)tile(x+4,y+12,ww-7,1.4,'#e5faff');
    if(rand()>.5)for(let k=0,steps=Math.floor(rand()*9);k<steps;k++)tile(x+1,y+3+k*3,ww-2,1.7,'#16263d');
    for(let k=0;k<4;k++){
      const len=4+rand()*12;
      tile(x+rand()*(ww-11),y+41-len,4+rand()*6,len,'#0a1424')
    }
    if(i%4===0)tile(x+ww*.69,y+2,ww*.18,39,'#2d3340')
   }
   c.globalAlpha=1;
   tile(x,y,1.5,48,'#323849');tile(x+ww*.49,y+2,1.64,41,'#0a1525');
   if(type===1||type===4)tile(x,y+30,ww,.9,'#292835');
  }
  tile(0,y+41,w,2,'#323b4a');tile(0,y+43,w,5,'#060f1b');
  if(type===3||j%9===1)tile(0,y+46,w,1.7,['#628599','#b48557','#59759a','#89a3ac','#85698a'][type]);
 }
 for(let i=0;i<n;i+=type===2?2:4){
  tile(i*ww,0,4,h,'#070d1d');tile(i*ww+4,0,1.4,h,'#607587')
 }
 })
}
function billboards(){
 return texture(1024,2048,c=>{
 const labels=['XYRENDO    /    GRAND FINAL','S I N G A P O R E','MARINA   •   BAY','GRAND  PRIX','01    /    MARINA','PIT   LANE','SECTOR    02','SECTOR    03','AURORA    /    GP','SLOW   ▾   100','50','100','150','❯   ❯   ❯','❮   ❮   ❮','X     /     GP'];
 labels.forEach((s,i)=>{
  let y=i*128;
  c.fillStyle=[1,4,8].includes(i)?'#2a2866':i===0?'#132034':i===3?'#00badb':'#0c1829'; c.fillRect(0,y,1024,128);
  let ink=i===3?'#080d20':i===0||i>8?'#ffd55a':'#d6f4ff';c.fillStyle=ink;
  c.fillRect(0,y+3,1024,4);c.fillRect(0,y+121,1024,4);
  c.textAlign='center';c.textBaseline='middle';c.font='italic 1000 98px Arial, sans-serif';
  c.save();c.translate(512,y+68);c.scale(875/c.measureText(s).width,1);c.fillText(s,0,0);c.restore();
 })
 })
}
function sign(b,p,x,y,z,w,h,id,col=white){
 b.quad(local(p,x-w*.5,y-h*.5,z),local(p,x+w*.5,y-h*.5,z),local(p,x+w*.5,y+h*.5,z),local(p,x-w*.5,y+h*.5,z),col,[.01,1-(id+.98)/16,.99,1-(id+.02)/16])
}
function basePoint(x,z,t=0){return {x,z,c:Math.cos(t),s:Math.sin(t)}}
function windows(b,p,x,y,z,sx,sy,sz,tint){
 const v=(i,j,k)=>local(p,x+i*sx*.5,y+j*sy,z+k*sz*.5);
 for(let h of [-1,1]){
  b.quad(v(-h,0,h),v(h,0,h),v(h,1,h),v(-h,1,h),tint,[0,0,sx/32,sy/101]);
  b.quad(v(h,0,h),v(h,0,-h),v(h,1,-h),v(h,1,h),tint,[0,0,sz/32,sy/101],.62)
 }
 b.quad(v(-1,1,1),v(1,1,1),v(1,1,-1),v(-1,1,-1),0x111728)
}
function city(group,solid,boards,glow){
 const faces=Array.from({length:5},(_,i)=>{
  const m=base({map:skylineTexture(i)});
  m.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
     #include <map_fragment>
     vec3 reflectTint=vec3(.002,.006,.014)*pow(.5+.5*cos(vMapUv.x*13.+vMapUv.y*1.6),2.);
     diffuseColor.rgb=diffuseColor.rgb*1.84+reflectTint;
    `)
  };
  return new Batch(group,m)
 });
 const inks=[0x4bddff,0xa995ff,0xf2bb6a,0xff6694,0x6e88ff,0xdfffff];
 function tower(x,z,w,d,h,k,angle0=0){
  let p=basePoint(x,z,angle0),ink=inks[Math.floor(rand()*inks.length)];
  windows(faces[k],p,0,-3,0,w,h+3,d,rand()<.42?0xc0c4dd:0xffffff);
  if(h>54){
   solid.box(p,0,h+.5,0,w+1,1.45,d+1,0x182538);
   solid.box(p,0,h+1.34,0,w+1,.35,d+1,ink,false);
   if(rand()<.46){
    let high=2+rand()*12;windows(faces[k],p,0,h+1.6,0,w*.71,high,d*.8,0xffffff);
    solid.box(p,0,h+high+1.75,0,w*.72,.45,d*.81,ink,false)
   }
   if(rand()<.45){
    for(let j of [-1,1])for(let a of [-1,1])solid.box(p,j*w*.5,h*.55,a*d*.5,.34,h*.9,.34,ink,false)
   }
   if(rand()<.48){let top=local(p,0,h+19,0);solid.beam(local(p,0,h,0),top,.42,0x566082);glow.add(top,5,0xff322f,1.8);solid.box(p,0,h+19,0,.68,.68,.68,0xff3030)}
  }
 }
 for(let x=-600;x<=855;x+=47)for(let z=-965;z<=590;z+=47){
   let a=x+(rand()-.5)*8,b=z+(rand()-.5)*8;
   if(a>8&&a<250&&b>-372&&b<94)continue;
   if(a<140&&a>-142&&b<-368&&b>-532)continue;
   const dr=closest(a,b,0,true).dist;
   if(dr<51||rand()<.2||dr>410)continue;
   let h=(rand()**1.8*166+29)*clamp(dr/110,.46,1.08);
   if(a<0&&a>-150&&b>-280&&b<38)h*=.61;
   tower(a,b,22+rand()*17,18+rand()*18,h,Math.floor(rand()*5),rand()*.37-.18);
 }
 // Waterfront landmark. Three glazed piers with a continuous curved sky terrace.
 const p=basePoint(115,-268,.22);
 for(let i=-1;i<2;i++){
  const pos=local(p,i*51,0,0),q=basePoint(pos.x,pos.z,.22);
  windows(faces[1],q,0,-2,0,34,104,31,0xcacddf);
  for(let k=0;k<34;k++){
   let h=2+k*2.99;
   solid.box(q,0,h,0,35,.235,32,k%4===0?0xffdf98:0xac8763,false)
  }
  for(let a=-4;a<=4;a++){
   solid.box(q,a*3.86,50,16.15,.082,103,.13,0x646270);
  }
  for(let j of [-1,1]){
   solid.box(q,17*j,50,16,.72,103,.6,0xffe6a3,false);
   solid.beam(local(q,j*17,0,30),local(q,j*17,92,15.8),1.45,0xf3cb86)
  }
 }
 for(let i=-20;i<=20;i++){
  let h=104+.00064*(i*4.5)**2, w=46-24*(Math.abs(i)/20)**3;
  solid.box(p,i*4.5,h,0,4.65,5,w,0x243040);
  solid.box(p,i*4.5,h+2.6,0,4.67,.68,w+.5,0xffecba,false);
  solid.box(p,i*4.5,h-2.67,0,4.67,.41,w+.5,0xffc167,false);
  solid.box(p,i*4.5,h-2.96,0,4.67,.17,w-.7,0x664a33,false);
  solid.box(p,i*4.5,h-1.42,w*.5,4.67,.162,.18,0xffc872,false);
  if(i%3!==0){
    const tall=1.62+rand()*2.2;
    solid.box(p,i*4.5,h+2.9+tall*.5,2,.4,tall,.3,0x162023);
    for(let k=0;k<3;k++)solid.box(p,i*4.5+k-1,h+3.1+tall-.3*k,1,1.9,1.68-.24*k,3,0x17332c)
  }
  if(i%2===0)glow.add(local(p,i*4.5,h+2.7,w*.5),11,0xffb03e,.75)
 }
 // Observation wheel and lit spokes on the edge of the bay.
 const hub=basePoint(78,-117,.48);
 const wheel=(r,t,z=0)=>local(hub,r*Math.cos(t),r*Math.sin(t)+34,z);
 for(let z of [-2,2]){
  for(let i=0;i<96;i++){
   const a=pi*i/48,b=pi*(i+1)/48;
   solid.beam(wheel(31,a,z),wheel(31,b,z),.313,i%8<4?0xff6aaa:0xd9b7ff);
   solid.beam(wheel(29.65,a,z),wheel(29.65,b,z),.174,0xf4c5ff,4);
   solid.beam(wheel(31,a,z),wheel(29.65,b,z),.11,0xfbbafa,3);
   if(i%2===0)glow.add(wheel(30.8,a,z),4.4,0xff3d8e,.97);
   if(i%3===0)solid.beam(wheel(1,a,z),wheel(31,a,z),.084,0xd085dd,3)
  }
  for(let s of [-1,1])solid.beam(wheel(0,0,z),local(hub,14*s,-1,z*3),1.25,0x98a9c5)
 }
 for(let i=0;i<32;i++){
  let a=i*pi/16,h=wheel(31,a);
  const p=basePoint(h.x,h.z,.48);
  solid.box(p,0,h.y,0,2.39,1.7,5.3,0x19203a);
  for(const s of [-1,1]){
   solid.box(p,0,h.y+.768*s,0,2.51,.22,5.52,0xffaccb,false);
   solid.box(p,1.13*s,h.y,2.67,.13,1.66,.14,0xff8db4,false);
   solid.box(p,0,h.y+.22,2.67,2.27,.49,.11,0xc1899d);
  }
  glow.add(h,6,0xfb4590,1.29)
 }
 solid.beam(wheel(0,0,-4),wheel(0,0,4),4.4,0x363058,20);
 for(let i=0;i<24;i++)solid.beam(wheel(2.16,i*pi/12,4),wheel(2.16,(i+1)*pi/12,4),.38,0xff98ad,4);
 glow.add(wheel(0,0,4.25),9,0xff5999);
 for(let i=0;i<15;i++){
  const p=basePoint(43+i*7.9,-153-i*1.31,.2);
  const height=5.1+Math.sin(i*.62)*2.65;
  windows(faces[1],p,0,0,0,8.05,height+4,18,0xffd89e);
  solid.box(p,0,height+4,0,8.07,.24,18.3,0xffbf78);
  solid.box(p,0,3.8,0,8.07,.21,18.7,0xffd598);
 }
 
 for(let i=0;i<24;i++){
  const p=basePoint(49+i*7,-100-i*1.1);
  solid.box(p,0,1,0,7.2,3,7,0x141d2e);solid.box(p,0,2.45,0,7.3,.16,7.1,0xf7a6ce);
 }
 faces.forEach(b=>b.finish())
}

function leafCards(scene){
 const map=texture(256,512,(c,w,h)=>{
  c.strokeStyle='#41604c';c.lineWidth=4;c.beginPath();c.moveTo(128,0);c.lineTo(128,512);c.stroke();
  for(let i=0;i<48;i++){
   for(let side of [-1,1]){
    let start=i*9.73+rand()*12,ln=Math.sin((i+4)*Math.PI/52)**.55*(80+34*rand());
    let tip=start+44+rand()*56;
    c.fillStyle=['#113634','#2a6054','#1d544b','#325449','#306751'][Math.floor(rand()*5)];
    c.beginPath();c.moveTo(128,start);c.quadraticCurveTo(128+side*ln*.79,start+23,128+side*ln,tip);
    c.quadraticCurveTo(128+side*ln*.64,start+42,128,start+13+rand()*8);c.fill()
   }
  }
 });
 return new Batch(scene,base({map,alphaTest:.27,alphaToCoverage:true}))
}
function palm(batch,p,h,side,leaf){
 const x=side*(11+rand()*2),top=local(p,x+side*.6,h,0);
 batch.beam(local(p,x,-.3,0),top,.23,0x443938,5);
 for(let i=0;i<14;i++){
  const t=i*2.39,c=Math.cos(t),s=Math.sin(t),len=3+rand()*1.75;
  const pt=(d,n)=>V(top.x+c*len*d-s*n,top.y+1.23*Math.sin(Math.PI*d)+(i%4-2.11)*d*1.25-Math.abs(n)*.37,top.z+s*len*d+c*n);
  for(let j=0;j<4;j++){
   const k=j*.25;
   leaf.quad(pt(k,-.82),pt(k,.82),pt(k+.25,.82),pt(k+.25,-.82),[0xa6c8c0,0x8a9db7,0xa7d7a8][i%3],[0,1.-k,1,.75-k])
  }
 }
}
function trackside(scene,glow){
 const net=texture(256,256,(c,w,h)=>{
   c.strokeStyle='rgba(155,164,168,.64)';c.lineWidth=1.55;
   c.beginPath();
   for(let i=-16;i<33;i++){
    c.moveTo(i*16,0);c.lineTo(i*16+256,256);
    c.moveTo(i*16,0);c.lineTo(i*16-256,256)
   }
   c.stroke()
 });
 const mesh=new Batch(scene,base({map:net,transparent:true,opacity:.61,depthWrite:false,forceSinglePass:true}));
 const fence=new Batch(scene,base());
 const bars=Math.round(L/5.56),length=L/bars;
 for(let j=0;j<bars;j++){
  const d=j*length,p=road(d),q=road(d+length);
  if(d>tunnel[0]-5&&d<tunnel[1]+3)continue;
  for(let h of [-1,1]){
   const bridge=d>837&&d<1428,bay=(d<259||d>L-66)&&h>0;
   const top=bridge?1.67:bay?1.8:3.37,x=h*(bridge?9.12:9.19);
   const a=local(p,x,.92,0),b=local(q,x,.92,0),c=local(q,x,top,0),e=local(p,x,top,0);
   mesh.quad(a,b,c,e,0xb5c2cf,[0,0,2.2,(top-.92)*.55]);
   const lum=(j%5===0?0x9cadbe:0x586673);
   fence.quad(local(p,x,.84,.042),local(p,x,.84,-.042),local(p,x,top,-.042),local(p,x,top,.042),lum);
   fence.quad(local(p,x-.042,.84,0),local(p,x+.042,.84,0),local(p,x+.042,top,0),local(p,x-.042,top,0),lum);
   for(const at of [top,1.12]){
    fence.quad(local(p,x,at,0),local(q,x,at,0),local(q,x,at+.037,0),local(p,x,at+.037,0),0x6d7788)
   }
   if(!bridge&&!bay){
     const u=local(p,x-.52*h,top+.59,0),v=local(q,x-.52*h,top+.59,0);
     mesh.quad(e,c,v,u,0x899aa7,[0,0,2.2,.35]);
     fence.quad(offsetY(u,.036),offsetY(v,.036),v,u,0x98aabc);
     fence.quad(e,offsetY(e,.1),offsetY(u,.1),u,lum)
   }
   if(bridge){
    fence.quad(local(p,x,1.38,0),local(q,x,1.38,0),local(q,x,1.47,0),local(p,x,1.47,0),0x88eaff);
    if(j%2===0)glow.add(local(p,x*.99,1.4,0),2.1,0x5abfff,.69)
   }
  }
 }
 function offsetY(p,h){return V(p.x,p.y+h,p.z)}
 fence.finish();mesh.finish();
 // Glass-fronted paddock suites, garages, track marshals and railings.
 const gallery=texture(2048,512,(c,w,h)=>{
  const tile=(x,y,W,H,col)=>{c.fillStyle=col;c.fillRect(x,y,W,H)};
  const room=c.createLinearGradient(0,0,0,h);
  for(const [a,b] of [[0,'#1a283c'],[.13,'#40627d'],[.25,'#d9e7ee'],[.32,'#688292'],[.65,'#304b69'],[1,'#0c1724']])room.addColorStop(a,b);
  tile(0,0,w,h,room);
  for(let i=0;i<16;i++){
   let x=i*128;
   tile(x,72,97,8,'#efffff');tile(x+24,102,72,5,'#c4ffff');
   tile(x,278,125,124,'#162a43');
   if(i%3!==0){tile(x+8,177,98,64,'#111a2b');tile(x+12,181,90,54,i%2?'#0c536d':'#2d3963');for(let j=0;j<8;j++)tile(x+19,187+j*5.2,rand()*72,1.7,j%2?'#ffcd76':'#b2f6ff')}
   tile(x,0,4,h,'#192639')
  }
  for(let i=0;i<37;i++){
   let x=rand()*w,y=184+rand()*65;
   const suit=['#151824','#182739','#6a3030','#d3c7b2','#253f52','#151824'][Math.floor(rand()*6)];
   tile(x-8,y+7,16,22,'#615358');
   c.fillStyle=suit;c.beginPath();c.roundRect(x-31,y+20,62,107,17);c.fill();
   c.fillStyle='#755b4c';c.beginPath();c.arc(x,y,16,0,Math.PI*2);c.fill();
   c.fillStyle='#241f21';c.beginPath();c.arc(x,y-5,16,Math.PI,Math.PI*2);c.fill()
  }
  for(let i=0;i<8;i++){tile(i*256,0,9,h,'#0b1926');tile(i*256+9,0,3,h,'#90abbf')}
  for(let i=0;i<4;i++)tile(0,327+i*47,w,4,'#748594')
 });
 const suite=new Batch(scene,base({map:gallery})),pit=new Batch(scene,base());
 for(let j=-4;j<19;j++){
  const p=road(j*10);
  for(const [x,y,t] of [[-10.12,.55,2.18],[-10.19,3.04,1.85],[-11.213,5.32,2.82]]){
   const f=(z,i)=>local(p,x,y+i*t,z);
   suite.quad(f(-5,0),f(5,0),f(5,1),f(-5,1),j%3===0?0xb7bac4:0xf9f4ed,[0,0,.96,1]);
   pit.box(p,x+.1,y+t+.023,0,.2,.08,9.96,0xd7efff,false);
   for(let k=0;k<4;k++)pit.box(p,x+.08,y+t*.49,k*2.5-4.91,.083,t,.069,0x283845)
  }
  for(let z of [-4.6,-2.3,.0,2.3,4.6]){
    pit.beam(local(p,-12,8.29,z),local(p,-9.41,7.99,z),.106,0x9fa7ad,4);
    pit.beam(local(p,-10.51,8.28,z),local(p,-10.51,8.94,z),.054,0x97abb4,4);
  }
  pit.box(p,-10.52,8.94,0,.088,.055,10,0x697f99);
  pit.box(p,-9.53,7.94,0,.17,.12,9.95,0xe2edff,false);
  glow.add(local(p,-9.28,7.87,0),6,0xc0eaff,.72);
 }
 suite.finish();pit.finish()
}
function streets(scene,glow){
 const mat=base(),signmat=base({map:billboards()});
 const block=new Batch(scene,mat),labels=new Batch(scene,signmat);
 city(scene,block,labels,glow);
 trackside(scene,glow);
 const beams=[0xff427d,0x30cee9,0x678eff];
 for(let i=0;i<10;i++){
  let p=road(370+i*28,22+rand()*41),h=10+rand()*14,ink=i%2?0xa57afd:0xf159a2;
  block.beam(local(p,0,-1,0),local(p,0,h,0),2,0x352f53,7);
  for(let j=0;j<14;j++){
   let t=j*pi/7,pt=k=>local(p,k*Math.cos(t),h+(k-3)*.51,k*Math.sin(t));
   block.beam(local(p,0,h*.36,0),pt(4),.15,0x9f4f91,3);
   block.beam(pt(4),pt(8),.15,ink,3);
   block.beam(pt(8),local(p,8*Math.cos(t+pi/7),h+2.55,8*Math.sin(t+pi/7)),.22,ink,3)
  }
  glow.add(local(p,0,h+1,0),24,ink,.85)
 }
 // Cable stays framing the long back straight.
 for(let d of [991,1237]){
  const p=road(d);
  for(let h of [-1,1]){
   const apex=local(p,3*h,52,0);
   block.beam(local(p,h*11,0,0),apex,1.8,0x8498b7);
   block.beam(local(p,h*10.4,0,1.1),local(p,2.4*h,52,1.1),.2,0xa3f9ff);
   for(let j=0;j<8;j++)for(let n of [-1,1])block.beam(local(p,h*(3+j*.49),51-j*2.9,0),local(road(d+n*(91-j*10)),10*h,0,0),.14,0x9dc9fb,4);
   glow.add(apex,10,0x77deff,1.3)
  }
  block.box(p,0,46,0,8.5,1.2,2,0xacd6e8)
 }
 for(let [d,i] of [[16,0],[282,2],[580,3],[875,8],[1163,6],[1439,1],[1690,15],[1900,3],[2060,15],[2326,7],[2695,3],[2970,1],[3370,0]]){
   const p=road(d);let ht=(d===2060?4.7:6.7);
   for(let n of [-1,1]){
    block.box(p,n*9.5,ht/2,0,.62,ht,1,0x5c6986);
    block.box(p,n*9.5,ht/2,.55,.13,ht,.1,0x5cfff7,false)
   }
   block.box(p,0,ht,0,19.5,2.35,1,0x141c2b);
   if(d!==2060)for(let k=-8;k<9;k++){
    block.beam(local(p,k-.5,ht+1.18,0),local(p,k+.5,ht+1.84,0),.07,0x6a7281,4);
    block.beam(local(p,k+.5,ht+1.84,0),local(p,k-.5,ht+1.84,0),.09,0x8496ab,4)
   }
   sign(labels,p,0,ht,.51,18.75,2.25,i);
   for(let n=-2;n<=2;n++){block.box(p,n*3.8,ht-1.22,0,2,.12,.56,0xccfaff,false);glow.add(local(p,n*3.8,ht-1.35,.2),4,0x79deff,.8)}
 }
 // Staggered light arches at the waterfront. Each rib is anchored to its own road normal.
 for(let i=0;i<17;i++){
  const p=road(1524+i*8.15),rise=Math.sin(i*Math.PI/16);
  const gold=i%4===0,ink=gold?0xffcc66:0x61dfff;
  for(const h of [-1,1]){
   const pt=(x,y)=>local(p,x*h,y,(10-x)*.16);
   const foot=pt(10.3,0),joint=pt(10.3,7+2*rise),apex=pt(3,12+4*rise);
   block.beam(foot,joint,.41,0x405073,5);
   block.beam(joint,apex,.38,0x455679,5);
   block.beam(pt(10.12,6.85+2*rise),pt(3,11.86+4*rise),.115,ink,4);
   block.beam(apex,pt(1.7,14+4*rise),.18,ink,4);
   glow.add(apex,4,ink,.88)
  }
 }
 // Outside the last bend, banked rows of amber wayfinding lights.
 for(let i=0;i<23;i++){
   const p=road(3030+i*6.28);
   block.box(p,-10.65,3.8,0,.33,7.6,.38,0x3c465c);
   block.box(p,-10.45,4.6,0,.075,4.8,.28,0xff983a,false);
   const tip=local(p,-10.45,7,0);glow.add(tip,6,0xff7817,1.05);
   if(i%2===0)sign(labels,p,-8.7,3.1,0,2.4,1.02,13)
 }
 // Glass pit grandstand and pit wall.
 for(let j=-4;j<19;j++){
  const p=road(j*10);block.box(p,-17,2,0,13,6,10.05,0x1c2440);
  block.box(p,-10.4,3.8,0,.22,1.55,9.95,0x456880);
  for(let y of [2.83,5.1,8.35]){
   block.box(p,-16,y,0,12.9,.26,10.2,0x263953);block.box(p,-9.5,y,0,.16,.12,10.1,y>4?0x83ddff:0xff9a5c,false)
  }
  block.box(p,-12.1,6.6,0,1,3,9.97,0x172135);
  for(let x=0;x<8;x++)block.box(p,-11.44,6.7,-4.7+1.23*x,.1,1.8,1.08,rand()>.42?0x769aaa:0x374662);
  block.box(p,-9.84,4.4,0,.21,8.7,.28,0x8190a3);
 }
 block.finish();labels.finish();
 const leaves=leafCards(scene);
 const gap=L/Math.round(L/3);
 for(let section=0;section<Math.round(L/gap);section+=42){
  const b=new Batch(scene,mat),sigs=new Batch(scene,signmat);
  for(let j=section;j<Math.min(Math.round(L/gap),section+42);j++){
   const d=j*gap,p=road(d),q=road(d+gap),ink=beams[Math.floor(d/170)%3];
   const band=(x1,y1,x2,y2,col)=>b.quad(local(p,x1,y1,0),local(q,x1,y1,0),local(q,x2,y2,0),local(p,x2,y2,0),col);
   const covered=d>=tunnel[0]&&d<tunnel[1],bridge=d>837&&d<1428;
   const curve=angle(road(d+25).yaw-road(d-25).yaw);
   let turn=Math.abs(curve)>.32;
   if(covered)band(-10,6,10,6,0x151b29);
   for(let h of [-1,1]){
     const w=(HALF+.20)*h;
     band(w,-.2,w,.92,j%4<2?0x343d4a:0x444955);
     const z=road(d+.06);
     b.quad(local(p,w-h*.01,0,0),local(z,w-h*.01,0,0),local(z,w-h*.01,.903,0),local(p,w-h*.01,.903,0),0x101821);
     if(j%3===0)b.box(p,w-h*.019,.79,0,.028,.12,.195,j%2?0xf9ecd0:0xff7848);
     band(w,.92,w+h*.46,.92,0x788291);band(w,.82,w,.89,(turn?0xffcc56:ink));
     band(w,.025,w,.12,0x0e1421);
     if((j%3===0)&&!turn&&!covered){
      let t=road(d+4.5,w-.02*h);
      t.yaw+=h*pi*.5;t.c=Math.cos(t.yaw);t.s=Math.sin(t.yaw);
      sign(sigs,t,0,.454,0,7.85,.56,j%2?3:15)
     }
     if(j%4===0&&turn&&curve*h<0){
      let t=road(d+1,9.1*h);
      b.box(t,0,1.8,0,.13,2.35,.13,0x8899af);
      t.yaw+=h*.79;t.c=Math.cos(t.yaw);t.s=Math.sin(t.yaw);
      sign(sigs,t,0,2.25,.13,3.7,1.12,h<0?13:14);
     }
     if(covered){
       band(9.38*h,.3,9.38*h,6.1,j%2?0x21273a:0x1e2334);
       band(9.25*h,1.33,9.25*h,1.47,0xff784f);
       band(8.9*h,4.7,8.9*h,4.83,0x9b6aff);
       band(9.23*h,2,9.23*h,2.4,0x443054);
       band(9.36*h,3.83,9.36*h,3.87,0x606982);
       if(j%3===0)b.box(p,9.29*h,3.48,0,.153,4.95,.067,0x3e455d);
       band(1.11*h,5.87,1.36*h,5.92,0x0b1021);
       band(8.99*h,5.99,9.38*h,4.65,0x393d5c);
       if(j%6===0){
        b.box(p,h*9.15,3.21,0,.28,5.45,.46,0x506182);
        b.box(p,h*8.98,3.03,0,.05,2.6,.24,0xf3ddad,false);
        glow.add(local(p,h*8.74,2.7,.1),3.7,0xf7a272,.97)
       }
       if(j%3!==0)band(5.1*h,5.93,5.85*h,5.93,0xffe6c6);
       if(j%3===0){b.box(p,0,5.85,0,19.4,.24,.64,0x494768);glow.add(local(p,h*5.5,5.45,0),7,0xf99f79,.6)}
     }else{
       if(!bridge&&!(d<270&&h>0)){
        if(d>179){
          band(11*h,.0,18*h,.0,0x1d263b);
          if((j+2)%7===0){
            let t=road(d,14*h);
            b.box(t,0,.41,0,3.4,.95,17,0x283342);
            for(let f=0;f<6;f++){
             let k=rand()*.84+.72;
             b.box(t,0,.96,2.84*f-7.15,3.35,k,2.95,[0x154335,0x205344,0x163b39][f%3])
            }
            b.box(t,-1.7*h,.67,0,.08,.08,16.9,0x62c4b8,false)
          }
          if(d>1420&&d<1920||d>2230&&d<3180){
            band(10*h,.97,10*h,3.06,0x16243c);
            band(9.97*h,2.82,9.97*h,2.94,d>2230?0xf75889:0x30c6ff);
            if(j%6===0){
             b.box(p,10*h,2.4,0,.17,4.8,.17,0x687d96);
             b.box(p,10*h,3.46,.11,.21,2.47,.2,ink,false);
             glow.add(local(p,9.83*h,3.73,.03),6,ink,.88)
            }
          }
        }
        band(9*h,-.5,42*h,-.5,0x151d2b);
        if(j%8===3&&(d>185||h>0))palm(b,p,7+rand()*5,h,leaves);
        if(j%2===0&&d>180){b.box(p,10*h,1.44,0,.09,3,.09,0x50627b);band(h*10,2.85,h*10,2.91,0x70798b)}
       }
       if(j%9===1){
        const x=9.32*h,y=7.65;
        b.beam(local(p,x,.55,0),local(p,x,y-.8,0),.16,0x6b7896);
        b.beam(local(p,x,y-.8,0),local(p,x*.68,y,0),.15,0x8394ae);
        b.box(p,x*.65,y+.128,0,1.97,.23,.77,0x424e5b);
        b.box(p,x*.65,y,0,1.8,.14,.56,0xdcfaff,false);
        b.box(p,x*.65,y+.047,.31,.06,.22,.09,0x647488);
        b.beam(local(p,x,y-1.6,0),local(p,x*.78,y-.25,0),.085,0x596a70,4);
        glow.add(local(p,x*.65,y-.15,.25),10.4,0x99ccff,1.1)
       }
     }
   }
  }
  b.finish();sigs.finish()
 }
 leaves.finish();
 for(const [d,,direction,,boards] of bends){
  for(let n=1;n<=boards;n++){
   const p=road(d-50*n,-8.94*direction);
   const b=new Batch(scene,mat),sg=new Batch(scene,signmat);
   b.box(p,0,1.5,0,.1,2.2,.1,0x747c96);sign(sg,p,0,2.22,.07,1.65,.83,9+n);b.finish();sg.finish()
  }
 }
}

export function makeWorld(scene){
 const group=new T.Group();scene.add(group);
 const hazeFX=haze(group);streets(group,hazeFX);hazeFX.build();
 scene.fog=new T.FogExp2(0x1b2747,.00291);scene.background=new T.Color(0x202c55);
 const nearby=Array.from({length:2},()=>new T.Vector4());
 const runs={traffic:{value:nearby},trafficSize:{value:0},wet:{value:0},elapsed:{value:0},car:{value:new T.Vector3()},gaze:{value:new T.Vector2()},braking:{value:0}};
 const sky=new T.ShaderMaterial({uniforms:runs,depthWrite:false,side:T.BackSide,vertexShader:`
 varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.);}`,
 fragmentShader:`
 varying vec3 v;uniform float wet;
 float h(vec2 p){return fract(sin(dot(p,vec2(23.98,71.56)))*7489.5);}
 float n(vec2 p){vec2 i=floor(p),a=fract(p);a=a*a*(3.-2.*a);return mix(mix(h(i),h(i+vec2(1,0)),a.x),mix(h(i+vec2(0,1)),h(i+1.),a.x),a.y);}
 void main(){
 vec3 d=normalize(v);float f=clamp(d.y,0.,1.);
 vec3 c=mix(vec3(.042,.073,.131),vec3(.001,.002,.019),smoothstep(.0,.54,f));
 c+=vec3(.106,.04,.019)*exp(-7.*f);
 vec2 p=d.xz/(f+.11)*3.;
 c+=vec3(.034,.033,.052)*pow(max(0.,n(p)+.46*n(3.*p)+.24*n(7.*p)-.27),2.);
 float l=length(d-normalize(vec3(.295,.35,-1.)));
 c+=vec3(.68,.82,1.)*(.54*exp(-16.*l)+.12*exp(-5.*l)+.88*(1.-smoothstep(.028,.029,l)));
 vec2 star=vec2(atan(d.x,d.z),d.y)*320.;
 c+=step(.9991,h(floor(star)))*max(0.,1.-length(fract(star)-.5)*2.)*.63;
 gl_FragColor=vec4(mix(c,c*vec3(.45,.63,.77),wet),1.);
 #include <colorspace_fragment>
 }`});
 const skyObj=make(new T.SphereGeometry(840,32,14),sky,group);skyObj.frustumCulled=false;skyObj.renderOrder=-5;
 const mirror=new T.WebGLRenderTarget(800,450,{depthBuffer:true});
 const rc=new T.PerspectiveCamera(), aim=V();
 let mirrorMat=new T.Matrix4();
 const noise=texture(512,512,(c,w,h)=>{
  const px=c.createImageData(w,h);
  for(let i=0;i<px.data.length;i+=4){px.data[i]=rand()*255;px.data[i+1]=rand()*255;px.data[i+2]=rand()*255;px.data[i+3]=255}
  c.putImageData(px,0,0)
 });
 noise.colorSpace=T.NoColorSpace;
 const reflectUniforms={...runs,refTex:{value:mirror.texture},refl:{value:mirrorMat},grain:{value:noise}};
 const mat=new T.ShaderMaterial({uniforms:reflectUniforms,side:T.DoubleSide,
 vertexShader:`
 uniform mat4 refl;varying vec3 wp;varying vec2 v;varying vec4 proj;
 void main(){wp=position;v=uv;proj=refl*vec4(position,1.);gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
 fragmentShader:`
 uniform sampler2D refTex,grain;uniform float elapsed,wet,braking;
 uniform vec3 car;uniform vec2 gaze;
 uniform vec4 traffic[2];uniform int trafficSize;
 varying vec3 wp;varying vec2 v;varying vec4 proj;
 float band(float val,float w){return 1.-smoothstep(w,w+fwidth(val)*1.3,abs(val));}
 void main(){
 bool water=wp.y<-.4;
 vec2 p=proj.xy/proj.w*.5+.5;
 vec2 xz=wp.xz;
 float dist=length(wp-cameraPosition);
 vec3 rough=texture2D(grain,xz*.152,-.92).xyz-.5;
 vec3 chip=texture2D(grain,xz*.086,-.55).xyz-.5;
 vec2 detail=texture2D(grain,xz*.032).xy-.5;
 float patches=texture2D(grain,xz*.0023).x;
 float pool=smoothstep(.35,.76,patches+.06*rough.x);
 float wave=texture2D(grain,xz*vec2(.042,.122)+elapsed*.006).g-.5;
 float damp=smoothstep(${front.toFixed(3)},${(front+140).toFixed(3)},v.y);
 // The same stretch is seen in both directions along the start/finish seam.
 damp=mix(wet,damp,smoothstep(0.,70.,min(v.y,${L.toFixed(3)}-v.y)));
 float wetness=water?1.:.047+pool*.054+damp*(.50+pool*.31);
 vec2 blur=vec2(.004,.04)*(1.12-.66*wetness);
 if(water)p+=vec2(.052,.15)*wave;
 else p+=blur*(rough.xy+chip.xy*.32+detail.xy*.19)*(1.12-.72*pool);
 p=clamp(p,.001,.999);
 vec3 reflection=texture2D(refTex,p).rgb*.42;
 for(int i=1;i<=3;i++){
  vec2 q=vec2(0.,blur.y*(float(i)*.67));
  reflection+=(texture2D(refTex,p+q).rgb+texture2D(refTex,p-q).rgb)*.0966;
 }
 float x=abs(v.x),s=v.y;
 vec3 c;
 if(water){c=vec3(.005,.023,.058)+reflection*(.49+wave*.42);}
 else{
  float cover=smoothstep(1929.,1938.,s)*(1.-smoothstep(2214.,2225.,s));
  float shaft=mix(cos((s-3.)*.23245),cos((s-3.)*.698),cover);
  float lighting=.52+.48*shaft;
  float edge=smoothstep(3.,9.,x);
  float g=max(.08,.63+rough.z*.62+rough.x*.42+chip.z*.35+detail.x*.156+patches*.129);
  vec3 colour=mix(vec3(.036,.039,.049),vec3(.047,.036,.03),cover);
  float sweep=abs(v.x-1.6*sin(s*.017)-.87*sin(s*.0113));
  float wear=smoothstep(.04,.44,abs(sweep-.91)+detail.y*.27);
  float seams=band(x-5.73-detail.x*.062,.008)+band(x-1.52+detail.y*.054,.008);
  float shade=(.56+lighting*lighting*1.14+edge*.12)*(.76+.24*wear);
  c=colour*g*shade*(1.-.52*damp)*(1.-.45*min(seams,1.));
  float sd=mod(s-3.+13.51,27.017)-13.51;
  float spec=exp(-abs(x-6.)*.59)*exp(-abs(sd)*.155);
  c+=mix(vec3(.063,.099,.156),vec3(.129,.103,.065),cover)*spec*g*(1.12+damp);
  c*=1.-.17*smoothstep(6.7,8.,x);
  float paint=band(x-7.35,.105);
  paint+=band(x-2.85,.068)*(1.-step(4.5,mod(s+1.,12.)));
  if(s<2.1)paint=max(paint,.94*mod(floor(s/.7)+floor(v.x/.7),2.));
  if(x>7.72){
   c=mix(vec3(.42,.024,.056),vec3(.58,.65,.76),step(1.95,mod(s,3.9)))*(.4+lighting*.5)*g;
  }
  float grid=mod(s-12.,10.);
  if(s>${(L-82).toFixed(3)}&&s<${(L-5).toFixed(3)}&&x>1.41&&x<4.2)paint=max(paint,band(grid-5.,.054)+band(abs(x-2.82)-1.33,.047)*band(grid-6.,1.));
  c=mix(c,vec3(.52,.565,.61)*(.38+lighting*.46)*g*(1.-.24*damp),clamp(paint,0.,1.));
  float fres=1.-clamp(abs(normalize(wp-cameraPosition).y),0.,1.);
  c+=reflection*(wetness*(.12+.78*fres*fres)+pow(fres,7.)*.19);
  c+=vec3(.68,.87,1.)*pow(max(0.,rough.x+.48),7.)*spec*.34;
  vec2 dv=wp.xz-car.xz;
  float fwd=dot(dv,gaze),side=abs(dot(dv,vec2(-gaze.y,gaze.x)));
  float lamp=smoothstep(1.1,4.,fwd)*(1.-smoothstep(12.,61.,fwd))*(1.-smoothstep(1.8+fwd*.128,3.2+fwd*.29,side));
  lamp*=.45+.45*exp(-.2*abs(side-.94));
  c+=vec3(.108,.14,.196)*lamp*(.28+g*1.08)*(1.+paint);
  float red=exp(-abs(fwd+2.)*.68)*exp(-abs(side-.7)*3.1);
  c+=vec3(.65,.003,.008)*red*(.29+braking+wet*.31);
  float shadow=length(vec2(side/1.69,fwd/3.24));
  c*=.035+.965*smoothstep(.63,1.04,shadow);
  float occlusion=length(vec2((side-.93)*3.3,(abs(fwd)-1.35)*2.34));
  c*=.055+.945*smoothstep(.54,1.27,occlusion);
  for(int j=0;j<2;j++){
    if(j>=trafficSize)break;
    vec4 r=traffic[j];
    vec2 delta=wp.xz-r.xy;
    vec2 dir=vec2(sin(r.z),-cos(r.z));
    float f=dot(delta,dir),s=abs(dot(delta,vec2(-dir.y,dir.x)));
    float beam=smoothstep(1.35,4.,f)*(1.-smoothstep(8.,39.,f))*(1.-smoothstep(1.6+f*.115,2.9+f*.28,s));
    c+=vec3(.068,.095,.15)*beam*(.23+g)*(1.+paint);
    c+=vec3(.58,.002,.006)*exp(-abs(f+2.)*.66-abs(s-.7)*3.)*(.31+r.w+wet*.38);
    c*=.048+.952*smoothstep(.64,1.04,length(vec2(s/1.69,f/3.24)));
    c*=.06+.94*smoothstep(.54,1.27,length(vec2((s-.93)*3.3,(abs(f)-1.35)*2.34)));
  }
  c+=vec3(.012,.026,.055)*edge*lighting;
 }
 gl_FragColor=vec4(mix(c,vec3(.011,.02,.054),1.-exp(-dist*dist*.000012)),1.);
 #include <colorspace_fragment>
 }`});
 const ground=new T.Group();scene.add(ground);
 const g=new Batch(ground,mat);
 for(let i=0;i<Math.round(L/step);i++){
  let a=road(i*step),b=road((i+1)*step),w=8.95;
  g.quad(local(a,-w,0,0),local(a,w,0,0),local(b,w,0,0),local(b,-w,0,0),white,[-w,a.d,w,b.d])
 }
 
 g.finish();
 const plane=new T.PlaneGeometry(2000,2000);plane.rotateX(-pi/2);plane.translate(0,-1.3,-200);
 make(plane,mat,ground);
 const rainCount=1150;const xyz=new Float32Array(rainCount*6);
 const rg=new T.BufferGeometry(),att=new T.BufferAttribute(xyz,3).setUsage(T.DynamicDrawUsage);rg.setAttribute('position',att);
 const raindrops=new T.LineSegments(rg,new T.LineBasicMaterial({transparent:true,opacity:.32,depthWrite:false,color:0x9fcbf9}));
 raindrops.frustumCulled=false;scene.add(raindrops);
 for(let i=0;i<xyz.length;i+=6){xyz[i]=rand()*42-21;xyz[i+1]=rand()*20-5;xyz[i+2]=rand()*50-25}
 let oldX=0,oldZ=0,last=0;
 return {
  update(renderer,camera,vehicle,car,rain,quality,t,model,traffic,others){
    runs.trafficSize.value=others.length;
    for(let i=0;i<others.length;i++){
     const a=others[i];nearby[i].set(a.x,a.z,a.yaw,a.brake)
    }
    const dt0=clamp(t-last,0,.06);last=t;
    runs.elapsed.value=t;runs.wet.value=wetAt(vehicle.d);runs.car.value.copy(car.position);runs.gaze.value.set(Math.sin(vehicle.yaw),-Math.cos(vehicle.yaw));runs.braking.value=vehicle.brake;
    raindrops.visible=false;if(car.visible||others.length)model.probe(renderer,rain,quality,ground,traffic,car.position);
    const w=quality===0?384:quality===1?640:960;
    const h=Math.min(1180,Math.round(w/camera.aspect));
    if(mirror.width!==w||mirror.height!==h)mirror.setSize(w,h);
    rc.copy(camera);rc.position.y=2*car.position.y-camera.position.y;
    camera.getWorldDirection(aim);aim.y*=-1;
    rc.up.set(0,1,0);rc.lookAt(aim.add(rc.position));rc.updateMatrixWorld();
    mirrorMat.multiplyMatrices(rc.projectionMatrix,rc.matrixWorldInverse);
    const vis=car.visible;car.visible=vis&&quality!==0;ground.visible=false;
    renderer.setRenderTarget(mirror);renderer.render(scene,rc);renderer.setRenderTarget(null);
    car.visible=vis;ground.visible=true;
    if(rain&&!(mod(vehicle.d,L)>tunnel[0]+5&&mod(vehicle.d,L)<tunnel[1]-3)){
     const x=camera.position.x,z=camera.position.z;
     for(let i=0;i<xyz.length;i+=6){
      xyz[i]=mod(xyz[i]+oldX-x+21+.9*dt0,42)-21;
      xyz[i+1]=mod(xyz[i+1]-18*dt0+4,20)-4;xyz[i+2]=mod(xyz[i+2]+oldZ-z+25,50)-25;
      xyz[i+3]=xyz[i]+.014*vehicle.u*Math.sin(vehicle.yaw);
      xyz[i+4]=xyz[i+1]+.47;xyz[i+5]=xyz[i+2]-.014*vehicle.u*Math.cos(vehicle.yaw)
     }
     oldX=x;oldZ=z;att.needsUpdate=true;raindrops.position.set(x,car.position.y,z);raindrops.visible=true;raindrops.material.opacity=.32*wetAt(vehicle.d);
    }
  }
 }
}

