// Tunable gameplay health, not a medical/ballistics simulation.
export function createVitals(){return {health:100,armor:0,stamina:100,dead:false,deathTime:0,hurt:0,cooldown:0,cause:''}}
export function damageVitals(v,amount,cause='Урон'){
 if(v.dead||v.cooldown>0||!Number.isFinite(amount)||amount<=0)return false;
 const absorbed=Math.min(v.armor,amount*.6);v.armor-=absorbed;v.health=Math.max(0,v.health-amount+absorbed);v.hurt=1;v.cooldown=.6;v.cause=cause;
 if(v.health===0){v.dead=true;v.deathTime=0;}return true;
}
export function tickVitals(v,dt,sprinting=false){
 const t=Math.max(0,Math.min(.1,dt));v.hurt=Math.max(0,v.hurt-t*1.7);v.cooldown=Math.max(0,v.cooldown-t);
 v.stamina=Math.max(0,Math.min(100,v.stamina+t*(sprinting?-22:15)));if(v.dead)v.deathTime+=t;
}
export function woundPedestrian(ped,damage,direction){
 if(ped.dead||!Number.isFinite(damage)||damage<=0)return false;
 ped.health=Math.max(0,(ped.health??100)-damage);ped.injured=true;ped.flee=Math.max(ped.flee??0,8);ped.idle=0;
 ped.fvx=(ped.fvx??0)+direction.x*1.5;ped.fvy=(ped.fvy??0)-direction.z*1.5;
 if(ped.health<=0||damage>=32||ped.health<30){
  ped.dead=ped.health<=0;ped.deadAge=0;ped.down=Math.max(.1,ped.down??0);ped.flipX=direction.x;ped.flipY=-direction.z;
  // A bullet reaction is a collapse, not a 150 km/h bumper launching a person.
  ped.hitBy={vx:direction.x*3,vy:-direction.z*3,speed:3};
  if(ped.dead&&ped.rag)ped.rag.restFor=Infinity;
 }
 return true;
}
