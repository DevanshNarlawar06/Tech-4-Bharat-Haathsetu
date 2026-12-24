import {build} from 'esbuild';import fs from 'fs';import {kit,here} from './lib.mjs';
const r=await build({entryPoints:[here+'/src/viewer.js'],bundle:true,minify:true,format:'esm',write:false,nodePaths:[here+'/node_modules']});
const js=r.outputFiles[0].text.replace(/<\/script/g,'<\\/script'),g=fs.readFileSync(kit+'/3d/setu.glb').toString('base64');
fs.writeFileSync(kit+'/preview.html',`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Setu preview</title>
<style>*{box-sizing:border-box}body{margin:0;min-height:100dvh;background:#FBF7F2;color:#2A1611;font:16px/1.5 Mukta,system-ui,sans-serif;display:grid;grid-template-columns:minmax(0,1fr) 340px}
canvas{width:100%;height:100dvh;display:block;cursor:grab;touch-action:pan-y}aside{padding:32px 24px;background:#F5EDE4;overflow:auto;max-height:100dvh}h1{font-size:28px;line-height:1.2;margin:0 0 4px}h2{font-size:16px;margin:28px 0 10px}p{margin:0;color:#6E5B53}
div{display:flex;flex-wrap:wrap;gap:8px}button{font:inherit;min-height:44px;padding:0 14px;border:1px solid #d9c7b6;border-radius:10px;background:#FBF7F2;color:#2A1611;cursor:pointer}button:hover{border-color:#C2491A}button[aria-pressed=true]{background:#C2491A;border-color:#C2491A;color:#fff}button:focus-visible{outline:3px solid #2A1611;outline-offset:2px}
@media(max-width:760px){body{display:block}canvas{height:56dvh}aside{max-height:none;padding:20px 16px}}</style>
<canvas aria-label="Setu in 3D"></canvas><aside><h1>Setu</h1><p>Playing: <span id="now"></span>. Drag to turn, double-click to face front.</p><h2>Motions</h2><div id="moves"></div><h2>Faces</h2><div id="faces"></div></aside>
<script type="text/plain" id="glb">${g}</script><script type="module">${js}</script></html>`);
console.log('preview',(fs.statSync(kit+'/preview.html').size/1e6).toFixed(1),'MB');process.exit(0)
