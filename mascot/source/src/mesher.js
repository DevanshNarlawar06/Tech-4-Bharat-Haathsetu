// Small SDF toolkit + surface-nets mesher, so soft organic parts need no 3D editor.
import * as THREE from 'three';
export const smin=(a,b,k)=>{const h=Math.max(k-Math.abs(a-b),0)/k;return Math.min(a,b)-h*h*k*.25};
export const ell=(x,y,z,c,r)=>{const a=(x-c[0])/r[0],b=(y-c[1])/r[1],d=(z-c[2])/r[2];const k0=Math.hypot(a,b,d);
  const k1=Math.hypot(a/r[0],b/r[1],d/r[2]);return k1<1e-6?-Math.min(...r):k0*(k0-1)/k1};
export const cap=(x,y,z,a,b,ra,rb)=>{const ba=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],pa=[x-a[0],y-a[1],z-a[2]];
  const t=Math.min(1,Math.max(0,(pa[0]*ba[0]+pa[1]*ba[1]+pa[2]*ba[2])/(ba[0]**2+ba[1]**2+ba[2]**2)));
  return Math.hypot(pa[0]-ba[0]*t,pa[1]-ba[1]*t,pa[2]-ba[2]*t)-(ra+(rb-ra)*t)};
export function mesh(f,min,max,step){
  const n=[0,1,2].map(i=>Math.ceil((max[i]-min[i])/step)+1),[nx,ny,nz]=n,id=(i,j,k)=>i+nx*(j+ny*k);
  const v=new Float32Array(nx*ny*nz);
  for(let k=0;k<nz;k++)for(let j=0;j<ny;j++)for(let i=0;i<nx;i++)v[id(i,j,k)]=f(min[0]+i*step,min[1]+j*step,min[2]+k*step);
  const cell=new Int32Array(nx*ny*nz).fill(-1),P=[],N=[],I=[];
  const C=[[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]];
  const E=[[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
  for(let k=0;k<nz-1;k++)for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
    const d=C.map(c=>v[id(i+c[0],j+c[1],k+c[2])]);let s=[0,0,0],m=0;
    for(const[a,b]of E)if((d[a]<0)!==(d[b]<0)){const t=d[a]/(d[a]-d[b]);for(let q=0;q<3;q++)s[q]+=C[a][q]+(C[b][q]-C[a][q])*t;m++}
    if(!m)continue;
    let p=[min[0]+(i+s[0]/m)*step,min[1]+(j+s[1]/m)*step,min[2]+(k+s[2]/m)*step],g;const e=step*.3;
    for(let it=0;it<3;it++){g=[f(p[0]+e,p[1],p[2])-f(p[0]-e,p[1],p[2]),f(p[0],p[1]+e,p[2])-f(p[0],p[1]-e,p[2]),f(p[0],p[1],p[2]+e)-f(p[0],p[1],p[2]-e)].map(q=>q/(2*e));
      const l2=g[0]**2+g[1]**2+g[2]**2||1,dd=Math.max(-step*.5,Math.min(step*.5,f(...p)/l2));if(it<2)p=p.map((q,w)=>q-dd*g[w])}
    const l=Math.hypot(...g)||1;cell[id(i,j,k)]=P.length/3;P.push(...p);N.push(g[0]/l,g[1]/l,g[2]/l)}
  const quad=(a,b,c,d,fl)=>{fl?I.push(a,c,b,a,d,c):I.push(a,b,c,a,c,d)};
  for(let k=1;k<nz-1;k++)for(let j=1;j<ny-1;j++)for(let i=1;i<nx-1;i++){const s=v[id(i,j,k)]<0;
    if(s!==(v[id(i+1,j,k)]<0))quad(cell[id(i,j-1,k-1)],cell[id(i,j,k-1)],cell[id(i,j,k)],cell[id(i,j-1,k)],!s);
    if(s!==(v[id(i,j+1,k)]<0))quad(cell[id(i-1,j,k-1)],cell[id(i-1,j,k)],cell[id(i,j,k)],cell[id(i,j,k-1)],!s);
    if(s!==(v[id(i,j,k+1)]<0))quad(cell[id(i-1,j-1,k)],cell[id(i,j-1,k)],cell[id(i,j,k)],cell[id(i-1,j,k)],!s)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setIndex(I);return g}
