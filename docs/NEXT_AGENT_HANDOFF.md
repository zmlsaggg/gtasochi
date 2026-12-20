# Grand Theft Sochi: handoff after static-collision repair

## Latest combat/environment follow-up (supersedes historical limits below)

Implemented finite-speed, gravity-affected bullets with swept segment collision, finite ammo/reserve/reload, shotgun spread/pellets, RMB aim and T reload (plus touch buttons). Procedural two-bone arm IK and weapon tilt layer over locomotion. Not mocap or detachable-magazine/reload clips; ricochets/material penetration remain absent. All firearm slots now have local authored assets; additional models are CC0 low-poly Quaternius/Kenney, not photorealistic art. See weapon provenance.

Added `DistantCrowd`: authored male/female geometry, 12-frame interpolated GPU vertex animation, bounded instancing, 160m desktop / 95m constrained cull. Normal live mid/far primitive bodies are hidden once this is ready; ragdolls and initial/error fallback remain. Clothing classification now decodes quantized source coordinates before applying garment masks. Browser fixture includes a 260-actor synthetic batch test, not a real-city frame-rate claim.

Weather now connects cloud/fog/light/rain/wetness, with live snapshot timeout and offline cycle; terrain gets soil blending and altitude/temperature snow mask. No grass-clump upgrade, snow particles or simulated puddles was performed. Physical-device profiling, deployed-map acceptance and authored animation art remain important next steps.

## Verified repository state / do not overwrite other work

This session is on `arena/2009d66d-gtasochi`. Static-collision work was checkpointed at `cdb0001`. On follow-up, PR #47 had been merged into main (`57a3d0a`), and main was merged into this branch without conflicts. Its outfit/handheld phone/weapon mounting changes are now present; their authored animation/visual limitations remain.

## Follow-up gameplay pass (user's three new reports)

- Suspension bump stops now constrain every wheel in chassis/pitch/roll space, rather than only the lowest wheel. This fixes demonstrated slope penetration/unloaded wheels; the original phone-specific deployed incident still needs map-coordinate reproduction. Phone/map/radio UI consumes gameplay input, clears held keys on phone transitions, and applies a parking brake **while suspension keeps running**. Closing the phone restores fresh driving input.
- Traffic lane and junction curves are constrained to the rendered road union, with width-limited corner trim. Routine pedestrian avoidance is bounded to sidewalks/path width; water avoidance never intentionally chooses the road centre. Walkers exclude motorways/trunks at spawn **and** node transitions. Footway/path/steps/cycleway graph records are preserved by the bake; motor traffic excludes pedestrian-zone edges. **Existing baked data must be regenerated** (`world:chunks`, from existing OSM source) to gain dedicated walkway edges that old snapshots omitted. No full-city dataset rebuild was performed here.
- Weapon slots have immediate local meshes, including recognizable original fallback pistol/SMG/shotgun geometry. The automatic rifle asynchronously replaces its fallback with a ~1.18 MB textured CC BY 4.0 AK-47 from an open browser shooter (see weapon NOTICE / root THIRD_PARTY_NOTICES). Other slots do **not** yet have equivalent authored realistic models.
- Firearm aim uses the camera's central sight line, then resolves a 3D hand-to-aim ray against walls. Capsule entry tests identify the nearest NPC independent of near/procedural LOD and respect vertical aim/bridge height. Hit range uses the capsule surface, not a second centre-only query. Damage now uses the slot's damage value. Held mouse fires at slot cooldown, resets on blur/UI; local recoil/reticle/hit feedback and offline synthesized SFX are present. Background music is untouched. This is a **hitscan** implementation, not bullet-drop/projectile ballistics or authored reload/IK animations.
- Near crowd pools now match the pedestrian's gender and derive clothing colors from pedestrian ID rather than free pool slot. Scarce compatible slots retain the existing fallback; no unlimited skinned-NPC count was added. Primitive mid/far substitution remains a known unmet visual requirement.
- Updated tests: 92 Node regressions passed; actual Chromium fixtures cover phone opening/closing on an elevated slope, renewed propulsion, footway/motorway routing over 1000 steps, all immediate weapon slots, close-wall/self-hit exclusion, local AK decode/shader link and prior collision cleanup. Screenshots/report remain ignored in `.cache/visual`. These do not establish deployed-city/physical-phone acceptance.


## Actually implemented here

