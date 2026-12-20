/** All evidence stays in this browser. A RAM bucket or four CPU threads is not a GPU benchmark. */
export function assessGraphicsDevice({mobile=false,memory=0,cores=0,gpu=''}={}){
 const software=/swiftshader|llvmpipe|software rasterizer|microsoft basic render/i.test(gpu);
 if(software)return {quality:'low',ceiling:'low',reason:'Программный WebGL-рендерер',gpu,memory,cores};
 const scarce=memory>0&&memory<=2&&cores>0&&cores<=2;
 if(scarce)return {quality:'low',ceiling:'medium',reason:'Одновременно ≤2 ГБ RAM и ≤2 потока; проверим FPS',gpu,memory,cores};
 if(mobile)return {quality:'low',ceiling:'high',reason:'Мобильное устройство: стартовый режим до замера FPS',gpu,memory,cores};
 if(/RTX\s*\d|GTX\s*(9\d\d|1\d\d\d)|Radeon.*(RX|Pro)|Apple\s*M[1-9]/i.test(gpu))return {quality:'high',ceiling:'high',reason:'Распознан GPU; качество будет проверено по времени кадров',gpu,memory,cores};
 return {quality:'medium',ceiling:'high',reason:gpu?'GPU без надёжной оценки: проверим реальные кадры':'GPU скрыт браузером: средние до замера кадров',gpu,memory,cores};
}
/** Actual outdoor game-frame calibration, not a fabricated score. No resolution scaling.
 * Warm up 5 s; use p75 of >=90 frames over >=6 s, two slow/three fast windows,
 * a 12 s cooldown and one tier per change. Manual settings never call this controller.
 */
export class AutoGraphics {
 constructor(quality='medium',ceiling='high'){this.quality=quality;this.ceiling=ceiling;this.warmup=5;this.samples=[];this.elapsed=0;this.slow=0;this.fast=0;this.cooldown=0;}
 interrupt(){this.samples=[];this.elapsed=0;this.fast=0;this.slow=0;this.warmup=Math.max(this.warmup,2);}
 record(seconds,eligible=true){
  if(!eligible||!Number.isFinite(seconds)||seconds<=0||seconds>.25){this.interrupt();return null;}
  if(this.warmup>0){this.warmup-=seconds;return null;}
  this.cooldown=Math.max(0,this.cooldown-seconds);this.elapsed+=seconds;this.samples.push(seconds);
  if(this.elapsed<6||this.samples.length<90)return null;
  const sorted=[...this.samples].sort((a,b)=>a-b),p75=sorted[Math.floor((sorted.length-1)*.75)]*1000,count=sorted.length;
  this.samples=[];this.elapsed=0;
  this.slow=p75>36?this.slow+1:0;this.fast=p75<18?this.fast+1:0;
  const tiers=['low','medium','high'],index=tiers.indexOf(this.quality);let next=index;
  if(!this.cooldown){if(this.slow>=2)next=Math.max(0,index-1);else if(this.fast>=3)next=Math.min(tiers.indexOf(this.ceiling),index+1);}
  const changed=next!==index;
  if(changed){this.quality=tiers[next];this.cooldown=12;this.slow=this.fast=0;}
  return {quality:this.quality,changed,p75Ms:p75,samples:count,reason:`Реальные кадры: p75 ${p75.toFixed(1)} мс, ${count} кадров${changed?' · изменён один уровень':''}`};
 }
}
