// Gameplay injury model, not a medical simulation. Moving vehicles impart momentum instead of a lateral depenetration.
export function knockPedestrian(ped,vehicle){
 if(ped.down>0)return false;
 const vx=vehicle.vx??0,vy=vehicle.vy??0,speed=Math.hypot(vx,vy);
 if(speed<1.8)return false;
 ped.down=2.2;ped.dead=speed>=16;ped.deadAge=0;ped.injured=true;
 ped.flipX=vx/(speed||1);ped.flipY=vy/(speed||1);
 ped.hitBy={vx,vy,speed};return true;
}