1. Vehicle/static narrow phase uses the measured oriented car hull, not a 1.7 m circle in every direction. Concave footprints keep open courtyards; real nose/side contacts still block. Existing normals/sliding, damage rules and driving forces are retained.
2. The city data bounding rectangle no longer silently exerts a force/clamp, and an undrawn synthetic boundary forest is not created by default. Those legacy donor-world barriers now require explicit `boundaryCollision` / `boundaryForest` opt-in. No real mapped building/tree/rail is disabled by this change.
3. Engine no longer seeds static building/prop physics from the separate global city snapshot. Successfully built streamed features register collision metadata; skipped/failed features do not. Initial and delayed detail props have separate chunk registries; replacement/unload removes their broad-phase entries and storage. Async detail completion cannot resurrect an unloaded chunk's contacts.
4. Authored GLB buildings provide wall footprints transformed from the kit's actual source wall dimensions and the exact mesh transform. Roof overhangs are not used as a ground wall envelope. Extrusions provide the same sanitized ring, base and height used for their rendered mesh. IDs/chunk IDs remain available for diagnostics.
5. Tree trunk and lamp radii/heights derive from their rendered dimensions. Benches/bridge rails use existing shared generators. Streamed trees/lamps currently remain solid: destruction is not claimed until the batched visual can also be removed. Bridge rails/benches remain circle-chain approximations, not exact triangle colliders.
6. **F8** toggles nearby static colliders and a bounded last-contact log (64 entries). Orange = walls, pink = props, green = actual car hull, blue = dataset extent (explicitly marked collision ON/OFF). **Shift+F8** downloads contact JSON locally, with object identity, chunk, XY and elevation. No automatic upload. Debug work is disabled by default and refreshed at 5 Hz when enabled. This does not yet log traffic/character contact resolution.

## Evidence / limits

- Static-collision checkpoint: 86 tests; follow-up adds gameplay regressions (see above).
- `npm run build`: passes, existing large engine bundle warning remains.
- `node scripts/check-graphics.mjs`: actual Chromium/WebGL architecture/water/actor/weapon fixtures plus the new streaming collision fixture. The collision fixture uses the real ChunkManager build/registration path, intentionally fails one building, verifies it has no collider, drives past it, checks a visible tree remains solid/identified, checks authored wall bounds differ correctly from the old OSM envelope and checks unload removes contacts. Screenshot/report: ignored `.cache/visual/`.
- No complete baked Sochi dataset is present locally. These are reproducible synthetic checks, **not confirmation of all streets in the deployed city or physical-phone acceptance**. Need a reported failing location/save plus F8/Shift+F8 output for any remaining invisible-wall incident.
- Do not claim terrain/seabed/weather, NPC appearance, phone animation or every weapon slot was fixed by this pass.

## Next tasks, in order

### A. Real-city collision acceptance (highest priority)

1. Deploy/review this branch; reproduce the user's failing road with its save/coordinates. Capture normal view, F8 view, JSON and exact commit/data version together.
2. Compare visuals vs colliders at authored buildings, extrusion corners, narrow lanes, bridge entrances, ramps, sloped roads and streaming borders. Drive both ways and reverse out of a scrape. Repeat across chunk unload/reload and tab suspension.
3. If remaining false contacts are road/terrain-related, compare DEM triangle samples, `drapeGeometry`, `TerrainBuilder.roadHeightAt` and `surfaceHeight/surfaceNormal` at the same XY and reference height. Preserve overpass/underpass separation; never fix it by deleting all props or globally shrinking collision radii.
4. Improve bridge rail/bench analytic shapes if circle-chain envelopes are too conservative. Consider continuous swept hull contacts only with tests for tunnelling; do not replace measured geometry by an arbitrary radius.
5. Add full-game traffic collision IDs and a diagnostic export UI for touch users (F8 is desktop-only).

Acceptance: visible roads remain clear; mapped walls/trunks/rails remain solid; no stale/unrendered-chunk contacts; no floor/deck penetration. Logs must identify every reproducible block.

### B. Crowd appearance and stable visual identity

PR #47 is integrated. Extend its wardrobe changes and the persistent pool identity fix above. Do **not** simply remove every procedural instance and clone a heavy skinned GLB for every pedestrian.

- Author at least several clothing/hair/headwear/bag variants on the existing male/female rigs, with actual readable albedo/material values in daytime/nighttime. Avoid multiplying an already dark texture by another dark tint.
- Assign persistent appearance by pedestrian ID, not by whichever pooled skeleton was available that frame. Keep skin/clothing/headwear consistent across LOD/pool reassignment.
- Replace the conspicuously different middle LOD with a compatible simplified rig/mesh or baked-animation instancing; use distant impostors/culled density only under explicit budgets. The user's preference is no visible primitive body substitution, not an unbounded GPU workload.
- Add transition hysteresis and bounded overlap/dither only after measuring skinning/draw cost. Test 0/10/25/50/100 m, crowded streets, ragdoll return, day/night and coarse-pointer devices.

