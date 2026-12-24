// Setu, the HaatSetu weaver bird. +Z is front, +Y is up, 1 unit is about one body-width/2.
// "L" and "R" are Setu's own left and right (L is +X, the viewer's right).
import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {mesh,smin,ell,cap} from './mesher.js';
export const COLORS={orange:'#F27A1F',cap:'#FBB52B',mask:'#6B3826',belly:'#FFEBD0',beak:'#C2540A',beakIn:'#8E2A1E',tongue:'#F08A78',
  eyeWhite:'#FFFFFF',iris:'#4A2415',pupil:'#160B08',line:'#FFF1DC',blush:'#D9603C',feet:'#F27A1F',scarf:'#D9B06A',scarfDark:'#B98A45',star:'#FFC63A',heart:'#F0506A'};
const H=new THREE.Vector3(.95,.87,.88), B=new THREE.Vector3(1.0,.84,.93);
const HEAD_Y=1.97, BODY_Y=.98, NECK_Y=1.4;
const mats={};
const mat=(n,c,r=.5,o={})=>mats[n]??=Object.assign(new THREE.MeshStandardMaterial({color:c,roughness:r,metalness:0,...o}),{name:n});
const node=(name,parent,p=[0,0,0])=>{const g=new THREE.Group();g.name=name;g.position.set(...p);parent.add(g);return g};
const add=(name,geo,m,parent)=>{const o=new THREE.Mesh(geo,m);o.name=name;parent.add(o);return o};
const sm=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));
// --- painted regions, evaluated on the unit direction so edges stay smooth
const e2=(x,y,cx,cy,rx,ry)=>{const a=(x-cx)/rx,b=(y-cy)/ry,k=Math.hypot(a,b),q=Math.hypot(a/rx,b/ry)||1;return k*(k-1)/q};
const maskD=d=>d.z<0?1:smin(smin(e2(d.x,d.y,-.38,.08,.4,.42),e2(d.x,d.y,.38,.08,.4,.42),.16),e2(d.x,d.y,0,-.2,.52,.36),.2);
const capD=d=>{const a=Math.atan2(d.x,d.z);return (.37+.035*Math.cos(a*7)-.05*(1-Math.cos(a))*.5)-d.y};
const bellyD=d=>d.z<0?1:e2(d.x,d.y,0,-.16,.63,.66);
function paint(fn,W=2048,Hh=1024){const c=document.createElement('canvas');c.width=W;c.height=Hh;const x=c.getContext('2d'),im=x.createImageData(W,Hh),d=new THREE.Vector3();
  for(let j=0;j<Hh;j++){const th=(j+.5)/Hh*Math.PI,s=Math.sin(th),y=Math.cos(th);for(let i=0;i<W;i++){const ph=(i+.5)/W*Math.PI*2-Math.PI;d.set(Math.sin(ph)*s,y,Math.cos(ph)*s);const q=fn(d),o=(i+j*W)*4;im.data[o]=q[0];im.data[o+1]=q[1];im.data[o+2]=q[2];im.data[o+3]=255}}
  x.putImageData(im,0,0);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.flipY=false;t.anisotropy=8;t.wrapS=THREE.RepeatWrapping;return t}
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
function ball(R,depth,seg=96,rows=60){const P=[],U=[],I=[],d=new THREE.Vector3();
  for(let j=0;j<=rows;j++){const th=j/rows*Math.PI;for(let i=0;i<=seg;i++){const ph=i/seg*Math.PI*2-Math.PI;d.set(Math.sin(ph)*Math.sin(th),Math.cos(th),Math.cos(ph)*Math.sin(th));const k=depth(d);P.push(d.x*R.x*k,d.y*R.y*k,d.z*R.z*k);U.push(i/seg,j/rows)}}
  for(let j=0;j<rows;j++)for(let i=0;i<seg;i++){const a=j*(seg+1)+i,b=a+seg+1;if(j)I.push(a,b,a+1);if(j<rows-1)I.push(b,b+1,a+1)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(U,2));g.setIndex(I);g.computeVertexNormals();
  const n=g.attributes.normal;for(let j=0;j<=rows;j++){const a=j*(seg+1),b=a+seg,v=[n.getX(a)+n.getX(b),n.getY(a)+n.getY(b),n.getZ(a)+n.getZ(b)],l=Math.hypot(...v)||1;for(const q of[a,b])n.setXYZ(q,v[0]/l,v[1]/l,v[2]/l)}
  for(let i=0;i<=seg;i++){n.setXYZ(i,0,1,0);n.setXYZ(rows*(seg+1)+i,0,-1,0)}return g}
