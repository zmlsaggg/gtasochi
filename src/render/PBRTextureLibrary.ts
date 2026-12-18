import * as THREE from "three";

export type PBRTexturePair = {
  color: THREE.Texture;
  normal: THREE.Texture;
  material?: THREE.Texture;
};
export type PBRTextureLibrary = {
  facades: { brick?: PBRTexturePair; stucco?: PBRTexturePair; concrete?: PBRTexturePair; siding?: PBRTexturePair };
  asphalt?: PBRTexturePair;
  terrain: { grass?: PBRTexturePair; rock?: PBRTexturePair; dirt?: PBRTexturePair; sand?: PBRTexturePair };
};

const loader = new THREE.TextureLoader();

async function loadTexture(path: string, color: boolean): Promise<THREE.Texture | undefined> {
  try {
    const texture = await loader.loadAsync(`${import.meta.env.BASE_URL}textures/${path}`);
    texture.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = 8;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  } catch (error) {
    console.warn(`[textures] Could not load ${path}; using procedural fallback.`, error);
    return undefined;
  }
}

async function pair(folder: string, stem: string, extension = "jpg", withMaterial = false): Promise<PBRTexturePair | undefined> {
  const normalExtension = extension === "jpg" && folder !== "terrain" ? "jpg" : "png";
  const [color, normal, material] = await Promise.all([
    loadTexture(`${folder}/${stem}-albedo.${extension}`, true),
    loadTexture(`${folder}/${stem}-normal.${normalExtension}`, false),
    withMaterial ? loadTexture(`${folder}/${stem}-material.png`, false) : Promise.resolve(undefined)
  ]);
  if (!color || !normal) return undefined;
  return { color, normal, material };
}

let cached: Promise<PBRTextureLibrary> | null = null;
export function getPBRTextureLibrary(): Promise<PBRTextureLibrary> {
  if (!cached) {
    cached = Promise.all([
      pair("buildings", "brick"),
      pair("buildings", "stucco"),
      pair("buildings", "concrete"),
      pair("buildings", "siding"),
      pair("road", "asphalt"),
      pair("terrain", "grass", "jpg", true),
      pair("terrain", "rock", "jpg", true),
      pair("terrain", "dirt", "jpg", true),
      pair("terrain", "sand", "jpg", true)
    ]).then(([brick, stucco, concrete, siding, asphalt, grass, rock, dirt, sand]) => ({
      facades: { brick, stucco, concrete, siding }, asphalt, terrain: { grass, rock, dirt, sand }
    }));
  }
  return cached;
}
