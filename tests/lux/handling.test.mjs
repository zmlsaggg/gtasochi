import test from 'node:test';
import assert from 'node:assert/strict';
import {surfaceGrip,lateralBudget,engineAcceleration} from '../../src/lux/game/handling.js';
import {createCar,stepCar} from '../../src/lux/game/car.js';
import {buildWorld} from '../../src/lux/world/model.js';
const world=()=> { const w=buildWorld({roads:[{pts:[[-2000,-2000],[-2000,0],[2000,0],[2000,2000]],kind:'primary',width:1000,surface:'asphalt'}],buildings:[],trees:[],lamps:[]}); w.bounds={minX:-2000,maxX:2000,minY:-2000,maxY:2000}; return w; };
test('power tapers with speed and loose ground has less grip',()=>{
 assert.ok(engineAcceleration(35)<engineAcceleration(5));
 assert.ok(surfaceGrip('gravel')<surfaceGrip('asphalt'));
 assert.ok(surfaceGrip('mud')<surfaceGrip('gravel'));
 assert.ok(surfaceGrip('asphalt',false)<surfaceGrip('asphalt'));
});
test('combined braking and cornering share a finite tyre budget',()=>{
 assert.equal(lateralBudget(9,0,false),9);
 assert.ok(lateralBudget(9,8,false)<lateralBudget(9,2,false));
 assert.ok(lateralBudget(9,2,true)<lateralBudget(9,2,false));
});
test('braking at 72km/h slows without a one-step reversal',()=>{
 const c=createCar(0,0);c.vx=20;c.speed=20;const w=world();
 for(let i=0;i<120;i++)stepCar(c,{throttle:-1,steer:0,handbrake:false},1/120,w);
 assert.ok(c.speed>8 && c.speed<14);assert.ok(c.x>10 && c.x<20);
});
test('sustained full-lock input stays finite and turn rate responds progressively',()=>{
 const c=createCar(0,0);c.vx=30;c.speed=30;const w=world();
 stepCar(c,{throttle:0,steer:1,handbrake:false},1/120,w);
 assert.ok(Math.abs(c.yawRate)<.1);
 for(let i=0;i<1200;i++)stepCar(c,{throttle:1,steer:1,handbrake:i>600},1/120,w);
 assert.ok([c.x,c.y,c.vx,c.vy,c.yawRate].every(Number.isFinite));
 assert.ok(Math.abs(c.yawRate)<=1.7);
});
test('invalid or zero timestep leaves car untouched',()=>{
 const c=createCar(0,0),before={...c};
 stepCar(c,{throttle:1,steer:1},NaN,world());assert.deepEqual(c,before);
});
