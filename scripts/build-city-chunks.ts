import {cityAppearancePOIs} from '../src/world/map-poi.js';
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";

import { pointInFootprint, retailStyle } from "../src/world/map-style.js";

type OsmElement = {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  nodes?: number[];
  tags?: Record<string, string>;
};
type Point3 = { x: number; z: number };
type MapPoint = [number, number];
type Feature = {
  type: "road" | "building" | "park" | "water" | "beach" | "coast" | "tree" | "lamp" | "signal" | "poi";
  id: string;
  geometry: Point3[];
  height?: number;
  width?: number;
  roadOffset?:number;
  name?: string;
  tags?: Record<string, string>;
};
type OSM = { elements: OsmElement[]; coverage?: { tiles?: number; succeeded?: number; failed?: string[] } };

const raw = JSON.parse(await readFile("build-data/osm-sochi.json", "utf8")) as OSM;
const originLat = 43.5815, originLon = 39.73, chunkSize = 250;
const metresPerDegreeLon = 111320 * Math.cos(originLat * Math.PI / 180);
const toLocal = (lat: number, lon: number): Point3 => ({
  x: (lon - originLon) * metresPerDegreeLon,
  z: -(lat - originLat) * 111320
});
const toMap = (point: Point3): MapPoint => [point.x, -point.z];

const nodes = new Map<number, Point3>();
for (const element of raw.elements) {
  if (element.type === "node" && element.lat != null && element.lon != null) {
    nodes.set(element.id, toLocal(element.lat, element.lon));
  }
}

// The global physics snapshot needs road junctions and shape, not every survey vertex.
const nodeWayUse = new Map<number, number>();
for (const element of raw.elements) {
  if (element.type !== "way") continue;
  for (const id of element.nodes ?? []) nodeWayUse.set(id, (nodeWayUse.get(id) ?? 0) + 1);
}

// Iterative Ramer-Douglas-Peucker simplification, split at every shared OSM node.
// Use the SAME canonical polyline for road chunks and physics; never cut a shortcut through a bend.
const GRAPH_TOLERANCE = .2;
function simplifyRoadPoints(ids: number[], points: Point3[]): MapPoint[] {
  if (points.length <= 2 || ids.length !== points.length) return points.map(toMap);
  const anchors = [0];
  for (let i = 1; i < ids.length - 1; i++) {
    if ((nodeWayUse.get(ids[i]) ?? 0) > 1) anchors.push(i);
  }
  anchors.push(points.length - 1);
  const keep = new Uint8Array(points.length);
  keep[0] = 1;
  keep[points.length - 1] = 1;
  const toleranceSq = GRAPH_TOLERANCE * GRAPH_TOLERANCE;
  for (let span = 1; span < anchors.length; span++) {
    const first = anchors[span - 1], last = anchors[span];
    keep[first] = 1; keep[last] = 1;
    const stack: Array<[number, number]> = [[first, last]];
    while (stack.length) {
      const [start, end] = stack.pop()!;
      const a = points[start], b = points[end];
      const dx = b.x - a.x, dz = b.z - a.z;
      const lengthSq = dx * dx + dz * dz;
      let farthest = -1, maxDistanceSq = toleranceSq;
      for (let i = start + 1; i < end; i++) {
        const point = points[i];
        const t = lengthSq > 0 ? Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.z - a.z) * dz) / lengthSq)) : 0;
        const px = a.x + dx * t, pz = a.z + dz * t;
        const distanceSq = (point.x - px) ** 2 + (point.z - pz) ** 2;
        if (distanceSq > maxDistanceSq) { maxDistanceSq = distanceSq; farthest = i; }
      }
      if (farthest >= 0) {
        keep[farthest] = 1;
        stack.push([start, farthest], [farthest, end]);
      }
    }
  }
  const result: MapPoint[] = [];
  for (let i = 0; i < points.length; i++) if (keep[i]) result.push(toMap(points[i]));
  return result;
}

const chunks = new Map<string, Feature[]>();
const put = (x: number, z: number, feature: Feature) => {
  const key = `${Math.floor(x / chunkSize)}_${Math.floor(z / chunkSize)}`;
  const list = chunks.get(key) ?? [];
  list.push(feature);
  chunks.set(key, list);
};
const centerOf = (points: Point3[]) => points.reduce(
  (center, point) => ({ x: center.x + point.x / points.length, z: center.z + point.z / points.length }),
  { x: 0, z: 0 }
);

