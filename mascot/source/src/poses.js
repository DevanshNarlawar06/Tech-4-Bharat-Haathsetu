// Every face, pose and motion clip is defined here, as plain numbers.
import * as THREE from 'three';
const {sin,cos,PI,abs,max,min}=Math,T=PI*2;
export const BASE={y:0,x:0,lean:0,pitch:0,turn:0,sq:0,hx:0,hy:0,hz:0,eyes:'open',blink:0,lx:0,ly:0,ps:1,by:0,bt:0,brow:0,lid:0,lt:0,beak:0,blush:0,
  wl:.12,wlf:0,wlt:0,wr:.12,wrf:0,wrt:0,tail:0,tuft:0,sc:0,fl:0,fr:0,fx:'',fa:0};
// eyes: open | happy | closed | star | heart | wink | squint
export const EXPRESSIONS={
  neutral:{},
  happy:{eyes:'happy',beak:.42,blush:1,wl:.45,wr:.45,hz:.06},
  excited:{eyes:'star',beak:.7,blush:1,wl:2.35,wr:2.35,y:.12,sq:-.04,fx:'Sparkles',by:.06,brow:1},
  listening:{hz:-.2,hy:.12,lx:-.35,ly:.15,wr:2.45,wrf:-.45,brow:1,by:.05,ps:1.06,fx:'Sound',fa:-1},
  thinking:{hz:.13,hx:-.06,lx:.65,ly:.75,brow:1,by:.02,bt:-.25,wrf:1.75,wrt:.75,wr:.1,fx:'Dots',fa:-1},
  talking:{beak:.6,brow:1,by:.05,wl:.95,wlf:.6,blush:.6,hz:-.05},
  proud:{eyes:'closed',beak:.12,blush:1,hx:-.16,wl:.65,wr:.65,sq:-.03,fx:'Sparkles'},
  love:{eyes:'heart',beak:.35,blush:1,wlf:1.15,wl:.05,wlt:.7,wrf:1.15,wr:.05,wrt:.7,fx:'Hearts',hz:.08},
  wink:{eyes:'wink',beak:.4,blush:1,hz:-.13,wl:1.75,wlf:.5,brow:1,by:.04},
  surprised:{ps:.74,beak:.85,brow:1,by:.1,wl:1.05,wr:1.05,y:.05,sq:-.05},
  confused:{hz:.24,lx:.3,ly:.25,brow:1,bt:.32,wl:1.0,wr:.9,fx:'Question',ps:.9},
  sorry:{lid:1,lt:-.42,hx:.2,hz:.07,lx:0,ly:-.45,brow:1,by:-.01,bt:-.55,wlf:1.05,wl:.05,wlt:.75,wrf:1.05,wr:.05,wrt:.75,sq:.04},
  sleepy:{eyes:'closed',hx:.14,hz:.2,sq:.05,wl:.05,wr:.05,fx:'Zzz',fa:-1},
  determined:{brow:1,by:-.06,bt:.45,lid:1,lt:.32,blush:0,wl:.8,wr:.8,ps:.95,hx:.06},
};
const X=EXPRESSIONS,bl=(t,...at)=>max(0,...at.map(a=>1-abs(t-a)/.09)),ss=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
const br=(t,d,n=2,k=.014)=>({sq:k*sin(T*n*t/d)});
// each clip: duration in seconds, loop flag, f(t) -> pose
export const CLIPS={
  idle:{d:4,loop:true,f:t=>({...br(t,4),blink:bl(t,1.1,2.9,3.1),hz:.035*sin(T*t/4),hy:.07*sin(T*t/4+1),wl:.14+.05*sin(T*t/2),wr:.14+.05*sin(T*t/2),tail:.08*sin(T*t/2),tuft:.08*sin(T*t/2+.6),sc:.05*sin(T*t/2+1)})},
  wave:{d:2.4,loop:false,f:t=>{const k=ss(0,.35,t)*(1-ss(2,2.4,t)),w=sin(T*2.2*(t-.3));return{eyes:k>.5?'happy':'open',beak:.45*k,blush:k,hz:.12*k,lean:-.05*k,wl:.14,wr:.14+k*(2.2+.33*w),wrt:0,sq:-.02*k+.012*sin(T*t*1.25),tuft:.1*k*w,sc:.08*k*w,tail:.1*k*w}}},
  listening:{d:3,loop:true,f:t=>({...X.listening,...br(t,3),hz:-.2+.04*sin(T*t/3),blink:bl(t,1.5),wr:2.45+.05*sin(T*t/1.5),tuft:.07*sin(T*t/1.5),fa:t/3*3})},
  thinking:{d:3.2,loop:true,f:t=>({...X.thinking,...br(t,3.2),hz:.13+.05*sin(T*t/3.2),lx:.65*cos(T*t/3.2),blink:bl(t,.8),wrt:.75+.06*sin(T*t/1.6),fa:t/3.2*3})},
  talking:{d:2.4,loop:true,f:t=>({beak:.12+.55*abs(sin(T*t*1.25))*(.6+.4*cos(T*t/1.2)),brow:1,by:.04+.025*sin(T*t/1.2),blush:.6,blink:bl(t,1.7),hz:.05*sin(T*t/2.4),hx:.035*sin(T*t/1.2),wl:.8+.25*sin(T*t/1.2),wlf:.6+.2*cos(T*t/1.2),wr:.25+.12*sin(T*t/1.2+2),sq:.012*sin(T*t/.8),tuft:.06*sin(T*t/.8),sc:.04*sin(T*t/1.2)})},
  celebrate:{d:1.6,loop:true,f:t=>{const u=(t/.8)%1,j=max(0,sin(PI*ss(.18,.9,u)))**.8*(u>.18&&u<.9),land=max(0,1-abs(u-.05)/.13)+max(0,1-abs(u-1.05)/.13);return{eyes:'happy',beak:.65,blush:1,y:.26*j,sq:.1*land-.055*j,wl:2.1+.45*sin(T*t/.4),wr:2.1+.45*sin(T*t/.4),hz:.09*sin(T*t/1.6),fl:.1*j,fr:.1*j,fx:'Sparkles',fa:.95+.05*sin(T*t/.8),tuft:.2*sin(T*t/.8),sc:.25*j,tail:.2*j}}},
  proud:{d:2.4,loop:true,f:t=>({...X.proud,...br(t,2.4,2,.02),hz:.05*sin(T*t/2.4),fa:.95+.05*sin(T*t/1.2)})},
  sorry:{d:3,loop:true,f:t=>({...X.sorry,sq:.04+.012*sin(T*t/1.5),hz:.07*sin(T*t/3),blink:bl(t,1.4),lx:.3*sin(T*t/3),tuft:-.1})},
  sleeping:{d:4,loop:true,f:t=>({...X.sleepy,sq:.045+.03*sin(T*t/4),hx:.14+.03*sin(T*t/4),tuft:.05*sin(T*t/4),fa:t/4*3})},
  point:{d:2.4,loop:true,f:t=>({beak:.35,blush:.7,brow:1,by:.05,lx:.7,ly:.05,hy:.3,hz:-.05,lean:-.04,wl:1.5+.08*sin(T*t/.8),wlf:.1,wr:.2,...br(t,2.4),blink:bl(t,1.6),tuft:.06*sin(T*t/.8)})},
  hop:{d:.8,loop:true,f:t=>{const u=t/.8,j=sin(PI*u)**1;return{y:.24*j,sq:.07*(1-j)**3-.04*j,wl:.3+.7*j,wr:.3+.7*j,hx:-.05*j,beak:.15,fl:.05*j,fr:.05*j,tuft:.25*(j-.5),tail:.2*(j-.5),sc:.2*j}}},
};
const E=new THREE.Euler();
const TRACKED={};
export function applyPose(setu,pose){
  const p={...BASE,...pose},n=k=>TRACKED[k]?.root===setu?TRACKED[k].o:(TRACKED[k]={root:setu,o:setu.getObjectByName(k)}).o;
  for(const k in TRACKED)if(TRACKED[k].root!==setu)delete TRACKED[k];
  const Z=1e-4,vis=(o,v)=>o&&o.scale.setScalar(v?(v===true?1:max(v,Z)):Z);
  n('Root').position.set(p.x,p.y,0);n('Root').rotation.set(0,p.turn,0);
  const b=n('Body');b.rotation.set(p.pitch,0,p.lean);b.scale.set(1+p.sq*.6,1-p.sq,1+p.sq*.6);
  n('Head').rotation.set(p.hx,p.hy,p.hz);
  const w=n('Wing_L'),v=n('Wing_R');const tw=(o,f)=>1.25*ss(.3,1.3,o)*(1-min(1,f*.6)),Q=new THREE.Quaternion();
  w.quaternion.setFromEuler(E.set(-p.wlf,-p.wlt,p.wl,'YXZ')).multiply(Q.setFromEuler(E.set(0,-tw(p.wl,p.wlf),0,'XYZ')));v.quaternion.setFromEuler(E.set(-p.wrf,p.wrt,-p.wr,'YXZ')).multiply(Q.setFromEuler(E.set(0,tw(p.wr,p.wrf),0,'XYZ')));
  const sh=f=>max(0,min(1,f));w.position.set(.86-.14*sh(p.wlf),1.32,.02+.36*sh(p.wlf));v.position.set(-.86+.14*sh(p.wrf),1.32,.02+.36*sh(p.wrf));
  n('Tail').rotation.set(p.tail*.6,p.tail,0);n('Tuft').rotation.set(0,0,p.tuft);n('ScarfTail').rotation.set(-p.sc*.3-.1,.45,p.sc);
  n('Foot_L').rotation.set(p.fl*3,0,0);n('Foot_R').rotation.set(p.fr*3,0,0);
  for(const[s,q]of[['L',1],['R',-1]]){
    const m=p.eyes==='wink'?(s==='L'?'happy':'open'):p.eyes;
    vis(n(`Eye_${s}_Open`),m==='open');if(m==='open')n(`Eye_${s}_Open`).scale.y=1-.93*p.blink;
    vis(n(`Eye_${s}_Happy`),m==='happy');vis(n(`Eye_${s}_Closed`),m==='closed');vis(n(`Eye_${s}_Star`),m==='star');vis(n(`Eye_${s}_Heart`),m==='heart');
    vis(n('Lid_'+s),p.lid);n('Lid_'+s).rotation.set(0,0,q*p.lt);
    const P=n('Pupil_'+s);P.position.set(-.03*q+p.lx*.05,p.ly*.055,.016*min(1,p.lx*p.lx+p.ly*p.ly));P.scale.set(p.ps,p.ps,1);
    const B=n('Brow_'+s);B.userData.p??=B.position.clone();B.userData.q??=B.quaternion.clone();vis(B,p.brow);B.position.copy(B.userData.p);B.position.y+=p.by;B.quaternion.copy(B.userData.q).multiply(new THREE.Quaternion().setFromEuler(E.set(0,0,q*(p.bt-.12),'XYZ')));
    vis(n('Blush_'+s),p.blush)}
  n('Jaw').rotation.set(p.beak*.75,0,0);vis(n('MouthInside'),p.beak>.03?min(1,.45+p.beak):0);n('Beak_Upper').rotation.set(-p.beak*.16,0,0);
  for(const f of['Sparkles','Zzz','Question','Dots','Sound','Hearts'])vis(n('Fx_'+f),p.fx===f?(f==='Sparkles'?(p.fa||1):1):0);
  const seq=(k,i)=>p.fa===-1?1:max(.45,min(1,1.2-abs(((p.fa-i+4.5)%3)-1.5)*.6));
  [0,1,2].forEach(i=>{vis(n('Fx_Z'+(i+1)),seq('z',i));vis(n('Fx_Dot'+(i+1)),seq('d',i));vis(n('Fx_Wave'+(i+1)),seq('w',i))});
}
