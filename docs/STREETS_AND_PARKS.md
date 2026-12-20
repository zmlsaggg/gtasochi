# Continuous streets and mapped park furnishing

## Implemented

- Chunk roads use world-metre asphalt UVs. Bake stores cumulative distance along each OSM way so dashed markings do not restart at every chunk boundary. Old baked data remains readable with a direction-projected phase fallback; rebake with `npm run world:chunks` for exact continuity along curves.
- Short road segments also receive clipped markings. Ground-road ends have twelve-sided asphalt joins; bridges do not receive ground disks.
- `RoadContinuity` keeps a cheaper asphalt corridor around the player independently of detailed building chunks. Uses the canonical, already-loaded simulation road graph; no second city download. 650/1100/1600m radius by quality, 100m reposition cells, 1800 candidate-segment limit, 300k post-drape vertex target, batches of 64 patches, incremental ~2ms work slices and cancellable disposal. Last completed corridor remains visible during replacement. Shader fades its outer edge. No objects are built before the existing Start/Engine lifecycle.
- Real mapped park polygons get deterministic trees, low photo-cutout vegetation, cross-path sections and partial wooden/metal fences with access gaps. Avoid road/water/building footprints. No random parks painted over city blocks. Per-park budgets: 32 trees/36 bushes/12 short fence sections; constrained devices 14/16. Trees use existing spatial LOD batches and shared assets. Tree/fence colliders stream with the park; foot collisions respect explicit prop height.

## Validation

113 Node tests, production TypeScript/Vite build and synthetic Chromium graphics suite. Street fixture now exercises an actual park chunk and the distant corridor shader with no WebGL link errors. Menu regression still checks no world/model requests before Start.

These checks are NOT full-Sochi frame-time measurements or physical mobile testing. Corridor budgets bound one region, not total city GPU cost. Streaming parks are still owned by their source polygon's chunk, so unusually large parks can pop with that chunk. Holes/multipolygon interiors remain limited by the existing source format. Road caps are not a full intersection/sidewalk triangulator: curbs at junctions, tunnel portals, complex stacked interchanges and markings at branches need dedicated junction topology. Fade does not fabricate roads absent in OSM. Low-end devices may require smaller budgets after actual city profiling.

## Transport and donors

The subsequent citizens/light-transport work adds playable bicycles and scooters; see `CITIZENS_AND_LIGHT_TRANSPORT.md`. Controllable helicopters and airplanes remain unimplemented. Existing ambient aircraft are not a flight controller. Flight controls, aircraft entry, flight collisions and camera remain separate work; no placeholder aircraft is presented as playable.

Inspected donor metadata: bridge-mind/leonida and depixeled-chris/gta7 report MIT; LEONIDA's examined helicopter is a police orbit entity, not a ready player flight controller. No donor code or assets copied in this change. Faizankhan17623/OpenCity had no explicit repository license when inspected, so its source was not reused. No engine migration, proprietary GTA assets or music changes.
