/** Map a traffic hull to the closest bundled near-actor body. */
const ESTATE_THRESHOLD=(2.215+2.315)/2

export function nearVehicleModelIndex(vehicle) {
  return Number.isFinite(vehicle?.box?.halfL)&&vehicle.box.halfL>=ESTATE_THRESHOLD?1:0
}

export function supportsNearVehicleModel(vehicle) {
  return !Number.isFinite(vehicle?.box?.halfL)||vehicle.box.halfL<2.34
}
