import test from 'node:test'
import assert from 'node:assert/strict'
import {isConstrainedDeviceProfile} from '../../src/render/device-profile.js'

test('small desktop viewport does not pretend to be a mobile GPU',()=>{
 assert.equal(isConstrainedDeviceProfile({viewportWidth:760}),false)
 assert.equal(isConstrainedDeviceProfile({viewportWidth:390,coarsePointer:false}),false)
 assert.equal(isConstrainedDeviceProfile({viewportWidth:1400,coarsePointer:true}),true)
})

test('a single bucketed RAM or CPU hint does not constrain desktop graphics',()=>{
 assert.equal(isConstrainedDeviceProfile({viewportWidth:1920,hardwareConcurrency:4}),false)
 assert.equal(isConstrainedDeviceProfile({viewportWidth:1920,hardwareConcurrency:8,deviceMemory:4}),false)
 assert.equal(isConstrainedDeviceProfile({viewportWidth:1920,hardwareConcurrency:2,deviceMemory:16}),false)
})

test('combined severe resource constraint is honoured',()=>{assert.equal(isConstrainedDeviceProfile({hardwareConcurrency:2,deviceMemory:2}),true)});

test('capable desktop remains unconstrained and missing hardware hints are neutral',()=>{
 assert.equal(isConstrainedDeviceProfile({viewportWidth:1920,coarsePointer:false,hardwareConcurrency:12,deviceMemory:16}),false)
 assert.equal(isConstrainedDeviceProfile({viewportWidth:1920,coarsePointer:false,hardwareConcurrency:0,deviceMemory:0}),false)
})
