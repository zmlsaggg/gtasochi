# Sky, traffic and vehicle-transfer follow-up

## Sky
Removed the Royal Esplanade city panorama from the sky shader and its runtime request. The sky now contains only analytic daylight/dusk/night radiance, bounded procedural clouds, sun and stars; no photographic street/ground/building/signage hemisphere is sampled. The old asset/provenance is retained on disk but is no longer requested by Atmosphere. This removes foreign panorama scenery, not real mapped buildings or intentional world signs.

## Traffic
`traffic-asset.js` uses the same local CC BY 4.0 Octavia asset as the player; attribution remains in `public/models/vehicles/sources.json` and existing notices. All 51,136 source triangles, materials, windows and wheels are retained and batched into instanced meshes. No per-car downloads or textures are introduced. Two length fits (4.4 and 4.6 m) follow existing passenger-car collision hulls; they are adaptations of the same sedan, not two newly sourced models. Paint varies per instance.

Detailed ordinary cars are no longer completely disabled on Low: limits are 4 on constrained devices, otherwise 6 Low / 10 Medium / 16 High within 110 m. Cars render as soon as the vehicle asset is ready, without waiting for citizen/animation assets. Distant/over-budget cars and van/bus/service bodies still retain their existing representations; no full-fleet photorealism claim is made. Full-city mobile GPU/FPS profiling is still required.

## Transfer and building entry
A vehicle transfer prechecks the exit, loads the character immediately, keeps the parked car grounded and at zero propulsion, visibly interpolates the hero from seat to outside with seated/standing limb posing, and closes doors before restoring control. Entering reverses the transition. Interface overlays no longer stop the active timer. The exit is checked again before commit; an entirely blocked exit never opens doors. This is procedural animation over existing locomotion, not an authored cinematic EnterCar clip or full door-sweep collision solver.

Building entrance discovery radius grows to 22 m, with a distance hint within 14 m; E/click interaction still requires 2.3 m. Both the approach and actual return point must pass collision checks. Building interactions and weapon use cannot interrupt an active car transfer. Existing apartments remain a portal scene (three selectable template floors), not cut-through facade interiors or photorealistic scans.

## Validation
- Build and 127 Node tests, including preserved detailed traffic triangles/bounds/capacity.
- Full browser regression: sky shader, detailed traffic on High/Medium/Low, visible hero before exit commit, enter/exit completion, overlay-safe closing, blocked-exit handling, and existing apartment round trips.
- Visual inspection: `.cache/visual/{clean-sky,p2-actors,vehicle-transfer}.png`. Synthetic fixtures only, not a full generated Sochi deployment.
- No background music changes.
