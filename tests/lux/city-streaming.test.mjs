import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import { gunzipSync } from "node:zlib";
import { test } from "node:test";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

test("city build emits a gzip physics snapshot and independently compressed 250m chunks", async () => {
  const temp = await mkdtemp(join(tmpdir(), "gts-city-build-"));
  try {
    const elements = [
      { type: "node", id: 1, lat: 43.5815, lon: 39.73 },
      { type: "node", id: 2, lat: 43.5820, lon: 39.7310 },
      { type: "node", id: 3, lat: 43.5816, lon: 39.7301 },
      { type: "node", id: 4, lat: 43.5816, lon: 39.7302 },
      { type: "node", id: 5, lat: 43.5817, lon: 39.7302 },
      { type: "node", id: 6, lat: 43.5817, lon: 39.7301 },
      { type: "node", id: 7, lat: 43.58175, lon: 39.7305 },
      { type: "node", id: 8, lat: 43.58175, lon: 39.7307 },
      { type: "way", id: 100, nodes: [1, 7, 2], tags: { highway: "residential", name: "Test Street" } },
      { type: "way", id: 101, nodes: [7, 8], tags: { highway: "residential", name: "Cross Street" } },
      { type: "way", id: 200, nodes: [3, 4, 5, 6, 3], tags: { building: "yes" } }
    ];
    await mkdir(join(temp, "build-data"), { recursive: true });
    await writeFile(join(temp, "build-data", "osm-sochi.json"), JSON.stringify({ elements }), "utf8");

    const runner = join(root, "node_modules", "tsx", "dist", "cli.mjs");
    const generator = join(root, "scripts", "build-city-chunks.ts");
    const result = spawnSync(process.execPath, [runner, generator], { cwd: temp, encoding: "utf8", timeout: 30000 });
    assert.equal(result.status, 0, result.stderr || result.stdout || "city data generator failed");

    const dataDir = join(temp, "public", "data");
    const index = JSON.parse(await readFile(join(dataDir, "world-index.json"), "utf8"));
    assert.equal(index.chunkSize, 250);
    assert.ok(index.cityGzipBytes > 0);
    assert.ok(index.cityBytes > 0);
    assert.ok(!existsSync(join(dataDir, "city.json")), "uncompressed city snapshot should not be published");

    const city = JSON.parse(gunzipSync(await readFile(join(dataDir, "city.json.gz"))).toString("utf8"));
    assert.ok(city.roads.length > 0);
    const mainRoad = city.roads.find(road => road.id === 100);
    assert.equal(mainRoad.pts.length, 3, "shared OSM junction nodes must survive physics graph simplification");
    assert.equal(city.buildings.length, 0, "full building footprints belong to streamed chunks, not the boot payload");
    assert.ok(index.buildings > 0, "the district index must still report buildings");

    const chunkKeys = Object.keys(index.files ?? {});
    assert.ok(chunkKeys.length > 0, "world index must advertise chunk files");
    const allFeatures = [];
    for (const key of chunkKeys) {
      assert.ok(index.files[key].endsWith(".json.gz"));
      const chunk = JSON.parse(gunzipSync(await readFile(join(dataDir, index.files[key]))).toString("utf8"));
      assert.ok(Array.isArray(chunk.features));
      allFeatures.push(...chunk.features);
    }
    assert.ok(allFeatures.some(feature => feature.type === "building"), "building meshes and collision footprints must remain in district chunks");
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});
