export function smoothAngle(current,target,rate,dt){return current+Math.atan2(Math.sin(target-current),Math.cos(target-current))*(1-Math.exp(-rate*Math.max(0,dt)));}
export function footVelocity(x,y,forward,side,yaw,speed,dt){
 const magnitude=Math.hypot(forward,side), divisor=Math.max(1,magnitude);
 const f=forward/divisor,s=side/divisor;
 const targetX=(Math.cos(yaw)*f+Math.sin(yaw)*s)*speed;
 const targetY=(Math.sin(yaw)*f-Math.cos(yaw)*s)*speed;
 const ease=1-Math.exp(-(magnitude>.02?9:13)*Math.min(.05,Math.max(0,dt)));
 return {x:x+(targetX-x)*ease,y:y+(targetY-y)*ease};
}
