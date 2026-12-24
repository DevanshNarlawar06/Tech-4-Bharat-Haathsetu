// Soft studio renderer: averages many shadowed lights into one frame (area light + sky dome).
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {GLTFExporter} from 'three/examples/jsm/exporters/GLTFExporter.js';
import {buildSetu} from './model.js';import {bakeClips} from './bake.js';import {CLIPS,EXPRESSIONS} from './poses.js';
const R=new THREE.WebGLRenderer({antialias:false,alpha:true,preserveDrawingBuffer:true,premultipliedAlpha:true});R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFShadowMap;R.toneMapping=THREE.NoToneMapping;document.body.append(R.domElement);
const S=new THREE.Scene(),cam=new THREE.PerspectiveCamera(22,1,.1,50);
function env(){const s=new THREE.Scene();s.add(new THREE.Mesh(new THREE.SphereGeometry(10,32,16),new THREE.MeshBasicMaterial({color:'#6b6058',side:THREE.BackSide})));const q=(x,y,z,w,h,c,i)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(c).multiplyScalar(i),side:THREE.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);s.add(m)};
  q(-5,6,5,5,5,'#fff4e6',7);q(6,3,4,2.5,6,'#ffe9d6',2.5);q(0,4,-7,8,3,'#ffffff',4);const p=new THREE.PMREMGenerator(R);return p.fromScene(s,.03).texture}
S.environment=env();S.environmentIntensity=.42;
const mk=()=>{const l=new THREE.DirectionalLight('#fff',1);l.castShadow=true;l.shadow.mapSize.set(1024,1024);Object.assign(l.shadow.camera,{left:-2.6,right:2.6,top:2.6,bottom:-2.6,near:.1,far:20});l.shadow.bias=-.0006;l.shadow.normalBias=.018;S.add(l,l.target);l.target.position.set(0,1.4,0);return l};
const key=mk(),sky=mk();
const blobT=(()=>{const c=document.createElement('canvas');c.width=c.height=256;const x=c.getContext('2d'),g=x.createRadialGradient(128,128,0,128,128,128);for(let i=0;i<=16;i++){const t=i/16;g.addColorStop(t,`rgba(90,42,18,${(.5*Math.pow(1-t,1.7)).toFixed(3)})`)}x.fillStyle=g;x.fillRect(0,0,256,256);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;return t})();
const floor=new THREE.Mesh(new THREE.PlaneGeometry(2,2).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({map:blobT,transparent:true,depthWrite:false}));floor.position.set(0,.002,.04);S.add(floor);
let setu,mix,clips={},cur;
const fsq=new THREE.Mesh(new THREE.PlaneGeometry(2,2)),fs=new THREE.Scene().add(fsq),fc=new THREE.OrthographicCamera(-1,1,1,-1,0,1);
const vs='varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
const acc=new THREE.ShaderMaterial({uniforms:{t:{value:null},w:{value:1}},vertexShader:vs,fragmentShader:'uniform sampler2D t;uniform float w;varying vec2 u;void main(){gl_FragColor=texture2D(t,u)*w;}',blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,blendSrcAlpha:THREE.OneFactor,blendDstAlpha:THREE.OneFactor,depthTest:false,depthWrite:false,transparent:true});
const out=new THREE.ShaderMaterial({uniforms:{t:{value:null}},vertexShader:vs,fragmentShader:`uniform sampler2D t;varying vec2 u;
 vec3 g(vec3 c){return mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));}
 void main(){vec4 c=texture2D(t,u);float a=clamp(c.a,0.,1.);vec3 k=a>1e-4?c.rgb/a:vec3(0.);k=mix(k,1.-exp(-(k-.72)/.28)*.28,step(.72,k));gl_FragColor=vec4(g(k)*a,a);}`,blending:THREE.NoBlending,depthTest:false,transparent:true});
