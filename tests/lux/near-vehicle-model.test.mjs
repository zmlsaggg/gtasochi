import test from 'node:test'
import assert from 'node:assert/strict'
import {VEHICLE_BOX,FLEET_MIX,fleetBox} from '../../src/lux/game/vehicles.js'
import {nearVehicleModelIndex,supportsNearVehicleModel} from '../../src/render/near-vehicle-model.js'

test('near vehicle body follows the actual fleet hull, never sorted-array parity',()=>{
 const cars=FLEET_MIX.map((type,index)=>({index,box:fleetBox(index)}))
 for(const car of cars){
  if(car.box===VEHICLE_BOX.car)assert.equal(nearVehicleModelIndex(car),0)
  if(car.box===VEHICLE_BOX.wagon)assert.equal(nearVehicleModelIndex(car),1)
 }
 assert.equal(nearVehicleModelIndex({}),0)
 assert.equal(nearVehicleModelIndex({box:{halfL:2.315}}),1)
})

test('bundled near models never replace vans or buses with a wrong-sized hull',()=>{
 assert.equal(supportsNearVehicleModel({box:VEHICLE_BOX.car}),true)
 assert.equal(supportsNearVehicleModel({box:VEHICLE_BOX.wagon}),true)
 assert.equal(supportsNearVehicleModel({box:VEHICLE_BOX.van}),false)
 assert.equal(supportsNearVehicleModel({box:VEHICLE_BOX.bus}),false)
 assert.equal(supportsNearVehicleModel({}),true)
})
