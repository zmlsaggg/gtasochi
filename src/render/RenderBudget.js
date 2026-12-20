/** Bound supersampling on large/high-DPI displays, never silently downscale ordinary CSS pixels.
 * This is an allocation safety ceiling, not an FPS-driven quality downgrade.
 */
export function boundedPixelRatio(width,height,dpr,quality) {
  const cap=quality==='low'?1:quality==='medium'?1.25:1.5
  const pixels=quality==='low'?2300000:quality==='medium'?4200000:8400000
  return Math.max(.25,Math.min(Math.max(1,dpr||1),cap,Math.sqrt(pixels/Math.max(1,width*height))))
}
/** Rolling timing telemetry. Slow CPU frames must not permanently blur the render target. */
export class RenderBudget {
  scale=1
  samples=0
  sum=0
  average=0
  record(seconds) {
    if(!Number.isFinite(seconds)||seconds<=0||seconds>.2) return false
    this.sum+=seconds;this.samples++
    if(this.samples>=180){this.average=this.sum/this.samples;this.sum=0;this.samples=0}
    return false
  }
}
