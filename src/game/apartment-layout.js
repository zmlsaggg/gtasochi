// Pure deterministic layouts and collision; shared by the interior renderer and tests.
export function apartmentPlan(building,number){
 let seed=2166136261;for(const c of `${building}:${number}`)seed=Math.imul(seed^c.charCodeAt(0),16777619)>>>0;
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 return {number,layout:Math.floor(random()*3),wall:[0xd7d1bd,0xbacbc4,0xd5c3b5,0xc3c6d4][Math.floor(random()*4)],wood:[0x816343,0x654e3f,0xa18b68][Math.floor(random()*3)],fabric:[0x597a72,0x95685f,0x596c89,0x8a805a][Math.floor(random()*4)],rug:random()>.5,resident:random()<.8?(random()<.5?'sleep':'tv'):'away',female:random()<.5};
}
export function doorBlocks(x,z,door,radius=.3){
 const angle=door.angle??0,dx=x-door.x,dz=z-door.z,c=Math.cos(angle),s=Math.sin(angle),along=dx*c-dz*s,across=dx*s+dz*c;
 return along>-radius&&along<(door.width??1.1)+radius&&Math.abs(across)<radius+.045;
}
export function interiorWalkable(x,z,colliders,doors,radius=.3){
 if(x< -14+radius||x>14-radius||z<radius||z>16-radius)return false;
 for(const b of colliders)if(x>b.x-b.w/2-radius&&x<b.x+b.w/2+radius&&z>b.z-b.d/2-radius&&z<b.z+b.d/2+radius)return false;
 for(const d of doors)if(doorBlocks(x,z,d,radius))return false;
 return true;
}
export function buildingEntrance(building,canStand){
 const points=building.pts;if(!points||points.length<3)return null;const cx=points.reduce((n,p)=>n+p.x,0)/points.length,cz=points.reduce((n,p)=>n+p.z,0)/points.length;
 for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length],dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);if(length<3)continue;
  const x=(a.x+b.x)/2,z=(a.z+b.z)/2;let nx=-dz/length,nz=dx/length;if(nx*(x-cx)+nz*(z-cz)<0){nx=-nx;nz=-nz;}
  // Only an exterior standing point that actually passes city collision checks is eligible.
  if(canStand(x+nx*1.25,-z-nz*1.25)&&canStand(x+nx*1.6,-z-nz*1.6))return {x,z,nx,nz,yaw:Math.atan2(nx,nz),outside:{x:x+nx*1.6,y:-z-nz*1.6},building};
 }return null;
}
