# Third-party notices

## Adapted driving and simulation code — GTA Luxembourg

Adapted source files under `src/lux/` originate from:

- Project: GTA Luxembourg
- Repository: https://github.com/donmutti/city
- Upstream package metadata: `package.json` declares `"license": "ISC"`.
- The upstream repository had no separate root `LICENSE` file or copyright-holder field in its package metadata when this port was prepared. This notice preserves the upstream source link and the ISC permission/warranty text; it does not claim that the GTS authors created the original modules.

The ISC permission and warranty notice, as declared by the upstream package metadata:

Copyright (c) contributors to donmutti/city

Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

## OpenStreetMap data

© OpenStreetMap contributors. Data is available under the Open Database License (ODbL) 1.0:
https://www.openstreetmap.org/copyright

The Geofabrik South Federal District PBF is a regional extract of OpenStreetMap data. The generated `city.json`, road graph, derived map data and streamed chunks retain OpenStreetMap attribution and the applicable ODbL obligations. Geofabrik's current regional download page identifies the PBF as an OSM extract and suitable for Osmium:
https://download.geofabrik.de/russia/south-fed-district/

## Elevation data — AWS Terrain Tiles / Mapzen Terrarium

The regional heightfield is sampled from Mapzen/Tilezen Terrain Tiles, distributed as 256×256 RGB PNG files from the AWS Open Data bucket:

`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png`

Terrarium decodes each RGB pixel to metres using:

`elevation_metres = (R × 256 + G + B / 256) − 32768`

Terrain Tiles are a composite of multiple upstream elevation sources. Tilezen's source documentation identifies SRTM as the global land source outside high latitudes, with GMTED at coarser zoom levels and ETOPO1 for ocean bathymetry; the service's attribution guide lists additional regional datasets/providers. The source composition may differ by tile and zoom, so GTS records the service's `X-Imagery-Sources` response header for every downloaded tile in the generated `public/data/terrain-sources.json` manifest whenever the source serves that header.

**Source lineage and attribution references**

- Tilezen source list and source-header documentation: https://github.com/tilezen/joerd/blob/master/docs/data-sources.md
- Required attribution examples and provider notices: https://github.com/tilezen/joerd/blob/master/docs/attribution.md
- AWS Open Data registry entry and the linked source-specific license/attribution guide: https://registry.opendata.aws/terrain-tiles/
- Terrarium tile source: https://s3.amazonaws.com/elevation-tiles-prod/terrarium/

The Tilezen attribution guide requests the following source credits when the corresponding underlying data are used in a tile:

- SRTM, GMTED2010 and US 3DEP: courtesy of the U.S. Geological Survey.
- ETOPO1: U.S. National Oceanic and Atmospheric Administration.
- ArcticDEM: imagery by DigitalGlobe, Inc., funded under National Science Foundation awards 1043681, 1559691 and 1542736.
- Australia: © Commonwealth of Australia (Geoscience Australia) 2017.
- Austria: © offene Daten Österreichs – Digitales Geländemodell (DGM) Österreich.
- Canada: contains information licensed under the Open Government Licence – Canada.
- Europe EU-DEM: produced using Copernicus data and information funded by the European Union.
- Mexico: INEGI, Continental relief, 2016.
- New Zealand: Copyright 2011 Crown copyright, Land Information New Zealand and the New Zealand Government. All rights reserved.
- Norway: © Kartverket.
- United Kingdom: © Environment Agency copyright and/or database right 2015. All rights reserved.

The list above documents Tilezen's attribution guidance; it is not a claim that every listed regional dataset contributes to the Sochi tiles. The generated `terrain-sources.json` manifest should be checked when updating or redistributing the baked heightfield. Attribution should be presented in a place reasonable for the medium, such as the game's credits/about screen and repository documentation.


## Surface texture assets — CC0 1.0

All bundled surface maps are redistributed under CC0 1.0; they are stored locally under `public/textures/` and are not fetched from a third-party host while the game runs.

### Building facades and asphalt — Poly Haven

