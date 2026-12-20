import test from 'node:test';import assert from 'node:assert/strict';
import {HERO_OUTFITS,HERO_APPEARANCE,STORY_APPEARANCE,appearanceSelection} from '../../src/game/appearance-profile.js';
import {poiKind,POI_STYLES,cityAppearancePOIs} from '../../src/world/map-poi.js';
test('hero wardrobe and story contact use distinct stable clothing and hair identities',()=>{
 assert.equal(HERO_OUTFITS.length,4);assert.equal(new Set(HERO_OUTFITS.map(p=>p.shirt)).size,4);assert.equal(new Set(HERO_OUTFITS.map(p=>p.pattern)).size,4);
 assert.notEqual(HERO_APPEARANCE.shirt,STORY_APPEARANCE.shirt);assert.notEqual(HERO_APPEARANCE.hairstyle,STORY_APPEARANCE.hairstyle);
 assert.deepEqual(appearanceSelection({outfit:2,hair:3}),{outfit:2,hair:3});assert.deepEqual(appearanceSelection({outfit:999,hair:-1}),{outfit:0,hair:0});
});
test('barbers are actual explicit OSM hair businesses, not invented generic beauty salons',()=>{
 assert.equal(poiKind({shop:'hairdresser'}),'barber');assert.equal(poiKind({shop:'barber'}),'barber');assert.equal(poiKind({craft:'hairdresser'}),'barber');assert.equal(poiKind({shop:'beauty'}),null);assert.equal(poiKind({shop:'clothes'}),'clothes');assert.ok(POI_STYLES.barber.symbol);
});
test('all-city clothing/barber index covers nodes and closed ways independently of loaded chunks',()=>{
 const elements=[{type:'node',id:1,lat:1,lon:1,tags:{shop:'hairdresser',name:'OSM salon'}},{type:'node',id:2,lat:2,lon:2},{type:'node',id:3,lat:2,lon:4},{type:'node',id:4,lat:4,lon:4},{type:'node',id:5,lat:4,lon:2},{type:'way',id:1,nodes:[2,3,4,5,2],tags:{shop:'clothes',name:'OSM clothes'}},{type:'node',id:6,lat:10,lon:10,tags:{shop:'beauty'}}];
 const pois=cityAppearancePOIs(elements,(lat,lon)=>({x:lon,z:-lat}));assert.equal(pois.length,2);assert.deepEqual(pois.map(p=>p.kind),['barber','clothes']);assert.equal(pois[1].x,3);assert.equal(pois[1].y,3);assert.notEqual(pois[0].id,pois[1].id);
});
