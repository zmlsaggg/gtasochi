import assert from "node:assert/strict";
import { test } from "node:test";
import { MAX_POLYGON_VERTICES, sanitizePolygonRing } from "../../src/world/polygon-safety.js";

test("polygon sanitizer removes a repeated closing vertex and duplicate neighbours", () => {
  const ring = [
    { x: 0, z: 0 }, { x: 5, z: 0 }, { x: 5, z: 0 },
    { x: 5, z: 5 }, { x: 0, z: 5 }, { x: 0, z: 0 }
  ];
  const result = sanitizePolygonRing(ring);
  assert.equal(result.length, 4);
  assert.ok(result.length >= 3);
});

test("polygon sanitizer bounds a very detailed OSM footprint", () => {
  const ring = Array.from({ length: 12000 }, (_, index) => {
    const angle = index / 12000 * Math.PI * 2;
    const radius = 30 + Math.sin(index * 0.17) * 0.35;
    return { x: Math.cos(angle) * radius, z: Math.sin(angle) * radius };
  });
  ring.push({ ...ring[0] });
  const result = sanitizePolygonRing(ring);
  assert.ok(result.length <= MAX_POLYGON_VERTICES);
  assert.ok(result.length >= 3);
  assert.ok(result.every(point => Number.isFinite(point.x) && Number.isFinite(point.z)));
});

test("polygon sanitizer rejects degenerate and non-finite rings", () => {
  assert.deepEqual(sanitizePolygonRing([{ x: 1, z: 1 }, { x: 1, z: 1 }, { x: NaN, z: 2 }]), []);
  assert.deepEqual(sanitizePolygonRing([{ x: 0, z: 0 }, { x: 1, z: 1 }, { x: 2, z: 2 }]), []);
});
