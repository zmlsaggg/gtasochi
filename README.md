# Grand Theft Sochi

**Grand Theft Sochi** is a browser-based 3D open-world driving prototype set in real Central Sochi, Russia. It uses Vite, TypeScript and Three.js. Streets, building footprints, parks, mapped trees, lamps and traffic signals are baked from OpenStreetMap into local 250 m chunks; elevation is sampled into a local height grid.

## Run locally

```bash
npm install
npm run world:build
npm run dev
```

Build with `npm run build`. The app can still start without generated map data, using the small procedural fallback scene.

## Real-world data pipeline

The initial play area covers Riviera Park → Seaport → Winter Theatre → Svetlana district (43.568–43.595 N, 39.712–39.748 E).

```bash
npm run world:osm       # Overpass → public/data/osm-sochi.json
npm run world:elevation # Open-Elevation → public/data/elevation-grid.json
npm run world:chunks    # OSM geometry → public/data/chunks/*.json
npm run world:build     # run all three in order
```

Generated files are local build inputs and are not required in Git. GitHub Pages builds bake fresh data before deployment; pull-request checks skip remote data downloads and verify the TypeScript/Vite build against the fallback scene.

## Current implementation

- Third-person arcade driving with a visible car, acceleration, reverse, steering and handbrake.
- Streaming 3×3 grid of 250 m world chunks around the player.
- OSM road segments, extruded building footprints, park/water polygons, mapped trees, lamps, traffic-signal posts and amenity markers.
- Terrain mesh and height sampling from the elevation grid, with road surfaces sampled against the same heightfield.
- Procedural fallback world when generated OSM data is unavailable.

## Data attribution

© OpenStreetMap contributors. OpenStreetMap data is available under the Open Database License (ODbL): https://www.openstreetmap.org/copyright. Derived database extracts and generated map data must retain the applicable attribution and ODbL notices. Elevation data is provided by Open-Elevation; see its service and underlying dataset terms.

This is an independent parody project and is not affiliated with or endorsed by Rockstar Games or Take-Two Interactive.
