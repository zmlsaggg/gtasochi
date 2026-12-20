/** Shared low-end profile for renderer, actor budgets and expensive scene passes. */
export function isConstrainedDeviceProfile({
  viewportWidth=Infinity,
  coarsePointer=false,
  hardwareConcurrency=0,
  deviceMemory=0
}={}) {
  // Viewport size controls UI, not the power of a desktop GPU. Browser RAM is bucketed.
  void viewportWidth;
  return !!coarsePointer ||
    (Number.isFinite(hardwareConcurrency)&&hardwareConcurrency>0&&hardwareConcurrency<=2&&
     Number.isFinite(deviceMemory)&&deviceMemory>0&&deviceMemory<=2)
}

export function isConstrainedDevice() {
  if(typeof window==='undefined'||typeof navigator==='undefined') return false
  return isConstrainedDeviceProfile({
    viewportWidth:window.innerWidth,
    coarsePointer:window.matchMedia('(pointer: coarse)').matches,
    hardwareConcurrency:navigator.hardwareConcurrency??0,
    deviceMemory:navigator.deviceMemory??0
  })
}
