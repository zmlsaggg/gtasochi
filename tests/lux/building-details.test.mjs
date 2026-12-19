import test from "node:test";
import assert from "node:assert/strict";
import { buildBuildingDetailData } from "../../src/render/BuildingDetails.js";

const apartment = [
  { x: 0, z: 0 }, { x: 18, z: 0 }, { x: 18, z: 12 }, { x: 0, z: 12 }
];

test("apartment footprints receive real facade glazing, frames, balcony rails and roof details", () => {
  const data = buildBuildingDetailData(apartment, 24, 15, { era: "soviet", seed: 812, levels: 5 });
  assert.ok(data.glass.positions.length > 0);
  assert.ok(data.litGlass.positions.length > 0);
  assert.ok(data.frame.positions.length > 0);
  assert.ok(data.balcony.positions.length > 0);
  assert.ok(data.rail.positions.length > 0);
  assert.ok(data.roof.positions.length > 0);
  for (const [name, geometry] of Object.entries(data)) {
    assert.equal(geometry.positions.length, geometry.normals.length, name + " position/normal lengths");
    assert.ok(geometry.positions.every(Number.isFinite), name + " positions must be finite");
    assert.ok(geometry.normals.every(Number.isFinite), name + " normals must be finite");
  }
});

test("facade details are deterministic for the same OSM seed", () => {
  const first = buildBuildingDetailData(apartment, 0, 18, { era: "modern", seed: 44, levels: 6 });
  const second = buildBuildingDetailData(apartment, 0, 18, { era: "modern", seed: 44, levels: 6 });
  assert.deepEqual(first, second);
});

test("short footprint edges do not create oversized windows", () => {
  const small = [{ x: 0, z: 0 }, { x: 3, z: 0 }, { x: 3, z: 3 }, { x: 0, z: 3 }];
  const data = buildBuildingDetailData(small, 0, 6, { era: "historic", seed: 3, levels: 2 });
  assert.equal(data.glass.positions.length, 0);
  assert.equal(data.balcony.positions.length, 0);
  assert.ok(Object.values(data).every(bucket =>
    bucket.positions.every(Number.isFinite) && bucket.normals.every(Number.isFinite)
  ));
});

test("Soviet residential facades receive precast-panel joints while modern facades do not", () => {
  const soviet = buildBuildingDetailData(apartment, 0, 24, { era: "soviet", seed: 812, levels: 8 });
  const modern = buildBuildingDetailData(apartment, 0, 24, { era: "modern", seed: 812, levels: 8 });
  assert.ok(soviet.panel.positions.length > 0);
  assert.equal(modern.panel.positions.length, 0);
  assert.equal(soviet.panel.positions.length, soviet.panel.normals.length);
  assert.ok(soviet.panel.positions.every(Number.isFinite));
  // Panel joints run vertically through the facade rather than changing the OSM footprint.
  const ys = soviet.panel.positions.filter((_, index) => index % 3 === 1);
  assert.ok(Math.max(...ys) - Math.min(...ys) > 20);
});
