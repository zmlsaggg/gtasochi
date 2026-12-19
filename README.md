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

## Character, vehicle and water materials

The crowd keeps its instanced animated body parts but now uses smoother skull/hair/limb meshes, an original 256px procedural face atlas (eyes, brows, lips and fine skin variation), instance skin tints, and a subtle fabric shader. The on-foot player uses the same face/fabric treatment. These are stylised procedural characters, not scanned or photorealistic human models.

Cars retain the shared simulation dimensions and wheel animation pivots. Paint/glass were retuned for a generated coastal PMREM lighting probe, with clearer window materials, door hardware and rounder traffic wheels. The probe approximates sky lighting; it is not a live reflection of nearby buildings and is dimmed at night.

Water uses animated world-space ripple normals and view-dependent transparency (more transparent looking down, more reflective at a grazing angle), rather than a flat opaque blue material. This is lightweight alpha blending and a generated environment reflection, **not** depth-based refraction, underwater scattering, ocean bathymetry or real-time reflected scenery. No additional water render pass or external texture downloads are required.

Validation: build and 23 Node tests pass, including vehicle visual-contract/finite-geometry and instancing checks. Browser shader compilation, face placement, water transparency ordering, full-map appearance and GPU/frame-time checks remain to be performed with generated world data; the Node tests do not validate rendered image quality.

## Performance guardrails and handling refinement

- Render resolution is capped by viewport pixel budget (Low 1.1M, Medium 1.6M, High 2.3M) as well as DPR. A 180-frame moving window can lower resolution during sustained slow rendering, recovering only after three good windows. This reduces GPU fill cost, not CPU simulation cost, and is not a crash-prevention guarantee.
- WebGL context loss stops the loop and shows a return-to-menu action instead of silently continuing to render. Dropped-wallet geometry is bounded to 256 objects. The generated environment target is disposed on Engine destruction.
- Player driving uses up to six bounded 120Hz microsteps per display frame (no unbounded catch-up). Tyre grip depends on mapped road surface, throttle acceleration tapers with speed, braking is limited to approximately road tyre grip, and longitudinal force reduces the remaining cornering budget. Yaw responds progressively, with bounded handbrake rotation. Idle rolling resistance no longer leaves residual forward velocity when crossing zero.
- This is still an approximate bicycle/arcade model: no four-wheel raycast suspension, unsprung masses, drivetrain/gears, deformable bodywork or general 3D rigid-body contacts. Shared handling also affects police/services; gameplay tuning must be checked in-world.

31 Node tests cover handling limits, surface grip, invalid timesteps, render pixel budgets and slow/fast-frame adaptation in addition to prior regressions. Full-world frame-time/VRAM profiling, browser shader compilation and visual acceptance are still required. Photorealism and GTA-equivalent physics have **not** been reached or verified by these changes.

## Facade fix and mobile controls

Fixed the building material slots: Three.js extrusion caps use material 0 and walls material 1; these were reversed, leaving solid-colour walls and facade textures on roofs. Walls now get explicit elevation-based UVs and consistent ~15×18m facade tile scale, including sloped/diagonal footprints.

Touch controls auto-enable for coarse-pointer or touch-capable devices only during gameplay. A translucent captured-pointer joystick provides analog steering/walking, with gas, reverse/brake, handbrake/run, enter/exit, camera and pause buttons. Multi-touch pedals can be held while steering; blur, visibility changes and pause reset analog input. Desktop keyboard controls remain available. Physical-device touch usability still needs checking.

Car hull sections now have rolled shoulders and inset rocker panels rather than rectangular flat sections, shared by hero/fleet bodies without changing animation pivots or collision dimensions. This is a procedural silhouette refinement, not a new photorealistic scanned vehicle. Build and 32 Node tests pass; new UV regression checks extrusion wall slot and elevation mapping. Full-map/browser visual verification is still outstanding.


## Strada-inspired rendering pass

The city keeps its real OSM geometry and streamed terrain, with a richer material pipeline layered onto it:
- Facades use shared tangent-space normal and roughness maps plus per-building emissive window maps.
- Window emission follows the in-game day/night cycle instead of remaining uniformly bright.
- DEM terrain tiles use a higher-resolution albedo, normal and roughness texture set.
- Desktop rendering adds a restrained bloom pass and quality-scaled sun shadow maps; the mobile renderer avoids the extra post-processing pass.

This is an adaptation of rendering techniques, not a replacement of Sochi's world, vehicle simulation or chunk streamer with Strada's fixed-route engine.

## Hero character and walking-camera pass

A local CC0 Quaternius skinned player replaces the primitive fallback after the first vehicle exit (also when restoring an on-foot save). It has face/body textures, normal/roughness maps and blended idle/walk/sprint animations. Only this hero gets the imported model; crowds remain instanced. The three retained rotation-only clips are ~202 KB; the entire model/texture/animation set is ~1.3 MB. A 40k-triangle guard rejects oversized replacements. Existing primitives remain visible until loading succeeds; an asset failure does not stop gameplay. Attribution, hashes and limitations are documented in THIRD_PARTY_NOTICES.md.

Walking now uses camera-relative movement with an independent facing angle, smooth acceleration/deceleration and preserved analog joystick magnitude. Strafing no longer feeds character rotation back into the movement basis and camera. Base horizontal look sensitivity drops from .006 to .002 rad/pixel, vertical from .0035 to .0018 (both respect the user's multiplier); camera yaw is smoothed independently. Pitch remains clamped and terrain/building camera obstruction handling is retained. Multi-pointer capture is isolated to the active look pointer.

Build/Node validation includes local texture dependencies, download/triangle budgets, skeleton parsing, animation-track binding, constant strafe direction, diagonal/analog speed limits, damping and shortest-path angle interpolation. Full-world/mobile visual verification and frame-time profiling remain outstanding. This pass does not replace the whole city's vehicles/people, add four-wheel suspension, or claim photorealism.

### Player car, wheel support, coast and vegetation

- The player's car lazily loads one attributed CC BY 4.0 Skoda Octavia (~4.34 MB, 51,136 triangles, embedded textures) after the game world is installed, **not in the start menu**. Failure keeps the procedural fallback. Traffic/police do not acquire a copy of the detailed model. Geometry is grouped by material/body/wheel; existing steer/spin pivots remain active. The collision hull is still the existing gameplay car hull, not a triangle collider.
- Four terrain/deck samples replace the single centre sample for player support; bounded damped wheel offsets add visual suspension. This is not a four-wheel rigid-body, tyre-load or raycast spring-force simulation.
- OSM coastline strips carry a shoreline-distance attribute for shallow/deep colour, transparency and a cheap animated foam edge. This is an artistic depth proxy, **not bathymetry, depth-buffer refraction or screen-space reflections**. Inland water keeps a constant deep-water proxy.
- Mapped trees use shared CC0 photographic cutout textures and geometry instead of multiple per-tree spheres/branches. Foliage is material-batched per streamed chunk with three-card / one-card distance LOD (100 m from chunk centre); positions and sizes remain map-driven. No texture/model downloads happen before Start.
- `npm test` additionally checks vehicle geometry/pivots, licensing/hashes/asset budgets, four-wheel support and damped springs. Node asset tests deliberately skip browser image decoding; these checks do not establish full-city FPS, shader correctness on phones, or photorealism.

Remaining audit work: imported crowds/fleet with measured LOD budgets, a fully dressed coherent street block, physically based wheel loads, depth-aware reflections/refraction, richer environmental SFX, and reproducible full-city/mobile GPU profiling. Current changes are incremental improvements, not completion of every direction or GTA-level fidelity. Background music was not changed.
