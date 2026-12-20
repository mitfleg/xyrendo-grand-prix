import * as T from '../vendor/three.module.js';

// Cabin space is measured from the driver's eyes, +Z points towards the seat.
export const V=(x=0,y=0,z=0)=>new T.Vector3(x,y,z), TAU=Math.PI*2;
export const steps=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n,i));
export const group=(parent,x=0,y=0,z=0)=>{
 const g=new T.Group();g.position.set(x,y,z);parent.add(g);return g
};
export const K={hide:0,carbon:1,metal:2,black:3,gold:4,amber:5,white:6,red:7,cloth:8,ivory:9,cyan:10,rubber:11,navy:12,steel:13,lemon:14,blue:15};
export const {hide,carbon,metal,black,gold,amber,white,red,cloth,ivory,cyan,rubber,navy,steel,lemon,blue}=K;
export function cabinMaterial(){
 const light={value:1},warm={value:0},azimuth={value:0};
 return new T.ShaderMaterial({side:T.DoubleSide,uniforms:{light,warm,azimuth},vertexShader:`
  attribute float finish;
  flat varying float kind;
  varying vec3 P,N,L;
  void main(){
   kind=finish;L=position;P=(modelMatrix*vec4(position,1.)).xyz;
   N=mat3(modelMatrix)*normal;
   gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
  }`,fragmentShader:`
  uniform float light,warm,azimuth;flat varying float kind;varying vec3 P,N,L;
  float noise(vec2 p){
   vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
   q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
  }
  float square(float x){return x*x;}
  void main(){
   int i=int(kind+.5);vec3 n=normalize(N),v=normalize(cameraPosition-P);
   if(dot(v,n)<0.)n=-n;
   float f=pow(1.-clamp(dot(n,v),.0,1.),3.);
   vec2 st=L.xy+L.z*vec2(.73,.83);
   float gr=noise(floor(st*1490.))-.5;
   vec3 base=vec3(.019,.021,.029);
   float polish=.113,width=34.;vec3 emit=vec3(0.);
   if(i==0){base*=.74+.48*gr;polish=.071;}
   if(i==1){
    vec2 weave=vec2(st.x+st.y,st.x-st.y)*190.;
    float fac=step(1.,mod(floor(weave.x)+floor(weave.y),2.));
    float twill=sin(3.14159*fract(mix(weave.x,weave.y,fac)))*.63+.48*fac;
    base=vec3(.012,.017,.024)*(.44+twill);polish=.17+.145*twill;width=77.;
   }
   if(i==2){base=vec3(.265,.277,.311)*(.94+.12*gr);polish=.97;width=105.;}
   if(i==3){base=vec3(.003,.004,.006);polish=.014;}
   if(i==4){base=vec3(.96,.43,.005);width=106.;polish=.55;}
   if(i==5){emit=vec3(1.7,.61,.007);}
   if(i==6){emit=vec3(.84,.92,1.);}
   if(i==7){base=vec3(.5,.008,.003);polish=.52;width=114.;}
   if(i==8||i==9||i==12||i==14){
    base=i==8?vec3(.021,.022,.027):i==9?vec3(.81,.8,.733):i==12?vec3(.021,.035,.063):vec3(1.,.51,.005);
    float rib=sin(1380.*(st.x+st.y));
    base*=.88+.12*rib+.36*gr;polish=.044;width=14.;
   }
   if(i==10){emit=vec3(.042,1.03,1.67);}
   if(i==11){base=vec3(.016,.017,.02)*(.9+.28*gr);polish=.073;width=18.;}
   if(i==13){base=vec3(.067,.080,.109);polish=.67;width=105.;}
   if(i==15){base=vec3(.005,.145,.41);polish=.51;width=91.;}
   vec3 tint=mix(vec3(.79,.899,1.13),vec3(1.07,.805,.618),warm);
   vec3 R=reflect(-v,n);
   vec3 key=normalize(vec3(-.72,.87,-.47+azimuth));
   vec3 rim=normalize(vec3(.85,.55,-.33-azimuth*.7));
   
   float diff=.138+.29*max(0.,n.y)+.41*max(0.,dot(key,n))+.44*max(0.,dot(n,rim));
   vec3 col=base*diff*tint*light;
   float upper=exp(-square((R.y-.39)*9.))*smoothstep(-.7,.1,-R.z);
   float highlight=pow(max(0.,dot(R,key)),width)+pow(max(0.,dot(R,rim)),width*.74);
   col+=tint*light*(polish*(highlight+.48*upper)+f*(.025+polish*.38)*smoothstep(-.74,.56,n.y));
   col+=vec3(.065,.183,.256)*(base+.45*polish)*max(0.,dot(n,normalize(vec3(-P.x,-.32-P.y,-.75-P.z))));
   col+=vec3(.32,.107,.005)*max(n.x,0.)*(base+.055*polish)*.58;
   col*=.52+.48*smoothstep(-.57,-.19,P.y);
   col+=emit;
   gl_FragColor=vec4(col,1.);
   #include <colorspace_fragment>
  }`})
}

