import test from 'node:test'
import assert from 'node:assert/strict'
import {ARCHITECTURE_LOD_CELL_SIZE,ARCHITECTURE_LOD_NEAR_DISTANCE,ARCHITECTURE_LOD_FOOTPRINT_MARGIN,architectureLodCellKey,architectureLodSwitchDistance} from '../../src/render/architecture-lod.js'

test('authored-building LOD is spatially partitioned independently of the 500m chunk',()=>{
 assert.notEqual(architectureLodCellKey(0,0),architectureLodCellKey(220,0))
 assert.notEqual(architectureLodCellKey(0,0),architectureLodCellKey(0,220))
 assert.equal(architectureLodCellKey(-1,-1),'-1:-1')
 assert.equal(ARCHITECTURE_LOD_CELL_SIZE,192)
})

test('cell-centred switching preserves near-detail radius at the furthest cell corner',()=>{
 const halfDiagonal=ARCHITECTURE_LOD_CELL_SIZE/Math.SQRT2
 assert.ok(Math.abs(architectureLodSwitchDistance()-(ARCHITECTURE_LOD_NEAR_DISTANCE+halfDiagonal+ARCHITECTURE_LOD_FOOTPRINT_MARGIN))<1e-9)
 assert.ok(architectureLodSwitchDistance()>ARCHITECTURE_LOD_NEAR_DISTANCE)
})
