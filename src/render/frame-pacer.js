export const FPS_LIMITS=Object.freeze([30,60,75,144,240,300,0]);
export function normalizeFPSLimit(value){return FPS_LIMITS.includes(value)?value:0;}
export function fpsOptions(){return FPS_LIMITS.map(n=>`<option value="${n}">${n||'NO LIMIT · БЕЗ ОГРАНИЧЕНИЯ'}</option>`).join('');}
/** RAF-aligned, phase-preserving limiter; no busy loop or synthetic extra frames. */
export class FramePacer{
 constructor(limit=0){this.limit=normalizeFPSLimit(limit);this.reset();}
 reset(){this.next=null;this.last=null;}
 setLimit(value){this.limit=normalizeFPSLimit(value);this.reset();}
 shouldRender(now){
  if(!Number.isFinite(now))return false;
  if(this.last!==null&&now<this.last)this.reset();
  this.last=now;
  if(!this.limit)return true;
  const interval=1000/this.limit;
  if(this.next===null){this.next=now+interval;return true;}
  if(now+.05<this.next)return false;
  // Preserve cadence at refresh rates not divisible by the desired cap.
  this.next+=Math.max(1,Math.floor((now+.05-this.next)/interval)+1)*interval;
  return true;
 }
}
