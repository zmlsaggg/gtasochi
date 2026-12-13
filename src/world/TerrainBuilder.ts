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

type TerrainTile = { mesh: THREE.Mesh; visible: boolean };

const CELL_SPAN = 16;
const RENDER_RADIUS = 2;
const PRELOAD_RADIUS = 3;

export class TerrainBuilder {
  private static loaded = false;
  private static group: THREE.Group | null = null;
  private static material: THREE.Material | null = null;
  private static tiles = new Map<string, TerrainTile>();
  private static centerKey = "";

  static async create() {
    await this.loadHeightfield();
    const group = new THREE.Group();
    group.name = "Streamed Sochi terrain";
    this.group = group;
    this.material = this.createTerrainMaterial();
    this.tiles.clear();
    this.centerKey = "";

    // A flat fallback remains useful for local preview when the DEM service is unavailable.
    if (!terrainField()) {
      const mesh = new THREE.Mesh(groundGeometry(), this.material);
      mesh.name = "Fallback terrain";
      mesh.receiveShadow = true;
      group.add(mesh);
      return group;
    }

    // Create the initial 5×5 set. Engine.update() maintains it as the player travels.
    this.update(0, 0);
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

  /**
   * Stream terrain meshes around the player without streaming the physical heightfield itself.
   * Each tile is cut directly from the canonical DEM nodes; its triangles use the same diagonal
   * as groundHeight(), so tile seams and wheel contacts remain exact.
   */
  static update(x: number, z: number) {
    const field = terrainField();
    const group = this.group;
    const material = this.material;
    if (!field || !group || !material) return;

    const stepX = (field.maxX - field.minX) / (field.nx - 1);
    const stepY = (field.maxY - field.minY) / (field.ny - 1);
    const gridX = (x - field.minX) / stepX;
    const gridY = (-z - field.minY) / stepY;
    const centerI = Math.floor(gridX / CELL_SPAN);
    const centerJ = Math.floor(gridY / CELL_SPAN);
    const centerKey = `${centerI}:${centerJ}`;
    if (centerKey === this.centerKey) return;

    const wanted = new Set<string>();
    for (let tileJ = centerJ - PRELOAD_RADIUS; tileJ <= centerJ + PRELOAD_RADIUS; tileJ++) {
      for (let tileI = centerI - PRELOAD_RADIUS; tileI <= centerI + PRELOAD_RADIUS; tileI++) {
        const i0 = tileI * CELL_SPAN;
        const j0 = tileJ * CELL_SPAN;
        if (i0 >= field.nx - 1 || j0 >= field.ny - 1 || i0 + CELL_SPAN < 0 || j0 + CELL_SPAN < 0) continue;
        const key = `${tileI}:${tileJ}`;
        wanted.add(key);
        if (!this.tiles.has(key)) {
          const mesh = this.createTile(field, tileI, tileJ, stepX, stepY, material);
          if (!mesh) continue;
          group.add(mesh);
          this.tiles.set(key, { mesh, visible: false });
        }
      }
    }

    for (const [key, tile] of this.tiles) {
      const [tileI, tileJ] = key.split(":").map(Number);
      const shouldRender =
        Math.abs(tileI - centerI) <= RENDER_RADIUS &&
        Math.abs(tileJ - centerJ) <= RENDER_RADIUS;
      tile.mesh.visible = shouldRender;
      tile.visible = shouldRender;
      if (!wanted.has(key)) {
        group.remove(tile.mesh);
        tile.mesh.geometry.dispose();
        this.tiles.delete(key);
      }
    }

    this.centerKey = centerKey;
  }

  static getTileStats() {
    let visible = 0;
    for (const tile of this.tiles.values()) if (tile.visible) visible++;
    return { loaded: this.tiles.size, visible, cellSpan: CELL_SPAN };
  }

  private static createTile(
    field: NonNullable<ReturnType<typeof terrainField>>,
    tileI: number,
    tileJ: number,
    stepX: number,
    stepY: number,
    material: THREE.Material
  ) {
    const i0 = Math.max(0, tileI * CELL_SPAN);
    const j0 = Math.max(0, tileJ * CELL_SPAN);
    const i1 = Math.min(field.nx - 1, (tileI + 1) * CELL_SPAN);
    const j1 = Math.min(field.ny - 1, (tileJ + 1) * CELL_SPAN);
    if (i1 - i0 < 1 || j1 - j0 < 1) return null;

    const width = i1 - i0 + 1;
    const height = j1 - j0 + 1;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const worldX = field.minX + i * stepX;
        const mapY = field.minY + j * stepY;
        positions.push(worldX, groundHeight(worldX, -mapY) - 0.05, -mapY);
        uvs.push(worldX / 50, -mapY / 50);
      }
    }

    for (let j = 0; j < height - 1; j++) {
      for (let i = 0; i < width - 1; i++) {
        const a = j * width + i, b = a + 1, d = a + width, c = d + 1;
        indices.push(a, b, c, a, c, d);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();

    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `Terrain tile ${tileI},${tileJ}`;
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    mesh.visible = false;
    mesh.renderOrder = -10;
    return mesh;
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
    texture.repeat.set(1, 1);
    texture.anisotropy = 4;
    return new THREE.MeshStandardMaterial({ map: texture, color: 0xc3c6a9, roughness: 1 });
  }
}
