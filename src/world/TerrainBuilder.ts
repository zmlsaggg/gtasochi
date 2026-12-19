import * as THREE from "three";
import { setHeightfield, groundHeight, surfaceHeight, groundNormal, terrainField } from "../lux/world/terrain.js";
import { groundGeometry } from "../lux/render/terrain-mesh.js";
import { getPBRTextureLibrary, type PBRTextureLibrary } from "../render/PBRTextureLibrary";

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
  private static weather={wetness:{value:0},snowLine:{value:2500}};
  static setWeather(wetness:number,temperature:number){this.weather.wetness.value=wetness;this.weather.snowLine.value=Math.max(600,temperature*150+600);}
  private static urban={map:{value:new THREE.DataTexture(new Uint8Array([0,0,0,255]),1,1)},region:{value:new THREE.Vector3(0,0,1)}};
  static setUrbanMask(texture:THREE.Texture,x:number,z:number,span:number){this.urban.map.value=texture as THREE.DataTexture;this.urban.region.value.set(x,z,span);}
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
    const textureLibrary = await getPBRTextureLibrary();
    this.material = this.createTerrainMaterial(textureLibrary.terrain);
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
    if (material.userData.terrainSlopeBlend) {
      const normals = geometry.getAttribute("normal");
      const slopes = new Float32Array(normals.count);
      for (let i = 0; i < normals.count; i++) {
        const slope = 1 - Math.abs(normals.getY(i));
        slopes[i] = Math.max(0, Math.min(1, (slope - 0.16) / 0.44));
      }
      geometry.setAttribute("terrainSlope", new THREE.Float32BufferAttribute(slopes, 1));
    }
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

  private static createTerrainMaterial(terrain: PBRTextureLibrary["terrain"]) {
    const size = 512;
    const colorCanvas = document.createElement("canvas");
    colorCanvas.width = colorCanvas.height = size;
    const colorContext = colorCanvas.getContext("2d")!;
    const colorImage = colorContext.createImageData(size, size);
    const heights = new Float32Array(size * size);
    const rocks = new Float32Array(size * size);
    let seed = 0x51c01;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = y * size + x;
        const broad = Math.sin(x * .013 + Math.sin(y * .009) * 1.3) * .5 +
          Math.cos(y * .011 + Math.sin(x * .006) * 1.1) * .5;
        const middle = Math.sin(x * .071 + y * .034) * .5 +
          Math.cos(y * .063 - x * .027) * .5;
        const grain = random() - .5;
        const h = Math.max(0, Math.min(1, .52 + broad * .13 + middle * .065 + grain * .075));
        heights[i] = h;
        const rock = Math.max(0, Math.min(1, (broad * .52 + middle * .36 + grain * .18 - .27) * 1.45));
        rocks[i] = rock;
        const grassR = 77 + h * 16 + grain * 17;
        const grassG = 112 + h * 24 + broad * 13 + grain * 19;
        const grassB = 65 + h * 10 + middle * 8 + grain * 12;
        const stoneR = 112 + middle * 15 + grain * 20;
        const stoneG = 112 + middle * 14 + grain * 18;
        const stoneB = 102 + middle * 13 + grain * 16;
        const blend = rock;
        const p = i * 4;
        colorImage.data[p] = Math.max(0, Math.min(255, grassR * (1 - blend) + stoneR * blend));
        colorImage.data[p + 1] = Math.max(0, Math.min(255, grassG * (1 - blend) + stoneG * blend));
        colorImage.data[p + 2] = Math.max(0, Math.min(255, grassB * (1 - blend) + stoneB * blend));
        colorImage.data[p + 3] = 255;
      }
    }
    colorContext.putImageData(colorImage, 0, 0);

    const normalCanvas = document.createElement("canvas");
    normalCanvas.width = normalCanvas.height = size;
    const normalContext = normalCanvas.getContext("2d")!;
    const normalImage = normalContext.createImageData(size, size);
    const roughCanvas = document.createElement("canvas");
    roughCanvas.width = roughCanvas.height = size;
    const roughContext = roughCanvas.getContext("2d")!;
    const roughImage = roughContext.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      const above = Math.max(0, y - 1), below = Math.min(size - 1, y + 1);
      for (let x = 0; x < size; x++) {
        const left = Math.max(0, x - 1), right = Math.min(size - 1, x + 1);
        const i = y * size + x;
        let nx = -(heights[y * size + right] - heights[y * size + left]) * 2.2;
        let ny = -(heights[below * size + x] - heights[above * size + x]) * 2.2;
        let nz = 1;
        const inverseLength = 1 / Math.hypot(nx, ny, nz);
        nx *= inverseLength; ny *= inverseLength; nz *= inverseLength;
        const p = i * 4;
        normalImage.data[p] = Math.round((nx * .5 + .5) * 255);
        normalImage.data[p + 1] = Math.round((ny * .5 + .5) * 255);
        normalImage.data[p + 2] = Math.round((nz * .5 + .5) * 255);
        normalImage.data[p + 3] = 255;
        const rough = Math.round(196 + rocks[i] * 44);
        roughImage.data[p] = rough;
        roughImage.data[p + 1] = rough;
        roughImage.data[p + 2] = rough;
        roughImage.data[p + 3] = 255;
      }
    }
    normalContext.putImageData(normalImage, 0, 0);
    roughContext.putImageData(roughImage, 0, 0);

    const fallbackMap = new THREE.CanvasTexture(colorCanvas);
    fallbackMap.colorSpace = THREE.SRGBColorSpace;
    const fallbackNormal = new THREE.CanvasTexture(normalCanvas);
    const fallbackRoughness = new THREE.CanvasTexture(roughCanvas);
    for (const texture of [fallbackMap, fallbackNormal, fallbackRoughness]) {
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.anisotropy = 8;
    }
    const map = terrain.grass?.color.clone() ?? fallbackMap;
    const normalMap = terrain.grass?.normal.clone() ?? fallbackNormal;
    const roughnessMap = terrain.grass?.material?.clone() ?? fallbackRoughness;
    for (const texture of [map, normalMap, roughnessMap]) {
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(20, 20);
      texture.anisotropy = 8;
    }
    const rockMap = terrain.rock?.color.clone();
    if (rockMap) {
      rockMap.wrapS = rockMap.wrapT = THREE.RepeatWrapping;
      rockMap.repeat.set(20, 20);
      rockMap.anisotropy = 8;
    }
    const material = new THREE.MeshStandardMaterial({
      map, normalMap, roughnessMap, roughness: .93, metalness: 0
    });
    material.normalScale.set(.62, .62);
    if (rockMap) {
      material.userData.terrainSlopeBlend = true;
      material.onBeforeCompile = shader => {
        shader.uniforms.terrainRockMap = { value: rockMap };
        shader.vertexShader = shader.vertexShader.replace(
          "#include <common>",
          "#include <common>\nattribute float terrainSlope;\nvarying float vTerrainSlope;"
        ).replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\nvTerrainSlope = terrainSlope;"
        );
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <common>",
          "#include <common>\nuniform sampler2D terrainRockMap;\nvarying float vTerrainSlope;"
        ).replace(
          "#include <map_fragment>",
          "#include <map_fragment>\nvec4 terrainRockTexel = texture2D(terrainRockMap, vMapUv);\nfloat terrainRockBlend = smoothstep(0.22, 0.62, vTerrainSlope) * 0.82;\ndiffuseColor.rgb = mix(diffuseColor.rgb, terrainRockTexel.rgb, terrainRockBlend);"
        );
      };
      material.customProgramCacheKey = () => "gts-terrain-slope-pbr-v1";
    }
    const dirt=terrain.dirt?.color.clone();
    if(dirt){dirt.wrapS=dirt.wrapT=THREE.RepeatWrapping;dirt.repeat.set(20,20);}
    const original=material.onBeforeCompile;
    material.onBeforeCompile=(shader,renderer)=>{
      original.call(material,shader,renderer);
      shader.uniforms.landUrban=this.urban.map;shader.uniforms.landRegion=this.urban.region;
      shader.uniforms.landWet=this.weather.wetness;shader.uniforms.landSnow=this.weather.snowLine;shader.uniforms.landDirt={value:dirt??map};
      shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 landscapePosition,landscapeNormal;').replace('#include <begin_vertex>','#include <begin_vertex>\nlandscapePosition=(modelMatrix*vec4(position,1.)).xyz;landscapeNormal=normal;');
      shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nuniform float landWet,landSnow;uniform sampler2D landDirt,landUrban;uniform vec3 landRegion;varying vec3 landscapePosition,landscapeNormal;').replace('#include <map_fragment>',`#include <map_fragment>
        float dirtMask=smoothstep(.1,.85,sin(landscapePosition.x*.017)*sin(landscapePosition.z*.023))*.35;
        diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(landDirt,vMapUv).rgb,dirtMask);
        float snow=smoothstep(landSnow-100.,landSnow+100.,landscapePosition.y)*smoothstep(.6,.95,landscapeNormal.y);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.84,.9,.94),snow);
        vec2 localUV=(landscapePosition.xz-landRegion.xy)/landRegion.z;
        float inRegion=step(0.,localUV.x)*step(localUV.x,1.)*step(0.,localUV.y)*step(localUV.y,1.);
        float urban=texture2D(landUrban,vec2(localUV.x,1.-localUV.y)).r*inRegion;
        diffuseColor.rgb=mix(diffuseColor.rgb,texture2D(landDirt,vMapUv).rgb*vec3(.65,.64,.6),urban*.82);
        diffuseColor.rgb*=1.-landWet*.22*(1.-snow);
      `).replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,max(.38,roughnessFactor*.65),landWet);');
    };
    material.customProgramCacheKey=()=>"landscape-weather-urban-v3";
    material.userData.weatherDirt=dirt;material.addEventListener('dispose',()=>dirt?.dispose());
    return material;
  }
}
