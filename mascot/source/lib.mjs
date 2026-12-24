import {build} from 'esbuild';import {chromium} from 'playwright-core';import http from 'http';import fs from 'fs';import path from 'path';import {fileURLToPath} from 'url';
export const here=path.dirname(fileURLToPath(import.meta.url)),kit=path.join(here,'..','setu-mascot-kit');
const limit=(p,ms)=>Promise.race([p,new Promise((_,j)=>setTimeout(()=>j(Error('render timed out')),ms))]);
// Reopens Chrome and redoes the frame if the graphics driver drops the context, so a bad frame is never saved.
export async function studio(){let s=await again(open),loaded=false;
  return{get page(){return s.page},load:async()=>{loaded=true;return s.load()},frame:o=>again(async i=>{if(i>1){await s.close().catch(()=>{});s=await open();if(loaded)await s.load()}return s.frame(o)}),close:()=>s.close()}}
async function again(f,tries=5){for(let i=1;;i++)try{return await f(i)}catch(e){if(i>=tries)throw e;console.error('retry:',e.message.split('\n')[0]);await new Promise(r=>setTimeout(r,1500))}}
async function open(){await build({entryPoints:[path.join(here,'src/studio.js')],bundle:true,format:'iife',outfile:path.join(here,'.build/studio.js'),logLevel:'error'});
  const srv=http.createServer((q,r)=>{const u=q.url.split('?')[0];if(u==='/'){r.setHeader('content-type','text/html');return r.end('<body style="margin:0"><script src="/studio.js"></script>')}
    const f=u==='/studio.js'?path.join(here,'.build/studio.js'):u==='/setu.glb'?path.join(kit,'3d/setu.glb'):null;if(!f||!fs.existsSync(f)){r.statusCode=404;return r.end()}fs.createReadStream(f).pipe(r)});await new Promise(k=>srv.listen(0,'127.0.0.1',k));
  const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=d3d11','--ignore-gpu-blocklist','--enable-gpu']});const page=await b.newPage();page.on('pageerror',e=>console.error('PAGE',e.message));page.on('console',m=>{if(m.type()==='error'&&!/404|WebGLProgram/.test(m.text()))console.error(m.text())});
  page.setDefaultTimeout(20000);await page.goto(`http://127.0.0.1:${srv.address().port}/`);await page.waitForFunction('window.ready');
  return{page,load:()=>page.evaluate(()=>api.load('/setu.glb?'+Date.now())),frame:async o=>Buffer.from(await limit(page.evaluate(o=>api.frame(o),o),30000),'base64'),close:async()=>{await b.close();srv.close()}}}
