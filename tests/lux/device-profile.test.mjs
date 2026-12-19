import test from 'node:test'
import assert from 'node:assert/strict'
import {isConstrainedDeviceProfile} from '../../src/render/device-profile.js'

test('small screens and coarse pointers share the constrained graphics profile',()=>{
 assert.equal(isConstrainedDeviceProfile({viewportWidth:760}),true)
 assert.equal(isConstrainedDeviceProfile({viewportWidth:390,coarsePointer:false}),true)
 assert.equal(isConstrainedDeviceProfile({viewportWidth:1400,coarsePointer:true}),true)
})

test('low CPU or memory constrain desktop budgets too',()=>{
 assert.equal(isConstrainedDeviceProfile({viewportWidth:1920,hardwareConcurrency:4}),true)
 assert.equal(isConstrainedDeviceProfile({viewportWidth:1920,hardwareConcurrency:8,deviceMemory:4}),true)
 assert.equal(isConstrainedDeviceProfile({viewportWidth:1920,hardwareConcurrency:2,deviceMemory:16}),true)
})

test('capable desktop remains unconstrained and missing hardware hints are neutral',()=>{
 assert.equal(isConstrainedDeviceProfile({viewportWidth:1920,coarsePointer:false,hardwareConcurrency:12,deviceMemory:16}),false)
 assert.equal(isConstrainedDeviceProfile({viewportWidth:1920,coarsePointer:false,hardwareConcurrency:0,deviceMemory:0}),false)
})
