import {personContact,VEHICLE_BOX,SHOULDER} from '../lux/game/vehicles.js'

export const FOOT_RADIUS = SHOULDER
export const FOOT_HEIGHT = 1.7

const PROP_HEIGHT = {
  tree: 20, forest: 20, lamp: 8, shelter: 3.2, hydrant: .8,
  bin: 1.1, bench: 1, bike: .8, sign: 2.4, bollard: .9,
  planter: .8, bridge_rail: 1.1,
}

/** Circle collision for mapped props, with a vertical interval so decks and raised roads stay usable. */
export function blocksFootWithObstacle(x,y,elevation,obstacle,base=0) {
  if(!obstacle || obstacle.broken) return false
  const height=Number.isFinite(obstacle.height)?obstacle.height:(PROP_HEIGHT[obstacle.kind] ?? 2)
  if(elevation+FOOT_HEIGHT < base || elevation > base+height) return false
  const radius=FOOT_RADIUS+(Number.isFinite(obstacle.r)?obstacle.r:.3)
  const dx=x-obstacle.x,dy=y-obstacle.y
  return dx*dx+dy*dy < radius*radius
}

/** A capsule-like foot radius against the whole building footprint, not just its interior. */
export function blocksFootWithBuilding(x,y,points,radius=FOOT_RADIUS) {
  if(!Array.isArray(points)||points.length<3) return false
  let inside=false,minDistanceSq=Infinity
  for(let i=0,j=points.length-1;i<points.length;j=i++) {
    const [ax,ay]=points[j], [bx,by]=points[i]
    if((ay>y)!==(by>y) && x < (bx-ax)*(y-ay)/(by-ay+1e-12)+ax) inside=!inside
    const dx=bx-ax,dy=by-ay,lenSq=dx*dx+dy*dy
    const t=lenSq>1e-12?Math.max(0,Math.min(1,((x-ax)*dx+(y-ay)*dy)/lenSq)):0
    const ex=x-(ax+dx*t),ey=y-(ay+dy*t)
    minDistanceSq=Math.min(minDistanceSq,ex*ex+ey*ey)
  }
  return inside || minDistanceSq < radius*radius
}

/** Return the minimum translation required to keep the player's shoulder outside a vehicle hull. */
export function footVehicleContact(x,y,elevation,entry,groundAt=()=>0) {
  const vehicle=entry?.car ?? entry
  if(!vehicle || !Number.isFinite(vehicle.x) || !Number.isFinite(vehicle.y)) return null
  const vx=vehicle.x+(Number.isFinite(vehicle.ox)?vehicle.ox:0)
  const vy=vehicle.y+(Number.isFinite(vehicle.oy)?vehicle.oy:0)
  const box=vehicle.box && Number.isFinite(vehicle.box.halfL) && Number.isFinite(vehicle.box.halfW)
    ? vehicle.box : VEHICLE_BOX.car
  const reach=Math.hypot(box.halfL,box.halfW)+FOOT_RADIUS
  const dx=x-vx,dy=y-vy
  if(dx*dx+dy*dy>reach*reach) return null
  const base=Number.isFinite(vehicle.elevation)?vehicle.elevation:groundAt(vx,vy)
  if(Number.isFinite(elevation)&&Number.isFinite(base)&&Math.abs(elevation-base)>1.65) return null
  const heading=(Number.isFinite(vehicle.face)?vehicle.face:(Number.isFinite(vehicle.heading)?vehicle.heading:0))+(Number.isFinite(vehicle.spin)?vehicle.spin:0)
  return personContact(x,y,vx,vy,heading,box,FOOT_RADIUS)
}

export function blocksFootWithVehicle(x,y,elevation,entry,groundAt=()=>0) {
  return footVehicleContact(x,y,elevation,entry,groundAt)!==null
}
