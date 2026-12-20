/** Original wardrobe treatments over the existing licensed skinned mesh, not new body models. */
export const HERO_OUTFITS=Object.freeze([
 Object.freeze({label:'Зелёная куртка · джинсы',shirt:0x194e45,pants:0x263950,pattern:3}),
 Object.freeze({label:'Полосатая футболка · чиносы',shirt:0x284c77,pants:0x69533b,pattern:1}),
 Object.freeze({label:'Красная рубашка · тёмные брюки',shirt:0x772a2c,pants:0x282b32,pattern:2}),
 Object.freeze({label:'Светлый верх · серые брюки',shirt:0x9a998a,pants:0x414852,pattern:0})
]);
export const HERO_APPEARANCE=Object.freeze({...HERO_OUTFITS[0],hair:0x36291f,hairstyle:0,headwear:'none',glasses:false});
export const STORY_APPEARANCE=Object.freeze({shirt:0x68432b,pants:0x242c38,pattern:2,hair:0x79756b,hairstyle:1,headwear:'beanie',glasses:true});
export function appearanceSelection(value){return {outfit:Number.isInteger(value?.outfit)&&value.outfit>=0&&value.outfit<HERO_OUTFITS.length?value.outfit:0,hair:Number.isInteger(value?.hair)&&value.hair>=0&&value.hair<4?value.hair:0};}
