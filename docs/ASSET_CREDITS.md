# Third-party assets and attribution

## 3D buildings

Real building models are loaded as instanced GLB assets and assigned by OpenStreetMap construction-era / building-type heuristics:

- [Soviet Panel Apartment Block](https://mint.gg/free-3d-models/soviet-panel-apartment-block) — [GLB](https://cdn.mint.gg/owned-artifacts/7192c96255d7a95feab2973f259a05be3d76d726f2df40e2fa0286d9210ebfa6), CC0 1.0.
- [Modern Apartment Building](https://mint.gg/free-3d-models/modern-apartment-building) — [GLB](https://cdn.mint.gg/owned-artifacts/6023ae2d514a445951aad8bdb6e796e9c606302a8f38ab305e0a274d6867666a), CC0 1.0.
- [Stucco Apartment Building](https://mint.gg/free-3d-models/stucco-apartment-building) — [GLB](https://cdn.mint.gg/owned-artifacts/4e3fcec31a9b0e51ce0489946937eb07067b7c132d2bf82d80fe1179b632bdfc), CC0 1.0.

The models are instanced per streamed chunk to avoid one draw call per building. Where a model fails to load, the procedural building renderer remains as a fallback.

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
