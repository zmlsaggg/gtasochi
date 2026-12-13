import { mkdir, readFile, writeFile } from "node:fs/promises";
type OsmElement = { type: "node" | "way" | "relation"; id: number; lat?: number; lon?: number; nodes?: number[]; tags?: Record<string, string> };
type Point = { x: number; z: number };
type Feature = { type: "road" | "building" | "park" | "water" | "tree" | "lamp" | "signal" | "poi"; id: string; geometry: Point[]; height?: number; width?: number; name?: string; tags?: Record<string, string> };
const raw = JSON.parse(await readFile("public/data/osm-sochi.json", "utf8")) as { elements: OsmElement[] };
const originLat = 43.5815, originLon = 39.73, chunkSize = 250;
const toLocal = (lat: number, lon: number): Point => ({ x: (lon - originLon) * 81000, z: -(lat - originLat) * 111320 });
const nodes = new Map<number, Point>();
for (const e of raw.elements) if (e.type === "node" && e.lat != null && e.lon != null) nodes.set(e.id, toLocal(e.lat, e.lon));
const chunks = new Map<string, Feature[]>();
const put = (x: number, z: number, feature: Feature) => { const key = `${Math.floor(x / chunkSize)}_${Math.floor(z / chunkSize)}`; const list = chunks.get(key) ?? []; list.push(feature); chunks.set(key, list); };
const centerOf = (points: Point[]) => points.reduce((a, p) => ({ x: a.x + p.x / points.length, z: a.z + p.z / points.length }), { x: 0, z: 0 });
const widths: Record<string, number> = { motorway: 13, trunk: 12, primary: 10, secondary: 8, tertiary: 7, residential: 6, living_street: 5, unclassified: 5.5, service: 4, pedestrian: 4, footway: 2, path: 2, steps: 2 };
let roadCount = 0, buildingCount = 0;
for (const e of raw.elements) {
  if (e.type !== "way" || !e.tags) continue;
  const tags = e.tags, points = (e.nodes ?? []).map(id => nodes.get(id)).filter((p): p is Point => !!p);
  if (points.length < 2) continue;
  if (tags.highway && widths[tags.highway]) {
    for (let i = 0; i < points.length - 1; i++) { const a = points[i], b = points[i + 1], mid = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 }; put(mid.x, mid.z, { type: "road", id: `${e.id}:${i}`, geometry: [a, b], width: widths[tags.highway], name: tags.name, tags }); roadCount++; }
    continue;
  }
  const closed = points.length >= 4 && Math.hypot(points[0].x - points[points.length - 1].x, points[0].z - points[points.length - 1].z) < 1;
  if (tags.building && closed) {
    const p = centerOf(points), levels = Number(tags["building:levels"] ?? 0), explicit = Number(tags.height?.replace(/m$/, "") ?? 0);
    put(p.x, p.z, { type: "building", id: String(e.id), geometry: points, height: Math.max(4, explicit || (levels > 0 ? levels * 3.1 : 9)), name: tags.name, tags }); buildingCount++;
  } else if (closed && (tags.leisure === "park" || tags.landuse === "grass" || tags.landuse === "recreation_ground")) {
    const p = centerOf(points); put(p.x, p.z, { type: "park", id: String(e.id), geometry: points, name: tags.name, tags });
  } else if (closed && (tags.natural === "water" || tags.waterway === "riverbank" || tags.landuse === "reservoir")) {
    const p = centerOf(points); put(p.x, p.z, { type: "water", id: String(e.id), geometry: points, name: tags.name, tags });
  }
}
for (const e of raw.elements) {
  if (e.type !== "node" || !e.tags) continue;
  const p = nodes.get(e.id); if (!p) continue; const tags = e.tags;
  if (tags.natural === "tree") put(p.x, p.z, { type: "tree", id: String(e.id), geometry: [p], height: Number(tags.height ?? 7), tags });
  else if (tags.highway === "street_lamp" || tags.lamp === "yes") put(p.x, p.z, { type: "lamp", id: String(e.id), geometry: [p], tags });
  else if (tags.highway === "traffic_signals") put(p.x, p.z, { type: "signal", id: String(e.id), geometry: [p], tags });
  else if (tags.amenity || tags.shop || tags.tourism) put(p.x, p.z, { type: "poi", id: String(e.id), geometry: [p], name: tags.name, tags });
}
await mkdir("public/data/chunks", { recursive: true });
for (const [key, features] of chunks) await writeFile(`public/data/chunks/${key}.json`, JSON.stringify({ features }));
await writeFile("public/data/world-index.json", JSON.stringify({ originLat, originLon, chunkSize, chunks: [...chunks.keys()], roads: roadCount, buildings: buildingCount }));
console.log(`Built ${chunks.size} chunks: ${roadCount} road segments, ${buildingCount} building footprints.`);
