# Open-world presentation pass

## Sources inspected

- GTA Luxembourg, `donmutti/city`, `src/render/streetprops.js` and `src/render/scene.js`: shared-material street furniture, coherent time-of-day palette and batching. Existing imported simulation remains attributed in THIRD_PARTY_NOTICES.md.
- Sketchbook, `swift502/Sketchbook`, MIT, `src/ts/world/Sky.ts`: camera-centred sky/local sunlight (previous pass).

This pass uses original procedural geometry and original Web Audio UI tones, not copied models, game audio, font files or brand logos. It makes no claim to implement GTA VI features or to verify claims about its release.

## Gaps and changes

| Gap in this repository | Change |
| --- | --- |
| Shop nodes were generic POI markers even inside a mapped building | Bake joins recognised retail nodes to containing building footprints, checking neighbouring chunks. No proximity-only brand assignment. |
| All mapped buildings used residential-style surfaces | Explicit grocery/mall tags add a ground-floor storefront, canopy and plain-text sign along the longest mapped wall. Pyaterochka and MoreMall are recognised only by explicit name/brand. |
| Bridge decks lacked silhouettes/barriers | Rail/post geometry follows the existing deck sampler. Tunnel segments are excluded. |
| Mapped benches were generic POI posts | `amenity=bench` nodes now render a simple wooden bench. |
| Draped park/beach polygons were translated upward by the terrain height a second time | Removed the extra Y translation; geometry already has absolute terrain heights. |
| Angular, spaced-out esports interface | Original muted olive/cream retro treatment, local system fonts with Cyrillic fallbacks, rectangular minimap. |
| Silent menu controls | Original short navigation/confirmation tones, synthesised on interaction. Radio and background music unchanged. |

## Limits / follow-up

- These are procedural facade additions, **not accurate architectural replicas** of MoreMall or a retail chain's standard building. No verified third-party store models were imported.
- Shop-node enrichment requires `npm run world:chunks` after the OSM snapshot exists. Already baked chunks do not retroactively acquire node tags.
- Multipolygon relation support, oriented entrances/road-facing facade selection, landmark survey, park landscaping and streamed landmark LOD remain future work. The current building assignment searches a bounded 3×3 chunk neighbourhood.
- Rails and benches now register immovable overlapping circle colliders from canonical city data, independently of chunk streaming. Player driving/walking checks use them; NPC-specific behaviour still needs an in-world audit. Bridge colliders retain deck height so cars below the bridge are not blocked. Bench collision needs a fresh bake to populate `city.benches`.
- No generated map data is committed. Full-map visual placement, clipping and performance must be checked with the real bake before release.

## Validation

`npm run build`, `npm test`; pure classification tests cover explicit identity and concave footprint containment. Manually inspect a mapped grocery POI in a building, MoreMall if named in the snapshot, a sloped park and a bridge/tunnel pair. Menu audio requires a first user interaction to unlock browser audio.

## Landmark model search (December 2026)

Candidates found, **not imported**:

- Azzwert, Sochi Autodrom: https://sketchfab.com/3d-models/sochi-1166ce56c6804cdda5e0605629d8fa7c — listing reports Free Standard, ~1.2 million triangles. Not an open-source/CC0 asset; redistribution and provenance need checking, and the mesh requires LOD/partitioning before a browser build.
- roman-permyakov, Olympic Park / Russian Space Shuttle: https://sketchfab.com/3d-models/sochi-olympic-park-russian-space-shuttle-3a2fee14e9984bfa8c8238b8da2a8509 — ~353k triangles; search listing provides no reusable license/download evidence. Not imported without permission.

A generic station search result was not a verified Sochi station and was rejected. No landmark model binary was added, no original game asset was extracted, and no unverified model is presented as licensed. Download hosts also fall outside this workspace's permitted network hosts; a user-supplied licensed asset or a redistributable GitHub source is needed for integration.
