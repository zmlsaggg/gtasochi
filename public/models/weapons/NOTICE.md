# AK-47 model attribution

**Ak47**, by **kursat_sokmen**, licensed **Creative Commons Attribution 4.0 International**.
- Original model: https://skfb.ly/6UEL9
- Author: https://sketchfab.com/kursat_sokmen
- License: https://creativecommons.org/licenses/by/4.0/
- Download mirror: https://github.com/mohsenheydari/three-fps/blob/625a18c2240687796a0440190cfe3dd7f3ce45a2/src/assets/guns/ak47/ak47.glb
- Attribution/license declaration: https://github.com/mohsenheydari/three-fps/blob/625a18c2240687796a0440190cfe3dd7f3ce45a2/README.md#about-the-models

Changes for Grand Theft Sochi: mesh simplification (ratio .35, error .001), textures resized to at most 512px, donor first-person arms and animations removed; unused resources pruned. Runtime normalization/hand mounting added. No endorsement by the author is implied. The art remains CC BY 4.0, not the game's code license.

Original GLB SHA256: `8919cbdfe80557d8a77623039afff14d20a016a3f289dfd4e9d542aa515abe2e`
Adapted GLB SHA256: `e345288b340a6147f3a1f996b2ac103a927161e7444e146f87bb11ffd323a90d`

The other immediate weapon meshes in `src/render/WeaponModels.ts` are original runtime-built fallback art, not downloaded AAA models. No donor shooter code, music or sound recordings were copied. Weapon SFX use the existing local Web Audio synthesis path.

## Additional local firearm meshes

`pistol.glb`, `smg.glb`, `shotgun.glb`: Quaternius **50 Lowpoly Guns**, CC0 1.0. `machinegun.glb`: Kenney **Weapon Pack**, CC0 1.0. Authors: https://quaternius.com and https://kenney.nl . These are authored low-poly meshes, not photorealistic scans.

Mirror pinned to https://github.com/Touhid-HZ/shooter-asset-library/tree/1009454e3be1490de7e25a14191a3f3248b06a6d ; licensing declaration in its LICENSE/ATTRIBUTION.md (local copy: LIBRARY-LICENSE.txt). Exact per-file source, size and SHA256: sources.json. GLBs are unmodified; runtime scale/grip fit and material adjustments are applied. Only model files were imported, not library code.
