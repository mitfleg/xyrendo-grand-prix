import * as T from '../vendor/three.module.js';
import {Trim,group,steel,black,rubber} from './trim.mjs';


export const sweep=phase=>.042+1.79*(.5-.5*Math.cos(Math.min(1,phase/1.26)*Math.PI*2));

// Rain and both wipers share the same plane and pivot locations in cabin space.
// A drop reappears only after enough time has passed since the last blade crossing.
export function windscreen(scene,material){
 const pivots=[.158,.851];
 const arms=pivots.map(x=>{
  const arm=group(scene,x,-.345,-1.11);
  const a=new Trim();
  a.disc(0,0,0,.022,.021,black);
  a.line([[0,0,0],[-.038,.004,0],[-.235,.008,0],[-.38,.003,0],[-.452,-.003,.002]],.0048,black,7,9);
  a.line([[-.053,.009,.002],[-.265,.012,.002],[-.414,.001,.004]],.0013,steel,6,6);
  a.box(-.423,-.003,0,.073,.016,.018,black,.004);
  a.box(-.447,-.007,0,.625,.0075,.009,rubber,.003);
  a.box(-.445,-.012,0,.627,.0027,.006,black,.0012);
  a.build(arm,material);return arm
 });
 const uniforms={phase:{value:0},water:{value:0}};
 const film=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms,vertexShader:`
  varying vec2 uv0;
  void main(){uv0=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
 `,fragmentShader:`
 varying vec2 uv0;
 uniform float phase,elapsed,water;
 float hash(vec2 p){
  vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
 }
 float age(vec2 p){
  float a=atan(p.y,-p.x);
  float r=length(p);
  if(a<.042||a>1.832||r<.133||r>.767)return 3.;
  float t=acos(clamp(1.-2.*(a-.042)/1.79,-1.,1.))*.200535;
  return phase<t?phase+2.42-1.26+t:phase<1.26-t?phase-t:phase-1.26+t;
 }
 vec3 rainDrop(vec2 uv,float freq,float clear){
  vec2 p=uv*freq;
  vec2 cell=floor(p);
  float h=hash(cell),delay=hash(cell+39.);
  vec2 point=fract(p)-.2-.60*vec2(h,delay);
  point.y*=.86;
  float r=length(point);
  float size=(.046+.092*h)*smoothstep(delay*1.53,delay*1.53+.071,clear);
  float mask=(1.-smoothstep(size-.032,size+.032,r))*step(.035,size)*step(.39,hash(cell-2.));
  float spec=1.-smoothstep(0.,.079,length(point+vec2(.036,-.039)));
  return vec3(mask,mask*spec,mask*max(.0,-point.y*7.));
 }
 void main(){
  float a=min(age(uv0-vec2(.158,-.345)),age(uv0-vec2(.851,-.345)));
  vec3 d=rainDrop(uv0,36.,a)+rainDrop(uv0+vec2(.438,.231),79.,a)*.68;
  float edge=smoothstep(.22,.96,abs(uv0.x))+.33*smoothstep(.06,.32,uv0.y);
  float veil=.025*smoothstep(.24,.82,edge)+.056*exp(-a*16.);
  vec3 col=vec3(.09,.18,.27)+vec3(.77,.85,1.)*d.y+vec3(.07,.1,.18)*d.z;
  gl_FragColor=vec4(col,water*(veil+min(.78,(.27+.29*edge)*d.x+.39*d.y)));
  #include <colorspace_fragment>
 }`});
 const glass=new T.Mesh(new T.PlaneGeometry(2.4,1.18),film);
 glass.position.z=-1.108;glass.renderOrder=2;scene.add(glass);
 return (rain,covered,t)=>{
  const phase=t%2.42;
  uniforms.phase.value=phase;uniforms.water.value=rain?1.-covered:0;
  glass.visible=rain&&covered<1;
  for(const arm of arms){
   arm.rotation.z=-sweep(phase)*(rain?1:0);
   arm.visible=rain
  }
 }
}
