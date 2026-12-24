// Turns poses into standard glTF animation clips by sampling them at 30 fps.
import * as THREE from 'three';
import {CLIPS,EXPRESSIONS,applyPose} from './poses.js';
export function bakeClips(setu,fps=30){const nodes=[];applyPose(setu,{});setu.traverse(o=>{if(!o.isMesh||/Eye_._(Happy|Closed|Heart)|Beak_Upper/.test(o.name))nodes.push(o)});
  const make=(name,d,f,N)=>{const t=[],rec=nodes.map(()=>({p:[],q:[],s:[]}));for(let i=0;i<=N;i++){const tt=d*i/N;t.push(tt);applyPose(setu,f(tt===d&&CLIPS[name]?.loop?0:tt));nodes.forEach((o,k)=>{const r=rec[k],Q=o.quaternion.clone();if(i){const l=r.q.slice(-4);if(l[0]*Q.x+l[1]*Q.y+l[2]*Q.z+l[3]*Q.w<0)Q.set(-Q.x,-Q.y,-Q.z,-Q.w)}r.p.push(...o.position);r.q.push(Q.x,Q.y,Q.z,Q.w);r.s.push(...o.scale)})}
    const tr=[];nodes.forEach((o,k)=>{const vary=(a,w)=>a.some((v,i)=>abs(v-a[i%w])>1e-5),base=rest.get(o),r=rec[k];
      const add=(a,w,prop,C,b)=>{const moved=b.some((v,i)=>abs(v-a[i])>1e-5);if(vary(a,w))tr.push(new C(o.name+'.'+prop,t,a));else if(moved||USED.has(o.name+prop))tr.push(new C(o.name+'.'+prop,[0,d],[...a.slice(0,w),...a.slice(0,w)]))};
      add(r.p,3,'position',THREE.VectorKeyframeTrack,base.p);add(r.q,4,'quaternion',THREE.QuaternionKeyframeTrack,base.q);add(r.s,3,'scale',THREE.VectorKeyframeTrack,base.s)});
    return new THREE.AnimationClip(name,d,tr)};
  const abs=Math.abs,rest=new Map(nodes.map(o=>[o,{p:[...o.position],q:[o.quaternion.x,o.quaternion.y,o.quaternion.z,o.quaternion.w],s:[...o.scale]}]));
  const all=[...Object.entries(CLIPS).map(([n,c])=>[n,c.d,c.f,Math.round(c.d*fps)]),...Object.entries(EXPRESSIONS).map(([n,e])=>['face_'+n,1,()=>e,1])];
  // two passes: any channel touched by one clip is written in all, so switching clips never leaves a stale pose
  const USED=new Set();for(const a of all)make(...a).tracks.forEach(k=>{const i=k.name.lastIndexOf('.');USED.add(k.name.slice(0,i)+k.name.slice(i+1))});
  const out=all.map(a=>make(...a));applyPose(setu,{});return out}
