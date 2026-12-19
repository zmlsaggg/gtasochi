/** @type {Record<number,{capacity:number,reserve:number,reload:number,speed:number,pellets:number,spread:number}>} */
export const FIREARMS={
  3:{capacity:12,reserve:120,reload:1.35,speed:340,pellets:1,spread:.004},
  4:{capacity:30,reserve:240,reload:1.8,speed:390,pellets:1,spread:.015},
  5:{capacity:30,reserve:210,reload:2.1,speed:715,pellets:1,spread:.01},
  6:{capacity:120,reserve:480,reload:3.4,speed:800,pellets:1,spread:.022},
  7:{capacity:6,reserve:48,reload:2.5,speed:360,pellets:8,spread:.07}
};
export function newMagazine(index){const d=FIREARMS[index];return d?{rounds:d.capacity,reserve:d.reserve,reloadLeft:0}:null}
export function beginReload(state,index){const d=FIREARMS[index];if(!d||state.reloadLeft||state.rounds===d.capacity||!state.reserve)return false;state.reloadLeft=d.reload;return true}
export function tickMagazine(state,index,dt){
 if(state.reloadLeft<=0)return;
 state.reloadLeft=Math.max(0,state.reloadLeft-Math.max(0,dt));
 if(!state.reloadLeft){const count=Math.min(FIREARMS[index].capacity-state.rounds,state.reserve);state.rounds+=count;state.reserve-=count;}
}
export function consumeRound(state){if(state.reloadLeft>0||state.rounds<=0)return false;state.rounds--;return true}
/** Swept ballistic segments, max 120Hz; caller provides nearest wall/actor collision for each segment. */
export function advanceBullet(bullet,dt,query){
 let left=Math.min(Math.max(0,dt),.1);
 while(left>1e-8&&bullet.alive){
  const t=Math.min(left,1/120),from={...bullet.position};
  const next={x:from.x+bullet.velocity.x*t,y:from.y+bullet.velocity.y*t-4.905*t*t,z:from.z+bullet.velocity.z*t};
  bullet.velocity.y-=9.81*t;
  const dx=next.x-from.x,dy=next.y-from.y,dz=next.z-from.z,length=Math.hypot(dx,dy,dz);
  if(length<1e-9){bullet.alive=false;break;}
  const reach=Math.min(length,bullet.remaining),direction={x:dx/length,y:dy/length,z:dz/length};
  const hit=query(from,direction,reach);
  const distance=hit?Math.min(reach,Math.max(0,hit.distance)):reach;
  bullet.position={x:from.x+direction.x*distance,y:from.y+direction.y*distance,z:from.z+direction.z*distance};
  bullet.remaining-=distance;
  if(hit||bullet.remaining<.001)bullet.alive=false;
  left-=t;
 }
 return bullet.alive;
}
