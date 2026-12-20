# Evidence-based Auto graphics, wardrobe and appearance services

## Why Auto previously chose Low on desktop
A single `deviceMemory <= 4` or `hardwareConcurrency <= 4` hint selected Low and also marked a desktop as constrained/mobile-like (disabling shadows and lowering actor budgets). Neither is a GPU measurement; RAM values are bucketed/possibly hidden. The hardware predicate now treats these as neutral individually. Small desktop windows no longer classify the GPU as mobile. Coarse-pointer devices and the combined severe <=2 GB / <=2-thread hint still use resource safeguards.

## Selection and measurement
- No WebGL context, world, GPU benchmark or hardware fingerprint is created before Start. The menu recommendation is provisional.
- After Start, the existing renderer's WebGL renderer string (unmasked only when the browser exposes it) supplies local GPU evidence. Recognised discrete GPUs can start High; unknown desktop GPUs start Medium, rather than being penalised for four threads or a 4 GB bucket. Software rasterisers start Low. There is no claim that an arbitrary GPU name yields an accurate benchmark score.
- Automatic mode then measures **actual outdoor game frame intervals** using the running engine clock. Five seconds of warmup precede each initial calibration. Windows require >=6 seconds and >=90 valid frames; p75 frame time is reported. The result measures the whole game/browser pacing (CPU/GPU/vsync), not isolated GPU render time.
- Two consecutive windows above 36 ms lower one tier. Three consecutive windows below 18 ms raise one tier, followed by a 12-second change cooldown. Levels are Low/Medium/High only; Maximum/SSR remain explicit choices. Software rendering cannot auto-promote. A combined severe-memory/CPU device is capped at Medium.
- Hidden/suspended tabs, interface overlays, indoor scenes and vehicle transfers interrupt the sample window; returning requires fresh warmup. Slow sustained ordinary gameplay does count. Initial world loading happens before sampling starts. Typical streaming is part of gameplay; p75 and consecutive windows reduce sensitivity to isolated spikes.
- Pause settings show the actual local renderer string, the provisional hardware reason, or measured p75/count. Hardware information is not sent anywhere or persisted in graphics settings. Settings persist only the chosen quality/mode/audio/control values.
- Selecting a manual preset or changing SSR disables the controller. Only Auto permits later quality changes. There is still no FPS-driven fractional-resolution downscaler. The recommendation is not a guarantee of a particular FPS on the user's computer.

## Character appearance
`appearance-profile.js` defines four original wardrobe treatments: green jacket/jeans, striped top/chinos, red overshirt/dark trousers, and light top/grey trousers. Pause offers **Change clothes** and **Change hairstyle**; the local `gts-appearance-v1` selection survives reload. Uniform changes preserve the same skeleton/weapon sockets and do not reload models.

The current story contact Ilya has a separate checked brown outfit, different hair, glasses and a beanie. Apartment residents use their deterministic citizen profile rather than the protagonist's default clothes. Clothing is shader-based over the existing licensed body mesh, with attached original hair/accessories; these are not newly sourced realistic body scans, cloth simulation or a full character creator. Hairstyles/headwear were adjusted to avoid the previous forehead/hat overlap.

## City map
Explicit OSM `shop=hairdresser/barber`, appropriate `craft`/`amenity` tags produce the scissors marker; clothing retains its own category. An arbitrary beauty salon is not relabelled as a hairdresser. The bake produces a compact node/way index for clothing and barbers in `city.json.gz`, so these markers do not require streaming each shop's district. The normal deployment bake is required for this new field. Loaded-chunk POIs remain a backward-compatible fallback and are deduplicated against the global index.

Full map has All/Clothes/Hairdressers filters and distinct symbols/legend; the minimap uses the same classification. Only available explicit OSM records are shown; completeness depends on the source dataset. These are map locations, not functioning shop interiors, purchases, inventory or haircut transactions. Appearance changes currently use the pause controls.

## Verification
- Build, simulation/unit suite, and Python OSM fixture.
- Unit coverage: four-thread GPU selection, privacy-limited hardware hints, severe/software constraints, warmup and multi-window promotion/demotion, interruption/cooldown, wardrobe validation, explicit OSM node/closed-way POIs.
- Browser suite: recommendation reads the actual WebGL renderer; manual mode clears calibration; pause outfit/hair buttons update the actual profile/material uniforms and persist selection without changing the skeleton; distinct hero/story clothing, barber map filter and shader linking. A short RAF trace confirms real frame timestamps can be collected but is **not** a full-city benchmark.
- In this sandbox WebGL identifies itself as SwiftShader, so Low is the correct initial result here. That is not evidence about the user's GPU/FPS.
- Visual fixture: `.cache/visual/hero-story-wardrobe.png`. No full generated Sochi data or real-mobile/real-desktop GPU benchmark is present locally.
