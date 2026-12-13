import { execFileSync } from "node:child_process";
import { mkdir, rm } from "node:fs/promises";
import { existsSync } from "node:fs";

const source = "build-data/south-fed-district-latest.osm.pbf";
const extract = "build-data/sochi.osm.pbf";
const geojson = "build-data/sochi.geojson";
const output = "build-data/osm-sochi.json";
const url = "https://download.geofabrik.de/russia/south-fed-district-latest.osm.pbf";
// Geofabrik bbox order: west,south,east,north. It covers the populated coastal corridor
// from Magri/Lazarevskoye through Central Sochi to the Psou border crossing.
const bbox = "39.10,43.35,40.05,44.08";

await mkdir("build-data", { recursive: true });
await rm(extract, { force: true });
await rm(geojson, { force: true });
await rm(output, { force: true });

console.log("Downloading the current Geofabrik South Federal District OSM snapshot (about 300 MB)…");
execFileSync("curl", [
  "--fail", "--location", "--show-error",
  "--retry", "4", "--retry-delay", "4", "--retry-all-errors",
  "--output", source, url
], { stdio: "inherit" });

if (!existsSync(source)) throw new Error("Geofabrik PBF download did not create its output file.");

console.log("Extracting the Greater Sochi coastal corridor with Osmium…");
execFileSync("osmium", [
  "extract", "--bbox", bbox, "--strategy", "smart",
  "--output", extract, source
], { stdio: "inherit" });

console.log("Converting the local PBF extract to tagged GeoJSON…");
execFileSync("osmium", [
  "export", "--attributes=type,id,way_nodes", "--add-unique-id=type_id",
  "--output", geojson, extract
], { stdio: "inherit" });

console.log("Rebuilding the OSM node/way database from the exported geometries…");
execFileSync("python3", ["tools/geojson-to-osm.py", geojson, output], { stdio: "inherit" });

if (!existsSync(output)) throw new Error("The Sochi OSM snapshot was not generated.");
console.log("Greater Sochi OSM snapshot is ready for shared physics and streamed rendering.");
