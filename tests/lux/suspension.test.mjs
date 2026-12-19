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
