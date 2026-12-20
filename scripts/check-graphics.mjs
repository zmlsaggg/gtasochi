/** Optional browser regression: npm i --no-save --no-package-lock playwright-core @sparticuz/chromium
 * Start npm run dev first, then node scripts/check-graphics.mjs.
 * Uses system Chrome via CHROME_PATH when supplied, otherwise the optional bundled Chromium.
 * Synthetic fixture only: not full-city FPS/GPU profiling and not a deployment validation.
 */
import fs from 'node:fs/promises';
import {chromium} from 'playwright-core';
let executablePath=process.env.CHROME_PATH,args=['--no-sandbox'];
if(!executablePath){
  // The optional package contains its own runtime libraries, including NSS/NSPR.
  process.env.AWS_EXECUTION_ENV??='AWS_Lambda_nodejs22.x';
  const {default:bundled}=await import('@sparticuz/chromium');
  executablePath=await bundled.executablePath();args=bundled.args;
}
const browser=await chromium.launch({executablePath,args,headless:true});
const base=process.env.GRAPHICS_TEST_URL??'http://127.0.0.1:5173';
const errors=[],requests=[];
try{
  const page=await browser.newPage({viewport:{width:1280,height:800}});
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
  const collect=request=>requests.push(new URL(request.url()).pathname);
  page.on('request',collect);
  await page.goto(base);await page.waitForLoadState('networkidle');page.off('request',collect);
  const premature=requests.filter(path=>/\/models\/|\/data\/(chunks|city|world-index|heightfield)/.test(path));
  if(premature.length)throw new Error('Heavy world/model requests before Start: '+premature.join(', '));
  await page.goto(base+'/tests/browser/architecture-smoke.html');
  await page.waitForFunction(()=>typeof window.runSmoke==='function');
  const result=await page.evaluate(()=>window.runSmoke());
  if(errors.length)throw new Error(errors.join('\n'));
  await fs.mkdir('.cache/visual',{recursive:true});
  await page.screenshot({path:'.cache/visual/architecture-smoke.png'});
  await page.evaluate(()=>window.showActors?.());
  await page.screenshot({path:'.cache/visual/p2-actors.png'});
  await page.evaluate(()=>window.showDistant?.());
  await page.screenshot({path:'.cache/visual/distant-crowd.png'});
  await page.evaluate(()=>window.showWater?.());
  await page.screenshot({path:'.cache/visual/p2-water.png'});
  if(errors.length)throw new Error(errors.join('\n'));
  await page.goto(base+'/tests/browser/collision-smoke.html');
  await page.waitForFunction(()=>typeof window.runCollisionSmoke==='function');
  const collision=await page.evaluate(()=>window.runCollisionSmoke());
  await page.screenshot({path:'.cache/visual/collision-smoke.png'});
  collision.unloadClearedColliders=await page.evaluate(()=>{const {world,manager}=window.collisionFixture;manager.dispose();return world.buildings.length===0&&world.obstacles.items.length===0;});
  if(!collision.unloadClearedColliders)throw new Error('Unloaded fixture left stale contacts');
  if(errors.length)throw new Error(errors.join('\n'));
  await page.goto(base+'/tests/browser/gameplay-smoke.html');
  await page.waitForFunction(()=>typeof window.runGameplaySmoke==='function');
  const gameplay=await page.evaluate(()=>window.runGameplaySmoke());
  await page.screenshot({path:'.cache/visual/weapon-gallery.png'});
  if(errors.length)throw new Error(errors.join('\n'));
  await page.goto(base+'/tests/browser/auto-appearance-smoke.html');
  await page.waitForFunction(()=>typeof window.runAutoAppearance==='function');
  const autoAppearance=await page.evaluate(()=>window.runAutoAppearance());
  await page.screenshot({path:'.cache/visual/hero-story-wardrobe.png'});
  if(errors.length)throw new Error(errors.join('\n'));
  await page.goto(base+'/tests/browser/weapon-grip-smoke.html');
  await page.waitForFunction(()=>typeof window.runWeaponGrip==='function');
  const weaponGrips=await page.evaluate(()=>window.runWeaponGrip());
  await page.screenshot({path:'.cache/visual/weapon-grip-ak.png'});
  await page.evaluate(()=>window.showWeaponGrip(0));
  await page.screenshot({path:'.cache/visual/weapon-grip-fists.png'});
  await page.evaluate(()=>window.showWeaponGrip(2));
  await page.screenshot({path:'.cache/visual/weapon-grip-bat.png'});
  if(errors.length)throw new Error(errors.join('\n'));
  await page.goto(base+'/tests/browser/city-life-smoke.html');
  await page.waitForFunction(()=>typeof window.runCityLife==='function');
  const cityLife=await page.evaluate(()=>window.runCityLife());
  await page.screenshot({path:'.cache/visual/city-life.png'});
  await page.evaluate(()=>window.showSky(12));
  await page.screenshot({path:'.cache/visual/clean-sky.png'});
  if(errors.length)throw new Error(errors.join('\n'));
  await page.goto(base+'/tests/browser/graphics-settings-smoke.html');
  await page.waitForFunction(()=>typeof window.runGraphicsSettings==='function');
  const graphicsSettings=await page.evaluate(()=>window.runGraphicsSettings());
  await page.screenshot({path:'.cache/visual/graphics-settings.png'});
  if(errors.length)throw new Error(errors.join('\n'));
  await page.goto(base+'/tests/browser/street-grounding-smoke.html');
  await page.waitForFunction(()=>typeof window.runStreetGrounding==='function');
  const streetGrounding=await page.evaluate(()=>window.runStreetGrounding());
  await page.screenshot({path:'.cache/visual/street-grounding.png'});
  if(errors.length)throw new Error(errors.join('\n'));
  await page.goto(base+'/tests/browser/living-player-smoke.html');
  await page.waitForFunction(()=>typeof window.runLivingPlayer==='function');
  const livingPlayer=await page.evaluate(()=>window.runLivingPlayer());
  await page.screenshot({path:'.cache/visual/living-player.png'});
  await page.evaluate(()=>window.showPlayerDeath());
  await page.screenshot({path:'.cache/visual/player-death.png'});
  if(errors.length)throw new Error(errors.join('\n'));
  await page.goto(base+'/tests/browser/citizen-transport-smoke.html');
  await page.waitForFunction(()=>typeof window.runCitizenTransport==='function');
  const citizenTransport=await page.evaluate(()=>window.runCitizenTransport());
  await page.screenshot({path:'.cache/visual/citizen-transport.png'});
  if(errors.length)throw new Error(errors.join('\n'));
  await page.goto(base+'/tests/browser/interior-doors-smoke.html');
  await page.waitForFunction(()=>typeof window.runInteriorDoors==='function');
  const interiorDoors=await page.evaluate(()=>window.runInteriorDoors());
  await page.screenshot({path:'.cache/visual/apartment.png'});
  await page.evaluate(()=>window.showSleepingResident());
  await page.screenshot({path:'.cache/visual/apartment-resident.png'});
  await page.evaluate(()=>window.showCarDoors());
  await page.screenshot({path:'.cache/visual/car-doors.png'});
  await page.evaluate(()=>window.showVehicleTransfer());
  await page.screenshot({path:'.cache/visual/vehicle-transfer.png'});
  if(errors.length)throw new Error(errors.join('\n'));
  const report={autoAppearance,weaponGrips,interiorDoors,citizenTransport,livingPlayer,streetGrounding,graphicsSettings,cityLife,gameplay,collision,scope:'Synthetic geometry/render/visibility regression, not full-city FPS',menuHeavyRequests:premature.length,...result,errors};
  await fs.writeFile('.cache/visual/architecture-smoke.json',JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report,null,2));
}catch(error){
  if(errors.length)console.error(errors.join("\n"));
  throw error;
}finally{await browser.close();}