// A mapped OSM way can contain kilometre-long straight segments. Cut each render segment at
// the exact 500m chunk borders so its centreline is always present in the chunk the player
// is currently looking at, rather than disappearing with a neighbouring chunk's group.
const splitAtChunkBorders = (a: Point3, b: Point3) => {
  const dx = b.x - a.x, dz = b.z - a.z;
  const cuts = [0, 1];
  if (Math.abs(dx) > 1e-8) {
    const low = Math.min(a.x, b.x), high = Math.max(a.x, b.x);
    for (let boundary = (Math.floor(low / chunkSize) + 1) * chunkSize; boundary < high - 1e-8; boundary += chunkSize) {
      const t = (boundary - a.x) / dx;
      if (t > 1e-8 && t < 1 - 1e-8) cuts.push(t);
    }
  }
  if (Math.abs(dz) > 1e-8) {
    const low = Math.min(a.z, b.z), high = Math.max(a.z, b.z);
    for (let boundary = (Math.floor(low / chunkSize) + 1) * chunkSize; boundary < high - 1e-8; boundary += chunkSize) {
      const t = (boundary - a.z) / dz;
      if (t > 1e-8 && t < 1 - 1e-8) cuts.push(t);
    }
  }
  cuts.sort((left, right) => left - right);
  return cuts.slice(1).map((end, index) => {
    const start = cuts[index];
    const point = (t: number): Point3 => ({ x: a.x + dx * t, z: a.z + dz * t });
    const from = point(start), to = point(end);
    return { from, to, midpoint: { x: (from.x + to.x) / 2, z: (from.z + to.z) / 2 } };
  });
}

const widths: Record<string, number> = {
  motorway: 16, motorway_link: 8, trunk: 13, trunk_link: 8,
  primary: 12, primary_link: 7.5, secondary: 10, secondary_link: 7,
  tertiary: 9, tertiary_link: 6.5, residential: 7, living_street: 6,
  unclassified: 7, service: 4.5, road: 6, track: 3.5,
  pedestrian: 4, footway: 2, cycleway: 2, path: 2, steps: 2
};
const drivable = new Set([
  "motorway", "motorway_link", "trunk", "trunk_link", "primary", "primary_link",
  "secondary", "secondary_link", "tertiary", "tertiary_link", "residential",
  "living_street", "unclassified", "service", "road", "track", "pedestrian"
]);

const city = {
  meta: {
    origin: [originLat, originLon],
    generatedAt: new Date().toISOString(),
    source: "OpenStreetMap contributors",
    coverage: raw.coverage ?? null
  },
  roads: [] as Array<{
    id: number; pts: MapPoint[]; kind: string; width: number; name: string | null;
    oneway: boolean; bridge: boolean; tunnel: boolean; layer: number; surface: string | null;
  }>,
  buildings: [] as Array<{ pts: MapPoint[]; h: number; name?: string }>,
  benches: [] as MapPoint[],
  trees: [] as MapPoint[],
  lamps: [] as MapPoint[],
  water: [] as MapPoint[][],
  coastline: [] as MapPoint[][],
  beaches: [] as MapPoint[][],
  green: [] as MapPoint[][],
  signals: [] as MapPoint[],
  crossings: [] as MapPoint[],
  cafes: [] as MapPoint[],
  postboxes: [] as MapPoint[],
  monuments: [] as MapPoint[],
  steps: [] as MapPoint[][],
  fountains: [] as MapPoint[],
  squares: [] as Array<{ c: MapPoint; r: number; pts: MapPoint[] }>
};

