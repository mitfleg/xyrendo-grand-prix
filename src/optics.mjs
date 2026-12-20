import * as T from '../vendor/three.module.js';

// All intermediate passes stay in linear light. Only the display pass encodes sRGB.
export function optics(renderer){
 const supported=renderer.extensions.has('EXT_color_buffer_float')||renderer.extensions.has('EXT_color_buffer_half_float');
 const screen=new T.Scene(),eye=new T.OrthographicCamera(-1,1,1,-1,0,1);
 const make=(samples=0)=>new T.WebGLRenderTarget(1,1,{depthBuffer:samples!==0,samples,type:T.HalfFloatType});
 const buff=make(4),bright=make(),blur=make(),size=new T.Vector2();
 const vertexShader=`
 varying vec2 v;
 void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}`;
 const uniforms={mainImage:{value:buff.texture},brightImage:{value:bright.texture},glowImage:{value:blur.texture},stepSize:{value:new T.Vector2()},tint:{value:0}};
 const shader=body=>new T.ShaderMaterial({depthWrite:false,depthTest:false,uniforms,vertexShader,fragmentShader:`
 uniform sampler2D mainImage,brightImage,glowImage;
 uniform float tint;uniform vec2 stepSize;
 varying vec2 v;
 `+body});
 const lit=shader(`
 vec3 tap(vec2 p){
   vec3 c=texture2D(mainImage,p).rgb;
   float peak=max(max(c.r,c.b),c.g);
   return min(vec3(5.),c)*smoothstep(.42,1.35,peak);
 }
 void main(){
  vec2 s=stepSize*.268;
  gl_FragColor=vec4(.25*(tap(v+s)+tap(v-s)+tap(v+vec2(-s.x,s.y))+tap(v+vec2(s.x,-s.y))),1.);
 }`);
 const scatter=shader(`
 void main(){
  vec3 c=texture2D(brightImage,v).rgb*.172;
  for(int j=1;j<=6;j++){
   vec2 q=vec2(stepSize.x*float(j)*1.21,0.);
   c+=(texture2D(brightImage,v+q).rgb+texture2D(brightImage,v-q).rgb)*(.193*exp(-.119*float(j*j)));
  }
  gl_FragColor=vec4(c,1.);
 }`);
 const finish=shader(`
 void main(){
  vec3 c=texture2D(mainImage,v).rgb;
  vec3 bloom=texture2D(glowImage,v).rgb*.172;
  for(int j=1;j<=5;j++){
   vec2 q=vec2(.0,stepSize.y*float(j)*1.15);
   bloom+=(texture2D(glowImage,v+q).rgb+texture2D(glowImage,v-q).rgb)*(.193*exp(-.119*float(j*j)));
  }
  c+=.41*bloom+.075*texture2D(glowImage,v).rgb;
  c*=vec3(1.055,1.029,1.)*1.14;
  c=max(c-vec3(.0019,.0019,.00156),0.);
  c=mix(c,vec3(.65)+.35*(1.-exp(-(max(c-.65,0.))/.35)),step(.65,c));
  vec2 uv=(v-.5)*vec2(1.14,1.);
  c*=1.-.39*smoothstep(.15,.83,length(uv));
  c=pow(c,vec3(1.032,1.024,1.006));
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
  gl_FragColor.rgb+=.008*(grain-.5);
 }`);
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),lit);quad.frustumCulled=false;screen.add(quad);
 function draw(mat,target){
  quad.material=mat;renderer.setRenderTarget(target);renderer.render(screen,eye)
 }
 function pass(scene,camera,cabin){
  renderer.render(scene,camera);
  if(cabin){
   renderer.autoClear=false;
   try{renderer.clearDepth();renderer.render(cabin.scene,cabin.eye)}finally{renderer.autoClear=true}
  }
 }
 return function display(scene,camera,quality,cabin){
  if(!supported||quality===0){pass(scene,camera,cabin);return}
  renderer.getDrawingBufferSize(size);
  const x=Math.ceil(size.x/4),y=Math.ceil(size.y/4);
  if(size.x!==buff.width||size.y!==buff.height){
   buff.setSize(size.x,size.y);bright.setSize(x,y);blur.setSize(x,y);uniforms.stepSize.value.set(1/x,1/y);
  }
  renderer.setRenderTarget(buff);pass(scene,camera,cabin);
  draw(lit,bright);draw(scatter,blur);draw(finish,null)
 }
}
