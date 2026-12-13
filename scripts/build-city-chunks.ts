import { mkdir, readFile, rm, writeFile } from "node:fs/promises";

type OsmElement = { type: "node" | "way" | "relation"; id: number; lat?: number; lon?: number; nodes?: number[]; tags?: Record<string, string> };
type Point = { x: number; z: number };
type Feature = { type: "road" | "building" | "park" | "water" | "coast" | "tree" | "lamp" | "signal" | "poi"; id: string; geometry: Point[]; height?: number; width?: number; name?: string; tags?: Record<string, string> };
type OSM = { elements: OsmElement[]; coverage?: { tiles?: number; succeeded?: number; failed?: string[] } };

const raw = JSON.parse(await readFile("public/data/osm-sochi.json", "utf8")) as OSM;
const originLat = 43.5815, originLon = 39.73, chunkSize = 500;
const metresPerDegreeLon = 111320 * Math.cos(originLat * Math.PI / 180);
const toLocal = (lat: number, lon: number): Point => ({ x: (lon - originLon) * metresPerDegreeLon, z: -(lat - originLat) * 111320 });
const nodes = new Map<number, Point>();
for (const element of raw.elements) {
  if (element.type === "node" && element.lat != null && element.lon != null) {
    nodes.set(element.id, toLocal(element.lat, element.lon));
  }
}

const chunks = new Map<string, Feature[]>();
const put = (x: number, z: number, feature: Feature) => {
  const key = `${Math.floor(x / chunkSize)}_${Math.floor(z / chunkSize)}`;
  const list = chunks.get(key) ?? [];
  list.push(feature);
  chunks.set(key, list);
};
const centerOf = (points: Point[]) => points.reduce(
  (center, point) => ({ x: center.x + point.x / points.length, z: center.z + point.z / points.length }),
  { x: 0, z: 0 }
);

const widths: Record<string, number> = {
  motorway: 15, motorway_link: 8, trunk: 13, trunk_link: 8, primary: 11, primary_link: 7.5,
  secondary: 9, secondary_link: 7, tertiary: 7.5, tertiary_link: 6.5,
  residential: 6, living_street: 5.5, unclassified: 5.5, service: 4.5,
  pedestrian: 4, footway: 2, cycleway: 2, path: 2, track: 3.5, steps: 2
};

let roadCount = 0, buildingCount = 0, parkCount = 0, waterCount = 0, coastCount = 0;
for (const element of raw.elements) {
  if (element.type !== "way" || !element.tags) continue;
  const tags = element.tags;
  const points = (element.nodes ?? []).map(id => nodes.get(id)).filter((point): point is Point => !!point);
  if (points.length < 2) continue;

  if (tags.highway && widths[tags.highway]) {
    const explicitWidth = Number((tags.width ?? "").replace(/[^0-9.]/g, ""));
    const lanes = Number(tags.lanes ?? 0);
    const width = Math.max(widths[tags.highway], Number.isFinite(explicitWidth) ? explicitWidth : 0, lanes > 0 ? lanes * 3.1 : 0);
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1];
      if (Math.hypot(a.x - b.x, a.z - b.z) < 0.3) continue;
      put((a.x + b.x) / 2, (a.z + b.z) / 2, {
        type: "road", id: `${element.id}:${i}`, geometry: [a, b], width, name: tags.name, tags
      });
      roadCount++;
    }
    continue;
  }

  if (tags.natural === "coastline") {
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1];
      put((a.x + b.x) / 2, (a.z + b.z) / 2, {
        type: "coast", id: `${element.id}:${i}`, geometry: [a, b], width: 4500, tags
      });
      coastCount++;
    }
    continue;
  }

  const closed = points.length >= 4 && Math.hypot(points[0].x - points[points.length - 1].x, points[0].z - points[points.length - 1].z) < 1;
  if (tags.building && closed) {
    const center = centerOf(points);
    const levels = Number(tags["building:levels"] ?? 0);
    const explicit = Number((tags.height ?? "").replace(/[^0-9.]/g, ""));
    put(center.x, center.z, {
      type: "building", id: String(element.id), geometry: points,
      height: Math.max(4, explicit || (levels > 0 ? levels * 3.1 : 9)),
      name: tags.name, tags
    });
    buildingCount++;
  } else if (closed && (
    tags.leisure === "park" || tags.leisure === "garden" ||
    ["grass", "recreation_ground", "forest"].includes(tags.landuse ?? "") ||
    tags.natural === "wood"
  )) {
    const center = centerOf(points);
    put(center.x, center.z, { type: "park", id: String(element.id), geometry: points, name: tags.name, tags });
    parkCount++;
  } else if (closed && (
    tags.natural === "water" || tags.natural === "beach" ||
    tags.waterway === "riverbank" || tags.landuse === "reservoir"
  )) {
    const center = centerOf(points);
    put(center.x, center.z, { type: "water", id: String(element.id), geometry: points, name: tags.name, tags });
    waterCount++;
  }
}

let treeCount = 0, lampCount = 0, signalCount = 0, poiCount = 0;
for (const element of raw.elements) {
  if (element.type !== "node" || !element.tags) continue;
  const point = nodes.get(element.id);
  if (!point) continue;
  const tags = element.tags;
  if (tags.natural === "tree") {
    put(point.x, point.z, { type: "tree", id: String(element.id), geometry: [point], height: Number(tags.height ?? 7), tags });
    treeCount++;
  } else if (tags.highway === "street_lamp" || tags.lamp === "yes") {
    put(point.x, point.z, { type: "lamp", id: String(element.id), geometry: [point], tags });
    lampCount++;
  } else if (tags.highway === "traffic_signals") {
    put(point.x, point.z, { type: "signal", id: String(element.id), geometry: [point], tags });
    signalCount++;
  } else if (tags.amenity || tags.shop || tags.tourism) {
    put(point.x, point.z, { type: "poi", id: String(element.id), geometry: [point], name: tags.name, tags });
    poiCount++;
  }
}

await rm("public/data/chunks", { recursive: true, force: true });
await mkdir("public/data/chunks", { recursive: true });
for (const [key, features] of chunks) {
  await writeFile(`public/data/chunks/${key}.json`, JSON.stringify({ features }));
}
await writeFile("public/data/world-index.json", JSON.stringify({
  originLat, originLon, chunkSize, chunks: [...chunks.keys()],
  roads: roadCount, buildings: buildingCount, parks: parkCount, water: waterCount, coastSegments: coastCount,
  trees: treeCount, lamps: lampCount, signals: signalCount, pointsOfInterest: poiCount,
  coverage: raw.coverage ?? null
}));
console.log(
  `Built Greater Sochi: ${chunks.size} chunks @ ${chunkSize}m | ${roadCount} road segments | ${buildingCount} buildings | ${treeCount} trees | ${parkCount} parks | ${coastCount} coastline segments.`
);
