import {studio,kit} from './lib.mjs';import fs from 'fs';import v from 'gltf-validator';
const s=await studio();fs.mkdirSync(kit+'/3d',{recursive:true});const b=Buffer.from(await s.page.evaluate(()=>api.exportGLB()),'base64');fs.writeFileSync(kit+'/3d/setu.glb',b);await s.close();
const r=await v.validateBytes(new Uint8Array(b));console.log((b.length/1e6).toFixed(2)+' MB',JSON.stringify(r.issues,null,0).slice(0,900));console.log(r.info.totalTriangleCount,'tris',r.info.animationCount,'anims',r.info.drawCallCount,'draws');process.exit(0)
