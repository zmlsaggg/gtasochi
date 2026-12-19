import test from 'node:test';
import assert from 'node:assert/strict';
import {hullPolygonContact,hullCircleContact,recordStaticContact} from '../../src/lux/game/static-contact.js';
import {buildWorld} from '../../src/lux/world/model.js';
import {createCar,stepCar} from '../../src/lux/game/car.js';
const rect=(x0,y0,x1,y1)=>[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
const city={roads:[{kind:'residential',width:7,pts:[[-100,0],[100,0]]}],buildings:[],trees:[],lamps:[],water:[],green:[]};
test('oriented hull clears a visible 3m corridor but its actual nose still hits walls',()=>{
 const car={x:0,y:0,heading:0};
 assert.equal(hullPolygonContact(car,rect(-20,1.5,20,5)),null);
 assert.equal(hullCircleContact(car,{x:0,y:1.5,r:.1}),null);
 assert.ok(hullPolygonContact(car,rect(2, -3,5,3)));
 car.heading=Math.PI/2;assert.ok(hullPolygonContact(car,rect(-20,1.5,20,5)));
});
test('concave courtyards stay open; tiny obstacles inside hull and crossing thin walls remain solid',()=>{
 const shape=[[0,0],[10,0],[10,10],[7,10],[7,3],[0,3]];
 assert.equal(hullPolygonContact({x:3,y:7,heading:0},shape),null);
 assert.ok(hullPolygonContact({x:8,y:7,heading:0},shape));
 assert.ok(hullPolygonContact({x:0,y:0,heading:0},rect(-.1,-.1,.1,.1)));
 assert.ok(hullPolygonContact({x:0,y:0,heading:0},rect(-10,.2,10,.21)));
 assert.ok(hullCircleContact({x:0,y:0,heading:0},{x:0,y:0,r:.1}));
});
test('snapshot extent has no invisible synthetic forest or force field by default',()=>{
 const world=buildWorld(city);assert.equal(world.forest.length,0);assert.equal(world.boundaryCollision,false);
 const car=createCar(101,0,0);car.vx=10;car.elevation=0;
 stepCar(car,{throttle:1,steer:0,handbrake:false},1/120,world,[]);
 assert.ok(car.x>101);assert.equal(car.leaving,false);
});
test('driving along narrow rendered corridor is free; actual walls and props report identity',()=>{
 const world=buildWorld(city);world.collisionDebug.enabled=true;
 world.registerBuildingChunk('corridor',[{sourceId:'upper',base:0,h:10,pts:rect(-90,1.5,90,6)},{sourceId:'lower',base:0,h:10,pts:rect(-90,-6,90,-1.5)}]);
 const car=createCar(-60,0,0);car.elevation=0;
 for(let i=0;i<700;i++){stepCar(car,{throttle:1,steer:0,handbrake:false},1/120,world,[]);assert.equal(car.contact,false);}
 assert.ok(car.x>-20);assert.equal(world.collisionDebug.contacts.length,0);
 car.y=1.4;stepCar(car,{throttle:0,steer:0,handbrake:false},1/120,world,[]);
 assert.ok(car.contact);assert.equal(world.collisionDebug.contacts.at(-1).chunk,'corridor');assert.equal(world.collisionDebug.contacts.at(-1).id,'upper');
});
test('rendered chunk prop replacement/unload is bounded and leaves no stale roadblocks',()=>{
 const world=buildWorld(city);
 for(let i=0;i<50;i++)world.registerPropChunk('0:0:base',[{x:i,y:4,kind:'tree',r:.3}]);
 assert.equal(world.obstacles.items.length,1);
 world.unregisterPropChunk('0:0:base');assert.equal(world.obstacles.items.length,0);assert.equal(world.obstacles.near(49,4,5,[]).length,0);
});
test('explicit building base keeps road below raised geometry clear; diagnostics are opt-in and capped',()=>{
 const world=buildWorld(city);world.registerBuildingChunk('raised',[{pts:rect(-10,-10,10,10),base:8,h:5}]);
 const car=createCar(0,0,0);car.elevation=0;stepCar(car,{throttle:1,steer:0,handbrake:false},1/120,world,[]);assert.equal(car.contact,false);
 recordStaticContact(world,car,{kind:'test',id:0});assert.equal(world.collisionDebug.contacts.length,0);
 world.collisionDebug.enabled=true;for(let i=0;i<100;i++)recordStaticContact(world,car,{kind:'test',id:i});assert.equal(world.collisionDebug.contacts.length,64);
});
