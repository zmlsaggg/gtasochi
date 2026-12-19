# Strada source review and integration

Source: https://github.com/Leonxlnx/Strada at `49c6e860c5370dbeac152e8b1a59f57cb88c219a`.
License inspected directly: MIT, copyright 2026 Leonxlnx and Strada contributors. Full notice is shipped with the derived architecture assets.

## Reviewed

- `art/villages.py`: authored architectural meshes, hip/gable roofs, balconies, arcades, masonry, shared surface tiles, separately authored coarse models. Its SER1 export includes deep foundations extending to -7.41 m. Those must remain underground rather than being included in the visible-height normalization.
- `src/villages.js`: region-based model palette, per-street-block material batching, near/far variants, bounded geometry preparation, continuous texture derivatives for tiled atlases, baked shelter lighting.
- `src/renderer.js`: custom multipass renderer and bespoke lighting, reflection/probe/shadow scheduling.
- `src/fidelity.js`: preset-dependent budgets rather than enabling every expensive effect everywhere.

## Actually reused

Six authored architectural archetypes (`Luna`, `Castello`, `Alba`, `Pineta`, `DuePini`, `Rocca`) with their coarse meshes, one reduced shared atlas, adapted binary decoding, atlas addressing and restrained texture-derived relief. The exported GLBs retain custom `_TILE` attributes; their full textured rendering is provided by `ArchitectureKit`, not a generic standalone GLB viewer. Shapes are reused from Strada, not presented as newly authored Sochi models.

## Adapted for the OSM world

Model fit uses oriented footprint bounds and rejects irregular/nonmatching buildings. Named landmarks, retail/amenities and heritage identities are preserved through the existing representation. Sign atlas tiles are neutralised. Existing OSM collision shapes are retained; imported roofs and visual walls are not new physics colliders. An authored roof can therefore have a slightly different wall envelope than the original collision polygon. Near/far meshes share the same reference transform so LOD does not shift a building.

Templates and texture load once after Start, not per building. Shared input geometry is never disposed while batching a single instance. Per-chunk merged copies are disposed by the existing chunk unload path. The two LOD levels are chunk-batched separately from vegetation micro-batches without flattening both LODs into one visible mesh. No full-world asset download is introduced into the menu.

## Deliberately not copied wholesale

Strada's renderer relies on its own route coordinates, uniform graph, weather/lighting system, custom materials, shadow atlas and multiple reflection views. Dropping it into the current OSM scene is not a safe library swap. This pass uses existing standard lighting/environment/shadows and imports the architectural content and surface techniques above. It does not claim to transfer most of the renderer, implement real-time reflections, or reach Strada's final image quality. Music and physics were not changed.

## Verification and remaining work

`npm run build`, `npm test` (65 passing), and `node scripts/check-graphics.mjs` pass. The browser fixture exercises the real chunk collection/merge path, actual WebGL shader compilation, six placements and distance LOD. Main-pass fixture geometry drops from 14,990 to 1,454 triangles. The same browser check exercises actual traffic and crowd render functions at 0, .25, 1, 3, 4.5, 5 and 10 m, rejecting actor hiding/teleportation. The menu check observes zero heavy model/world requests before Start.

The screenshot was visually inspected; this caught and corrected initial exposure of the source kit's below-ground foundations. It remains a synthetic regression scene, not a full-city or deployed/mobile review. Next necessary checks are representative real Sochi chunks, replacement coverage counts, view-at-street-height comparisons, long walking/driving sessions, texture memory on mobile, and architecture kits appropriate to Soviet/modern high-rises. Full-map data is not present in this checkout.

Follow-up browser coverage also includes actual water GLSL linking, three tree LOD levels in independent 24 m spatial cells with hysteresis, and foot/vehicle weapon poses. This expands correctness coverage, not the visual-parity claim.
