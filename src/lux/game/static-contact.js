import {VEHICLE_BOX} from './vehicles.js'
export const CAR_HULL=VEHICLE_BOX.car
export const HULL_REACH=Math.hypot(CAR_HULL.halfL,CAR_HULL.halfW)
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
export function hullCorners(car){
 const c=Math.cos(car.heading),s=Math.sin(car.heading)
 return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([f,t])=>[car.x+c*f*CAR_HULL.halfL-s*t*CAR_HULL.halfW,car.y+s*f*CAR_HULL.halfL+c*t*CAR_HULL.halfW])
}
function inside(x,y,points){let hit=false;for(let i=0,j=points.length-1;i<points.length;j=i++){const a=points[i],b=points[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])hit=!hit}return hit}
function nearest(x,y,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],t=clamp(((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy||1),0,1),cx=a[0]+dx*t,cy=a[1]+dy*t;return {cx,cy,d2:(x-cx)**2+(y-cy)**2,dx,dy}}
function intersects(a,b,c,d){
 const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])
 if(Math.max(a[0],b[0])<Math.min(c[0],d[0])||Math.max(c[0],d[0])<Math.min(a[0],b[0])||Math.max(a[1],b[1])<Math.min(c[1],d[1])||Math.max(c[1],d[1])<Math.min(a[1],b[1]))return false
 return cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0
}
/** Exact overlap gate for concave simple polygons, without filling courtyards by a convex hull. */
export function hullPolygonContact(car,points){
 if(points.length<3)return null
 const corners=hullCorners(car)
 let overlaps=corners.some(([x,y])=>inside(x,y,points))||points.some(([x,y])=>inside(x,y,corners)),best=null,area=0
 for(let i=0;i<points.length;i++){
  const a=points[i],b=points[(i+1)%points.length],n=nearest(car.x,car.y,a,b)
  if(!best||n.d2<best.d2)best=n
  area+=a[0]*b[1]-b[0]*a[1]
  if(!overlaps)for(let k=0;k<4;k++)if(intersects(a,b,corners[k],corners[(k+1)%4])){overlaps=true;break}
 }
 if(!overlaps||!best)return null
 const dist=Math.sqrt(best.d2),isInside=inside(car.x,car.y,points)
 let nx=car.x-best.cx,ny=car.y-best.cy
 if(dist>1e-9){nx/=dist;ny/=dist;if(isInside){nx=-nx;ny=-ny}}
 else {const length=Math.hypot(best.dx,best.dy)||1;nx=best.dy/length*Math.sign(area||1);ny=-best.dx/length*Math.sign(area||1)}
 const c=Math.cos(car.heading),s=Math.sin(car.heading),radius=CAR_HULL.halfL*Math.abs(nx*c+ny*s)+CAR_HULL.halfW*Math.abs(-nx*s+ny*c)
 const depth=isInside?dist+radius:radius-dist
 return depth>1e-8?{nx,ny,depth}:null
}
/** Actual oriented hull against a post/trunk/rail sample, not a larger all-direction circle. */
export function hullCircleContact(car,obstacle){
 const c=Math.cos(car.heading),s=Math.sin(car.heading),dx=obstacle.x-car.x,dy=obstacle.y-car.y
 const u=dx*c+dy*s,v=-dx*s+dy*c,r=obstacle.r??.3
 let nx=clamp(u,-CAR_HULL.halfL,CAR_HULL.halfL)-u,ny=clamp(v,-CAR_HULL.halfW,CAR_HULL.halfW)-v,d=Math.hypot(nx,ny),depth=r-d
 if(depth<=0)return null
 if(d<1e-9){if(CAR_HULL.halfL-Math.abs(u)<CAR_HULL.halfW-Math.abs(v)){nx=-(Math.sign(u)||1);ny=0;depth=r+CAR_HULL.halfL-Math.abs(u)}else{nx=0;ny=-(Math.sign(v)||1);depth=r+CAR_HULL.halfW-Math.abs(v)}}else{nx/=d;ny/=d}
 return {nx:nx*c-ny*s,ny:nx*s+ny*c,depth}
}
export function recordStaticContact(world,car,contact){
 if(!world.collisionDebug?.enabled)return
 const entry={...contact,x:car.x,y:car.y,elevation:car.elevation??0}
 const log=world.collisionDebug.contacts,last=log.at(-1)
 if(last&&last.kind===entry.kind&&last.id===entry.id&&Math.hypot(last.x-entry.x,last.y-entry.y)<.2)return
 log.push(entry);if(log.length>64)log.shift()
}
