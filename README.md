# Grand Theft Sochi

**Grand Theft Sochi** is a browser-based 3D open-world prototype set in the real Central Sochi, Russia. It uses Vite, TypeScript and Three.js with a deliberately lightweight, engine-like architecture rather than a heavyweight UI framework.

## Run locally

```bash
npm install
npm run dev
```

Build for production with `npm run build`.

## Real-world data pipeline

The initial target area is Riviera Park → Seaport → Winter Theatre → Svetlana district (43.568–43.595 N, 39.712–39.748 E).

```bash
npm run world:osm       # Overpass API → public/data/osm-sochi.json
npm run world:elevation # Open-Elevation → public/data/elevation-grid.json
npm run world:chunks    # OSM → public/data/chunks/*.json
npm run world:build     # run all three in order
```

The data-generation scripts are intentionally separate from the frontend build: public Overpass/elevation endpoints can rate-limit large extracts, and the generated data should be cached as build artifacts or committed deliberately rather than fetched on every deployment. OSM data is © OpenStreetMap contributors and is available under the ODbL; retain attribution when distributing derived map data.

## Architecture

- `src/core`: renderer lifecycle, chunk streaming and procedural assets.
- `src/world`: terrain, road network, building batches, foliage and street props.
- `src/entities`: player controller and vehicle/traffic primitives.
- `src/api`: Open-Meteo weather and OpenSky aircraft adapters.
- `src/ui`: HTML HUD.
- `scripts`: reproducible OSM, elevation and chunk generation.

## Current prototype scope

The initial commit establishes the playable third-person camera/controller, renderer, procedural placeholder city, world-data pipeline and GitHub Pages build workflow. It is an architectural foundation, not yet a faithful GTA-scale simulation: generated OSM geometry, terrain-conforming roads/buildings, traffic AI, flight visualization, full minimap and production-grade LOD/collision are follow-up milestones. The browser build remains usable before data generation via a small fallback landscape.
