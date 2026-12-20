import * as THREE from "three";
import { deriveFacadeMapData } from "./FacadeMaps.js";

type BuildingEra = "soviet" | "modern" | "historic";
type SharedMaps = { normal: THREE.CanvasTexture; roughness: THREE.CanvasTexture };
const sharedMaps = new Map<string, SharedMaps>();
const facadeMaterials = new Set<THREE.MeshPhysicalMaterial>();

function textureFromPixels(
  pixels: Uint8Array,
  width: number,
  height: number,
  colorSpace: THREE.ColorSpace,
  source: THREE.Texture
) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not create a facade material canvas.");
  const image = context.createImageData(width, height);
  image.data.set(pixels);
  context.putImageData(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = colorSpace;
  texture.wrapS = source.wrapS;
  texture.wrapT = source.wrapT;
  texture.repeat.copy(source.repeat);
  texture.anisotropy = source.anisotropy;
  texture.needsUpdate = true;
  return texture;
}

function readPixels(texture: THREE.Texture) {
  const canvas = texture.image as HTMLCanvasElement;
  const context = canvas?.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  return { width: canvas.width, height: canvas.height, pixels: context.getImageData(0, 0, canvas.width, canvas.height).data };
}

export function createFacadeMaterial(
  baseMap: THREE.CanvasTexture,
  seed: number,
  era: BuildingEra,
  roughness: number,
  metalness: number,
  surfaceNormalMap?: THREE.Texture
) {
  const source = readPixels(baseMap);
  if (!source) return new THREE.MeshStandardMaterial({ map: baseMap, roughness, metalness });

  const cacheKey = era + ":" + source.width + "x" + source.height;
  let maps = sharedMaps.get(cacheKey);
  let derived = deriveFacadeMapData(source.pixels, source.width, source.height, seed);
  if (!maps) {
    maps = {
      normal: textureFromPixels(derived.normal, source.width, source.height, THREE.NoColorSpace, baseMap),
      roughness: textureFromPixels(derived.roughness, source.width, source.height, THREE.NoColorSpace, baseMap)
    };
    sharedMaps.set(cacheKey, maps);
  }

  const emissiveMap = surfaceNormalMap ? null : textureFromPixels(
    derived.emissive, source.width, source.height, THREE.SRGBColorSpace, baseMap
  );
  const normalMap = surfaceNormalMap ? surfaceNormalMap.clone() : maps.normal;
  if (surfaceNormalMap) {
    normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
    normalMap.repeat.set(6 / 15, 7 / 18);
    normalMap.anisotropy = 8;
  }
  const material = new THREE.MeshPhysicalMaterial({
    map: baseMap,
    normalMap,
    normalScale: new THREE.Vector2(.48, .48),
    roughnessMap: maps.roughness,
    roughness,
    metalness,
    emissive: new THREE.Color(0xffffff),
    emissiveMap,
    emissiveIntensity: surfaceNormalMap ? 0 : .025,
    clearcoat: era === "modern" ? .28 : .08,
    clearcoatRoughness: era === "modern" ? .24 : .52
  });
  material.name = "Sochi " + era + " facade";
  material.userData.dayEmissive = .025;
  material.userData.glassPixels = derived.glassPixels;
  material.userData.litWindows = derived.litWindows;
  facadeMaterials.add(material);
  return material;
}

export function setFacadeLighting(hours: number) {
  const night = hours < 5 ? 1 : hours < 7 ? 1 - (hours - 5) / 2 :
    hours < 17.5 ? 0 : hours < 21 ? (hours - 17.5) / 3.5 : 1;
  const dusk = hours >= 16 && hours <= 20 ? Math.sin(Math.PI * (hours - 16) / 4) : 0;
  const intensity = .025 + night * .82 + dusk * .08;
  for (const material of facadeMaterials) material.emissiveIntensity = material.emissiveMap ? intensity : 0;
}
