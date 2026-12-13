import test from 'node:test'
import assert from 'node:assert/strict'
import {buildWorld} from '../../src/lux/world/model.js'
import {roadUnder} from '../../src/lux/game/car.js'

const city = {
  roads: [
    {id: 101, kind: 'residential', width: 7, name: 'Test Street', pts: [[0, 0], [100, 0], [100, 100]]},
    {id: 202, kind: 'service', width: 4.5, name: 'Service Lane', oneway: true, pts: [[100, 0], [150, 0]]}
  ],
  buildings: [
    {pts: [[30, 8], [42, 8], [42, 20], [30, 20]], h: 12}
  ],
  trees: [[10, 5]],
  lamps: [[15, 5]],
  water: [],
  green: []
}

test('world model welds shared OSM vertices into real junctions', () => {
  const world = buildWorld(city)
  const junction = world.nodes.find(node => Math.abs(node.x - 100) < 0.01 && Math.abs(node.y) < 0.01)
  assert.ok(junction)
  assert.equal(junction.edges.length, 3)
  assert.equal(world.edges.length, 3)
})

test('road spatial hash finds the same drivable edge used by the road graph', () => {
  const world = buildWorld(city)
  const road = roadUnder(world, 50, 0, 8)
  assert.ok(road)
  assert.equal(road.edge.name, 'Test Street')
  assert.ok(road.distance < 0.001)
  assert.equal(world.onRoad(50, 0), true)
  assert.equal(world.onRoad(50, 12), false)
})

test('building broad phase includes the same footprint the simulation collides with', () => {
  const world = buildWorld(city)
  const nearby = world.grid.near(36, 14, 2)
  assert.ok(nearby.some(building => building.h === 12))
})
