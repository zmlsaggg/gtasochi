import { mkdir, writeFile } from "node:fs/promises";

type OsmElement = { type: "node" | "way" | "relation"; id: number; lat?: number; lon?: number; nodes?: number[]; tags?: Record<string, string> };
type OsmResponse = { elements: OsmElement[]; osm3s?: { timestamp_osm_base?: string } };

const tiles = [
  ["Магри", 44.0187, 39.1627], ["Макопсе", 43.9908, 39.2187], ["Лазаревское-1", 43.9500, 39.2700],
  ["Лазаревское-2", 43.9103, 39.3317], ["Аше", 43.8700, 39.3900], ["Головинка", 43.8300, 39.4800],
  ["Якорная Щель", 43.7950, 39.5400], ["Вардане", 43.7500, 39.5750], ["Лоо", 43.7040, 39.5870],
  ["Дагомыс", 43.6650, 39.6550], ["Мамайка", 43.6200, 39.7000], ["Центр", 43.5815, 39.7300],
  ["Мацеста", 43.5550, 39.7900], ["Хоста", 43.5200, 39.8400], ["Кудепста", 43.4955, 39.8930],
  ["Адлер", 43.4450, 39.9200], ["Олимпийский парк", 43.4050, 39.9700], ["Псоу", 43.3900, 40.0150]
] as const;

const latRadius = 0.027;
const lonRadius = 0.037;
// These are documented public global Overpass instances. The Russian VK Maps mirror is first
// because it explicitly welcomes use from projects; Private.coffee is the second failover.
const endpoints = [
  "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
  "https://lz4.overpass-api.de/api/interpreter",
  "https://overpass-api.de/api/interpreter",
  "https://overpass.nchc.org.tw/api/interpreter"
];
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function fetchTile(name: string, lat: number, lon: number): Promise<OsmElement[]> {
  const bbox = [
    (lat - latRadius).toFixed(5), (lon - lonRadius).toFixed(5),
    (lat + latRadius).toFixed(5), (lon + lonRadius).toFixed(5)
  ].join(",");
  const query = `[out:json][timeout:90];(
    way["building"](${bbox});
    way["highway"](${bbox});
    way["leisure"~"park|garden"](${bbox});
    way["landuse"~"grass|recreation_ground|reservoir|forest"](${bbox});
    way["natural"~"water|coastline|beach|wood"](${bbox});
    way["waterway"="riverbank"](${bbox});
    node["natural"="tree"](${bbox});
    node["highway"~"traffic_signals|street_lamp"](${bbox});
    node["amenity"](${bbox}); node["shop"](${bbox}); node["tourism"](${bbox});
  );out body;>;out skel qt;`;

  const errors: string[] = [];
  for (const endpoint of endpoints) {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/x-www-form-urlencoded",
          "accept": "application/json",
          "user-agent": "GrandTheftSochi/0.1 (https://github.com/zmlsaggg/gtasochi; OpenStreetMap snapshot builder)"
        },
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(120_000)
      });
      const body = await response.text();
      if (!response.ok) {
        const retryAfter = response.headers.get("retry-after");
        throw new Error(`HTTP ${response.status}${retryAfter ? ` retry-after=${retryAfter}s` : ""}: ${body.slice(0, 180).replace(/\\s+/g, " ")}`);
      }

      let data: OsmResponse;
      try {
        data = JSON.parse(body) as OsmResponse;
      } catch {
        throw new Error(`non-JSON response: ${body.slice(0, 180).replace(/\\s+/g, " ")}`);
      }
      if (!Array.isArray(data.elements)) {
        throw new Error(`Overpass returned no elements array: ${body.slice(0, 240).replace(/\\s+/g, " ")}`);
      }

      console.log(
        `[${name}] ${data.elements.length.toLocaleString("en-US")} OSM elements` +
        (data.osm3s?.timestamp_osm_base ? ` (snapshot ${data.osm3s.timestamp_osm_base})` : "")
      );
      return data.elements;
    } catch (error) {
      const message = String(error);
      errors.push(`${endpoint}: ${message}`);
      console.warn(`[${name}] ${message}`);
      // A cool-down is important: immediately retrying after 429 makes public mirrors less reliable.
      await sleep(message.includes("429") ? 8_000 : 2_500);
    }
  }
  throw new Error(`All Overpass endpoints failed for ${name}: ${errors.join(" | ")}`);
}

const collected = new Map<string, OsmElement>();
const failed: string[] = [];
for (let index = 0; index < tiles.length; index++) {
  const [name, lat, lon] = tiles[index];
  try {
    const elements = await fetchTile(name, lat, lon);
    for (const element of elements) {
      const key = `${element.type}/${element.id}`;
      // Recursive "out skel" responses must not erase tags returned by "out body".
      const previous = collected.get(key);
      if (!previous || element.tags || !previous.tags) collected.set(key, element);
    }
  } catch (error) {
    failed.push(name);
    console.error(String(error));
  }

  console.log(`Map tiles: ${index + 1}/${tiles.length}; unique OSM elements: ${collected.size.toLocaleString("en-US")}`);
  // One request at a time, with a pause between tiles: these are community-run public services.
  if (index < tiles.length - 1) await sleep(5_000);
}

const succeeded = tiles.length - failed.length;
if (succeeded < Math.ceil(tiles.length * 0.75) || collected.size === 0) {
  throw new Error(`Only ${succeeded}/${tiles.length} Greater Sochi tiles succeeded. Refusing to publish an incomplete city snapshot.`);
}

await mkdir("build-data", { recursive: true });
await writeFile("build-data/osm-sochi.json", JSON.stringify({
  generatedAt: new Date().toISOString(),
  origin: { latitude: 43.5815, longitude: 39.73 },
  coverage: { tiles: tiles.length, succeeded, failed },
  elements: [...collected.values()]
}));
console.log(`Saved Greater Sochi coast snapshot: ${succeeded}/${tiles.length} tiles, ${collected.size.toLocaleString("en-US")} unique elements.`);
