import test from 'node:test';import assert from 'node:assert/strict';
import {FramePacer,FPS_LIMITS,normalizeFPSLimit} from '../../src/render/frame-pacer.js';
import {stableTrafficHeight} from '../../src/game/vehicle-damage.js';
test('requested frame caps are validated, legacy settings default to no limit',()=>{assert.deepEqual(FPS_LIMITS,[30,60,75,144,240,300,0]);for(const value of [undefined,NaN,-1,1000,'60'])assert.equal(normalizeFPSLimit(value),0);});
test('every cap preserves cadence at 1000Hz callbacks without drifting to half-refresh',()=>{
 for(const cap of FPS_LIMITS){const pacer=new FramePacer(cap);let count=0;for(let t=0;t<10000;t++)if(pacer.shouldRender(t))count++;assert.ok(Math.abs(count-(cap||1000)*10)<=1,`${cap}: ${count}`);}
 const pacer=new FramePacer(60);let count=0;for(let n=0;n<1440;n++)if(pacer.shouldRender(n*1000/144))count++;assert.ok(Math.abs(count-600)<=1,`144 Hz / 60 cap: ${count}`);
});
test('no limit accepts 500/1000Hz callbacks, no artificial thirty/sixty ceiling',()=>{for(const hz of [500,1000]){const pacer=new FramePacer();let count=0;for(let i=0;i<hz;i++)count+=Number(pacer.shouldRender(i*1000/hz));assert.equal(count,hz);}});
test('resume, backward clock, changed caps and stalls never trigger catchup bursts',()=>{
 const pacer=new FramePacer(30);assert.equal(pacer.shouldRender(0),true);assert.equal(pacer.shouldRender(5),false);assert.equal(pacer.shouldRender(10000),true);assert.equal(pacer.shouldRender(10001),false);pacer.reset();assert.equal(pacer.shouldRender(10002),true);pacer.setLimit(144);assert.equal(pacer.shouldRender(10003),true);assert.equal(pacer.shouldRender(1),true);assert.equal(pacer.shouldRender(NaN),false);
});
test('traffic support settling speed is elapsed-time based at 30 through 1000 FPS',()=>{for(const hz of [30,60,144,300,500,1000]){let h=0;for(let i=0;i<hz;i++)h=stableTrafficHeight(h,30,1/hz);assert.ok(Math.abs(h-6)<1e-8,`${hz}: ${h}`);}});
test('driving stays finite and covers comparable distance at 30 through 1000 FPS',async()=>{
 const {createCar,stepCar}=await import('../../src/lux/game/car.js');const {stepSuspension}=await import('../../src/lux/game/suspension.js');const {buildWorld}=await import('../../src/lux/world/model.js');
 const world=buildWorld({roads:[{kind:'primary',width:100,pts:[[-2000,0],[2000,0]]}],buildings:[],trees:[],lamps:[]});world.bounds={minX:-2000,maxX:2000,minY:-2000,maxY:2000};
 const distances=[];for(const hz of [30,60,144,300,500,1000]){const car=createCar(0,0,0);for(let frame=0;frame<hz*3;frame++){const dt=1/hz,steps=Math.ceil(dt/(1/120));for(let i=0;i<steps;i++){stepSuspension(car,dt/steps,()=>0);stepCar(car,{throttle:1,steer:0,handbrake:false},dt/steps,world);}}assert.ok([car.x,car.y,car.speed,car.elevation].every(Number.isFinite));distances.push(car.x);}assert.ok(Math.max(...distances)-Math.min(...distances)<.25,JSON.stringify(distances));
});
