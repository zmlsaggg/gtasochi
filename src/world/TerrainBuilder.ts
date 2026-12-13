import * as THREE from "three";

type ElevationGrid = {
  width: number;
  height: number;
  step: number;
  south: number;
  west: number;
  originLat: number;
  originLon: number;
  heights: number[];
};

type GridBounds = { minX: number; maxX: number; minZ: number; maxZ: number };

export class TerrainBuilder {
  private static worldGrid: ElevationGrid | null = null;
  private static detailGrid: ElevationGrid | null = null;
  private static worldBounds: GridBounds | null = null;
  private static detailBounds: GridBounds | null = null;
  private static readonly detailBlendDistance = 350;

  static async create() {
    const base = import.meta.env.BASE_URL;
    const [worldResponse, detailResponse] = await Promise.all([
      fetch(`${base}data/elevation-grid.json`).catch(() => null),
      fetch(`${base}data/elevation-detail.json`).catch(() => null)
    ]);

    if (worldResponse?.ok) {
      this.worldGrid = await worldResponse.json() as ElevationGrid;
      this.worldBounds = this.bounds(this.worldGrid);
    } else {
      this.worldGrid = null;
      this.worldBounds = null;
    }
    if (detailResponse?.ok) {
      this.detailGrid = await detailResponse.json() as ElevationGrid;
      this.detailBounds = this.bounds(this.detailGrid);
    } else {
      this.detailGrid = null;
      this.detailBounds = null;
    }

    const group = new THREE.Group();
    group.name = "Sochi terrain";
    if (this.worldGrid) {
      group.add(this.createGridMesh(this.worldGrid, 4, false));
    } else {
      group.add(this.createFallbackTerrain());
    }
    if (this.detailGrid) {
      group.add(this.createGridMesh(this.detailGrid, 1, true));
    }
    return group;
  }

  static heightAt(x: number, z: number) {
    const baseHeight = this.worldGrid
      ? this.sampleGrid(this.worldGrid, x, z)
      : Math.sin(x * 0.012) * 3 + Math.cos(z * 0.009) * 4;

    if (!this.detailGrid || !this.detailBounds) return baseHeight;
    const bounds = this.detailBounds;
    if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) return baseHeight;

    const edgeDistance = Math.max(0, Math.min(
      x - bounds.minX, bounds.maxX - x, z - bounds.minZ, bounds.maxZ - z
    ));
    const t = THREE.MathUtils.clamp(edgeDistance / this.detailBlendDistance, 0, 1);
    const blend = t * t * (3 - 2 * t);
    const detailHeight = this.sampleGrid(this.detailGrid, x, z);
    return THREE.MathUtils.lerp(baseHeight, detailHeight, blend);
  }

  private static bounds(grid: ElevationGrid): GridBounds {
    const x0 = (grid.west - grid.originLon) * 111320 * Math.cos(grid.originLat * Math.PI / 180);
    const z0 = -(grid.south - grid.originLat) * 111320;
    return {
      minX: x0,
      maxX: x0 + (grid.width - 1) * grid.step,
      minZ: z0 - (grid.height - 1) * grid.step,
      maxZ: z0
    };
  }

  private static sampleGrid(grid: ElevationGrid, x: number, z: number) {
    const x0 = (grid.west - grid.originLon) * 111320 * Math.cos(grid.originLat * Math.PI / 180);
    const z0 = -(grid.south - grid.originLat) * 111320;
    const gx = THREE.MathUtils.clamp((x - x0) / grid.step, 0, grid.width - 1);
    const gz = THREE.MathUtils.clamp((z0 - z) / grid.step, 0, grid.height - 1);
    const x1 = Math.min(Math.floor(gx) + 1, grid.width - 1);
    const z1 = Math.min(Math.floor(gz) + 1, grid.height - 1);
    const ix = Math.floor(gx), iz = Math.floor(gz);
    const tx = gx - ix, tz = gz - iz;
    const a = grid.heights[iz * grid.width + ix] ?? 0;
    const b = grid.heights[iz * grid.width + x1] ?? a;
    const c = grid.heights[z1 * grid.width + ix] ?? a;
    const d = grid.heights[z1 * grid.width + x1] ?? c;
    return THREE.MathUtils.lerp(
      THREE.MathUtils.lerp(a, b, tx),
      THREE.MathUtils.lerp(c, d, tx),
      tz
    );
  }

  private static createGridMesh(grid: ElevationGrid, subdivisions: number, isDetail: boolean) {
    const width = (grid.width - 1) * subdivisions + 1;
    const height = (grid.height - 1) * subdivisions + 1;
    const step = grid.step / subdivisions;
    const x0 = (grid.west - grid.originLon) * 111320 * Math.cos(grid.originLat * Math.PI / 180);
    const z0 = -(grid.south - grid.originLat) * 111320;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    for (let row = 0; row < height; row++) {
      const z = z0 - row * step;
      for (let column = 0; column < width; column++) {
        const x = x0 + column * step;
        const sampled = isDetail ? this.heightAt(x, z) : this.sampleGrid(grid, x, z);
        positions.push(x, sampled + (isDetail ? 0.045 : 0), z);
        uvs.push(x / 42, z / 42);
      }
    }
    for (let row = 0; row < height - 1; row++) {
      for (let column = 0; column < width - 1; column++) {
        const a = row * width + column, b = a + 1, c = a + width, d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, this.terrainMaterial());
    mesh.name = isDetail ? "Central Sochi terrain detail" : "Greater Sochi regional terrain";
    mesh.receiveShadow = true;
    return mesh;
  }

  private static terrainMaterial() {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#829477";
    context.fillRect(0, 0, 128, 128);
    let seed = 0x51c01;
    const random = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 3600; i++) {
      const tone = Math.floor(72 + random() * 48);
      context.fillStyle = `rgba(${tone},${tone + 15},${tone - 8},${0.12 + random() * 0.2})`;
      const size = 1 + random() * 2.5;
      context.fillRect(random() * 128, random() * 128, size, size);
    }
    for (let i = 0; i < 18; i++) {
      context.fillStyle = i % 2 ? "rgba(190,166,116,.06)" : "rgba(42,82,55,.07)";
      context.beginPath();
      context.ellipse(random() * 128, random() * 128, 5 + random() * 18, 4 + random() * 12, random() * Math.PI, 0, Math.PI * 2);
      context.fill();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 4;
    return new THREE.MeshStandardMaterial({ map: texture, color: 0xc3c6a9, roughness: 1 });
  }

  private static createFallbackTerrain() {
    const width = 120, height = 120, step = 25;
    const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
    for (let row = 0; row < height; row++) {
      for (let column = 0; column < width; column++) {
        const x = (column - (width - 1) / 2) * step;
        const z = ((height - 1) / 2 - row) * step;
        positions.push(x, Math.sin(x * 0.12) * 3 + Math.cos(z * 0.09) * 4, z);
        uvs.push(x / 42, z / 42);
      }
    }
    for (let row = 0; row < height - 1; row++) for (let column = 0; column < width - 1; column++) {
      const a = row * width + column, b = a + 1, c = a + width, d = c + 1;
      indices.push(a, b, c, b, d, c);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new THREE.Mesh(geometry, this.terrainMaterial());
    mesh.receiveShadow = true;
    return mesh;
  }
}
