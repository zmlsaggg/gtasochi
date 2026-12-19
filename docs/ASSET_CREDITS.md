# Third-party assets and attribution

## 3D buildings

The repository ships six MIT-licensed architectural GLB archetypes adapted from [Leonxlnx/Strada](https://github.com/Leonxlnx/Strada): Luna, Castello, Alba, Pineta, DuePini and Rocca. Each contains separate high/low geometry. Files, the shared atlas, source hashes and the complete license are in `public/models/architecture/`.

`ArchitectureKit.ts` loads these after Start and fits suitable unnamed, near-rectangular low/mid-rise OSM footprints. `ChunkManager.ts` material-batches their geometry by chunk and LOD; this is batching, **not InstancedMesh rendering or construction-era assignment**. Named landmarks, retail/amenities, heritage, irregular footprints and high-rises retain OSM extrusion plus facade details/PBR materials. These archetypes are not reconstructions of real Sochi buildings.

The previously listed Mint building URLs are **not bundled or loaded** and are not evidence of implemented building models. They have been removed from the active asset list. See `docs/STRADA_ADAPTATION.md` and `THIRD_PARTY_NOTICES.md` for exact provenance and limitations.

## Weapons

Weapon GLBs are provided by [Vinish.Dev](https://vinish.dev/free-3d-models/weapons), licensed CC BY 4.0. Required attribution: "Free Weapon 3D Models by Vinish.Dev, CC BY 4.0". The game loads the compact pistol, SMG, assault rifle and pump shotgun models on demand. Fists, knuckles and the bat are lightweight procedural meshes.

## Audio

Pistol, automatic-fire and shotgun cues are hotlinked from [SFXMint FPS Shooter Sound Effects](https://sfxmint.com/sets/fps-shooter), CC0 1.0. Web Audio synthesis remains as an offline fallback. A larger optional CC0 source pack is [Modern Military Weapons Sound Pack](https://hamsunqiu.itch.io/modern-military-weapons-sound-pack-38-wav-cc0) (66 WAVs); it has not been bundled into this repository.

## Internet radio

Station discovery uses the public [Radio Browser](https://www.radio-browser.info/) directory. Audio streams connect directly to each broadcaster; GTS does not host or rebroadcast them. Availability and playback depend on the station's own stream and browser CORS support.

## Map and terrain

- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL.
- Terrain data attribution is documented by the terrain pipeline and its source dataset.


## PBR surface materials

The browser renderer bundles local CC0 surface textures instead of relying on flat canvas patterns:

- **Facades:** Poly Haven `brick_wall_001`, `white_stucco`, `concrete_wall_008` and `weathered_plank_siding` (albedo + OpenGL normal maps), assigned by building era.
- **Roads:** Poly Haven `asphalt_02` albedo + normal maps; unpaved OSM surfaces use ambientCG `Ground068`.
- **Terrain:** ambientCG `Grass001` grass, `Rock035` exposed rock, `Ground068` dirt and `Ground037` sand, with albedo/normal/packed roughness maps.

All source assets are CC0 1.0. Asset names and source links are recorded in [THIRD_PARTY_NOTICES.md](../THIRD_PARTY_NOTICES.md); runtime textures are served from `public/textures/` with no external CDN requests.

## Near traffic and crowd (bounded LOD pool)

Two optimized CC BY 4.0 vehicle derivatives (Skoda Octavia by tonielpro520 / embedded credit Mihai Candrea, Dacia Logan MCV by シRuletăシ) and two CC0 Quaternius crowd bases are now shipped. Full links, licenses, changes and hashes are in `THIRD_PARTY_NOTICES.md` and `public/models/near-actors-sources.json`. Models share geometry/materials; vehicle instances and cloned crowd skeletons are capped. Procedural actors remain the distant/low-quality/failure fallback, and large vans/buses keep their matching existing body geometry. These are visual LODs, not new gameplay collision meshes.
