import { execFileSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";

const heightfield = "public/data/heightfield.bin";
if (process.env.FORCE_TERRAIN_REFRESH !== "1" && existsSync(heightfield) && statSync(heightfield).size > 1024) {
  console.log("Using cached Sochi heightfield. Set FORCE_TERRAIN_REFRESH=1 to fetch fresh elevation tiles.");
} else {
  console.log("Baking Sochi's regional heightfield from AWS Terrarium tiles…");
  execFileSync("python3", ["tools/bake-terrain.py"], { stdio: "inherit" });
}
if (!existsSync(heightfield) || statSync(heightfield).size <= 1024) throw new Error("Unified terrain heightfield is missing or empty.");
console.log("Unified terrain grid is ready for renderer and vehicle physics.");
