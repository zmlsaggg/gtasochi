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

A local CC0 Quaternius skinned player replaces the primitive fallback after the first vehicle exit (also when restoring an on-foot save). It has face/body textures, normal/roughness maps and blended idle/walk/sprint animations. The hero uses this original imported asset; near crowd LODs are described below, while distant crowds remain instanced. The three retained rotation-only clips are ~202 KB; the entire model/texture/animation set is ~1.3 MB. A 40k-triangle guard rejects oversized replacements. Existing primitives remain visible until loading succeeds; an asset failure does not stop gameplay. Attribution, hashes and limitations are documented in THIRD_PARTY_NOTICES.md.

Walking now uses camera-relative movement with an independent facing angle, smooth acceleration/deceleration and preserved analog joystick magnitude. Strafing no longer feeds character rotation back into the movement basis and camera. Base horizontal look sensitivity drops from .006 to .002 rad/pixel, vertical from .0035 to .0018 (both respect the user's multiplier); camera yaw is smoothed independently. Pitch remains clamped and terrain/building camera obstruction handling is retained. Multi-pointer capture is isolated to the active look pointer.

Build/Node validation includes local texture dependencies, download/triangle budgets, skeleton parsing, animation-track binding, constant strafe direction, diagonal/analog speed limits, damping and shortest-path angle interpolation. Full-world/mobile visual verification and frame-time profiling remain outstanding. This pass does not replace the whole city's vehicles/people, add four-wheel suspension, or claim photorealism.

### Player car, wheel support, coast and vegetation

- The player's car lazily loads one attributed CC BY 4.0 Skoda Octavia (~4.34 MB, 51,136 triangles, embedded textures) after the game world is installed, **not in the start menu**. Failure keeps the procedural fallback. Traffic/police use the separate optimized near-actor library below, not copies of the player asset. Geometry is grouped by material/body/wheel; existing steer/spin pivots remain active. The collision hull is still the existing gameplay car hull, not a triangle collider.
- Four terrain/deck samples feed spring/damper forces for player heave, pitch and roll, plus per-wheel normal loads and load-sensitive tyre grip. This remains a reduced chassis/bicycle model, not a general rigid-body solver; see the P2 section below.
- OSM coastline strips carry a shoreline-distance attribute for shallow/deep colour, transparency and a cheap animated foam edge. This remains the cheap fallback. Desktop medium/high additionally use captured scene depth/colour for refraction and short screen-space reflections; this is not measured bathymetry. Inland water uses the same scene-depth path when enabled.
- Mapped trees use shared CC0 photographic cutout textures and geometry instead of multiple per-tree spheres/branches. Foliage is material-batched in 24 m spatial cells with three-card / one-card / empty distance LOD (0 / 85 / 220 m, 10% hysteresis); positions and sizes remain map-driven. No texture/model downloads happen before Start.
- `npm test` additionally checks vehicle geometry/pivots, licensing/hashes/asset budgets, four-wheel support and damped springs. Node asset tests deliberately skip browser image decoding; these checks do not establish full-city FPS, shader correctness on phones, or photorealism.

Remaining audit work: full-city tuning/profiling of the new near actor, spring and water systems, a fully dressed coherent street block, richer environmental SFX, and reproducible mobile GPU profiling. Current changes are incremental improvements, not completion of every direction or GTA-level fidelity. Background music was not changed.

### Authored GLB architecture and close-range actor visibility

The city now substitutes **six authored Strada architectural archetypes** (MIT) for suitable unnamed, near-rectangular low/mid-rise map footprints. These are actual meshes with pitched/hipped roofs, chimneys, eaves, shutters, balconies and masonry details, not another extrusion shader. Each GLB contains distinct `high` and `low` meshes (1,392–3,142 versus 131–449 triangles). All six plus one shared 1536px texture atlas total about **2.29 MB**. Models are loaded once after Start; instances are material-batched into per-chunk near/far geometry, switching at 100 m from the chunk centre. Unloading chunks releases their merged geometry; the kit is released with the chunk manager.

Placement uses oriented footprint bounds, area coverage and bounded proportions. Roof envelopes are slightly inset inside the mapped footprint; the existing OSM gameplay collision hull remains unchanged. Named landmarks, mapped retail/amenities, heritage buildings, irregular contours, small sheds, large/elongated blocks and high-rises retain the existing mapped fallback. This is **not replacement of every Sochi building**, nor proof of city-wide visual parity with Strada. No invented Italian shop identities are added.

Traffic and pedestrians no longer disappear in a 4.6–4.8 m radius of the camera/foot player. The old lens-radius hiding was removed from both presentation paths; normal depth testing handles occlusion. Simulation/recycling distances remain unchanged.

Optional reproducible browser check (with the dev server running on port 5173):

```sh
npm install --no-save --no-package-lock playwright-core @sparticuz/chromium
node scripts/check-graphics.mjs
```

Alternatively set `CHROME_PATH` to an installed Chromium executable. `GRAPHICS_TEST_URL` changes the dev-server address. The browser test first verifies zero model/world requests from the menu before Start, then renders the kit through the real chunk batching pipeline, checks LOD reduction and calls real traffic/crowd renderers at seven approach distances including zero. Captures/reports go to ignored `.cache/visual/`. It uses **synthetic footprints**, not the full city. On this sandbox Chromium check: 14,990 near / 1,454 far triangles, 2 main-pass draws for the fixture (ground + buildings), zero shader/page errors; close-range checks pass. These are fixture results, **not city FPS or phone/deployment verification**. `npm test`: 65 checks passing; production build passes with the existing large engine bundle warning.

See `docs/STRADA_ADAPTATION.md` for the source review and integration boundaries.


### P0/P1 correctness follow-up

- Water's vertex-only `shoreDistance` attribute is no longer declared in fragment GLSL, `waterShore` is declared once per stage, and the clearcoat wave normal is assigned **after** Three.js declares `clearcoatNormal`. The optional browser regression renders the real physical water material with clearcoat/environment and explicitly checks WebGL program link status; a TypeScript-only build is not used as evidence of GPU shader validity.
- Tree batching is now separated from architectural batching: 24 m spatial cells retain all three levels (3 cards, 1 card, empty including trunk at 220 m), with 10% hysteresis. These are micro-batches, not exact per-tree distances; switching-distance error is bounded by the cell extent rather than the entire streamed quarter. This trades some draw calls for more local/stable transitions.
- Weapon presentation uses a mode-aware pose provider: vehicle mount while driving, the animated `hand_r` world position while walking (body-relative fallback before the skinned model loads). Foot direction comes from character heading, not the parked car. The same pose drives the model, shot origin, raycast, flash and tracer; the shooter is excluded from self-hits. This does not add a full aim/IK or shooting-animation system. Weapon updates run after player animation/presentation, and resources/listeners are released on game teardown.
- **E** only enters/exits vehicles; **F** picks up wallets. Keyboard settings, HUD and mobile pickup button reflect the separate action. Text entry, repeat events and open UI panels do not request pickup. The foot-mode `cameraEye` now reports actual camera map coordinates; actors are not hidden using this position.
- `docs/ASSET_CREDITS.md` now lists only the architectural kit actually shipped; previously claimed Mint models are not represented as loaded assets.

The browser fixture additionally checks water linking, all three tree LODs and hysteresis in two separate cells, and shot origins/directions in both modes. The P2 implementations below extend that fixture. Full-city/mobile validation remains outstanding.


### P2: bounded actor LODs, scene-depth water and spring forces

- **Near traffic/police:** two optimized, locally hosted CC BY vehicle models (~2.18 MB combined), material-batched into shared InstancedMeshes. Desktop high selects at most 10 cars within 48 m, medium 6; touch selects at most 4. Low uses only existing procedural actors. Source texture resolution is capped at 512px. Near police use the same library plus flashing red/blue roof lamps. Large vans/buses retain their existing appropriately sized body; collision hulls are not replaced. Near vehicle wheels currently have static poses (the far procedural fleet still animates its wheels), and the civilian/police imported paint is not a full livery/customization system.
- **Near crowd:** two CC0 Quaternius male/female skinned bases (~0.60 MB combined), shared source geometry/textures and the existing 202 KB locomotion library. High uses at most 6 cloned skeletons with clothing variations within 24 m (release at 30 m), medium at most 4, touch at most 2. Knocked-down pedestrians immediately use the existing ragdoll presentation. Far/capacity-limited/loading-failure cases keep procedural instances visible. LOD handover is explicit only after models are ready, not lens-radius disappearance. Clothing is shader-based, not a detailed authored wardrobe; there is no GPU-skinned crowd-instancing system.
- **Water:** desktop medium/high capture visible opaque scene colour/depth at half resolution, capped at 960×540. Water is hidden during capture, shadow-map updates are not repeated, and depth thickness drives absorption, distortion/refraction and intersection foam. Twelve bounded screen-space ray steps sample reflections, with existing environment shading as fallback. Low/touch and an adaptive render scale below .75 skip this extra scene pass. Screen-space reflections cannot reflect offscreen/occluded geometry; there is no temporal reprojection or measured underwater terrain dataset. The source scene/DEM must actually contain a bottom for depth to represent one.
- **Player suspension:** four unilateral spring/damper normal forces integrate chassis heave, pitch and roll at the bounded driving substep. Acceleration/cornering transfer load between wheels; load-sensitive aggregate grip feeds the existing longitudinal/lateral tyre budget, and unloaded tyres cannot propel the airborne car. Tests verify static weight support, slope settling, landing, grip loss and rearward load transfer. Terrain is still sampled at four support positions rather than arbitrary mesh raycasts. No unsprung-mass tyre carcass, drivetrain, full six-DOF rigid body or general contact solver is claimed.

Near actor files total ~2.78 MB (plus the already shipped shared animations), not one large download per NPC. Author/license/hash records are in `public/models/near-actors-sources.json`. Optional optimizer dependencies: `@gltf-transform/core`, `@gltf-transform/functions`, `@gltf-transform/extensions`, `meshoptimizer`, `sharp`; these are not runtime package dependencies.

Validation: 65 Node tests pass; production build passes (large engine-bundle warning remains). Chromium fixture renders imported crowd/vehicle materials, enforces the vehicle budget and ready-before-handover, renders the depth-water path and low-cost fallback, and verifies shader link status. Screenshots include actor and water fixtures. **No full-city FPS/VRAM or physical-phone result is asserted.** The new scene prepass and near actors need in-world performance tuning before raising any budgets. Background music is unchanged.

### Static collision alignment and diagnostics

The streamed renderer now owns static collision registration: only successfully built features register walls/props, and unload/replacement removes them. Imported architecture uses transformed **wall** dimensions instead of the old OSM/roof envelope; extrusion bases/heights match their meshes. Car contacts use the measured oriented hull (including the nose) instead of an all-direction circle. Dataset extents no longer imply an invisible force field or undrawn boundary forest; legacy boundary barriers require explicit opt-in. Real rendered walls/trunks/rails remain solid.

Press **F8** for collider outlines and last static contacts; **Shift+F8** saves the bounded contact log as JSON locally. Diagnostics include object/chunk ID, coordinates and elevation, and are disabled by default. The new `tests/browser/collision-smoke.html` exercises real streamed registration, an intentional render failure, driving past the absent object, visible-tree contact and cleanup. The full browser runner captures `.cache/visual/collision-smoke.png`. These are synthetic regressions, not a full-city/phone validation.

See `docs/NEXT_AGENT_HANDOFF.md` for verified repository/PR state, current limits and ordered acceptance tasks for collision reproduction, crowd LOD/wardrobe, weapon hit logic, phone animation/UI and environment work. PR #47 was subsequently merged upstream and incorporated into this branch (see the gameplay follow-up below).

### Gameplay follow-up: phone, actor routes and shooting

Phone/map/radio UI now consumes movement input without stopping suspension; the wheel-space bump-stop constraint prevents the demonstrated parked-car slope penetration. Traffic curves stay within the road union instead of cutting terrain corners. Walkers cannot enter motorway/trunk edges at node transitions, and routine personal-space offsets stay on sidewalks/walkways. The map bake now preserves dedicated footways/paths/steps/cycleways for the walking graph while excluding them from motor traffic. **Regenerate previously baked city data to include walkway edges**; this checkout does not contain the complete Sochi bake.

All weapon slots have immediate local geometry, with a local textured CC BY 4.0 AK-47 for the automatic rifle (author and modifications: `public/models/weapons/NOTICE.md`). Camera aim is checked from the hand against walls; nearest-actor 3D capsules handle damage independent of visual LOD. Hold LMB for slot-rate fire; the centre reticle flashes on a hit. SFX are locally synthesized; background music is unchanged. Other guns still use original lightweight fallback meshes, and shooting is hitscan rather than projectile ballistics. Authored reload/aim IK and the replacement of primitive distant NPC LOD remain outstanding.

`tests/browser/gameplay-smoke.html` exercises real Player/GtaHud phone transitions on a slope, resumed driving, walking-only routing, immediate weapon visibility, wall blocking and local AK loading. The browser runner checks it alongside the existing graphics/collision fixtures. PR #47 has now been merged upstream and is incorporated into this branch; the earlier status note above is historical.

### Combat, authored distant crowds and weather

The follow-up now includes **finite-speed ballistic bullets with gravity and swept collision tests**, magazine/reserve counts, slot-specific reload times, shotgun pellets, and reduced spread while aiming. **Hold RMB** to aim, **T** to reload (R remains radio); touch has Aim/Reload buttons. A procedural two-bone arm layer and weapon tilt animate aim/reload over the existing locomotion rig. This is not a mocap/weapon-specific magazine-removal animation set; ricochets, material penetration and weapon pickup/ammo economy remain outside this pass.

All firearm slots now load local authored GLBs: CC0 Quaternius pistol/SMG/shotgun and Kenney machine gun join the CC BY 4.0 AK. Their total size is about 1.4 MB; exact attribution/hashes are under `public/models/weapons/`. The extra models are low-poly authored assets, **not photorealistic guns**. Immediate meshes remain failure/loading fallbacks.

`DistantCrowd` reuses the authored male/female meshes with 12-frame baked walk poses and interpolated vertex animation in instanced batches, rather than spawning hundreds of skeletons. It replaces live primitive NPCs outside the near pool and works on low quality too. Alive actors beyond 160 m desktop / 95 m constrained devices are culled instead of shown as primitive people. Existing knocked-down/ragdoll visuals and short startup/error fallbacks remain. Batches have hard 320-instance caps. The browser fixture exercises 260 synthetic actors and shader linking; this is not full-city FPS or physical-device memory validation.

One weather state now smoothly drives cloud/fog/light, local bounded rain, road/terrain wetness and elevation-dependent snow cover. It uses a bounded-timeout weather snapshot if available, otherwise a deterministic 12-minute clear/cloud/rain cycle. Snow cover is altitude/temperature dependent; this is not a full snow-particle or puddle-fluid simulation. Terrain also blends soil into existing grass/rock textures. Background music remains unchanged.

### City-life polish

Service dispatch now queues road routing with a shared ~2 ms/frame work deadline (24,000 expansion cap), rejects duplicate calls, follows surveyed edge polylines/one-way direction, and uses the on-foot player's location. Taxi/ambulance/fire use local Kenney GLBs with a restored local colour atlas; existing police visuals remain. This is a routing-spike mitigation, **not a measured full-city FPS guarantee**.

Pedestrian support is refreshed independently of visual LOD and sampled from the actor's own bridge edge, not whichever overpass is highest. Moving vehicle contacts enter the injury/ragdoll path before wall-style separation: lower-speed victims recover; high-speed impacts mark them dead until distant recycling. This is a simplified gameplay injury model, not a physics/medical simulation; ragdoll art remains the existing fallback.

Removed the gameplay brand/population counters. The HUD clock displays a 12-minute day/night cycle. A local photo-based upper sky fades into stars, with an occasional lightweight procedural aircraft. Bounded nearby grass/stones and a road/building urban soil mask reduce meadow-like ground. Photograph, service vehicles and aircraft are not photorealistic Sochi reconstructions. Music is unchanged; heavy assets still wait for Start.

The minimap draws streamed building categories and real OSM-tagged clubs, clothing shops, supermarkets, malls and car dealerships (plus food). Only currently loaded chunks are indexed; untagged/missing dataset POIs are not fabricated. Regenerate city data if it predates POI preservation.

Validation: **100 Node tests**, production build, and Chromium graphics/gameplay/collision/city-life fixtures pass. New fixture checks local models/textures, queued taxi routing, impact ragdoll without sideways teleport, hidden-actor elevation refresh, day/night lighting, ground-instance budgets and aircraft visibility schedule. Synthetic taxi call was under 1 ms in one run, not a full-city benchmark. Screenshots reviewed locally. Complete Sochi data, deployed behavior and physical-phone FPS/VRAM have **not** been validated; the large-engine-bundle warning remains.

### Five-level graphics and determinate loading

The loading screen now shows a monotonic **0–100%** meter at lower centre, with cyan/violet SOCHI shimmer (reduced-motion respected). It measures **weighted completed startup stages**, archive byte progress when Content-Length is available, and processed starter-chunk objects—not a countdown or an elapsed-time animation. Unknown-length downloads and indivisible work can hold the percentage; 100% appears only after world/HUD setup succeeds. Failure keeps the current percentage and Retry. Optional/background model and neighbouring-chunk downloads are not part of this boot meter.

Graphics presets in both main/pause settings:

| Preset | Ordinary texture edge cap | Camera distance | Other budget |
|---|---:|---:|---|
| Minimum | 256 px | 650 m | reduced resolution, no ground scatter/shadows/bloom; smaller initial population |
| Low | 512 px | 1,100 m | low resolution, no shadows/bloom; bounded ground detail |
| Medium | 1,024 px | 2,200 m | same main rendering features as High, smaller texture/resolution budgets |
| High | 2,048 px | 3,600 m | moderate bloom/shadow quality; optional light SSR |
| Maximum | 4,096 px | 4,200 m | enables experimental SSR, 20 probes rather than 10 |

SSR is off for default/Auto settings. Choosing Maximum turns it on; the separate **screen-space reflection tracing (SSR)** switch allows manual control. This is an original depth-buffer ray-march pass, **not hardware RT, path tracing, GI or BVH scene tracing**. It adds subtle reflections to upward-facing surfaces; it has no material-specific roughness buffer, cannot see off-screen/hidden geometry, and can show screen-edge/disocclusion artifacts. The extra depth prepass is capped at 480×270 / half resolution; the composite uses the current render resolution. Disabled SSR frees its depth target. Sustained frame-budget degradation can suspend it; no mobile FPS promise is made. Minimum/Low bypass bloom/composer work when SSR is off.

Auto uses available RAM/CPU-thread hints and user-agent phone/tablet detection, with an optional GPU renderer hint **only after Start using the existing renderer**. No pre-start WebGL context/fingerprinting probe is created. Phones/tablets default to Low, never Minimum. Missing/hidden hints fall back conservatively; these are not actual RAM/VRAM measurements or CPU benchmarks. Manual settings persist; Auto can be selected again in either menu. Adaptive render resolution remains active. Original image textures are progressively resized for upload (two per 250 ms to avoid a canvas-upload burst); switching back restores their source images. Data/depth/compressed/cube textures, colour atlases and animated canvases are preserved, and download sizes do not change. Original decoded images remain in memory to permit reversal, so the cap reduces GPU texture cost, not all CPU/network memory.

Validation for this pass: **102 Node tests**, production build and Chromium fixtures pass. The graphics-settings fixture checks all five presets/default SSR off/Maximum on, determinate error-safe progress and lower-centre layout, reversible texture resizing, SSR shader linking, visible pixel differences (1,647 pixels in its synthetic scene), and render-target release. Full-city/mobile performance and production deployment remain unverified.

### Restored-car grounding and street material follow-up

Fixed an actual save/restore grounding error: vehicle elevation was cleared, and the first presentation used height zero. A foot-mode save never ran driving suspension, leaving the parked vehicle buried on elevated terrain. Both old foot/driving saves now seat the car on the shared surface **before the first frame**; new saves retain elevation as an overpass-level reference. A parked car continues bounded suspension updates and its mesh position is synchronized while walking. Uninitialized wheel support also starts on the selected surface rather than an arbitrary zero-height reference. Old saves without elevation cannot disambiguate two stacked roads; the established top-surface fallback remains for them.

Fallback OSM buildings now use authored Strada window images over the existing photographic wall textures rather than solid glass/frame rectangles; redundant window-detail boxes are omitted, balconies/rails and mapped storefronts remain. Stone paving and terracotta/slate roofs reuse crops of the same locally licensed atlas. Diagonal-wall UVs use the actual wall tangent so windows retain metre scale. Asphalt blends a second world-anchored photographic sample and broad weathering to reduce obvious tiling. This adds no geometry or per-street draw calls and no new external binary download; it does **not** turn arbitrary OSM extrusions into custom high-detail Sochi landmarks. The open-world/chunk streaming remains intact.

Validation: **104 Node tests**, build and Chromium fixtures pass, including `street-grounding-smoke.html`: restored old foot save is grounded before any simulation, saved level reference persists, parked suspension and driving restore remain supported, local tile crops and street shader compilation work. `.cache/visual/street-grounding.png` reviewed with the actual imported player car on a synthetic sloping street. This reproduces the save bug but is not a replay of the user's exact deployed coordinates/full-city scene; additional terrain/water-specific reports may still need that data. Music unchanged.

### Living actors, impacts and first story mission

A separate high-contrast money card and health/armor/stamina widgets replace the ambiguous tiny money readout. Health now responds to moving-vehicle hits, major driving collisions, hard landings and time in a sinking car; stamina limits sustained sprinting. A short per-hit cooldown prevents one overlapping car draining health every frame. Death stops input/fire, retargets the existing bounded rigid-trunk/limb fall onto the skinned hero, then returns to the startup point after five simulation seconds (up to 100 rubles treatment). Health/armor/stamina persist in normal saves; old saves remain readable. There are no armed police attacks or armor pickups yet.

NPC firearm damage now persists instead of resetting health after a lethal shot. Minor wounds provoke flight; severe wounds cause collapse, survivors can rise and flee, lethal victims stay down until existing distant recycling. Nearby fallen actors use the skinned pool on medium/high; constrained/far fallback budgets remain. Weapon damage is **gameplay balancing, not medical realism**. Surface hits produce bounded dark bullet chips (96, 60 seconds); actor hits produce brief non-graphic blood sprays (24 × 10 small particles, 0.65 seconds), with no dismemberment or accumulating pools. No wall destruction is implemented.

One optional mission **«Линия прибоя · Первая смена»** is playable: leave the car, approach Илья's cyan ring near spawn, **J** or the on-screen button to speak, deliver a module to a mapped-road target, stop/interact, return and speak for **750 rubles**. Its stage is saved. A single local skinned contact has procedural head/hand gestures layered over idle, with subtitles. No voice/lip-sync, item-in-hand exchange or custom cinematic enter/exit clips are claimed.

`docs/STORY_AND_CHARACTER_ANIMATION.md` separates implemented behavior from a four-chapter original story outline and a concrete door/seat rig + animation/state-machine plan. **Opening car doors is not implemented**: inspection found the current body/glass combined across the vehicle, not a usable complete driver-door rig. The document details required model preparation rather than pretending to animate a tiny misnamed source part or rotating the whole car.

Validation: **109 Node tests**, production build and Chromium runner including `living-player-smoke.html` pass. It exercises real ballistic wall hits/mark caps, short blood-effect cleanup, NPC lethal/injured state, skinned near-actor falling, hero death/respawn and firing lock, HUD, and the first mission/reward exactly once. Screenshots `.cache/visual/living-player.png` / `player-death.png` reviewed. This remains synthetic: full-city/mobile performance, blocked mission-contact placement, tiny road graphs and cinematic-quality animation require further acceptance. No music changes or additional external binary assets.