let roadCount = 0, buildingCount = 0, parkCount = 0, waterCount = 0, coastCount = 0;
for (const element of raw.elements) {
  if (element.type !== "way" || !element.tags) continue;
  const tags = element.tags;
  const points = (element.nodes ?? []).map(id => nodes.get(id)).filter((point): point is Point3 => !!point);
  if (points.length < 2) continue;
  const mapPoints = points.map(toMap);

  if (tags.highway && widths[tags.highway]) {
    const explicitWidth = Number((tags.width ?? "").replace(/[^0-9.]/g, ""));
    const lanes = Number(tags.lanes ?? 0);
    const width = Math.max(
      widths[tags.highway],
      Number.isFinite(explicitWidth) ? explicitWidth : 0,
      lanes > 0 ? lanes * 3.1 : 0
    );
    let renderPoints=points;
    if (drivable.has(tags.highway) || ["footway","path","steps","cycleway"].includes(tags.highway)) {
      const onewayTag = tags.oneway ?? "";
      const oneway = onewayTag === "yes" || onewayTag === "1" || onewayTag === "true" || onewayTag === "-1";
      const pts = simplifyRoadPoints(element.nodes ?? [], points);
      if (onewayTag === "-1") pts.reverse();
      renderPoints=pts.map(([x,y])=>({x,z:-y}));
      city.roads.push({
        id: element.id, pts, kind: tags.highway, width,
        name: tags.name ?? null, oneway,
        bridge: !!tags.bridge && tags.bridge !== "no",
        tunnel: !!tags.tunnel && tags.tunnel !== "no",
        layer: Number(tags.layer ?? 0),
        surface: tags.surface ?? null
      });
    }
    let wayDistance=0;
    for (let i = 0; i < renderPoints.length - 1; i++) {
      const a = renderPoints[i], b = renderPoints[i + 1];
      if (Math.hypot(a.x - b.x, a.z - b.z) < 0.3) continue;
      const pieces = splitAtChunkBorders(a, b);
      pieces.forEach((piece, part) => {
        put(piece.midpoint.x, piece.midpoint.z, {
          type: "road", id: `${element.id}:${i}:${part}`,
          geometry: [piece.from, piece.to], width, roadOffset:wayDistance+Math.hypot(piece.from.x-a.x,piece.from.z-a.z),name: tags.name, tags
        });
        roadCount++;
      });
      wayDistance+=Math.hypot(a.x-b.x,a.z-b.z);
    }
    if (tags.highway === "steps") city.steps.push(mapPoints);
    continue;
  }

  if (tags.natural === "coastline") {
    city.coastline.push(mapPoints);
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i], b = points[i + 1];
      for (const [part, piece] of splitAtChunkBorders(a, b).entries()) {
        put(piece.midpoint.x, piece.midpoint.z, {
          type: "coast", id: `${element.id}:${i}:${part}`,
          geometry: [piece.from, piece.to], width: 4500, tags
        });
        coastCount++;
      }
    }
    continue;
  }

  const closed = points.length >= 4 &&
    Math.hypot(points[0].x - points[points.length - 1].x, points[0].z - points[points.length - 1].z) < 1;
  if (tags.building && closed) {
    const center = centerOf(points);
    const levels = Number(tags["building:levels"] ?? 0);
    const explicit = Number((tags.height ?? "").replace(/[^0-9.]/g, ""));
    const height = Math.max(4, Math.min(140, explicit || (levels > 0 ? levels * 3.1 : 9)));
    city.buildings.push({ pts: mapPoints, h: height, name: tags.name });
    put(center.x, center.z, {
      type: "building", id: String(element.id), geometry: points,
      height, name: tags.name, tags
    });
    buildingCount++;
  } else if (closed && (
    tags.natural === "beach" || tags.landuse === "beach" || tags.leisure === "beach_resort"
  )) {
    const center = centerOf(points);
    city.beaches.push(mapPoints);
    put(center.x, center.z, { type: "beach", id: String(element.id), geometry: points, name: tags.name, tags });
  } else if (closed && (
    tags.leisure === "park" || tags.leisure === "garden" ||
    ["grass", "recreation_ground", "forest"].includes(tags.landuse ?? "") ||
    tags.natural === "wood"
  )) {
    const center = centerOf(points);
    city.green.push(mapPoints);
    put(center.x, center.z, { type: "park", id: String(element.id), geometry: points, name: tags.name, tags });
    parkCount++;
  } else if (closed && (
    tags.natural === "water" || tags.waterway === "riverbank" || tags.landuse === "reservoir"
  )) {
    const center = centerOf(points);
    city.water.push(mapPoints);
    put(center.x, center.z, { type: "water", id: String(element.id), geometry: points, name: tags.name, tags });
    waterCount++;
  }
}

// Join shop POI nodes to their actual containing building, including chunk-edge neighbours.
// A nearby shop outside a footprint must not rename an unrelated building.
for (const element of raw.elements) {
  if (element.type !== "node" || !retailStyle(element.tags)) continue;
  const point = nodes.get(element.id);
  if (!point) continue;
  const cx = Math.floor(point.x / chunkSize), cz = Math.floor(point.z / chunkSize);
  let matched = false;
  for (let dx = -1; dx <= 1 && !matched; dx++) for (let dz = -1; dz <= 1 && !matched; dz++) {
    for (const feature of chunks.get(`${cx+dx}_${cz+dz}`) ?? []) {
      if (feature.type !== "building" || retailStyle(feature.tags, feature.name) || !pointInFootprint(point, feature.geometry)) continue;
      feature.tags = { ...feature.tags, ...Object.fromEntries(Object.entries(element.tags ?? {}).filter(([key]) => ["shop", "brand", "name"].includes(key))) };
      feature.name = element.tags?.name ?? element.tags?.brand ?? feature.name;
      matched = true;
      break;
    }
  }
}

