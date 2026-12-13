import * as THREE from "three";
import { setHeightfield, groundHeight, surfaceHeight, groundNormal, terrainField } from "../lux/world/terrain.js";
import { groundGeometry } from "../lux/render/terrain-mesh.js";

type Heightfield = {
  nx: number;
  ny: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  heights: ArrayLike<number>;
};

type HeightfieldMeta = Omit<Heightfield, "heights"> & {
  step?: number;
  encoding?: "int16-decimeters" | "float32-metres";
  file?: string;
  heights?: number[];
};

export class TerrainBuilder {
  private static loaded = false;
  private static fallbackHeight = 0;

  static async create() {
    await this.loadHeightfield();
    const geometry = groundGeometry();
    const group = new THREE.Group();
    group.name = "Sochi terrain";

    const material = this.createTerrainMaterial();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = "Unified Sochi ground surface";
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    mesh.renderOrder = -10;
    group.add(mesh);
    return group;
  }

  private static async loadHeightfield() {
    if (this.loaded) return;
    this.loaded = true;
    const base = import.meta.env.BASE_URL;
    try {
      const response = await fetch(`${base}data/heightfield.json`, { cache: "force-cache" });
      if (response.ok) {
        const meta = await response.json() as HeightfieldMeta;
        let heights: ArrayLike<number> | null = null;
        if (meta.file && meta.encoding === "int16-decimeters") {
          const dataResponse = await fetch(`${base}data/${meta.file}`, { cache: "force-cache" });
          if (!dataResponse.ok) throw new Error(`heightfield binary HTTP ${dataResponse.status}`);
          const bytes = await dataResponse.arrayBuffer();
          if (bytes.byteLength !== meta.nx * meta.ny * 2) {
            throw new Error(`heightfield.bin has ${bytes.byteLength} bytes; expected ${meta.nx * meta.ny * 2}`);
          }
          const encoded = new Int16Array(bytes);
          const decoded = new Float32Array(encoded.length);
          for (let i = 0; i < encoded.length; i++) decoded[i] = encoded[i] / 10;
          heights = decoded;
        } else if (meta.heights) {
          heights = Float32Array.from(meta.heights);
        }
        if (!heights) throw new Error("heightfield metadata does not reference usable height data");
        const field: Heightfield = {
          nx: meta.nx, ny: meta.ny,
          minX: meta.minX, maxX: meta.maxX,
          minY: meta.minY, maxY: meta.maxY,
          heights
        };
        setHeightfield(field);
        console.info(`[terrain] loaded unified ${field.nx}×${field.ny} heightfield`);
        return;
      }

      // Backward compatibility with the earlier Overpass/Open-Elevation build pipeline.
      const legacy = await fetch(`${base}data/elevation-grid.json`);
      if (legacy.ok) {
        const grid = await legacy.json() as {
          width: number; height: number; step: number; south: number; west: number;
          originLat: number; originLon: number; heights: number[];
        };
        const metresPerDegreeLon = 111320 * Math.cos(grid.originLat * Math.PI / 180);
        const minX = (grid.west - grid.originLon) * metresPerDegreeLon;
        const minY = (grid.south - grid.originLat) * 111320;
        setHeightfield({
          nx: grid.width, ny: grid.height,
          minX, maxX: minX + (grid.width - 1) * grid.step,
          minY, maxY: minY + (grid.height - 1) * grid.step,
          heights: Float32Array.from(grid.heights)
        });
        console.warn("[terrain] using legacy elevation-grid.json; rebuild the binary unified heightfield for final quality");
      } else {
        console.warn("[terrain] no elevation data found; physics and rendering both use a flat fallback");
      }
    } catch (error) {
      setHeightfield(null);
      console.error("[terrain] failed to load heightfield:", error);
    }
  }

  static heightAt(x: number, z: number) {
    return groundHeight(x, z);
  }

  static roadHeightAt(x: number, z: number, tags?: Record<string, string>) {
    const bridge = tags?.bridge === "yes" || tags?.bridge === "true" || Boolean(tags?.bridge && tags.bridge !== "no");
    return bridge ? surfaceHeight(x, z) : groundHeight(x, z);
  }

  static surfaceAt(x: number, z: number, reference?: number) {
    return surfaceHeight(x, z, reference);
  }

  static normalAt(x: number, z: number) {
    return groundNormal(x, z);
  }

  private static createTerrainMaterial() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    const context = canvas.getContext("2d");
    if (!context) return new THREE.MeshStandardMaterial({ color: 0x879879, roughness: 1 });
    context.fillStyle = "#819374";
    context.fillRect(0, 0, canvas.width, canvas.height);

    let seed = 0x51c01;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 9000; i++) {
      const tone = Math.floor(72 + random() * 48);
      context.fillStyle = `rgba(${tone},${tone + 15},${tone - 8},${0.1 + random() * 0.18})`;
      const size = 0.8 + random() * 2.2;
      context.fillRect(random() * 256, random() * 256, size, size);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(28, 28);
    texture.anisotropy = 4;
    return new THREE.MeshStandardMaterial({ map: texture, color: 0xc3c6a9, roughness: 1 });
  }
}