Acceptance: no black ninja placeholders, no outfit/gender popping at pool changes, no empty actors while replacements load, no mobile context loss. Supply before/after captures and actual frame-time/VRAM measurements.

### C. Weapons (functional correctness before visual polish)

PR #47's hand attachment and disabled in-car fire are integrated. Preserve intended mode policy explicitly.

- Make all eight slots usable without external model/SFX hosts: select a lightweight local fallback immediately, then asynchronously replace it; bundle only assets with verified licenses.
- Separate camera aim ray from muzzle ray. Aim the reticle at the closest valid surface, then cast from the hand/muzzle to that point. Reject firing through a close wall even when the camera can see around it.
- The first actor hit needs its instance/entity identity and elevation. Do not shorten range to the rendered surface, then perform a second horizontal centre-only test that rejects that same target because its centre lies behind its own surface.
- Distinguish melee capsule/reach from firearm rays. Test every slot, cooldown/held fire, input focus/menu blocking, mobile fire, walls, bridge levels and near/far NPC replacements.
- Add bounded local flash/recoil/hit feedback. A full IK/aim/shoot/reload animation set requires compatible authored clips and visual acceptance; do not label a fixed transform “GTA VI interaction”.

Acceptance: nearest visible target is hit, intervening walls block, no self-hit, no invisible unready weapon, correct hand tracking while walking/running/turning.

### D. Phone UI and animated interaction

PR #47's phone prop/UI work is integrated; it is not an authored raise/hold/lower animation. Test overflow at 360/390/768 px and landscape with real long app text, keyboard and safe areas.

- Keep one phone state/app model and render it into both HTML interaction and a bounded canvas/texture display (not two independently invented screens).
- Author phone raise/hold/lower clips or an upper-body animation layer with a correct grip, including left/right hand choice and weapon exclusivity. Maintain locomotion without detaching the phone.
- On close/pause/vehicle entry/destroy, remove the prop and reset all interaction state. Use `min-height:0`, wrapping and scoped scrolling rather than hiding overlapping text with blanket CSS.

Acceptance: no text/button overlap, screen state stays synchronized, phone stays in hand during movement, raise/lower looks natural. GTA VI is a visual reference, not a claim this browser prototype has reached that quality.

### E. Landscape, weather and vehicles (after gameplay)

- Inspect and extend the existing WeatherService/Atmosphere rather than creating a second weather clock. Smooth transitions should drive wetness, fog/light, surface roughness and particles coherently.
- Terrain shader blend grass/soil/gravel by slope/elevation and mapped land use. Snow uses elevation + temperature/season, not random white patches at sea level. Wet asphalt/puddles must respect existing depth/reflection budgets.
- Grass should be per-chunk instanced clumps with density/LOD caps, never one object per square metre. Verify it stays off roads, buildings and water and is disposed on unload.
- Preserve measured vehicle hulls. Near traffic still needs source-aware wheel pivots/spin/steering, consistent liveries/lights/materials and extra body styles. Do not hide existing vans/buses behind sedan-sized visuals.

Acceptance: weather affects surfaces, transitions are gradual, collisions remain unchanged, assets/licenses are local and attributed, desktop/mobile performance is measured under rain and at dense vegetation.

## Required completion report

List commit/PR and exact tests. Run `npm test`, `npm run build`, `node scripts/check-graphics.mjs` and representative real-map desktop/mobile checks. Clearly distinguish unit tests, synthetic browser fixtures, deployed-city playtests and physical-device results. No task is “done” solely because TypeScript compiled.

## City-life follow-up (2026-12-13)

Implemented budgeted taxi/service routing, foot-location dispatch, local Kenney service meshes/atlas, edge-specific pedestrian support and render-independent elevation refresh, moving-impact injuries/death, HUD clock/counter removal, loaded-OSM POI categories, bounded soil/grass/stone detail, photo-based upper sky/stars and occasional procedural aircraft. See README city-life section for behavior and limits, and asset manifests/notices for pinned sources.

