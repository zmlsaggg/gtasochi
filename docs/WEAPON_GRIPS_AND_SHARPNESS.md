# Weapon sockets, hand posing and image sharpness

## Weapon fixes
- Slot 1 is genuinely bare hands. The old skin-coloured box/capsules have been removed; the skinned hero supplies the hands. Brass knuckles are only the metal prop, not a duplicate hand.
- `WeaponGrip.ts` calibrates each imported asset's source axes and grip position. Quaternius firearms point along source +X, whereas the AK/Kenney assets use +Z. Models are wrapped without destroying their internal skeleton/node transforms. All runtime firearms use muzzle +Z and top +Y, in metres, with a palm-centred pivot.
- `CombatPose.ts` and `Player.getWeaponPose()` share a weapon frame. The weapon is scene-mounted at that socket rather than inheriting a wrist's scale/twist. The right hand's -X side and elbow pole match the actual hero skeleton. Left-hand support positions differ per firearm; wrist orientation is derived from finger bases rather than guessed bone axes.
- Finger curls are procedural, not new authored animation clips. Bat and firearm grips use different wrist orientation; the bat handle is the pivot. A short procedural melee strike is layered after locomotion. Reload offset is shared between socket and hands.
- Hip fire follows the actor/barrel direction. Camera-target correction applies while aiming; orbiting the camera alone cannot make hip-fire bullets travel behind a forward-facing gun.
- This is a grip/pose repair, not a full weapon-versus-wall rigid-body simulation. Existing close-wall shot occlusion remains tested. Small finger/mesh intersections can still occur with procedural poses.

## Sharpness and optimization
- Removed FPS-driven render-target downscaling, which used to accumulate down to scale .55 on top of the preset/device caps. Slow CPU frames no longer reduce resolution or disable effects. RenderBudget now records timing only.
- Low now renders at native CSS-pixel resolution on ordinary screens; medium/high can supersample. Large/high-DPI allocation ceilings remain (2.3/4.2/8.4 MP) to avoid unbounded mobile/4K GPU allocations. The explicitly selected Minimum preset still uses its documented reduced resolution. This is not unlimited device-DPR rendering.
- Static city chunk local matrices are computed once after baking rather than rebuilt every frame. LOD visibility and shader-driven water/tree motion stay dynamic. The outdoor scene itself no longer needlessly forces all world transforms dirty each render.
- Texture audits deduplicate shared materials and shared image sources per pass. Existing anisotropy is not reduced when processing an image. Preset texture restoration is still reversible.
- No new reductions in geometry, population, view distance, texture caps or shadows were introduced. Raising output resolution can cost GPU time; no measured full-city FPS improvement is claimed. Full-city/mobile profiling remains necessary.

## Validation
- `npm run build`; `npm test` (124 tests).
- `scripts/check-graphics.mjs` adds `weapon-grip-smoke.html`: all eight slots, no prop with fists, right-hand sockets, left support reach, and rotation with actor headings. Screenshots: `.cache/visual/weapon-grip-{ak,fists,bat}.png`.
- Existing browser checks still cover shooting/close-wall obstruction, reload posing, lazy Start, doors/interiors and render shader linking.
- New checks verify shared texture materials are audited once and baked chunk matrices are static. Render-budget unit tests ensure slow-frame telemetry does not lower quality.
- These are synthetic browser fixtures, not a deployment or a full-city benchmark.

## Final allocation patch
`TracerPool.js` reuses line geometry, typed position buffers and materials across short-lived shot trails. Colour, opacity, lifetime and all active trails are preserved; only idle storage is capped at 128 lines. Expired overflow and all resources on shutdown are disposed. Two additional unit tests verify reuse, unchanged visible properties, bounded storage and complete cleanup (126 unit tests total). This reduces GPU-buffer/material churn; it is not a measured full-city FPS result.
