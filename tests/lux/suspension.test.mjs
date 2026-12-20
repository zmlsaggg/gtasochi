import test from 'node:test';
import assert from 'node:assert/strict';
import {wheelSupports,wheelSupportHeight,settleSpring} from '../../src/lux/game/suspension.js';
import {setHeightfield,configureTerrain} from '../../src/lux/world/terrain.js';
import {stepVertical} from '../../src/lux/game/vertical.js';

test('four wheel contacts rotate with heading and average a plane without centre bias',()=>{
 const car={x:10,y:20,heading:0,elevation:5};
 const points=[];const sample=(x,y)=>{points.push([x,y]);return 5+x*.1+y*.2;};
 const h=wheelSupportHeight(car,sample);assert.equal(points.length,4);assert.ok(Math.abs(h-10)<1e-10);
 car.heading=Math.PI/2;const rotated=wheelSupports(car,sample);assert.ok(Math.abs(rotated.reduce((a,b)=>a+b,0)/4-10)<1e-10);
 assert.ok(Math.abs(points[4][0]-(10-.78))<1e-10);assert.ok(Math.abs(points[4][1]-21.3)<1e-10);
});
test('a tyre bump influences support by one quarter rather than centre snapping',()=>{
 const car={x:0,y:0,heading:0};assert.equal(wheelSupportHeight(car,(x,y)=>x>0&&y>0?.2:0),.05);
});
test('wheel suspension spring converges without overshoot and is timestep consistent',()=>{
 function run(dt){let s={position:0,velocity:0};for(let i=0;i<Math.round(1/dt);i++){s=settleSpring(s.position,s.velocity,.12,dt);assert.ok(s.position>=0&&s.position<=.12);}return s.position;}
 assert.ok(Math.abs(run(1/30)-run(1/120))<1e-10);assert.ok(Math.abs(run(1/60)-.12)<.00001);
});
test('four-wheel support does not pull a car below a bridge onto the deck',()=>{
 setHeightfield({nx:3,ny:2,minX:0,maxX:20,minY:0,maxY:10,heights:[10,-20,10,10,-20,10]});
 configureTerrain({edges:[{name:'Pont suspension test',pts:[[0,5],[20,5]],width:6}]});
 const below={x:10,y:5,heading:Math.PI/2,elevation:-20,verticalVelocity:0};
 assert.ok(wheelSupportHeight(below)<-17);
 stepVertical(below,1/60,()=>wheelSupportHeight(below));assert.ok(below.elevation<0);
 const above={...below,elevation:10};assert.equal(wheelSupportHeight(above),10);
 configureTerrain({edges:[]});setHeightfield(null);
});

test('four springs support vehicle weight and settle to slope with real wheel forces',async()=>{
 const {stepSuspension,SUSPENSION}=await import('../../src/lux/game/suspension.js');
 const car={x:0,y:0,heading:0,elevation:0,speed:0};
 for(let i=0;i<1200;i++)stepSuspension(car,1/120,(x,y)=>x*.04+y*.03);
 assert.ok(Math.abs(car.wheelLoads.reduce((a,b)=>a+b,0)-SUSPENSION.mass*9.81)<.01);
 assert.ok(Math.abs(car.suspensionState.pitch-.04)<.001);
 assert.ok(Math.abs(car.suspensionState.roll-.03)<.001);
 assert.ok(Math.abs(car.verticalVelocity)<.001);
});
test('dropping chassis leaves tyres unloaded, lands and restores traction',async()=>{
 const {stepSuspension,suspensionGrip}=await import('../../src/lux/game/suspension.js');
 const car={x:0,y:0,heading:0,elevation:2,speed:0};
 stepSuspension(car,1/120,()=>0);assert.ok(car.airborne);assert.equal(suspensionGrip(car.wheelLoads),0);
 for(let i=0;i<1500;i++)stepSuspension(car,1/120,()=>0);
 assert.ok(!car.airborne);assert.ok(Math.abs(car.elevation)<.002);assert.ok(suspensionGrip(car.wheelLoads)>.99);
 assert.ok(suspensionGrip([0,0,6000,6000])<suspensionGrip([3000,3000,3000,3000]));
});
test('acceleration shifts normal load rearward rather than only rotating the visual mesh',async()=>{
 const {stepSuspension}=await import('../../src/lux/game/suspension.js');
 const car={x:0,y:0,heading:0,elevation:0,speed:10,longitudinalAcceleration:3};
 for(let i=0;i<600;i++)stepSuspension(car,1/120,()=>0);
 assert.ok(car.wheelLoads[0]+car.wheelLoads[1]<car.wheelLoads[2]+car.wheelLoads[3]);
 assert.ok(car.suspensionState.pitch>0);
});
test('uninitialized wheel support starts on the bridge deck, while explicit lower level stays below',()=>{
 setHeightfield({nx:3,ny:2,minX:0,maxX:20,minY:0,maxY:10,heights:[12,-18,12,12,-18,12]});
 configureTerrain({edges:[{id:1,bridge:true,pts:[[0,5],[20,5]],width:8}]});
 assert.equal(wheelSupportHeight({x:10,y:5,heading:0}),12);
 assert.ok(wheelSupportHeight({x:10,y:5,heading:0,elevation:-18})<0);
 configureTerrain({edges:[]});setHeightfield(null);
});

test('chassis belly cannot sink through a crest between the wheels',async()=>{
 const {stepSuspension}=await import('../../src/lux/game/suspension.js');
 const car={x:0,y:0,heading:0,elevation:-.2,verticalVelocity:0};
 const sample=(x,y)=>Math.abs(x)<.4&&Math.abs(y)<.4?.7:0;
 for(let i=0;i<120;i++)stepSuspension(car,1/120,sample);
 assert.ok(car.elevation>=.675-1e-9,`belly below crest: ${car.elevation}`);
});