Validation: 100 Node tests + build + Chromium runner (includes `city-life-smoke.html`). `.cache/visual/city-life.png` reviewed: all three service models are textured, minimap POIs/clock render. Fixture has no actual city streets/buildings; do not treat it as evidence of urban appearance/FPS in full Sochi. Full city bake is still absent. Next: real-city taxi spikes/routes on curves/bridges, NPC death/recovery and crossing levels, actual OSM POI completeness, mobile grass/urban-mask upload budget, high/low sky/aircraft visual review and disposal/memory soak. Service models remain stylized; distant/knocked-down visuals are not photorealistic. No background music edits.

## Loading/graphics presets follow-up (2026-12-13)

Five external preset names map to existing three internal visual tiers plus per-preset texture caps/resolution/camera distance. `graphics-presets.js` owns budgets and conservative Auto hints; `TextureQuality.ts` progressively resizes ordinary image sources with reversible originals (not a network or total-memory saver). `ScreenSpaceRays.ts` implements a capped depth prepass and actual screen-space reflection rays, not just shadow switching. Maximum enables it; default Auto leaves it off. No hardware RT/path tracing/GI is claimed. Sky vertex depth is pinned behind scene geometry so short camera distances do not clip the skydome. Minimum/Low skip composer when rays are off; Minimum skips ground detail and starts fewer actors. Runtime population resizing is not implemented.

Loading progress is weighted stage completion + known byte fraction + starter-chunk processed fraction, not a time estimate; can pause honestly on unknown-length/indivisible work. Percentage is monotonic and errors never report 100. Screenshots: `.cache/visual/graphics-settings.png` reviewed. Browser fixture verifies a visible SSR output change, reversible texture limits, UI defaults and placement. Latest validation 102 Node tests/build/browser pass; no full-city or physical-phone performance evidence. Next: per-material roughness/mask for SSR, mobile thermal/memory profiling, and real-world preset comparison. Original decoded texture sources remain cached for reversible quality changes.

## Restored vehicles / street materials (2026-12-13)

Root cause reproduced in browser: `restoreSaveState` cleared elevation; `syncPosition` fell back to zero; foot-mode simulation skipped suspension permanently. Restores now sample a support before first sync, new vehicle saves include elevation for crossing-level continuity, parked suspension updates and car-mesh sync run in foot mode. `wheelSupports` initializes from the selected centre surface, not zero. Old saves lack level info so an overlapping bridge cannot always be inferred. No claim that every possible in-world sink cause is fixed.

`StradaSurfaceTiles.ts` reuses the existing licensed atlas for window/paving/roof crops. Fallback extrusion sheets compose authored windows; redundant glass/frame geometry omitted, existing rails/balconies remain. Diagonal wall UV tangent corrected. `StreetMaterials.ts` blends original local asphalt imagery at two scales without extra meshes. No fresh binary downloads or music changes. Screenshot `.cache/visual/street-grounding.png` reviewed: imported car grounded on synthetic slope, authored and extruded buildings present. Tests 104 + build + Chromium pass. Actual screenshot-location/full city data absent locally; next verify deployment at 43.5785 N / 39.7292 E, foot autosave reload, lower/upper overpasses and water classification. Generic high-rises are still extrusions, not Strada-level bespoke architecture.

## Living actors / first mission pass (2026-12-13)

Read `docs/STORY_AND_CHARACTER_ANIMATION.md` for exact implemented boundaries and door-rig/story plans. New modules: `actor-health.js` (pure vitals/wounds), `ImpactEffects.ts` (96 surface chips / 24×10 brief sprays), `CharacterFall.ts` (existing rag physics retargeted to hero/bounded near NPC pool), `StoryMission.ts` (one optional J/touch courier mission, contact subtitles/procedural arm IK/nod, 750 reward, saved stage). Engine adds crash/impact/water/landing damage and death return; HUD now exposes health/armor/stamina and stronger cash. Normal saved vitals restored; old saves default healthy. NPC shot deaths no longer reset HP and stand back up; surviving injuries flee after recovery. Bullet balance is tuned gameplay, not physiological realism.

109 tests + build + browser runner pass. New browser fixture verifies actual ballistic marks and cap, blood cleanup, NPC injury/death, near skinned down actor selection, hero fall/no fire/respawn, HUD, mission progression/single reward. Reviewed actor-dialogue and hero-death screenshots in `.cache/visual/`. No complete Sochi/phone frame-time verification. Initial contact positioning and sparse/short road graph fallback need real-city acceptance. No authored speech/face animation, no actual driver-door rig or enter/exit clips, no police gunfire/armor pickup/shop, no per-bone rigid-body ragdoll. Doors explicitly remain planned, not done. No new downloaded assets or music edits. Protected story contact reuses the existing hero asset. Revisit outfit fidelity and replace remaining down-actor fallback on constrained devices only after profiling.
