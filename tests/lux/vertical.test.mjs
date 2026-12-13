import test from 'node:test'
import assert from 'node:assert/strict'
import {setHeightfield, groundHeight, surfaceHeight} from '../../src/lux/world/terrain.js'
import {stepVertical} from '../../src/lux/game/vertical.js'

test('vertical vehicle support initializes on the shared terrain surface', () => {
  setHeightfield({
    nx: 3, ny: 3, minX: -10, maxX: 10, minY: -10, maxY: 10,
    heights: new Float32Array([2, 2, 2, 2, 2, 2, 2, 2, 2])
  })
  const car = {x: 0, y: 0}
  stepVertical(car, 0)
  assert.equal(car.elevation, groundHeight(0, 0))
  assert.equal(car.elevation, 2)
  assert.equal(car.airborne, undefined)
})

test('falling vehicle lands on the same heightfield without passing through it', () => {
  setHeightfield({
    nx: 3, ny: 3, minX: -10, maxX: 10, minY: -10, maxY: 10,
    heights: new Float32Array([4, 4, 4, 4, 4, 4, 4, 4, 4])
  })
  const car = {x: 0, y: 0, elevation: 8, verticalVelocity: 0, airborne: true}
  let impact = 0
  for (let i = 0; i < 180 && car.airborne; i++) impact = stepVertical(car, 1 / 60)
  assert.equal(car.airborne, false)
  assert.equal(car.elevation, surfaceHeight(0, 0))
  assert.equal(car.elevation, 4)
  assert.ok(impact > 0)
})
