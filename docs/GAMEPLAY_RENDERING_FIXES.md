# Shooting, road infrastructure and grounding fixes

## Changes
- Weapon input uses `pointerdown/up/cancel`, matching the camera. Cancelling pointerdown no longer suppresses the compatibility mouse event the gun previously depended on. Touch remains routed through its existing controls; UI buttons do not shoot. Slots 4–8 select firearms; slot 1 remains fists. HUD explains these controls.
- Facades without a window emission mask remain non-emissive at night. Previously night intensity lit the whole white wall when a PBR normal map was supplied.
- Steering is independent of camera sensitivity. Wheel response rises from 5 to 9/s, speed attenuation is reduced slightly, yaw response is faster. Tyre grip still bounds cornering.
- Suspension bump stops include centre support, not only wheels; allowed numerical penetration is reduced from 12 to 2.5 cm. This prevents a chassis sinking through a crest between axles. It is not an exhaustive repair of every possible map/bridge seam.
- Terrain and city archive downloads overlap **after Start**. The six architecture models load concurrently. HTTP caching is allowed for the city archive and primary chunk path; the index continues revalidation. No city initialization was moved before Start. No measured cold-start improvement is claimed.
- Road chunk geometry now uses the same canonical polyline as physics, with 20 cm rather than 1 m simplification tolerance. Requires rebuilding generated city/chunk data. The distant road corridor exposes its first batches immediately and writes depth with a near-transparent-fragment discard.
- RoadFurniture draws bounded nearby zebra stripes and signal posts/heads from the canonical road graph and existing traffic signal phases. Mapped mid-block crossings are snapped to nearby streets. Markings are clipped to terrain triangles; bridges/tunnels are excluded. Signal posts register/unregister physical colliders.
- Player clothing uses a distinct brown top and blue-grey trousers. Hero and nearby NPC materials no longer use the superhero normal map that exaggerated muscles. Existing deterministic NPC clothing/accessory/body variation remains; these are adapted existing models, not newly sourced human meshes or physically simulated clothes.

## Validation and limits
- `npm test`: 124 tests, including centre-crest support regression.
- `npm run build`.
- `GRAPHICS_TEST_URL=http://127.0.0.1:5174 node scripts/check-graphics.mjs`: synthetic browser fixtures, including pointer cancellation + firing, UI not firing, unmasked night walls, terrain-draped crossings, and signal colour agreement with traffic phases.
- Full production-city generated data is not present in this checkout. No full-city rebake, real-mobile performance measurement or live-site deployment is claimed by these tests. Browser fixtures are deliberately small and are not proof that every reported map location is repaired.
- Background music was not changed.
