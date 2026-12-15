import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeCar,makeCarFleet} from '../../src/lux/render/car.js';
test('enhanced car retains animation pivots and finite detailed geometry',()=>{
 const car=makeCar(0x993322);
 for(const name of ['wheelFL','wheelFR','wheelRL','wheelRR']) assert.ok(car.getObjectByName(name));
 assert.ok(car.userData.headlight);assert.ok(car.userData.tailGlow);
 car.traverse(o=>{if(!o.isMesh)return;assert.ok(Array.from(o.geometry.attributes.position.array).every(Number.isFinite));});
});
test('traffic remains instanced after visual enhancements',()=>{
 const fleet=makeCarFleet(12);
 assert.equal(fleet.count,12);
 let instances=0;fleet.group.traverse(o=>{if(o.isInstancedMesh)instances++;});
 assert.ok(instances>0 && instances<=16);
});
