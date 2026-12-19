import test from 'node:test';
import assert from 'node:assert/strict';
import {footVelocity,smoothAngle} from '../../src/entities/foot-motion.js';
test('holding strafe does not rotate its own movement basis',()=>{
 let v={x:0,y:0};const yaw=.3;
 for(let i=0;i<240;i++)v=footVelocity(v.x,v.y,0,1,yaw,2.7,1/60);
 assert.ok(Math.abs(Math.atan2(v.y,v.x)-(yaw-Math.PI/2))<.001);
});
test('diagonal speed is bounded and analog input keeps its magnitude',()=>{
 let a={x:0,y:0},b={x:0,y:0};
 for(let i=0;i<120;i++){a=footVelocity(a.x,a.y,1,1,0,2.7,1/60);b=footVelocity(b.x,b.y,.25,0,0,2.7,1/60);}
 assert.ok(Math.hypot(a.x,a.y)<=2.7);assert.ok(Math.abs(b.x-.675)<.001);
});
test('walking accelerates and stops progressively with frame-rate-independent damping',()=>{
 const start=footVelocity(0,0,1,0,0,2.7,1/60);assert.ok(start.x>0&&start.x<1);
 let v={x:2.7,y:0};for(let i=0;i<60;i++)v=footVelocity(v.x,v.y,0,0,0,2.7,1/60);assert.ok(v.x<.001);
 let a={x:0,y:0},b={x:0,y:0};for(let i=0;i<30;i++)a=footVelocity(a.x,a.y,1,0,0,2.7,1/30);for(let i=0;i<120;i++)b=footVelocity(b.x,b.y,1,0,0,2.7,1/120);assert.ok(Math.abs(a.x-b.x)<1e-6);
});
test('angle interpolation takes shortest path across the pi boundary',()=>{
 const value=smoothAngle(Math.PI-.01,-Math.PI+.01,10,.016);assert.ok(value>Math.PI-.01&&value<Math.PI+.01);
});
