import test from "node:test";
import assert from "node:assert/strict";
import { buildWorld } from "../../src/lux/world/model.js";
import { createCar, stepCar } from "../../src/lux/game/car.js";

function fixture() {
  return buildWorld({
    roads: [{
      id: 1,
      pts: [[0, 0], [100, 0]],
      kind: "residential",
      width: 7,
      name: "Test road",
      oneway: false,
      bridge: false,
      tunnel: false,
      layer: 0,
    }],
    buildings: [],
    trees: [],
    lamps: [],
    water: [[[200, 0], [240, 0], [240, 40], [200, 40], [200, 0]]],
    coastline: [[[0, 0], [0, 100]]],
    green: [],
  });
}

test("coastline keeps the sea side distinct from land", () => {
  const world = fixture();
  assert.equal(world.isWater(12, 50), true, "right side of directed coastline is sea");
  assert.equal(world.isWater(-12, 50), false, "left side of directed coastline remains land");
});

test("inland water polygons are classified as water", () => {
  const world = fixture();
  assert.equal(world.isWater(220, 20), true);
  assert.equal(world.isWater(-260, 20), false);
});

test("a car entering water loses propulsion and momentum", () => {
  const world = fixture();
  const car = createCar(12, 50, 0);
  car.vx = 8;
  stepCar(car, { throttle: 1, steer: 0, handbrake: false }, 0.1, world, []);
  assert.equal(car.inWater, true);
  assert.ok(car.vx < 8, "water drag must reduce forward velocity");
  assert.ok(car.x < 12.8, "throttle must not add normal road acceleration underwater");
});


test("inland water spatial index preserves exact classification across cell boundaries", () => {
  const polygons = [];
  for (let i = 0; i < 300; i++) {
    const x = 1000 + i * 400;
    polygons.push([[x, 0], [x + 20, 0], [x + 20, 20], [x, 20], [x, 0]]);
  }
  const world = buildWorld({
    roads: [], buildings: [], trees: [], lamps: [],
    water: polygons,
    coastline: [],
    green: []
  });
  assert.equal(world.isWater(1005, 5), true);
  assert.equal(world.isWater(1195, 5), false);
  assert.equal(world.isWater(1205, 5), true);
  assert.equal(world.isWater(200000, 200000), false);
});
