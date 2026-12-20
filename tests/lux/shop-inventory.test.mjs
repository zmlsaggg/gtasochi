import test from 'node:test';import assert from 'node:assert/strict';
import {cleanInventory,purchase,takeItem,shopCategory,shoppingBuildings} from '../../src/game/shop-inventory.js';
test('purchases debit only on success, carry stock per store and survive serialization',()=>{
 const inventory=cleanInventory(null);let cash=250;const buy=()=>{const r=purchase(cash,inventory,'osm:1','food','fuse');if(r.ok)cash=r.cash;return r;};assert.equal(buy().ok,true);assert.equal(cash,160);assert.equal(inventory.items.fuse,1);assert.equal(inventory.stocks['osm:1'].fuse,5);assert.equal(buy().ok,true);assert.equal(buy().ok,false);assert.equal(cash,70);assert.equal(inventory.items.fuse,2);
 const restored=cleanInventory(JSON.parse(JSON.stringify(inventory)));assert.equal(restored.items.fuse,2);assert.equal(restored.stocks['osm:1'].fuse,4);assert.equal(takeItem(restored,'fuse'),true);assert.equal(takeItem(restored,'fuse'),true);assert.equal(takeItem(restored,'fuse'),false);
});
test('catalogue, stock and inventory caps cannot be bypassed by invalid purchases',()=>{
 const bag=cleanInventory({items:{water:10000,medkit:-2,fake:5},stocks:{a:{water:-3,fake:9}}});assert.equal(bag.items.water,99);assert.equal(bag.items.fake,undefined);assert.equal(purchase(1000,bag,'a','food','water').ok,false);assert.equal(purchase(1000,bag,'a','clothes','medkit').ok,false);assert.equal(purchase(NaN,bag,'b','food','fuse').ok,false);
});
test('only mapped shops create store portals; standalone POIs must be inside footprint',()=>{
 const building={id:1,tags:{building:'retail'},pts:[{x:0,z:0},{x:10,z:0},{x:10,z:10},{x:0,z:10}]};assert.equal(shopCategory(building),null);assert.equal(shopCategory(shoppingBuildings([building],[{x:5,y:-5,kind:'clothes'}])[0]),'clothes');assert.equal(shopCategory(shoppingBuildings([building],[{x:50,y:-5,kind:'clothes'}])[0]),null);
});
