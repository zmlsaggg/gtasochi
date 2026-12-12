import { mkdir, writeFile } from "node:fs/promises";
const bbox = "43.568,39.712,43.595,39.748";
const query = `[out:json][timeout:180];(
  way["building"](${bbox}); relation["building"](${bbox});
  way["highway"](${bbox});
  way["leisure"="park"](${bbox}); way["landuse"~"grass|recreation_ground|reservoir"](${bbox});
  way["natural"~"water|coastline|beach"](${bbox}); way["waterway"="riverbank"](${bbox});
  node["amenity"](${bbox}); way["amenity"](${bbox});
  node["natural"="tree"](${bbox});
  node["highway"~"traffic_signals|street_lamp"](${bbox});
);out body;>;out skel qt;`;
const endpoints = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.nchc.org.tw/api/interpreter"];
let data: unknown;
for (const endpoint of endpoints) {
  try {
    const response = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ data: query }), signal: AbortSignal.timeout(210000) });
    if (!response.ok) throw new Error(`Overpass HTTP ${response.status}`);
    data = await response.json(); break;
  } catch (error) { console.warn(`${endpoint}: ${String(error)}`); }
}
if (!data) throw new Error("All Overpass endpoints failed; retry world:osm later.");
await mkdir("public/data", { recursive: true });
await writeFile("public/data/osm-sochi.json", JSON.stringify(data));
console.log("Saved tagged OSM roads, buildings, parks, trees and street furniture for Central Sochi.");
