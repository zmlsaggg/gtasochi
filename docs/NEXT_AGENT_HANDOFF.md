# Grand Theft Sochi: handoff after static-collision repair

## Verified repository state / do not overwrite other work

This session is on `arena/2009d66d-gtasochi`, originally based on merged PR #43. It was updated to `origin/main` commit `618a2e4` before editing. PR #47 (`fix/sochi-npc-weapon-phone-polish`) was **OPEN**, not merged, when checked. Its reported outfit/handheld-phone/weapon work must be reviewed separately; do not assume it is deployed, copy its claims into documentation, or overwrite its changes without reviewing its diff. This pass does not merge PR #47 or claim its fixes.

## Actually implemented here

1. Vehicle/static narrow phase uses the measured oriented car hull, not a 1.7 m circle in every direction. Concave footprints keep open courtyards; real nose/side contacts still block. Existing normals/sliding, damage rules and driving forces are retained.
2. The city data bounding rectangle no longer silently exerts a force/clamp, and an undrawn synthetic boundary forest is not created by default. Those legacy donor-world barriers now require explicit `boundaryCollision` / `boundaryForest` opt-in. No real mapped building/tree/rail is disabled by this change.
3. Engine no longer seeds static building/prop physics from the separate global city snapshot. Successfully built streamed features register collision metadata; skipped/failed features do not. Initial and delayed detail props have separate chunk registries; replacement/unload removes their broad-phase entries and storage. Async detail completion cannot resurrect an unloaded chunk's contacts.
4. Authored GLB buildings provide wall footprints transformed from the kit's actual source wall dimensions and the exact mesh transform. Roof overhangs are not used as a ground wall envelope. Extrusions provide the same sanitized ring, base and height used for their rendered mesh. IDs/chunk IDs remain available for diagnostics.
5. Tree trunk and lamp radii/heights derive from their rendered dimensions. Benches/bridge rails use existing shared generators. Streamed trees/lamps currently remain solid: destruction is not claimed until the batched visual can also be removed. Bridge rails/benches remain circle-chain approximations, not exact triangle colliders.
6. **F8** toggles nearby static colliders and a bounded last-contact log (64 entries). Orange = walls, pink = props, green = actual car hull, blue = dataset extent (explicitly marked collision ON/OFF). **Shift+F8** downloads contact JSON locally, with object identity, chunk, XY and elevation. No automatic upload. Debug work is disabled by default and refreshed at 5 Hz when enabled. This does not yet log traffic/character contact resolution.

## Evidence / limits

- `npm test`: 86 passing checks after this pass (including 6 new static-contact regressions).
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

Review PR #47 first. Reuse its verified wardrobe changes where correct. Do **not** simply remove every procedural instance and clone a heavy skinned GLB for every pedestrian.

- Author at least several clothing/hair/headwear/bag variants on the existing male/female rigs, with actual readable albedo/material values in daytime/nighttime. Avoid multiplying an already dark texture by another dark tint.
- Assign persistent appearance by pedestrian ID, not by whichever pooled skeleton was available that frame. Keep skin/clothing/headwear consistent across LOD/pool reassignment.
- Replace the conspicuously different middle LOD with a compatible simplified rig/mesh or baked-animation instancing; use distant impostors/culled density only under explicit budgets. The user's preference is no visible primitive body substitution, not an unbounded GPU workload.
- Add transition hysteresis and bounded overlap/dither only after measuring skinning/draw cost. Test 0/10/25/50/100 m, crowded streets, ragdoll return, day/night and coarse-pointer devices.

Acceptance: no black ninja placeholders, no outfit/gender popping at pool changes, no empty actors while replacements load, no mobile context loss. Supply before/after captures and actual frame-time/VRAM measurements.

### C. Weapons (functional correctness before visual polish)

Review PR #47's hand attachment and disabled in-car fire. Preserve intended mode policy explicitly.

- Make all eight slots usable without external model/SFX hosts: select a lightweight local fallback immediately, then asynchronously replace it; bundle only assets with verified licenses.
- Separate camera aim ray from muzzle ray. Aim the reticle at the closest valid surface, then cast from the hand/muzzle to that point. Reject firing through a close wall even when the camera can see around it.
- The first actor hit needs its instance/entity identity and elevation. Do not shorten range to the rendered surface, then perform a second horizontal centre-only test that rejects that same target because its centre lies behind its own surface.
- Distinguish melee capsule/reach from firearm rays. Test every slot, cooldown/held fire, input focus/menu blocking, mobile fire, walls, bridge levels and near/far NPC replacements.
- Add bounded local flash/recoil/hit feedback. A full IK/aim/shoot/reload animation set requires compatible authored clips and visual acceptance; do not label a fixed transform “GTA VI interaction”.

Acceptance: nearest visible target is hit, intervening walls block, no self-hit, no invisible unready weapon, correct hand tracking while walking/running/turning.

### D. Phone UI and animated interaction

Review PR #47 separately before another phone implementation. Test overflow at 360/390/768 px and landscape with real long app text, keyboard and safe areas.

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
