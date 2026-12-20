import test from 'node:test';
import assert from 'node:assert/strict';
import {apartmentPlan,doorBlocks,interiorWalkable,buildingEntrance} from '../../src/game/apartment-layout.js';
import {connectedSurfaceParts,octaviaDoorPart} from '../../src/render/vehicle-door-parts.js';
test('apartments deterministic per building/number and vary between neighbours',()=>{
 const a=apartmentPlan('osm-123',101);assert.deepEqual(a,apartmentPlan('osm-123',101));assert.notDeepEqual(a,apartmentPlan('osm-123',102));
 const plans=Array.from({length:100},(_,i)=>apartmentPlan('osm-123',101+i));assert.deepEqual(new Set(plans.map(p=>p.resident)),new Set(['sleep','tv','away']));assert.ok(new Set(plans.map(p=>p.wall)).size>=3);
});
test('closed doors block passage; rotated hinged leaf clears opening',()=>{
 const door={x:2,z:5.3,width:1.2,angle:-Math.PI/2};assert.equal(doorBlocks(2,5.9,door),true);assert.equal(doorBlocks(2,5.9,{...door,angle:door.angle+1.35}),false);
 assert.equal(interiorWalkable(2,5.9,[],[door]),false);assert.equal(interiorWalkable(2,5.9,[],[{...door,angle:door.angle+1.35}]),true);
 assert.equal(interiorWalkable(20,5,[],[]),false);assert.equal(interiorWalkable(5,5,[{x:5,z:5,w:1,d:1}],[]),false);
});
test('building entry stays outside footprint and checks real standing point',()=>{
 const b={pts:[{x:0,z:0},{x:20,z:0},{x:20,z:20},{x:0,z:20}]};const e=buildingEntrance(b,()=>true);assert.ok(e);assert.ok(e.outside.y>0);assert.equal(buildingEntrance(b,()=>false),null);
});
test('door extraction preserves whole welded connected components and triangle count',()=>{
 const pos=[0,0,0,1,0,0,0,1,0,1,0,0,1,1,0,0,1,0, 8,0,0,9,0,0,8,1,0];const ids=[0,1,2,3,4,5,6,7,8];const parts=connectedSurfaceParts(pos,ids);assert.equal(parts.length,2);assert.equal(parts.reduce((n,p)=>n+p.triangles.length,0),ids.length);assert.equal(parts[0].triangles.length,6);
 const front={min:[-.977,-.233,-.557],max:[-.614,1.086,.687],triangles:[]};assert.equal(octaviaDoorPart('primary',front),'FL');assert.equal(octaviaDoorPart('interior',front),null);assert.equal(octaviaDoorPart('primary',{...front,min:[-.99,-2.6,-.7],max:[.99,2.6,.75]}),null);
});
