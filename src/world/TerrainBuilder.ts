import * as THREE from "three";
type ElevationGrid = { width: number; height: number; step: number; heights: number[] };
export class TerrainBuilder {
  private static grid: ElevationGrid | null = null;
  static async create() {
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}data/elevation-grid.json`);
      if (response.ok) this.grid = await response.json() as ElevationGrid;
    } catch { this.grid = null; }
    const grid = this.grid, width = grid?.width ?? 120, height = grid?.height ?? 120, step = grid?.step ?? 25;
    const vertices: number[] = [], indices: number[] = [];
    for (let z = 0; z < height; z++) for (let x = 0; x < width; x++) {
      const y = grid?.heights[z * width + x] ?? Math.sin(x * 0.12) * 3 + Math.cos(z * 0.09) * 4;
      vertices.push((x - (width - 1) / 2) * step, y, ((height - 1) / 2 - z) * step);
    }
    for (let z = 0; z < height - 1; z++) for (let x = 0; x < width - 1; x++) {
      const a = z * width + x, b = a + 1, c = a + width, d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
    geometry.setIndex(indices); geometry.computeVertexNormals();
    const terrain = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: 0x789078, roughness: 1, side: THREE.DoubleSide }));
    terrain.receiveShadow = true;
    return terrain;
  }
  static heightAt(x: number, z: number) {
    const grid = this.grid;
    if (!grid) return Math.sin(x * 0.012) * 3 + Math.cos(z * 0.009) * 4;
    const gx = THREE.MathUtils.clamp(x / grid.step + (grid.width - 1) / 2, 0, grid.width - 1);
    const gz = THREE.MathUtils.clamp((grid.height - 1) / 2 - z / grid.step, 0, grid.height - 1);
    const x0 = Math.floor(gx), z0 = Math.floor(gz), x1 = Math.min(x0 + 1, grid.width - 1), z1 = Math.min(z0 + 1, grid.height - 1);
    const tx = gx - x0, tz = gz - z0;
    const a = grid.heights[z0 * grid.width + x0], b = grid.heights[z0 * grid.width + x1];
    const c = grid.heights[z1 * grid.width + x0], d = grid.heights[z1 * grid.width + x1];
    return THREE.MathUtils.lerp(THREE.MathUtils.lerp(a, b, tx), THREE.MathUtils.lerp(c, d, tx), tz);
  }
}