// One draw call per rigid assembly. Individual parts retain their local material IDs.
export class Trim{
 constructor(){this.pos=[];this.ids=[];this.faces=[];this.norm=[]}
 add(geo,k,move){
  if(move)move(geo);
  const a=geo.attributes.position,b=geo.attributes.normal,n=this.ids.length;
  for(let i=0;i<a.count;i++){this.pos.push(a.getX(i),a.getY(i),a.getZ(i));this.ids.push(k);this.norm.push(b.getX(i),b.getY(i),b.getZ(i))}
  if(geo.index){for(let i of geo.index.array)this.faces.push(i+n)}else for(let i=0;i<a.count;i++)this.faces.push(n+i);
  geo.dispose()
 }
 patch(rows,k){
  const n=rows[0].length,ix=[];
  for(let j=1;j<rows.length;j++)for(let i=0;i<n-1;i++){
   let x=(j-1)*n+i;ix.push(x,x+1,x+n,x+1,x+n+1,x+n);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(rows.flat(2),3));
  g.setIndex(ix);g.computeVertexNormals();this.add(g,k)
 }
 box(x,y,z,w,h,d,k,r=0,a=0){
  if(!r){this.add(new T.BoxGeometry(w,h,d),k,g=>g.rotateZ(a).translate(x,y,z));return}
  r=Math.min(w*.49,h*.49,r);
  const s=new T.Shape(),u=w/2,v=h/2;
  s.moveTo(-u+r,-v);s.lineTo(u-r,-v);s.quadraticCurveTo(u,-v,u,-v+r);s.lineTo(u,v-r);s.quadraticCurveTo(u,v,u-r,v);
  s.lineTo(-u+r,v);s.quadraticCurveTo(-u,v,-u,v-r);s.lineTo(-u,-v+r);s.quadraticCurveTo(-u,-v,-u+r,-v);
  const b=Math.min(.002,r*.25,d*.26);
  this.add(new T.ExtrudeGeometry(s,{depth:d-b*2,bevelThickness:b,bevelSize:b,bevelSegments:2,curveSegments:5}),k,g=>g.rotateZ(a).translate(x,y,z-d*.5+b))
 }
 disc(x,y,z,r,d,k,n=32){
  this.add(new T.CylinderGeometry(r,r,d,n),k,g=>g.rotateX(Math.PI*.5).translate(x,y,z))
 }
 ring(x,y,z,r,thick,k,n=44){
  this.add(new T.TorusGeometry(r,thick,8,n),k,g=>g.translate(x,y,z))
 }
 line(points,r,k,sides=7,res=0){
  const curve=new T.CatmullRomCurve3(points.map(p=>V(...p)));
  this.add(new T.TubeGeometry(curve,res||Math.max(1,points.length-1),r,sides),k)
 }
 build(parent,material){
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(this.pos,3));
  geo.setAttribute('finish',new T.Float32BufferAttribute(this.ids,1));
  geo.setAttribute('normal',new T.Float32BufferAttribute(this.norm,3));
  geo.setIndex(this.faces);
  const mesh=new T.Mesh(geo,material);parent.add(mesh);return mesh
 }
}
export function decal(parent,x,y,z,w,h,texture){
 const mat=new T.MeshBasicMaterial({map:texture,transparent:true,depthWrite:false,side:T.DoubleSide});
 const m=new T.Mesh(new T.PlaneGeometry(w,h),mat);parent.add(m);m.position.set(x,y,z);return m
}
export function canvas(w,h,draw){
 const image=document.createElement('canvas');image.width=w;image.height=h;
 const ctx=image.getContext('2d');if(draw)draw(ctx,w,h);
 const tex=new T.CanvasTexture(image);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex
}
export function legend(parent,text,x,y,z,w,h,color='#eef8ff'){
 const map=canvas(256,96,c=>{
  c.fillStyle=color;c.textAlign='center';c.textBaseline='middle';c.font='900 72px Arial';
  c.fillText(text,128,51,241);
 });
 return decal(parent,x,y,z,w,h,map)
}
