import { execFileSync } from "node:child_process";
import { mkdir, rename, rm } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";

const source = "build-data/south-fed-district-latest.osm.pbf";
const extract = "build-data/sochi.osm.pbf";
const geojson = "build-data/sochi.geojson";
const output = "build-data/osm-sochi.json";
const nextOutput = `${output}.next`;
const url = "https://download.geofabrik.de/russia/south-fed-district-latest.osm.pbf";
const bbox = "39.10,43.35,40.05,44.08";
const overpassBbox = "43.35,39.10,44.08,40.05";
await mkdir("build-data", { recursive: true });
const valid = (path: string) => existsSync(path) && statSync(path).size > 1024;

// Never delete a usable cached snapshot before a replacement has been downloaded and converted.
const cachedSnapshot = valid(output);
const cachedPbf = valid(source);
let overpassXml = false;
let refreshAvailable = true;
if (cachedSnapshot && process.env.FORCE_OSM_REFRESH !== "1") {
  console.log("Using cached Greater Sochi OSM snapshot. Set FORCE_OSM_REFRESH=1 to refresh.");
} else {
  if (!cachedPbf || process.env.FORCE_OSM_REFRESH === "1") {
    console.log("Downloading current Geofabrik South Federal District OSM snapshot…");
    try {
      execFileSync("curl", ["--fail","--location","--show-error","--retry","5","--retry-delay","5","--retry-all-errors","--connect-timeout","20","--max-time","1800","--output",source,url], { stdio: "inherit" });
    } catch (error) {
      console.warn("Geofabrik is unreachable. Trying Overpass bbox mirrors instead.");
      const query = `[out:xml][timeout:900];(node(${overpassBbox});way(${overpassBbox});relation(${overpassBbox}););out body;>;out skel qt;`;
      for (const endpoint of ["https://overpass-api.de/api/interpreter","https://overpass.kumi.systems/api/interpreter"]) {
        try {
          execFileSync("curl", ["--fail","--location","--show-error","--retry","2","--retry-delay","4","--connect-timeout","20","--max-time","1200","--get","--data-urlencode",`data=${query}`,"--output","build-data/sochi.osm",endpoint], { stdio: "inherit" });
          if (valid("build-data/sochi.osm")) { overpassXml = true; break; }
        } catch { console.warn(`Overpass endpoint failed: ${endpoint}`); }
      }
      if (!overpassXml && !cachedPbf) {
        if (cachedSnapshot) { console.warn("Live OSM providers unavailable; keeping existing OSM snapshot."); refreshAvailable = false; }
        else throw new Error("Geofabrik and Overpass are unreachable and no cached OSM snapshot exists.", { cause: error });
      }
    }
  }
  if ((!cachedSnapshot || process.env.FORCE_OSM_REFRESH === "1") && refreshAvailable) {
    await rm(extract,{force:true}); await rm(geojson,{force:true});
    await rm(nextOutput,{force:true});
    if (overpassXml) {
      console.log("Converting Overpass OSM XML to tagged GeoJSON…");
      execFileSync("osmium", ["export","--attributes=type,id,way_nodes","--add-unique-id=type_id","--output",geojson,"build-data/sochi.osm"], { stdio:"inherit" });
    } else {
      if (!valid(source)) throw new Error("No usable Geofabrik PBF or Overpass XML was downloaded.");
      console.log("Extracting Greater Sochi coastal corridor with Osmium…");
      execFileSync("osmium", ["extract","--bbox",bbox,"--strategy","smart","--output",extract,source], { stdio:"inherit" });
      execFileSync("osmium", ["export","--attributes=type,id,way_nodes","--add-unique-id=type_id","--output",geojson,extract], { stdio:"inherit" });
    }
    console.log("Rebuilding OSM node/way database…");
    execFileSync("python3", ["tools/geojson-to-osm.py",geojson,nextOutput], { stdio:"inherit" });
    if (!valid(nextOutput)) throw new Error("The newly generated OSM snapshot is missing or empty; keeping the previous snapshot.");
    await rename(nextOutput, output);
  }
}
if (!valid(output)) throw new Error("The Sochi OSM snapshot is missing or empty.");
console.log("Greater Sochi OSM snapshot is ready for shared physics and streamed rendering.");
