import {surfaceHeight} from '../world/terrain.js'
export const WHEEL_POINTS=[[1.3,.78],[1.3,-.78],[-1.3,.78],[-1.3,-.78]]
export function wheelSupports(car,sample=(x,y,h)=>surfaceHeight(x,-y,h,h+.35)) {
 const c=Math.cos(car.heading),s=Math.sin(car.heading),h=car.elevation??0
 return WHEEL_POINTS.map(([forward,side])=>sample(car.x+c*forward-s*side,car.y+s*forward+c*side,h))
}
export function wheelSupportHeight(car,sample) {
 const heights=wheelSupports(car,sample)
 return heights.reduce((sum,h)=>sum+h,0)/heights.length
}
// Analytically stable damped visual spring; presentation only, not a rigid-body wheel solver.
export function settleSpring(position,velocity,target,dt) {
 const omega=16,t=Math.max(0,Math.min(dt,.05)),x=position-target,decay=Math.exp(-omega*t),v=velocity+omega*x
 return {position:target+(x+v*t)*decay,velocity:(velocity-omega*v*t)*decay}
}
