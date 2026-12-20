// Analytic upright capsule hit test, in renderer XYZ metres. Independent of actor visual LOD.
export function rayCapsule(origin,direction,base,radius=.32,height=1.75,maxDistance=150){
 const bottom=base.y+radius,top=base.y+height-radius;
 const ox=origin.x-base.x,oz=origin.z-base.z,dx=direction.x,dy=direction.y,dz=direction.z;
 let nearest=Infinity;
 const accept=t=>{if(t>=0&&t<=maxDistance)nearest=Math.min(nearest,t)};
 const a=dx*dx+dz*dz,b=2*(ox*dx+oz*dz),c=ox*ox+oz*oz-radius*radius;
 if(a>1e-12){const det=b*b-4*a*c;if(det>=0)for(const t of [(-b-Math.sqrt(det))/(2*a),(-b+Math.sqrt(det))/(2*a)]){const y=origin.y+dy*t;if(y>=bottom&&y<=top)accept(t);}}
 for(const y of [bottom,top]){
  const oy=origin.y-y,b=2*(ox*dx+oy*dy+oz*dz),c=ox*ox+oy*oy+oz*oz-radius*radius,det=b*b-4*c;
  if(det>=0)accept((-b-Math.sqrt(det))/2);
 }
 return Number.isFinite(nearest)?nearest:null;
}
export function closestShotTarget(peds,origin,direction,range,heightAt){
 let target=null,distance=range;
 for(const ped of peds){
  if(ped.dead)continue;
  // Recovering victims remain damageable at ground level, not an upright invisible capsule.
  const down=ped.down>0;
  const t=rayCapsule(origin,direction,{x:ped.x,y:heightAt(ped),z:-ped.y},down?.24:.32,(down?.55:1.75)*(ped.build?.scale??1),distance);
  if(t!==null&&t<distance){target=ped;distance=t;}
 }
 return {target,distance};
}
