# Startup readiness and first-use stalls

## Findings and changes
The previous Start barrier waited for the road graph and centre chunk, but left the hero's GLTF/animations unloaded until exit/death, and launched detailed near actors, distant crowd, service models and the story contact asynchronously without waiting. The game could reveal procedural fallback actors and pay model parsing, geometry/material setup, texture upload and shader compilation costs during interaction.

After the user presses Start, startup now:
1. Awaits the detailed hero/animation and imported player-car promises. A missing mandatory hero/car reports a loading error rather than exposing the old fallback as ready gameplay.
2. Awaits the existing bounded near-actor, batched crowd, service-model and story-contact loaders.
3. Restores autosave, then awaits available chunks in the 3×3 neighbourhood of that actual location, not the whole map. The original centre chunk is reused; queueing an already loaded chunk is a no-op. Existing streaming/pruning budgets still apply afterwards.
4. Prepares terrain, local road furniture, ground scatter and the incremental road corridor under the loading overlay.
5. Applies existing texture-size budgets, uploads scene material textures in yielded batches, awaits `compileAsync`, then renders four surrounding views to prepare vertex/skinning/shadow/capture/composer variants. The hero is temporarily visible behind the overlay to warm its first-use path. The intended camera/visibility is restored before gameplay is exposed.

No world/model loading was moved before Start. No full-city RAM preload, parallel duplicate hero or runtime synchronous model rebuild was added. `CharacterVisual.load()` now shares one promise, including callers outside Player, and retries after an actual load failure.

## Black-frame hardening
The optional SSR pass previously normalised a cross product before checking background depth. Flat/degenerate depth derivatives can produce undefined/NaN normals, which can propagate through fullscreen colour blending. It now returns the original colour on background depth and near-zero/non-finite-magnitude derivatives before normalisation. The water prepass also updates world transforms before testing water visibility against the camera frustum, rather than using the previous frame's object matrices.

These are concrete rendering hazards addressed by inspection, not proof that all of the user's reported black flashes have the same cause. Context loss, device/driver problems, camera clipping and full-city streaming still need real-device reproduction if flashes persist. No arbitrary screen fade or black overlay was added to hide the issue.

## Verification
Production build, 147 existing unit/simulation tests and the expanded browser suite. New `startup-readiness-smoke.html` verifies:
- hero and imported car are ready before transition;
- exit/entry and death reuse the same hero object/load promise and cause no additional completed model requests;
- 25 movement/death rendering checks with SSR produce no black sampled background frames;
- startup neighbourhood preparation is bounded to nine indexed chunks and a second preparation reuses them.

The fixture uses synthetic flat-world geometry and the local software WebGL renderer. It does not load the complete generated Sochi dataset, benchmark the user's 5–10 second stall, or prove a GPU driver never stalls. The neighbourhood fixture substitutes a deterministic chunk loader; real OSM/network availability still affects startup duration. Optional actor-loader fallbacks remain if their assets fail; mandatory protagonist/car readiness is strict. GPU work is intentionally paid on the longer loading screen; a different shop, distant chunk or unselected weapon can still require its own later resource setup.