let A,F,sz=0;const size=(w,h)=>{if(sz===w+'x'+h)return;sz=w+'x'+h;A?.dispose();F?.dispose();R.setPixelRatio(1);R.setSize(w,h);F=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType,samples:4});A=new THREE.WebGLRenderTarget(w,h,{type:THREE.FloatType,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter})};
const hal=(i,b)=>{let f=1,r=0;while(i){f/=b;r+=f*(i%b);i=Math.floor(i/b)}return r};
window.api={
  meta:()=>({clips:Object.fromEntries(Object.entries(CLIPS).map(([k,c])=>[k,{duration:c.d,loop:c.loop}])),expressions:Object.keys(EXPRESSIONS)}),
  async exportGLB(){const m=buildSetu(),an=bakeClips(m);const b=await new GLTFExporter().parseAsync(m,{binary:true,animations:an,onlyVisible:false});let s='';const u=new Uint8Array(b);for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(s)},
  async load(url){const g=await new GLTFLoader().loadAsync(url);if(setu)S.remove(setu);setu=g.scene;setu.traverse(o=>{if(o.isMesh)o.castShadow=o.receiveShadow=true;if(o.isMesh&&/^(eye|face|fx)/.test(o.material.name))o.castShadow=false});S.add(setu);mix=new THREE.AnimationMixer(setu);clips=Object.fromEntries(g.animations.map(a=>[a.name,a]));return Object.keys(clips)},
  frame({clip='face_neutral',t=0,w=1024,h=1024,n=64,yaw=0,pitch=.07,dist=11.3,ty=1.6,fov=22,shadow=true,fx=true,bg=null}){
    size(w,h);if(cur!==clip){mix.stopAllAction();mix.clipAction(clips[clip]).play();cur=clip}mix.setTime(Math.min(t,clips[clip].duration-1e-4));
    cam.fov=fov;cam.aspect=w/h;cam.position.set(Math.sin(yaw)*Math.cos(pitch)*dist,ty+Math.sin(pitch)*dist,Math.cos(yaw)*Math.cos(pitch)*dist);cam.lookAt(0,ty,0);floor.visible=shadow;setu.traverse(o=>{if(/^Fx_[A-Z]\w+$/.test(o.name)&&!o.isMesh)o.visible=fx});{const y=setu.getObjectByName('Root').position.y,k=1-Math.min(.5,y*.55);floor.scale.set(1.28*k,1,.95*k);floor.material.opacity=1-Math.min(.6,y*.9)}
    R.setClearColor(0,0);R.setRenderTarget(A);R.clear();R.autoClear=true;const right=new THREE.Vector3(Math.cos(yaw),0,-Math.sin(yaw)),fw=new THREE.Vector3(Math.sin(yaw),0,Math.cos(yaw));
    const place=(l,x,y,z)=>l.position.copy(l.target.position).addScaledVector(right,x*8).addScaledVector(fw,z*8).add(new THREE.Vector3(0,y*8,0));
    for(let i=0;i<n;i++){const a=hal(i+1,2),b=hal(i+1,3),c=hal(i+1,5),d=hal(i+1,7);
      place(key,-.55+(a-.5)*.5,.85+(b-.5)*.35,.75+(c-.5)*.4);key.color.set('#fff0dc');key.intensity=1.6;
      const ph=a*Math.PI*2,y=Math.sqrt(1-c*.96),r=Math.sqrt(1-y*y);place(sky,Math.cos(ph)*r,y,Math.sin(ph)*r);sky.color.set(y>.5?'#fff6ee':'#ffd9bd');sky.intensity=1.45;
      cam.setViewOffset(w,h,b-.5,d-.5,w,h);R.setRenderTarget(F);R.clear();R.render(S,cam);
      acc.uniforms.t.value=F.texture;acc.uniforms.w.value=1/n;fsq.material=acc;R.autoClear=false;R.setRenderTarget(A);R.render(fs,fc);R.autoClear=true;if(i%8===7)R.getContext().readPixels(0,0,1,1,6408,5121,new Uint8Array(4));if(R.getContext().isContextLost())throw Error('GPU context lost')}
    cam.clearViewOffset();R.setRenderTarget(null);R.clear();out.uniforms.t.value=A.texture;fsq.material=out;R.render(fs,fc);
    let cv=R.domElement;if(bg){const k=document.createElement('canvas');k.width=w;k.height=h;const x=k.getContext('2d');x.fillStyle=bg;x.fillRect(0,0,w,h);x.drawImage(cv,0,0);cv=k}
    return cv.toDataURL('image/png').split(',')[1]}};
// fill light, warm bounce from below
S.add(new THREE.HemisphereLight('#fff3e6','#ffd9b8',1.5));
window.ready=!R.getContext().isContextLost();
