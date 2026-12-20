import test from 'node:test';import assert from 'node:assert/strict';
import {roadRoute} from '../../src/game/road-route.js';
import {damageVehicle,vehicleHitZone,stableTrafficHeight} from '../../src/game/vehicle-damage.js';
import {buildWorld} from '../../src/lux/world/model.js';
test('story guidance follows real directed road vertices, not a diagonal shortcut',()=>{
 const world=buildWorld({roads:[{kind:'residential',oneway:true,pts:[[0,0],[200,0],[200,200]]}],buildings:[],trees:[],lamps:[]});
 assert.deepEqual(roadRoute(world,{x:0,y:0},{x:200,y:200}),[[0,0],[200,0],[200,200]]);
 assert.deepEqual(roadRoute(world,{x:200,y:200},{x:0,y:0}),[]);
 assert.deepEqual(roadRoute(world,{x:9000,y:9000},{x:0,y:0}),[]);
});
test('damage is persistent, bounded; small impacts do not explode tanks',()=>{
 const car={cruise:12,speed:12};damageVehicle(car,.04);assert.equal(car.glassBroken,undefined);assert.equal(car.destroyed,undefined);
 damageVehicle(car,.2);assert.equal(car.glassBroken,true);assert.equal(car.destroyed,undefined);
 assert.equal(damageVehicle(car,.35,'tank'),false);assert.equal(damageVehicle(car,.35,'tank'),true);assert.equal(car.cruise,0);assert.equal(car.speed,0);
 assert.equal(damageVehicle(car,500),false);assert.ok(car.damage<=1);
 assert.equal(vehicleHitZone({x:.8,y:.4,z:-1.5}),'tank');assert.equal(vehicleHitZone({x:0,y:1.2,z:0}),'glass');
 assert.equal(damageVehicle({},NaN),false);
});
test('a horizontal collision cannot teleport traffic onto an overhead deck',()=>{
 assert.equal(stableTrafficHeight(0,40,1/30),.2);assert.equal(stableTrafficHeight(40,0,1/30),39.8);assert.equal(stableTrafficHeight(undefined,20),20);
});
