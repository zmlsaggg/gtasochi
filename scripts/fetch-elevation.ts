import { execFileSync } from "node:child_process";

console.log("Baking Sochi's regional heightfield from AWS Terrarium tiles…");
execFileSync("python3", ["tools/bake-terrain.py"], { stdio: "inherit" });
console.log("Unified terrain grid generated for both the Three.js renderer and vehicle physics.");
