export const ARCHITECTURE_LOD_CELL_SIZE=192
export const ARCHITECTURE_LOD_NEAR_DISTANCE=100
export const ARCHITECTURE_LOD_FOOTPRINT_MARGIN=24

/** Spatial key for authored-building geometry batches; independent of the 500m streaming chunk. */
export function architectureLodCellKey(x,z,size=ARCHITECTURE_LOD_CELL_SIZE) {
  return `${Math.floor(x/size)}:${Math.floor(z/size)}`
}

/**
 * Expand the group-centred threshold by the cell's maximum centre offset. This guarantees
 * that buildings within the intended near radius retain high detail even at a cell corner.
 */
export function architectureLodSwitchDistance(size=ARCHITECTURE_LOD_CELL_SIZE,near=ARCHITECTURE_LOD_NEAR_DISTANCE) {
  return near+size/Math.SQRT2+ARCHITECTURE_LOD_FOOTPRINT_MARGIN
}
