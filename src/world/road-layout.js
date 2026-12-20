// Shared, pure geometry helpers. Continuous world-metre UVs never restart at chunk borders.
export const roadUV=(x,z)=>[x/7,z/7];
export function dashIntervals(length,offset=0,period=12,dash=4.2){
 const phase=((offset%period)+period)%period,result=[];
 for(let start=-phase;start<length;start+=period){const a=Math.max(0,start),b=Math.min(length,start+dash);if(b-a>.05)result.push([a,b]);}return result;
}
export function clipRoad(a,b,x0,z0,x1,z1){
 let lo=0,hi=1;const dx=b.x-a.x,dz=b.z-a.z;
 for(const [p,q]of [[-dx,a.x-x0],[dx,x1-a.x],[-dz,a.z-z0],[dz,z1-a.z]]){if(Math.abs(p)<1e-10){if(q<0)return null;continue;}const t=q/p;if(p<0)lo=Math.max(lo,t);else hi=Math.min(hi,t);if(lo>hi)return null;}
 return [{x:a.x+dx*lo,z:a.z+dz*lo},{x:a.x+dx*hi,z:a.z+dz*hi}];
}