let treeCount = 0, lampCount = 0, signalCount = 0, poiCount = 0;
for (const element of raw.elements) {
  if (element.type !== "node" || !element.tags) continue;
  const point = nodes.get(element.id);
  if (!point) continue;
  const tags = element.tags;
  const mapPoint = toMap(point);

  if (tags.amenity === "bench") {
    city.benches.push(mapPoint);
    put(point.x, point.z, { type: "poi", id: String(element.id), geometry: [point], tags });
    poiCount++;
  } else if (tags.natural === "tree") {
    city.trees.push(mapPoint);
    put(point.x, point.z, { type: "tree", id: String(element.id), geometry: [point], height: Number(tags.height ?? 7), tags });
    treeCount++;
  } else if (tags.highway === "street_lamp" || tags.lamp === "yes") {
    city.lamps.push(mapPoint);
    put(point.x, point.z, { type: "lamp", id: String(element.id), geometry: [point], tags });
    lampCount++;
  } else if (tags.highway === "traffic_signals") {
    city.signals.push(mapPoint);
    put(point.x, point.z, { type: "signal", id: String(element.id), geometry: [point], tags });
    signalCount++;
  } else if (tags.highway === "crossing") {
    city.crossings.push(mapPoint);
  } else if (/^(cafe|restaurant|bar)$/.test(tags.amenity ?? "")) {
    city.cafes.push(mapPoint);
    put(point.x, point.z, { type: "poi", id: String(element.id), geometry: [point], name: tags.name, tags });
    poiCount++;
  } else if (tags.amenity === "post_box") {
    city.postboxes.push(mapPoint);
  } else if (/^(monument|memorial|statue)$/.test(tags.historic ?? "")) {
    city.monuments.push(mapPoint);
  } else if (tags.amenity === "fountain") {
    city.fountains.push(mapPoint);
  } else if (tags.amenity || tags.shop || tags.tourism) {
    put(point.x, point.z, { type: "poi", id: String(element.id), geometry: [point], name: tags.name, tags });
    poiCount++;
  }
}

await mkdir("public/data", { recursive: true });
// The boot snapshot contains only global simulation data. Full building footprints and
// render-only parks/beaches already live in the compressed 250m chunk files and are streamed
// into the collision grid only while those districts are nearby.
const physicsCity = {
  pois:cityAppearancePOIs(raw.elements,toLocal,nodes),
  roads: city.roads,
  buildings: [],
  benches: city.benches,
  trees: city.trees,
  lamps: city.lamps,
  signals: city.signals,
  crossings: city.crossings,
  water: city.water,
  coastline: city.coastline
};
const cityJson = JSON.stringify(physicsCity);
const cityArchive = gzipSync(cityJson, { level: 9 });
await rm("public/data/city.json", { force: true });
await writeFile("public/data/city.json.gz", cityArchive);

// Store each 500m chunk in its own compressed file. 2x2 regional bundles caused
// neighbouring districts to be downloaded even when the player needed only one.
await rm("public/data/chunks", { recursive: true, force: true });
await rm("public/data/bundles", { recursive: true, force: true });
await mkdir("public/data/chunks", { recursive: true });
const chunkFiles: Record<string, string> = {};
let chunkArchiveBytes = 0;
for (const [key, features] of chunks) {
  const archive = gzipSync(JSON.stringify({ features }), { level: 9 });
  chunkArchiveBytes += archive.byteLength;
  const path = `chunks/${key}.json.gz`;
  chunkFiles[key] = path;
  await writeFile(`public/data/${path}`, archive);
}
const cityBytes = Buffer.byteLength(cityJson);
await writeFile("public/data/world-index.json", JSON.stringify({
  originLat, originLon, chunkSize, chunks: [...chunks.keys()],
  files: chunkFiles, chunkCount: chunks.size,
  cityBytes, cityGzipBytes: cityArchive.byteLength, chunkGzipBytes: chunkArchiveBytes,
  roads: roadCount, buildings: buildingCount, parks: parkCount, water: waterCount,
  coastSegments: coastCount, trees: treeCount, lamps: lampCount, signals: signalCount,
  pointsOfInterest: poiCount, coverage: raw.coverage ?? null
}));
console.log(
  `Built Greater Sochi: city ${(cityBytes/1048576).toFixed(1)} MB → gzip ${(cityArchive.byteLength/1048576).toFixed(1)} MB; ${chunks.size} individual chunks → ${(chunkArchiveBytes/1048576).toFixed(1)} MB gzip total | ${city.roads.length} road ways / ${roadCount} segments | ${buildingCount} buildings | ${treeCount} trees | ${parkCount} parks | ${waterCount} water polygons.`
);
