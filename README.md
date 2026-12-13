# Grand Theft Sochi

**Grand Theft Sochi** is a browser-based open-world driving game built around a real OpenStreetMap snapshot of Greater Sochi. The playable coastal corridor is baked from Magri and Lazarevskoye through Loo, Dagomys and Central Sochi to Khosta, Kudepsta, Adler and Imeretinka.

The client uses TypeScript and Three.js. The city is not rendered as one giant scene: roads, building footprints, parks, water and street objects are split into 500 m world chunks. Nearby chunks are visible, the next two rings are prefetched, transitions keep the previous view until the new ring is ready, and distant geometry is released as the player travels.

## Run locally

```bash
npm install
npm run world:build
npm run dev
```

Build with `npm run build`. The app can still start without generated map data, using the small procedural fallback scene.

## World data pipeline

```bash
npm run world:osm       # tiled Overpass snapshot of the Greater Sochi coast
npm run world:elevation # regional terrain + detailed Central Sochi height grid
npm run world:chunks    # OSM geometry → 500 m chunk files and world index
npm run world:build     # run the complete pipeline
```

The map snapshot is assembled from overlapping coastal tiles, deduplicated by OSM element ID, and projected into local metres around Central Sochi. Terrain uses a regional elevation grid for the full corridor and a 25 m detail patch around the starting district. Generated map files are build inputs and are not required in Git; GitHub Actions fetches and bakes them before a production deployment.

## Current gameplay and rendering

- A detailed procedural sedan with separate body panels, glass, lights, mirrors, alloy wheels and animated steering.
- Four-point terrain sampling for wheel contact, chassis pitch/roll and stable road-height alignment.
- Road spawn selection: the player starts on a real mapped drivable street rather than at an arbitrary coordinate.
- Streaming 500 m chunks: a 5×5 visible area with a 7×7 prefetched outer ring, so the city continues as the player moves.
- OSM roads, wider road classes, lane markings, curbs, building footprints and heights, parks, water, mapped trees, lamps, signals and POIs.
- Procedural facade textures and varied roof/wall materials, instead of identical untextured blocks.
- OSM coastline converted into sea geometry, with regional terrain fading into the fog.

This is an evolving browser game, not a finished AAA-scale simulation. Traffic, pedestrians, missions, enter/exit vehicle and full rigid-body collision are still future gameplay systems.

## Data attribution

© OpenStreetMap contributors. OpenStreetMap data is available under the Open Database License (ODbL): https://www.openstreetmap.org/copyright. Derived database extracts and generated map data must retain the applicable attribution and ODbL notices. Elevation data is provided by Open-Elevation; see its service and underlying dataset terms.

This is an independent parody project and is not affiliated with or endorsed by Rockstar Games or Take-Two Interactive.
