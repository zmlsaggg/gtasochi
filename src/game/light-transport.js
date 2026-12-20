export const LIGHT_HANDLING={bicycle:{max:8.5,acceleration:2.7,brake:6,drag:.16,wheelbase:1.12,radius:.36},scooter:{max:16,acceleration:4.2,brake:8,drag:.1,wheelbase:1.3,radius:.27}};
/** Bounded kinematic two-wheel controller. Swept footprint tests prevent tunnelling into static props. */
export function stepLightTransport(state,input,dt,canMove=(x,y)=>true,heightAt=(x,y,reference)=>0){
 const spec=LIGHT_HANDLING[state.transport]??LIGHT_HANDLING.bicycle;dt=Math.min(.05,Math.max(0,Number.isFinite(dt)?dt:0));
 const steps=Math.max(1,Math.ceil(dt/(1/120)));let collided=false;
 for(let i=0;i<steps;i++){
  const h=dt/steps,old=state.speed||0,throttle=Math.max(-1,Math.min(1,input.throttle||0));
  let speed=old+Math.max(0,throttle)*spec.acceleration*h;
  if(throttle<0||input.handbrake)speed=Math.max(0,speed-spec.brake*(input.handbrake?1.4:1)*h);else speed=Math.max(0,speed-(.12+spec.drag*speed)*h);
  speed=Math.min(spec.max,speed);const steer=Math.max(-1,Math.min(1,input.steer||0));
  const heading=state.heading+speed/spec.wheelbase*Math.tan(steer*.48/(1+speed*.11))*h;
  const x=state.x+Math.cos(heading)*speed*h,y=state.y+Math.sin(heading)*speed*h;
  // Include both tyre contacts: center-only checks permit the nose to enter a wall.
  const half=spec.wheelbase*.5,ok=[-half,0,half].every(d=>canMove(x+Math.cos(heading)*d,y+Math.sin(heading)*d));
  if(!ok){state.speed=0;collided=old>2||collided;continue;}
  state.x=x;state.y=y;state.heading=heading;state.speed=speed;state.elevation=heightAt(x,y,state.elevation);state.steer=steer;state.lean=-steer*Math.min(.27,speed*.026);state.distance=(state.distance||0)+speed*h;
 }
 state.vx=Math.cos(state.heading)*state.speed;state.vy=Math.sin(state.heading)*state.speed;state.yawRate=0;state.lateral=0;state.airborne=false;state.inWater=false;return {collided};
}
