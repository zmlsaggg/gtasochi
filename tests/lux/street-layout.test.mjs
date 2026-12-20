import test from 'node:test';
import assert from 'node:assert/strict';
import {dashIntervals,clipRoad,roadUV} from '../../src/world/road-layout.js';
import {planPark} from '../../src/world/park-layout.js';
import {pointInFootprint} from '../../src/world/map-style.js';
const square=[{x:0,z:0},{x:100,z:0},{x:100,z:100},{x:0,z:100}];
test('road dashes continue across artificial chunk boundaries',()=>{
 const whole=dashIntervals(65,7);const split=[...dashIntervals(23,7),...dashIntervals(42,30).map(([a,b])=>[a+23,b+23])];
 for(let x=.1;x<65;x+=.13)assert.equal(whole.some(([a,b])=>x>=a&&x<=b),split.some(([a,b])=>x>=a&&x<=b));
 assert.deepEqual(roadUV(700,-350),[100,-50]);
});
test('corridor clips long edges, rejects outside and preserves direction',()=>{
 assert.deepEqual(clipRoad({x:-1000,z:0},{x:1000,z:0},-50,-50,50,50),[{x:-50,z:0},{x:50,z:0}]);
 assert.equal(clipRoad({x:80,z:-100},{x:80,z:100},-50,-50,50,50),null);
 assert.deepEqual(clipRoad({x:0,z:20},{x:0,z:-20},-10,-10,10,10),[{x:0,z:10},{x:0,z:-10}]);
});
test('mapped park generation deterministic, bounded and avoids buildings/roads/water',()=>{
 const blocked=(x,z)=>x>55||z<10;
 const p=planPark(square,123,blocked);
 assert.deepEqual(p,planPark(square,123,blocked));assert.ok(p.trees.length>0&&p.trees.length<=32);assert.ok(p.bushes.length<=36&&p.fences.length<=12);
 for(const v of [...p.trees,...p.bushes]){assert.ok(pointInFootprint(v,square));assert.ok(!blocked(v.x,v.z));}
 for(const path of p.paths)for(const v of path)assert.ok(!blocked(v.x,v.z));
 const low=planPark(square,123,blocked,true);assert.ok(low.trees.length<=14&&low.bushes.length<=16);
 assert.deepEqual(planPark(square,123,()=>true),{trees:[],bushes:[],paths:[],fences:[]});
});
test('concave park paths never bridge excluded voids',()=>{
 const ring=[{x:0,z:0},{x:60,z:0},{x:60,z:20},{x:20,z:20},{x:20,z:60},{x:0,z:60}];
 for(const [a,b]of planPark(ring,1).paths)for(let t=.01;t<1;t+=.02)assert.ok(pointInFootprint({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t},ring));
});
