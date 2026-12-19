import test from 'node:test';
import assert from 'node:assert/strict';
import {walletPickupInput,INTERACTION_KEYS} from '../../src/input/interactions.js';
test('vehicle action never picks up money; pickup is a separate nonrepeating action',()=>{
 assert.notEqual(INTERACTION_KEYS.vehicle,INTERACTION_KEYS.pickup);
 assert.equal(walletPickupInput({code:'KeyE',repeat:false}),false);
 assert.equal(walletPickupInput({code:'KeyF',repeat:false}),true);
 for(const event of [{code:'KeyF',repeat:true},{code:'KeyF',isComposing:true},{code:'KeyF',target:{closest:()=>({})}}])assert.equal(walletPickupInput(event),false);
 assert.equal(walletPickupInput({code:'KeyF'},true),false);
});
