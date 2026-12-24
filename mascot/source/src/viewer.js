import {SetuPlayer} from '../../setu-mascot-kit/code/setu-player.js';
const b=Uint8Array.from(atob(document.getElementById('glb').textContent.trim()),c=>c.charCodeAt(0)).buffer;
const p=new SetuPlayer(document.querySelector('canvas'));window.setu=p;
const names=await p.load(b);const say=document.getElementById('now');
for(const n of names){const f=n.startsWith('face_'),e=document.createElement('button');e.textContent=f?n.slice(5):n;e.dataset.n=n;e.onclick=()=>p.play(n);document.getElementById(f?'faces':'moves').append(e)}
setInterval(()=>{if(say.textContent!==p.current){say.textContent=p.current;document.querySelectorAll('button').forEach(e=>e.setAttribute('aria-pressed',e.dataset.n===p.current))}},80);
let d=null;const c=p.canvas;c.onpointerdown=e=>{d=e.clientX;c.setPointerCapture(e.pointerId)};c.onpointermove=e=>{if(d!==null){p.pivot.rotation.y+=(e.clientX-d)*.01;d=e.clientX}};c.onpointerup=c.onpointercancel=()=>d=null;c.ondblclick=()=>p.pivot.rotation.y=0;
document.body.dataset.ready=1;