const headDepth=d=>1-.022*sm(.02,-.05,maskD(d));
const bodyDepth=d=>1+.05*sm(.2,-.8,d.y);
// point on head surface from front-plane coords
const onHead=(x,y,lift=0)=>{const z=Math.sqrt(Math.max(.02,1-x*x-y*y)),d=new THREE.Vector3(x,y,z),k=headDepth(d);const p=new THREE.Vector3(x*H.x*k,y*H.y*k,z*H.z*k),n=new THREE.Vector3(x/H.x,y/H.y,z/H.z).normalize();return{p:p.addScaledVector(n,lift),n}};
const face=(g,x,y,lift)=>{const{p,n}=onHead(x,y,lift);g.position.copy(p);g.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),n)};
const sph=(rx,ry,rz,a=28,b=18)=>new THREE.SphereGeometry(1,a,b).scale(rx,ry,rz);
const tube=(pts,r,seg=28)=>{const c=new THREE.CatmullRomCurve3(pts),t=new THREE.TubeGeometry(c,seg,r,10,false),e=[pts[0],pts.at(-1)].map(p=>new THREE.SphereGeometry(r,10,8).translate(p.x,p.y,p.z));return mergeGeometries([t,...e])};
const extr=(shape,depth,bev)=>new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:true,bevelThickness:bev,bevelSize:bev,bevelSegments:4,curveSegments:14}).translate(0,0,-depth/2);
const starShape=(R,r,n=4)=>{const s=new THREE.Shape(),p=[];for(let i=0;i<n*2;i++){const a=i/(n*2)*Math.PI*2+Math.PI/2,q=i%2?r:R;p.push([Math.cos(a)*q,Math.sin(a)*q])}s.moveTo(...p[0]);p.slice(1).forEach(q=>s.lineTo(...q));s.closePath();return s};
const heartShape=k=>{const s=new THREE.Shape();s.moveTo(0,-.95*k);s.bezierCurveTo(-.5*k,-.5*k,-1.05*k,-.1*k,-.95*k,.4*k);s.bezierCurveTo(-.85*k,.95*k,-.2*k,.95*k,0,.45*k);s.bezierCurveTo(.2*k,.95*k,.85*k,.95*k,.95*k,.4*k);s.bezierCurveTo(1.05*k,-.1*k,.5*k,-.5*k,0,-.95*k);return s};
const EYE=[.4,.11];

function scarf(body){
  const m=mat('scarf_grass',COLORS.scarf,.8),m2=mat('scarf_core',COLORS.scarfDark,.9);
  const rx=.9,rz=.845,grain=(L,w)=>new THREE.SphereGeometry(1,10,7).scale(L,w,w*.8);
  const at=(a,v)=>{const bulge=.055*Math.cos(v*1.25),p=new THREE.Vector3(Math.sin(a)*(rx+bulge),v*.115,Math.cos(a)*(rz+bulge));return p};
  const G=[],n=44,M=new THREE.Matrix4();
  for(let r=0;r<4;r++)for(let i=0;i<n;i++){const v=(r-1.5)/1.5,a=(i+(r%2)*.5)/n*Math.PI*2,p=at(a,v*.95);
    const T=new THREE.Vector3(Math.cos(a)*rx,0,-Math.sin(a)*rz).normalize(),N=new THREE.Vector3(Math.sin(a)/rx,v*.35,Math.cos(a)/rz).normalize(),Y=new THREE.Vector3().crossVectors(N,T).normalize();T.crossVectors(Y,N);
    const s=(r%2?1:-1)*.62,X=T.clone().multiplyScalar(Math.cos(s)).addScaledVector(Y,Math.sin(s)),Z=N,YY=new THREE.Vector3().crossVectors(Z,X);
    M.makeBasis(X,YY,Z).setPosition(p);G.push(grain(.082,.047).applyMatrix4(M))}
  const S=node('Scarf',body,[0,NECK_Y,0]);
  add('Scarf_Weave',mergeGeometries(G),m,S);
  const core=new THREE.TorusGeometry(1,.1,12,72).rotateX(Math.PI/2);core.scale(rx-.075,1.2,rz-.075);add('Scarf_Core',core,m2,S);
  const a=.5,p=at(a,0),t=node('ScarfTail',S,[p.x,-.02,p.z+.05]);t.rotation.set(0,a*.9,0);
  const Q=[];for(let r=0;r<4;r++)for(let i=0;i<8;i++){const g=grain(.068,.036);g.rotateZ((r%2?1:-1)*.9+0);g.translate((r-1.5)*.072,-.06-(i+(r%2)*.0)*.062,.05);Q.push(g)}
  for(let i=0;i<6;i++)Q.push(new THREE.CapsuleGeometry(.022,.07,4,8).translate((i-2.5)*.05,-.585,.045));
  add('ScarfTail_Weave',mergeGeometries(Q),m,t);
  add('ScarfTail_Core',new THREE.CapsuleGeometry(.12,.3,6,14).scale(1.12,1,.28).translate(0,-.27,.03),m2,t);
  add('Scarf_Knot',mergeGeometries([-.1,-.033,.033,.1].map((q,i)=>grain(.12,.05).rotateZ((i%2?1:-1)*.35).translate(0,q,0))),m,t).position.set(0,0,.075);
}
function wing(name,side,body){
  const w=node(name,body,[side*.86,1.32,.02]),s=side;
  // SDF: flat paddle with three soft finger-feathers
  const f=(x,y,z)=>{x*=s;let d=ell(x,y,z,[.1,-.3,0],[.2,.4,.27]);
    d=smin(d,cap(x,y,z,[.12,-.45,.1],[.17,-.64,.16],.14,.115),.09);d=smin(d,cap(x,y,z,[.12,-.48,-.02],[.18,-.72,-.02],.14,.12),.06);d=smin(d,cap(x,y,z,[.12,-.42,-.14],[.16,-.6,-.2],.125,.105),.06);return d};
  add(name+'_Mesh',mesh(f,[s>0?-.2:-.4,-.94,-.42],[s>0?.4:.2,.2,.42],.038),mat('vinyl_orange',COLORS.orange,.48),w);return w}
