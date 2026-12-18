import test from "node:test";
import assert from "node:assert/strict";
import { deriveFacadeMapData } from "../../src/render/FacadeMaps.js";

test("facade maps create recessed glass normals, rough windows and deterministic night lights", () => {
  const width = 12, height = 10;
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    pixels[i * 4] = 185;
    pixels[i * 4 + 1] = 178;
    pixels[i * 4 + 2] = 158;
    pixels[i * 4 + 3] = 255;
  }
  for (let y = 2; y < 8; y++) for (let x = 3; x < 9; x++) {
    const i = (y * width + x) * 4;
    pixels[i] = 38; pixels[i + 1] = 61; pixels[i + 2] = 75;
  }

  const first = deriveFacadeMapData(pixels, width, height, 71);
  const repeat = deriveFacadeMapData(pixels, width, height, 71);
  const alternate = deriveFacadeMapData(pixels, width, height, 72);
  assert.equal(first.normal.length, pixels.length);
  assert.equal(first.roughness.length, pixels.length);
  assert.equal(first.emissive.length, pixels.length);
  assert.equal(first.glassPixels, 36);
  assert.ok(first.litWindows > 0 && first.litWindows < first.glassPixels);
  assert.deepEqual(first.emissive, repeat.emissive);
  assert.notDeepEqual(first.emissive, alternate.emissive);
  for (let i = 0; i < first.normal.length; i += 4) {
    assert.ok(first.normal[i] >= 0 && first.normal[i] <= 255);
    assert.equal(first.normal[i + 3], 255);
    assert.equal(first.roughness[i + 3], 255);
  }
  assert.ok(first.roughness[(3 * width + 4) * 4] < first.roughness[0]);
});

test("facade map generator rejects malformed input rather than emitting broken textures", () => {
  assert.throws(() => deriveFacadeMapData(new Uint8Array(4), 8, 8), /RGBA image/);
});
