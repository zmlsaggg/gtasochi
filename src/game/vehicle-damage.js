/** Bounded arcade damage, independent of render LOD. Not a soft-body solver. */
export function damageVehicle(car,energy,zone='body'){
 if(!Number.isFinite(energy)||energy<=0||car.destroyed)return false;
 car.damage=Math.min(1,(car.damage??0)+energy);
 if(zone==='glass'||energy>.18)car.glassBroken=true;
 if(zone==='tank')car.tankDamage=(car.tankDamage??0)+energy;
 if((car.tankDamage??0)>=.65||car.damage>=1){car.destroyed=true;car.glassBroken=true;car.undamagedSpeed=car.speed;car.cruise=0;car.speed=0;car.explosionAge=0;return true;}
 return false;
}
export function vehicleHitZone(local){return local.y> .85?'glass':local.z<-.85&&Math.abs(local.x)>.45?'tank':'body';}
/** Vertical support cannot jump to a different overhead bridge after a horizontal shunt. */
export function stableTrafficHeight(previous,target,dt=1/30){
 if(!Number.isFinite(previous))return target;
 return previous+Math.max(-6*dt,Math.min(6*dt,target-previous));
}
