/** Consume one frame of mobile weapon actions. A vehicle cannot fire or change weapons from foot controls. */
export function consumeTouchWeaponInput(input,onFoot) {
  const delta=Number.isFinite(input.weaponDelta)?Math.trunc(input.weaponDelta):0
  input.weaponDelta=0
  if(!onFoot) {
    input.fire=false
    return {selectDelta:0,fire:false}
  }
  return {selectDelta:delta,fire:!!input.fire}
}
