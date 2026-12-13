# Grand Theft Sochi

**Grand Theft Sochi** is a browser-based open-world driving game built around a real OpenStreetMap snapshot of Greater Sochi. The baked coastal corridor runs from Magri and Lazarevskoye through Loo, Dagomys and Central Sochi to Khosta, Kudepsta, Adler and Imeretinka.

The client uses TypeScript, Three.js and the adapted driving/world simulation from [GTA Luxembourg](https://github.com/donmutti/city). The scene renderer still streams local Sochi 500 m chunks; the imported world model supplies the shared road graph, building/prop collision index and the exact terrain surface used by both rendering and physics.

## Run locally

Requirements: Node.js 22+, Python 3, Osmium Tool, NumPy and Pillow.

```bash
npm install
sudo apt-get install osmium-tool python3-numpy python3-pil
npm run world:build
npm run build
npm run dev
```

Open the Vite URL. WASD / arrow keys drive, Space is the handbrake. The camera follows the car.

## World data pipeline

```bash
npm run world:osm       # download and extract the Geofabrik South Federal District PBF
npm run world:elevation # bake an 80m regional DEM from AWS Terrarium tiles
npm run world:chunks    # build the shared OSM world model plus 500m render chunks
npm run world:build     # complete snapshot pipeline
npm test                # simulation/terrain regression tests
```

The build downloads one regional PBF snapshot and extracts the populated Sochi coastal corridor with Osmium; it no longer sends 18 separate requests to public Overpass instances. The resulting `city.json` is the canonical OSM model for the driving simulation. The same source is split into 500 m display chunks for streaming, so unloaded geometry remains known to collision and road queries without being rendered.

Terrain is baked into a compact signed-decimetre heightfield from AWS Terrain Tiles / Mapzen Terrarium. The physical heightfield remains global, while the renderer streams 1.28 km DEM tiles around the player (5×5 visible, 7×7 prefetched). `groundHeight`, `surfaceHeight`, each terrain tile and draped roads use the same triangulation. Named and OSM-tagged bridges get a deck surface; tunnels are not treated as bridge decks. The bake stores the `X-Imagery-Sources` response headers per tile in `terrain-sources.json` when supplied, so the exact contributing raster sources can be audited.

Generated data under `public/data/` is a build input and is intentionally not committed. GitHub Actions installs the bake tools, fetches the source snapshot, bakes the terrain, builds the browser bundle and then publishes Pages.

## Current simulation/rendering

- Adapted GTA Luxembourg bicycle/arcade driving model: velocity vector, steering response, tyre grip, lateral slip, handbrake drift and off-road drag.
- Vertical support and gravity use the same terrain/bridge sampler as the visual heightfield; the visual car aligns to terrain slope, steers its front wheels and rolls/pitches under load.
- Detailed car model with lofted body panels, window greenhouse, wheel arches, lights, mirrors and animated wheels.
- Shared OSM road graph, road widths, one-way directions, junction nodes and spatial index; collision uses OSM building footprints and registered trees/lamps.
- Streamed 500 m map chunks with a 5×5 visible region and 7×7 prefetched area; static geometry is batched per material and old visible chunks remain until the next ring is ready.
- OSM roads, buildings, parks, water, mapped trees, lamps, signals and POIs; facade and asphalt textures are generated for the browser.

The imported simulation now runs traffic, pedestrian movement/ragdolls, signal phases and police pursuit against the shared Sochi road graph and terrain model. The current vehicle dynamics are an arcade/bicycle model rather than a full four-wheel rigid-body suspension simulation. Enter/exit vehicle, missions, hand-authored Sochi landmarks and interiors remain future integration stages.

## Attribution and licenses

- **OpenStreetMap:** © OpenStreetMap contributors, ODbL 1.0. Map data and derived database extracts retain OSM attribution and the applicable ODbL terms: https://www.openstreetmap.org/copyright.
- **GTA Luxembourg simulation code:** adapted from [donmutti/city](https://github.com/donmutti/city). Its upstream `package.json` declares the ISC license; the upstream repository did not contain a separate root `LICENSE` file when inspected. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for attribution and the ISC notice.
- **Terrain:** AWS Terrain Tiles / Mapzen Terrarium elevation tiles. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for source and terms.

This is an independent parody project and is not affiliated with or endorsed by Rockstar Games or Take-Two Interactive.

## Coastal graphics update

- Camera-centred gradient sky with a sun disc, warm twilight and a night palette. Sunlight, hemisphere lighting and coastal haze follow the existing game clock.
- A tighter, texel-snapped shadow window follows the player instead of remaining at the map origin.
- Rear tyres leave ground/bridge-sampled ribbons when drifting above 18 km/h. A fixed 768-segment buffer bounds memory; no marks are emitted on foot, airborne or in water.
- Low quality disables tyre marks and shadows and shortens the fog range. The selected pixel ratio now survives window resizing.

Design references inspected: [GTA Luxembourg renderer](https://github.com/donmutti/city/blob/main/src/render/scene.js) (coherent time-of-day palette) and [Sketchbook sky](https://github.com/swift502/Sketchbook/blob/master/src/ts/world/Sky.ts) (camera-centred sky / local sunlight). The new atmosphere and tyre-ribbon modules are original implementations, not ports of these sources; no assets or extra dependencies were imported. Existing upstream notices remain applicable to `src/lux/`.

Visual acceptance check (requires generated `public/data/`): drive at sunset, drift on a road and bridge, leave the car, then resize on Low quality. Check that marks stop in air/water and shadows follow well beyond the initial chunk. The map bake cannot be replaced by the code-only build/test checks.

## OSM detail and retro UI pass

Retail footprints now receive procedural storefronts from explicit OSM shop/name/brand tags; a bake-time containment join carries recognised shop-node identity onto buildings. Mapped bridge segments get railings, mapped benches get wooden geometry, and draped park/beach polygons no longer receive a duplicate height offset. Re-run `npm run world:chunks` to enrich existing data. No external model download is needed.

The interface uses a muted retro palette and local system-font fallbacks, not original GTA fonts. Navigation/click effects are original synthesised tones; radio/music are unchanged. See [references, limitations and acceptance checks](docs/OPEN_WORLD_REFERENCES.md).
