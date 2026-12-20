# Citizens and playable light transport

## Play

- Exit the car with **E**, then follow the distance hints to the bicycle or motor scooter near the initial spawn. The bounded placement search checks free terrain, avoids surveyed roads/water/buildings, and separates the two vehicles. If it finds no safe site within 30m, that vehicle remains hidden rather than spawning in a wall.
- Approach within 2.8m and press **E** to mount the nearest transport. **W / S** accelerate / brake, **A / D** steer, **Space** brakes harder. Existing mobile throttle/brake/steering controls work too. E dismounts onto a checked free side. No reverse gear. Bicycle ~31km/h; scooter ~58km/h.
- Approach a living pedestrian on foot with firearms put away (select fists, slot 1). **J** or **Поговорить** opens four short topics. The person stops, turns, nods/gestures, and resumes after goodbye. Injury, danger, death, walking away, opening another overlay, pausing or losing focus releases the conversation. Mission dialogue and citizen dialogue do not open over each other.
- Speech follows SFX volume, not music volume. Voice settings are inside the conversation. Local Russian OS voices are preferred when recognisable or explicitly selected, separately for masculine/feminine citizens. Otherwise the bundled Russian synthesized WAV bank plays: **26 original short files, two distinct eSpeak NG voice styles, ~3.2MiB total**. Loaded per utterance, never as part of the menu. Text remains visible if playback is blocked or muted. These voices are synthetic/robotic, not voice actors or copied GTA lines.
- After the first voluntary conversation, nearby citizens can greet at bounded intervals (global 14s and per-citizen 45s cooldown). Only one subtitle and one voice play at a time. No microphone, external dialogue API, account or Supabase dependency.

## Appearance

The existing CC0 male/female Quaternius rigs are retained, not replaced with a large download. Deterministic identities span 12 top colours, 8 trousers, four fabric/jacket treatments, three original small hairstyle meshes plus bald, six hair colours plus grey, caps, beanies and glasses. Existing height variation is retained; modest width/depth variation is now rendered in both near skeletons and distant instances. Adult age 20–76 affects pace, slight near-pose stoop and grey hair; it is NOT facial aging, wrinkles, actual body-weight measurement or a clothing inventory/editor. Accessories belong to the bounded near-actor slots; distant hair adds three instanced draws rather than hundreds of new skeletons. Distant hats/glasses are omitted, not separately modelled at every range.

## Engineering / validation

- Original bicycle/scooter meshes and bounded kinematic two-wheel physics, not imported vehicle code. Microsteps and front/centre/rear probes check static geometry, shoreline and traffic. Lean, wheels, rider leg cycle and handlebar arm IK are layered over the existing authored character animation.
- Preserve the exact player-state object reference because traffic, police and vehicle-body snapshots retain it. During riding it describes the narrow two-wheel body; a separate parked-car body remains available to crowd contacts. Leaving restores the car state without teleporting its visual model. Police/traffic contact hulls respect the active narrow body.
- Two-wheel saves intentionally resume **on foot** at the riding position with the car left where parked; bike/scooter locations are session-local. This is a safe compatibility fallback, not full fleet persistence.
- 119 Node tests; production TypeScript/Vite build; complete synthetic Chromium graphics suite, including mount/drive/dismount for both vehicles, stable state references, parked-car separation, save fallback, dialogue topics/release, distinct voice assets and shader linkage. No heavy city/model requests before Start.

## Still limited

This is arcade two-wheel driving, not a rigid-body bike simulation: no balance/fall controller, wheel traction model, jumps, gear system, engine audio or precise foot-to-pedal IK. Mount/dismount is immediate; no full mounting clip. Parked light vehicles are not a complete persistent traffic/physics fleet. Rider clothes still use the existing hero asset. No helicopters or airplanes are controllable in this change. Existing ambient aircraft do not count as playable flight. No new downloaded human base models; new hair/accessory geometry and wardrobe variation increase the current models' diversity. Full-city FPS, real mobile devices, every bridge/kerb and production deployment remain unverified. No photorealism claim.

Speech provenance/reproduction: `public/audio/citizens/SOURCES.md`, `scripts/build-citizen-voices.mjs`. The optional GPL synthesizer is build-only and kept outside tracked product files; no new runtime dependencies were added. Music is unchanged.
