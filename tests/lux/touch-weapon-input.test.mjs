import test from 'node:test'
import assert from 'node:assert/strict'
import {consumeTouchWeaponInput} from '../../src/input/touch-weapon-input.js'

test('foot touch input consumes weapon cycling and held fire exactly once per frame',()=>{
 const input={weaponDelta:2,fire:true}
 assert.deepEqual(consumeTouchWeaponInput(input,true),{selectDelta:2,fire:true})
 assert.equal(input.weaponDelta,0)
 assert.deepEqual(consumeTouchWeaponInput(input,true),{selectDelta:0,fire:true})
})

test('vehicle mode drops stale mobile weapon input instead of firing',()=>{
 const input={weaponDelta:-1,fire:true}
 assert.deepEqual(consumeTouchWeaponInput(input,false),{selectDelta:0,fire:false})
 assert.deepEqual(input,{weaponDelta:0,fire:false})
})
