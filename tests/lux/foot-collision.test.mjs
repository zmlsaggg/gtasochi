import test from 'node:test'
import assert from 'node:assert/strict'
import {VEHICLE_BOX} from '../../src/lux/game/vehicles.js'
import {blocksFootWithObstacle,blocksFootWithBuilding,footVehicleContact} from '../../src/entities/foot-collision.js'

test('foot collision blocks mapped trees, lamps and solid street furniture, but not broken props',()=>{
 const tree={x:0,y:0,r:.42,kind:'tree',broken:false}
 assert.equal(blocksFootWithObstacle(.5,0,0,tree,0),true)
 assert.equal(blocksFootWithObstacle(1,0,0,tree,0),false)
 const lamp={x:0,y:0,r:.16,kind:'lamp',broken:false}
 assert.equal(blocksFootWithObstacle(.3,0,0,lamp,0),true)
 assert.equal(blocksFootWithObstacle(.6,0,0,lamp,0),false)
 assert.equal(blocksFootWithObstacle(0,0,0,{...tree,broken:true},0),false)
})

test('prop collision respects its vertical extent',()=>{
 const lamp={x:0,y:0,r:.16,kind:'lamp',broken:false}
 assert.equal(blocksFootWithObstacle(0,0,10,lamp,0),false)
 assert.equal(blocksFootWithObstacle(0,0,0,lamp,0),true)
})

test('building footprints block both their interior and the wall-edge shoulder radius',()=>{
 const square=[[0,0],[10,0],[10,10],[0,10]]
 assert.equal(blocksFootWithBuilding(5,5,square),true)
 assert.equal(blocksFootWithBuilding(10.1,5,square),true)
 assert.equal(blocksFootWithBuilding(10.5,5,square),false)
 assert.equal(blocksFootWithBuilding(12,5,square),false)
})

test('oriented vehicle collision uses measured sedan and bus hulls and ignores different decks',()=>{
 const sedan={x:0,y:0,heading:0,box:VEHICLE_BOX.car,elevation:0}
 assert.ok(footVehicleContact(0,0,0,sedan))
 assert.ok(footVehicleContact(2.35,0,0,sedan))
 assert.equal(footVehicleContact(2.6,0,0,sedan),null)
 const bus={x:0,y:0,heading:0,box:VEHICLE_BOX.bus,elevation:0}
 assert.ok(footVehicleContact(4.9,0,0,bus))
 assert.equal(footVehicleContact(5.5,0,0,bus),null)
 assert.equal(footVehicleContact(0,0,4,bus),null)
})

test('traffic offsets and police wrapper car are part of the current collision hull',()=>{
 const car={x:0,y:0,heading:0,box:VEHICLE_BOX.car,elevation:0,ox:3,oy:0}
 assert.equal(footVehicleContact(0,0,0,car),null)
 assert.ok(footVehicleContact(3,0,0,car))
 assert.ok(footVehicleContact(0,0,0,{car:{x:0,y:0,heading:0,elevation:0}}))
})