- [brick_wall_001](https://polyhaven.com/a/brick_wall_001) — `public/textures/buildings/brick-*.jpg`.
- [white_stucco](https://polyhaven.com/a/white_stucco) — `public/textures/buildings/stucco-*.jpg`.
- [concrete_wall_008](https://polyhaven.com/a/concrete_wall_008) — `public/textures/buildings/concrete-*.jpg`.
- [weathered_plank_siding](https://polyhaven.com/a/weathered_plank_siding) — `public/textures/buildings/siding-*.jpg`.
- [asphalt_02](https://polyhaven.com/a/asphalt_02) — `public/textures/road/asphalt-*.jpg`.

The local copies originated from the CC0 texture inventory in [California Drive](https://github.com/roszhan2684/california-drive/blob/main/ASSET_LICENSES.md); the original assets are from Poly Haven.

### Terrain — ambientCG

Terrain PBR maps (albedo, OpenGL normal and packed AO/roughness/height material maps) are CC0 1.0 ambientCG assets:

- [Grass001](https://ambientcg.com/view?id=Grass001) — grass.
- [Rock035](https://ambientcg.com/view?id=Rock035) — exposed rock on steep slopes.
- [Ground068](https://ambientcg.com/view?id=Ground068) — dirt and unpaved roads.
- [Ground037](https://ambientcg.com/view?id=Ground037) — beach sand.

The local copies originated from the documented terrain asset set in [Vestige](https://github.com/milnet01/Vestige/blob/main/ASSET_LICENSES.md). Packed material maps use R=AO, G=roughness, B=height; Three.js reads their green channel for roughness.

## Skinned player character — Quaternius (CC0)

Files under `public/models/player/` use the **Universal Base Characters** male model and **Universal Animation Library** idle/walk/sprint rotation tracks, by Quaternius, dedicated under CC0 1.0:

- https://quaternius.itch.io/universal-base-characters
- https://quaternius.itch.io/universal-animation-library
- Retrieved from https://github.com/TM-fez/postapoc3-play (`models/char`, `models/tex1k`, `models/anims.glb`). Only CC0 assets were reused; no game code was copied.

The mirror's `LICENSES.txt` and `QUATERNIUS_REPO_LICENSE.txt` are retained alongside a SHA-256/size manifest in `sources.json`. Changes: local texture links/MIME fixes; constant hair material instead of missing maps; unreferenced texture entries removed; three in-place rotation-only animation clips extracted and binary repacked. The project's original bind-space garment shading is added at runtime. This is a textured base character with original simple clothing treatment, not a scanned human or an imported high-detail outfit. Total player download is approximately 1.3 MB; no extracted GTA/Mixamo assets are used.

## Player vehicle — 2000 Skoda Octavia (CC BY 4.0)

`public/models/vehicles/skoda-octavia.glb`: **2000 Skoda Octavia**, uploaded by **tonielpro520**, model node credit **Mihai Candrea**.
Original: https://sketchfab.com/3d-models/2000-skoda-octavia-892e152237fa4e8bbeb6afb20169f0c2 .
License: **Creative Commons Attribution 4.0 International**, https://creativecommons.org/licenses/by/4.0/ (legal text: https://creativecommons.org/licenses/by/4.0/legalcode).
Mirror: https://github.com/gcojocaru/sedan-drive/blob/main/models/skoda-octavia.glb . File unchanged; runtime size/ground normalization, material tuning, material batching, and wheel pivot mapping were added here. No endorsement by the creator or vehicle manufacturer is implied; trademarks remain with their owners. No code from that mirror was copied. Exact file hash and source are in `public/models/vehicles/sources.json`.

## Foliage images (CC0)

`public/textures/vegetation/`: broadleaf/bark from Poly Haven **Tree Small 02** (https://polyhaven.com/a/tree_small_02), fir from **Fir Tree 01** (https://polyhaven.com/a/fir_tree_01), **CC0 1.0** (https://creativecommons.org/publicdomain/zero/1.0/).
Cropped/resized image mirror: https://github.com/gcojocaru/sedan-drive/tree/main/textures . No game code copied. Exact hashes and provenance accompany the images. Foliage-card rendering and chunk LOD integration are original implementation in this repository.

## Strada architectural kit and surface addressing (MIT)

**Copyright (c) 2026 Leonxlnx and Strada contributors.**
Source: https://github.com/Leonxlnx/Strada , pinned to commit `49c6e860c5370dbeac152e8b1a59f57cb88c219a`.

- `public/models/architecture/*.glb`: six authored architecture models and their separate far-distance meshes, converted from `public/models/villages.bin` (original editable generator: `art/villages.py`).
- `public/models/architecture/atlas.webp`: resized RGB derivative of `public/surface/villages.webp`.
- SER1 decoding in `scripts/convert-strada-architecture.py` and atlas addressing/texture-derived relief in `src/render/ArchitectureKit.ts` are adapted from `src/villages.js`.

The complete **MIT license** is retained at `public/models/architecture/STRADA-LICENSE.txt`. Input hashes, commit, output hashes and modifications are recorded in `public/models/architecture/sources.json`. Changes include GLB conversion, coordinate conversion, linear vertex colours, neutralising Italian sign tiles, shared atlas resizing, mapped-footprint placement and adaptation to the existing Three.js standard lighting pipeline. Below-grade foundations remain below ground, not exposed as an extra storey. No Strada music, route, brand identities or physics were imported. These are Mediterranean/Alpine architectural archetypes, not reconstructions of real Sochi landmarks.

## Near actor LOD library

`public/models/near-actors-sources.json` records exact output hashes and attribution for every new near-actor model.

- `vehicles/traffic-sedan.glb`: derivative of **2000 Skoda Octavia**, tonielpro520 (embedded model credit Mihai Candrea), **CC BY 4.0**. Original: https://sketchfab.com/3d-models/2000-skoda-octavia-892e152237fa4e8bbeb6afb20169f0c2 .
- `vehicles/traffic-estate.glb`: derivative of **Dacia Logan MCV**, **シRuletăシ**, **CC BY 4.0**. Original: https://sketchfab.com/3d-models/dacia-logan-mcv-d4362de23bde44acac1cc8fec52c1375 . Both vehicle files mirrored from https://github.com/gcojocaru/sedan-drive/tree/main/models ; no mirror game code copied.
- Vehicle license: https://creativecommons.org/licenses/by/4.0/ ; legal text: https://creativecommons.org/licenses/by/4.0/legalcode . Changes: weld/simplify/join/prune, embedded texture reduction to 512px WebP, authoring camera/light removal, runtime material batching/normalization. Original lightweight tyre silhouette support and police roof lamps were added in code. No endorsement by creators or manufacturers is implied; trademarks belong to their owners.
- `player/crowd-male.glb`, `player/crowd-female.glb`: **Quaternius Universal Base Characters**, **CC0 1.0**, https://quaternius.com/packs/universalbasecharacters.html . Mirrors: https://github.com/xDi8blox/bloodrite/tree/main/public/assets . License copy: `public/models/player/CROWD-LICENSE.txt`. Geometry/texture optimization, runtime skeleton cloning, existing shared CC0 Quaternius locomotion clips and original shader clothing variants are used. No code from that mirror was imported.

Offline conversion helper: `scripts/optimize-near-actors.mjs` (optional glTF Transform / meshoptimizer / sharp dependencies, not shipped runtime dependencies).

## Local weapon art

`public/models/weapons/ak47.glb`: **Ak47**, **kursat_sokmen**, **CC BY 4.0**. Original https://skfb.ly/6UEL9 ; author https://sketchfab.com/kursat_sokmen ; license https://creativecommons.org/licenses/by/4.0/ . Mirrored from `mohsenheydari/three-fps` commit `625a18c2240687796a0440190cfe3dd7f3ce45a2`. Adapted by simplifying geometry, resizing textures to 512px, removing donor first-person arms/animations, pruning resources and adding runtime fit/hand mounting. Full provenance and SHA256 hashes: `public/models/weapons/NOTICE.md`. No endorsement is implied. No shooter code or music was imported. Other immediate fallback weapon meshes are original runtime-built geometry.

Additional firearm meshes (pistol/SMG/shotgun) are Quaternius **50 Lowpoly Guns**, CC0 1.0; machine gun is Kenney **Weapon Pack**, CC0 1.0. Pinned mirror, license copy, hashes and runtime adjustments: `public/models/weapons/NOTICE.md`, `LIBRARY-LICENSE.txt` and `sources.json`. These are lightweight authored meshes, not photorealistic scans.

## Service vehicles and photographic sky

`public/models/services/`: **Kenney Car Kit**, **CC0 1.0**, https://kenney.nl/assets/car-kit . Taxi, ambulance and fire engine mirrored from Shooter Asset Library at `1009454e3be1490de7e25a14191a3f3248b06a6d`; missing `Textures/colormap.png` restored from the Kenney Car Kit mirror at `153591d606970058a4d0e44aeadf435c2d3f89ed` (Arslan12216775/kenney_car-kit). Donor notices are retained in that directory. Models are unchanged; scale/ground normalization and flashing lights are applied at runtime. These are lightweight stylized models, not photorealistic vehicles. Exact sources/hashes: `public/models/services/sources.json`.

`public/textures/sky/royal-esplanade.jpg`: **Royal Esplanade**, Poly Haven / HDRI Haven, **CC0 1.0**, https://polyhaven.com/a/royal_esplanade . JPEG mirror from three.js at `3927a1ffcee160651548290b611850d55962bc1b`; hash/source: `public/textures/sky/sources.json`. We use the ordinary JPEG base as a low-cost LDR sky reference, not HDR lighting; the ground portion is masked out. This is not a Sochi panorama. CC0: https://creativecommons.org/publicdomain/zero/1.0/ . Aircraft geometry is original code, not a downloaded aircraft model. No donor music was imported.

### Additional Strada atlas use in streamed surfaces

`src/render/StradaSurfaceTiles.ts` crops the **already shipped** MIT Strada atlas at runtime: two authored window tiles, stone paving and terracotta/slate roof tiles. These are reused on fallback OSM extrusions, their roofs and road-edge paving, not just the six imported houses. `AssetFactory` composes the authored window imagery over existing photo wall maps; it does not copy donor building footprints or place fictional businesses. Padding is cropped to avoid atlas-neighbour bleeding. Original source/pin/hashes and complete license remain `public/models/architecture/sources.json` and `STRADA-LICENSE.txt`; there are no new downloaded binary assets in this pass. Street macro-weathering and integration code are original here. No Strada music was used.
