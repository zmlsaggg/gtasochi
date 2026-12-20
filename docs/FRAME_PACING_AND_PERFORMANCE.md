# Frame pacing and gameplay hot-path audit

## FPS controls
Start settings and pause settings provide 30 / 60 / 75 / 144 / 240 / 300 / NO LIMIT. They share validation and persist `fpsLimit` in the existing `gts-settings-v1` record. Old or invalid values default to NO LIMIT (0). Applying a cap does not change graphics quality, resolution, music or the world population.

The engine remains on Three.js's `setAnimationLoop` / browser RAF. A phase-preserving timestamp gate skips surplus callbacks before simulation and rendering, without spinning a CPU core or creating timer-driven duplicate frames. The game clock is read only on emitted frames, so skipped callbacks do not lose simulation time. Long stalls retain the existing 50 ms simulation safety bound; resuming resets the pacing phase. There is no artificial 30/60 FPS cap in NO LIMIT.

500/1000 Hz callback sequences and driving integration are covered synthetically, but this does **not** mean a 60 Hz browser presents 1000 distinct frames. Browser VSync, display refresh, background throttling and CPU/GPU workload determine actual delivery. We do not disable browser security features or claim a thousand real city frames per second. Caps above available refresh do not manufacture extra frames; non-divisible refresh/cap pairs necessarily have quantized presentation intervals.

While a deliberate cap is active, Auto frame-time calibration is suspended: it must not mistake intentionally spaced frames for a slow GPU. The initial renderer-based recommendation remains. Returning to NO LIMIT resumes calibration after fresh warmup. The pause settings explain this behaviour.

## Concrete changes found by inspection
- **Repeated map extraction:** `ChunkManager.getMapFeatures()` rebuilt arrays from every loaded feature for each consumer. It now caches the snapshot and invalidates on chunk insert/remove/dispose. Engine caches the citywide/local POI merge against that snapshot identity. Streamed POIs still refresh when chunks change.
- **Whole-city intersection scan:** road furniture previously spread every signal junction into an array on each 80 m transition. It now derives candidate junction IDs from the local road spatial query, preserving the nearest-ten selection and geometry.
- **Main-thread streaming slices:** chunk build/detail work yields after approximately 3 ms rather than 12 ms, checked between features. This is a cooperative target, not a guarantee that a single complex feature builds in under 3 ms.
- **Stacked async callers:** engine now keeps a single in-flight chunk update instead of adding another awaiting caller every frame while a cell is loading. The next update uses the player's latest position.
- **Road corridor preparation:** collection/ranking preparation now yields every 128 candidate segments, before the existing incremental geometry build. Sorting and spatial queries are still synchronous; dense-city spikes are not claimed eliminated.
- **DOM churn:** gameplay HUD updates at most ten times per second, while camera, animations, simulation and rendering retain the selected frame cadence. Story objective text changes only when the displayed text changes. Health/cash continue to update in interiors.
- **Hidden fallback traffic:** procedural instances replaced by a detailed car no longer sample normals at the million-metre hiding coordinate or animate invisible wheels; zero-scale matrices hide them instead.
- **FPS-dependent traffic settling:** vertical support change is now based on elapsed seconds and applied once during traffic rendering, rather than a fixed height increment per render callback. Explicit spawn/recycle placements still initialise at their road level.
- **Settings storage errors:** a quota/disabled-storage error in pause graphics/FPS settings no longer prevents the engine from applying the selection.

No automatic resolution reduction, removal of scenery, lower-quality assets, dropped road vertices or lower actor budgets were introduced by this performance pass. All previously pending story/shop/inventory and roadside/vehicle fixes are included in this change set.

## Verification and limits
- Production build; 147 unit/simulation tests; OSM conversion fixture.
- FPS unit tests: every requested cap at synthetic 1000 Hz, 60 cap at 144 Hz, uncapped 500/1000 Hz, pause/reset/stalls, elapsed-time traffic height, comparable finite driving over three simulated seconds at 30–1000 FPS.
- Browser suite: menu selection/save/reload, pause selector callback, map snapshot identity and local-only junction lookup; prior lazy Start, shop/story, vehicle, weapon, interior and shader checks.
- Synthetic map extraction experiment: 50 calls over 2000 fixture features took about 10.4 ms when forcing a rebuild each time, versus below timer resolution with the cache. This measures that one CPU operation only, not overall FPS or GPU performance.

The local renderer is SwiftShader and no full generated Greater Sochi dataset or representative mobile/desktop GPU is installed. We cannot assert that every repository bug is fixed, that a user's previous 30 FPS is now 144, or that full-city traversal is free of stalls. Terrain tile creation, individual detailed building builds, collision/shot scene traversal, water capture and postprocessing remain candidates for hardware/data profiling. The supported workflow is local synthetic regression followed by the deployment bake and a real-device playthrough, not a fabricated FPS benchmark.
