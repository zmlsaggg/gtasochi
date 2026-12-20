import {pointInFootprint} from './map-style.js';
/** Deterministic bounded furnishing of a REAL mapped green polygon, not a fictional park label. */
export function planPark(points,seed=1,blocked=()=>false,low=false){
 const result={trees:[],bushes:[],paths:[],fences:[]};if(points.length<3)return result;
 let state=seed>>>0;const random=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 const xs=points.map(p=>p.x),zs=points.map(p=>p.z),x0=Math.min(...xs),x1=Math.max(...xs),z0=Math.min(...zs),z1=Math.max(...zs);
 const valid=(x,z,margin=1)=>{if(!pointInFootprint({x,z},points)||blocked(x,z))return false;for(const [dx,dz]of [[margin,0],[-margin,0],[0,margin],[0,-margin]])if(!pointInFootprint({x:x+dx,z:z+dz},points)||blocked(x+dx,z+dz))return false;return true;};
 // A short cross-path only where its entire sampled corridor stays inside the mapped polygon.
 const cx=(x0+x1)/2,cz=(z0+z1)/2;
 for(const horizontal of [true,false]){let start=null,last=null;const length=horizontal?x1-x0:z1-z0,steps=Math.min(120,Math.ceil(length/3));
  for(let i=0;i<=steps;i++){const t=i/Math.max(1,steps),p={x:horizontal?x0+(x1-x0)*t:cx,z:horizontal?cz:z0+(z1-z0)*t};if(valid(p.x,p.z,1.2)){start??=p;last=p;}else if(start&&last){if(Math.hypot(last.x-start.x,last.z-start.z)>5)result.paths.push([start,last]);start=last=null;}}if(start&&last&&Math.hypot(last.x-start.x,last.z-start.z)>5)result.paths.push([start,last]);
 }
 const nearPath=(x,z)=>result.paths.some(([a,b])=>{const dx=b.x-a.x,dz=b.z-a.z,t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)));return Math.hypot(x-a.x-dx*t,z-a.z-dz*t)<2.3;});
 const placed=[];
 for(let i=0;i<400&&result.trees.length<(low?14:32);i++){const x=x0+(x1-x0)*random(),z=z0+(z1-z0)*random();if(!valid(x,z,2)||nearPath(x,z)||placed.some(p=>Math.hypot(p.x-x,p.z-z)<4.8))continue;const p={x,z,height:4+random()*5,conifer:random()<.25};placed.push(p);result.trees.push(p);}
 for(let i=0;i<200&&result.bushes.length<(low?16:36);i++){const x=x0+(x1-x0)*random(),z=z0+(z1-z0)*random();if(valid(x,z,1)&&!nearPath(x,z)&&!placed.some(p=>Math.hypot(p.x-x,p.z-z)<2.2))result.bushes.push({x,z,height:.6+random()*.6});}
 // Partial low fence segments, with wide access gaps; never seal the park boundary.
 for(let i=0;i<points.length&&result.fences.length<12;i++){const a=points[i],b=points[(i+1)%points.length],dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);if(length<12)continue;
  for(let d=3;d<Math.min(length-4,80)&&result.fences.length<12;d+=12){const t=d/length,u=Math.min(length-4,d+5)/length,p={x:a.x+dx*t,z:a.z+dz*t},q={x:a.x+dx*u,z:a.z+dz*u};if(!blocked(p.x,p.z)&&!blocked(q.x,q.z))result.fences.push([p,q]);}
 }
 return result;
}
