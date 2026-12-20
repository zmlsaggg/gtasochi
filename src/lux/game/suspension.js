import {surfaceHeight} from '../world/terrain.js'
export const WHEEL_POINTS=[[1.3,.78],[1.3,-.78],[-1.3,.78],[-1.3,-.78]]
export function wheelSupports(car,sample=(x,y,h)=>surfaceHeight(x,-y,h,h+.35)) {
 const c=Math.cos(car.heading),s=Math.sin(car.heading),h=car.elevation??surfaceHeight(car.x,-car.y)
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

export const SUSPENSION={mass:1300,stiffness:22000,damping:2400,travel:.3,cgHeight:.5,pitchInertia:2100,rollInertia:650}
/** Four unilateral spring/damper forces drive heave/pitch/roll, not just presentation. */
export function stepSuspension(car,dt,sample){
 if(!Number.isFinite(dt)||dt<=0)return
 const t=Math.min(dt,1/60),p=SUSPENSION,staticLoad=p.mass*9.81/4,preload=staticLoad/p.stiffness
 const heights=wheelSupports(car,sample)
 car.elevation??=heights.reduce((a,b)=>a+b,0)/4
 const state=car.suspensionState??={pitch:0,roll:0,pitchVelocity:0,rollVelocity:0}
 const velocity=car.verticalVelocity??0,loads=[],offsets=[]
 let force=0,pitchTorque=0,rollTorque=0
 for(let i=0;i<4;i++){
  const [f,s]=WHEEL_POINTS[i],height=heights[i],chassis=car.elevation+state.pitch*f+state.roll*s
  const compression=preload+height-chassis
  const wheelVelocity=velocity+state.pitchVelocity*f+state.rollVelocity*s
  const load=compression>0&&height<chassis+.35?Math.max(0,Math.min(staticLoad*3,p.stiffness*Math.min(compression,p.travel)-p.damping*wheelVelocity)):0
  loads.push(load);offsets.push(Math.max(-p.travel,Math.min(p.travel,height-chassis)))
  force+=load;pitchTorque+=load*f;rollTorque+=load*s
 }
 pitchTorque+=p.mass*(car.longitudinalAcceleration??0)*p.cgHeight
 rollTorque+=p.mass*(car.speed??0)*(car.yawRate??0)*p.cgHeight
 state.pitchVelocity+=(pitchTorque/p.pitchInertia-state.pitchVelocity*2)*t
 state.rollVelocity+=(rollTorque/p.rollInertia-state.rollVelocity*2)*t
 state.pitch=Math.max(-.45,Math.min(.45,state.pitch+state.pitchVelocity*t))
 state.roll=Math.max(-.4,Math.min(.4,state.roll+state.rollVelocity*t))
 car.verticalVelocity=velocity+(force/p.mass-9.81)*t
 car.elevation+=car.verticalVelocity*t
 // Bump stops prevent numerical penetration; there is no attraction to an overhead deck.
 // Enforce every wheel bump stop in chassis space. The lowest wheel alone
 // allowed the uphill axle to remain buried, unloaded, and unable to drive away.
 const center=sample?sample(car.x,car.y,car.elevation):surfaceHeight(car.x,-car.y,car.elevation,car.elevation+.35)
 const floor=Math.max(center,...heights.map((height,i)=>height-state.pitch*WHEEL_POINTS[i][0]-state.roll*WHEEL_POINTS[i][1]))
 if(car.elevation<floor-.025){car.elevation=floor-.025;car.verticalVelocity=Math.max(0,car.verticalVelocity)}
 car.wheelLoads=loads;car.wheelOffsets=offsets;car.airborne=loads.every(load=>load<1)
 return loads
}
/** Load-sensitive tyre budget: unloaded/uneven wheels cannot retain full flat-road grip. */
export function suspensionGrip(loads){
 if(!loads)return 1
 const nominal=SUSPENSION.mass*9.81/4
 return Math.max(0,Math.min(1,loads.reduce((sum,load)=>sum+Math.pow(Math.max(0,load)/nominal,.85),0)/4))
}
