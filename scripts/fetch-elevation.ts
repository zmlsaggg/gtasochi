import { mkdir, writeFile } from "node:fs/promises";

const originLat = 43.5815;
const originLon = 39.73;
type Region = { name: string; south: number; north: number; west: number; east: number; step: number; output: string };

const regions: Region[] = [
  { name: "Greater Sochi regional terrain", south: 43.36, north: 44.05, west: 39.12, east: 40.05, step: 1000, output: "public/data/elevation-grid.json" },
  { name: "Central Sochi detail terrain", south: 43.568, north: 43.595, west: 39.712, east: 39.748, step: 25, output: "public/data/elevation-detail.json" }
];

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function fetchGrid(region: Region) {
  const latStep = region.step / 111320;
  const lonStep = region.step / (111320 * Math.cos(originLat * Math.PI / 180));
  const width = Math.ceil((region.east - region.west) / lonStep) + 1;
  const height = Math.ceil((region.north - region.south) / latStep) + 1;
  const points: { latitude: number; longitude: number }[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      points.push({ latitude: region.south + y * latStep, longitude: region.west + x * lonStep });
    }
  }

  const heights = new Array<number>(points.length);
  const batches = Math.ceil(points.length / 100);
  console.log(`${region.name}: ${width}×${height} samples in ${batches} requests`);

  for (let batchIndex = 0; batchIndex < batches; batchIndex++) {
    const start = batchIndex * 100;
    const batch = points.slice(start, start + 100);
    let received = false;
    let lastError: unknown;
    for (let attempt = 0; attempt < 5 && !received; attempt++) {
      try {
        const response = await fetch("https://api.open-elevation.com/api/v1/lookup", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ locations: batch }),
          signal: AbortSignal.timeout(60000)
        });
        if (!response.ok) throw new Error(`Elevation HTTP ${response.status}`);
        const data = await response.json() as { results: Array<{ elevation: number }> };
        if (data.results.length !== batch.length || data.results.some(item => !Number.isFinite(item.elevation))) {
          throw new Error("Elevation result count or values are invalid");
        }
        data.results.forEach((item, index) => { heights[start + index] = item.elevation; });
        received = true;
      } catch (error) {
        lastError = error;
        console.warn(`${region.name} batch ${batchIndex + 1}/${batches}, attempt ${attempt + 1}: ${String(error)}`);
        await sleep(1200 * (attempt + 1));
      }
    }
    if (!received) throw new Error(`Could not fetch ${region.name} batch ${batchIndex + 1}: ${String(lastError)}`);
    if (batchIndex % 10 === 0 || batchIndex === batches - 1) {
      console.log(`${region.name}: ${Math.min(start + batch.length, points.length)}/${points.length} samples`);
    }
    await sleep(200);
  }

  await mkdir("public/data", { recursive: true });
  await writeFile(region.output, JSON.stringify({
    width, height, step: region.step, south: region.south, west: region.west,
    originLat, originLon, heights
  }));
}

for (const region of regions) await fetchGrid(region);
