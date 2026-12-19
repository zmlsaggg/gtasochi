/** Separate actions: entering/exiting a vehicle must never request wallet pickup. */
export const INTERACTION_KEYS=Object.freeze({vehicle:'KeyE',pickup:'KeyF'})
export function walletPickupInput(event,blocked=false){
 return event.code===INTERACTION_KEYS.pickup && !event.repeat && !event.isComposing && !blocked &&
  !event.target?.closest?.('input,textarea,select,[contenteditable="true"]')
}
