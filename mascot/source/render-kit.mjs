// node render-kit.mjs stills | clips <name...>
import {studio,kit} from './lib.mjs';import fs from 'fs';import path from 'path';
const [mode,...names]=process.argv.slice(2),s=await studio();await s.load();const meta=await s.page.evaluate(()=>api.meta());
const put=async(f,o)=>{const p=path.join(kit,f);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,await s.frame(o))};
if(mode==='stills'){
  for(const e of meta.expressions)await put(`expressions/png/setu-${e}.png`,{clip:'face_'+e,n:96});
  for(const[k,yaw]of Object.entries({front:0,'three-quarter-left':.6,'three-quarter-right':-.6,side:-1.571,back:3.1416}))await put(`turnaround/setu-${k}.png`,{yaw,n:96});
  await put('hero/setu-hero.png',{clip:'wave',t:1.05,yaw:-.12,w:2048,h:2048,n:96});
  for(const e of['neutral','happy','listening','thinking','sorry'])await put(`avatars/setu-head-${e}.png`,{clip:'face_'+e,n:96,dist:6.7,ty:2.12,pitch:.03,shadow:false,fx:false});
}else for(const c of names){const N=Math.round(meta.clips[c].duration*25);fs.mkdirSync(`.build/frames/${c}`,{recursive:true});for(let i=0;i<N;i++)fs.writeFileSync(`.build/frames/${c}/${String(i).padStart(3,'0')}.png`,await s.frame({clip:c,t:i/25,w:512,h:512,n:28}))}
await s.close();console.log('done',mode,names.join(' '));process.exit(0)
