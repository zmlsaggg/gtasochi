export function boundedPixelRatio(width,height,dpr,quality,scale=1) {
  const cap=quality==='low'?.85:quality==='medium'?1.1:1.5
  const pixels=quality==='low'?1100000:quality==='medium'?1600000:2300000
  return Math.max(.25,Math.min(dpr,cap,Math.sqrt(pixels/Math.max(1,width*height)))*scale)
}
export class RenderBudget {
  scale=1
  samples=0
  sum=0
  goodWindows=0
  record(seconds) {
    if(!Number.isFinite(seconds)||seconds<=0||seconds>.2) return false
    this.sum+=seconds;this.samples++
    if(this.samples<180) return false
    const average=this.sum/this.samples;this.sum=0;this.samples=0
    const before=this.scale
    if(average>.028){this.scale=Math.max(.55,this.scale*.85);this.goodWindows=0}
    else if(average<.019){if(++this.goodWindows>=3){this.scale=Math.min(1,this.scale+.05);this.goodWindows=0}}
    else this.goodWindows=0
    return before!==this.scale
  }
}