function foot(name,side,root){
  const g=node(name,root,[side*.36,0,.12]);
  const f=(x,y,z)=>{let d=cap(x,y,z,[0,.34,-.08],[0,.12,-.02],.13,.125);d=smin(d,ell(x,y,z,[0,.09,.05],[.19,.1,.2]),.08);
    for(const i of[-1,0,1])d=smin(d,ell(x,y,z,[i*.125,.085,.2-Math.abs(i)*.035],[.082,.085,.125]),.045);return Math.max(d,-y+.004)};
  add(name+'_Mesh',mesh(f,[-.27,-.04,-.27],[.27,.5,.4],.03),mat('feet_orange',COLORS.feet,.5),g);return g}

export function buildSetu(){
  const setu=new THREE.Group();setu.name='Setu';
  const root=node('Root',setu),body=node('Body',root);
  const O=hex(COLORS.orange),C=hex(COLORS.cap),K=hex(COLORS.mask),L=hex(COLORS.belly),px=.004;
  const bodyT=paint(d=>{let c=mix(O,hex('#EC6C1A'),sm(-.3,-1,d.y)*.6);return mix(c,L,sm(px,-px,bellyD(d)))},1024,512);
  const headT=paint(d=>{let c=mix(O,mix(C,hex('#FFC745'),sm(.4,1,d.y)),sm(px,-px,capD(d)));return mix(c,K,sm(px,-px,maskD(d)))});
  add('Body_Mesh',ball(B,bodyDepth,80,52),mat('vinyl_body','#ffffff',.48,{map:bodyT}),body).position.y=BODY_Y;
  scarf(body);wing('Wing_L',1,body);wing('Wing_R',-1,body);foot('Foot_L',1,root);foot('Foot_R',-1,root);
  const tail=node('Tail',body,[0,.72,-.8]);
  const tf=(x,y,z)=>{let d=1e3;for(const i of[-1,0,1])d=Math.min(d,1e3),d=smin(d,(()=>{const X=x-i*.0;return cap(X,y*1.35,z,[i*.05,0,.1],[i*.2,.16-Math.abs(i)*.04,-.46+Math.abs(i)*.06],.12,.1)})(),.06);return d};
  add('Tail_Mesh',mesh(tf,[-.38,-.2,-.66],[.38,.34,.3],.036).rotateX(.45),mat('vinyl_orange',COLORS.orange),tail);

  const head=node('Head',body,[0,NECK_Y,0]),hc=node('HeadCenter',head,[0,HEAD_Y-NECK_Y,0]);
  add('Head_Mesh',ball(H,headDepth),mat('vinyl_head','#ffffff',.46,{map:headT}),hc);
  const tuft=node('Tuft',hc,[0,.82,-.02]);
  const leaf=(x,y,z,a,L,w)=>{const c=Math.cos(a),n=Math.sin(a),X=x*c-y*n,Y=x*n+y*c;return smin(ell(X,Y,z,[0,L*.56,0],[w,L*.5,w*.82]),cap(X,Y,z,[0,-.06,0],[0,L*.5,0],w*.62,w*.8),.06)};
  const uf=(x,y,z)=>smin(smin(leaf(x,y,z,.1,.46,.115),leaf(x,y,z,-.8,.34,.088),.045),leaf(x,y,z,.92,.32,.084),.045);
  add('Tuft_Mesh',mesh(uf,[-.46,-.2,-.18],[.46,.58,.18],.03),mat('vinyl_yellow',COLORS.cap,.46),tuft);
  // --- eyes
  const gl={roughness:.08};
  for(const[s,q]of[['L',1],['R',-1]]){
    const E=node('Eye_'+s,hc);face(E,EYE[0]*q,EYE[1],-.012);E.rotation.z*=0;
    const open=node(`Eye_${s}_Open`,E);
    add(`Eye_${s}_White`,sph(.222,.258,.07,44,20),mat('eye_white',COLORS.eyeWhite,.25),open);
    const P=node(`Pupil_${s}`,open,[-.03*q,0,0]);
    add(`Pupil_${s}_Iris`,sph(.176,.206,.05,40,18).translate(0,0,.036),mat('eye_iris',COLORS.iris,.32),P);
    add(`Pupil_${s}_Core`,sph(.138,.164,.05,40,18).translate(0,.014,.056),mat('eye_pupil',COLORS.pupil,.32),P);
    add(`Pupil_${s}_Glint`,mergeGeometries([sph(.056,.064,.014,20,14).translate(.055,.085,.096),sph(.026,.03,.012,16,10).translate(-.065,-.08,.092)]),mat('eye_glint','#ffffff',.3,{emissive:'#ffffff',emissiveIntensity:.6}),P);
    const arc=(h,w=.17)=>{const pts=[];for(let i=0;i<=8;i++){const u=i/8*2-1;pts.push(new THREE.Vector3(u*w,h*(1-u*u)-h*.5,.035-.02*u*u))}return tube(pts,.034)};
    add(`Eye_${s}_Happy`,arc(.17),mat('face_line',COLORS.line,.5),E);
    add(`Eye_${s}_Closed`,arc(-.1),mat('face_line',COLORS.line),E);
    const lid=node(`Lid_${s}`,open,[0,0,-.004]);add(`Lid_${s}_Mesh`,new THREE.SphereGeometry(1,28,10,0,Math.PI*2,0,Math.PI*.4).scale(.243,.281,.132),mat('lid','#7C452F',.5),lid);
    const st=node(`Eye_${s}_Star`,E);add(`Eye_${s}_StarWhite`,sph(.222,.258,.07,44,20),mat('eye_white'),st);add(`Eye_${s}_StarShape`,extr(starShape(.165,.072),.02,.022).translate(0,0,.075),mat('eye_star','#F58A12',.35),st);
    add(`Eye_${s}_Heart`,extr(heartShape(.2),.04,.03).translate(0,0,.05),mat('eye_heart',COLORS.heart,.3),E);
    const br=node('Brow_'+s,hc);face(br,.36*q,.6,.012);add(`Brow_${s}_Mesh`,new THREE.CapsuleGeometry(.036,.15,6,12).rotateZ(Math.PI/2).scale(1,1,.8),mat('brow',COLORS.mask,.5),br);
    const bl=node('Blush_'+s,hc);face(bl,.57*q,-.2,-.012);add(`Blush_${s}_Mesh`,sph(.095,.058,.026,24,16),mat('blush',COLORS.blush,.6),bl);
  }
  // --- beak: upper and lower jaw, hinged at the back
  const bk=node('Beak',hc);{const{p}=onHead(0,-.1,-.06);bk.position.copy(p)}
  const jaw=(up)=>{const g=new THREE.SphereGeometry(1,40,28),p=g.attributes.position;
    for(let i=0;i<p.count;i++){let x=p.getX(i),y=p.getY(i),z=p.getZ(i);const u=(z+1)/2;const k=Math.pow(1-u,.62)*1.12*Math.pow(Math.max(u,0),.18);const r=Math.hypot(x,y)||1;x=x/r*k;y=y/r*k;
      if(up?y<0:y>0)y*=.04;const w=up?.215:.175,h=up?.175:.115;let Z=u*(up?.44:.33);p.setXYZ(i,x*w,y*h+.05*x*x-(up?.075*u*u:.03*u*u)*1.1+(up?0:.0),Z)}
    p.needsUpdate=true;g.computeVertexNormals();return g};
  add('Beak_Upper',jaw(true),mat('beak',COLORS.beak,.38),bk);
  const J=node('Jaw',bk,[0,-.012,.03]);add('Beak_Lower',jaw(false),mat('beak_lower','#A8480C',.42),J);
  add('Tongue',sph(.09,.022,.12,20,12).translate(0,.012,.12),mat('tongue',COLORS.tongue,.4),J);
  const mi=node('MouthInside',bk,[0,-.02,.035]);add('Mouth_Mesh',sph(.15,.1,.07,24,16),mat('mouth',COLORS.beakIn,.7),mi);
  // --- effects, hidden by default (scale 0)
  const fx1=node('Fx_Sparkles',root),sg=[[1.35,2.55,.2,.16],[-1.38,2.35,.2,.13],[1.55,1.95,.1,.085],[-1.2,2.85,0,.08]].map(([x,y,z,k])=>extr(starShape(k,k*.36),.02,.02).translate(x,y,z));add('Fx_Sparkles_Mesh',mergeGeometries(sg),mat('fx_gold',COLORS.star,.35),fx1);
  const z=(x,y,k)=>tube([[-1,1],[0,1],[1,1]].map(q=>new THREE.Vector3(x+q[0]*k,y+q[1]*k,.2)),k*.24,6);
  const zz=(x,y,k)=>mergeGeometries([[[-1,1],[1,1]],[[1,1],[-1,-1]],[[-1,-1],[1,-1]]].map(([a,b])=>tube([new THREE.Vector3(x+a[0]*k,y+a[1]*k,.2),new THREE.Vector3(x+(a[0]+b[0])/2*k,y+(a[1]+b[1])/2*k,.2),new THREE.Vector3(x+b[0]*k,y+b[1]*k,.2)],k*.24,6)));
  const f2=node('Fx_Zzz',root);[[1.0,2.62,.14],[1.32,2.92,.105],[1.55,3.17,.075]].forEach((q,i)=>{const n=node('Fx_Z'+(i+1),f2,[q[0],q[1],0]);add(`Fx_Z${i+1}_Mesh`,zz(0,0,q[2]),mat('fx_clay','#C2491A',.5),n)});
  const f3=node('Fx_Question',root,[1.12,2.85,.2]);add('Fx_Question_Mesh',mergeGeometries([tube([[-.13,.12],[-.09,.24],[.03,.28],[.14,.2],[.12,.07],[.01,-.02],[0,-.13]].map(q=>new THREE.Vector3(...q,0)),.045),new THREE.SphereGeometry(.055,14,10).translate(0,-.28,0)]),mat('fx_clay'),f3);
  const f4=node('Fx_Dots',root,[1.05,2.75,.2]);[0,1,2].forEach(i=>{const n=node('Fx_Dot'+(i+1),f4,[i*.2,i*.05,0]);add(`Fx_Dot${i+1}_Mesh`,new THREE.SphereGeometry(.065,18,14),mat('fx_clay'),n)});
  const f5=node('Fx_Sound',root,[-1.12,2.0,.1]);[0,1,2].forEach(i=>{const n=node('Fx_Wave'+(i+1),f5),r=.14+i*.14,pts=[];for(let k=0;k<=8;k++){const a=Math.PI+(k/8-.5)*1.5;pts.push(new THREE.Vector3(Math.cos(a)*r,Math.sin(a)*r,0))}add(`Fx_Wave${i+1}_Mesh`,tube(pts,.03,16),mat('fx_clay'),n)});
  const f6=node('Fx_Hearts',root);add('Fx_Hearts_Mesh',mergeGeometries([[1.2,2.65,.13],[-1.22,2.5,.1],[1.42,2.25,.07]].map(([x,y,k])=>extr(heartShape(k),.03,.02).translate(x,y,.1))),mat('eye_heart'),f6);
  setu.traverse(o=>{o.userData={};if(o.isMesh){const g=o.geometry;if(!o.material.map&&g.attributes.uv)g.deleteAttribute('uv')}});
  return setu}
