# Architecture

```text
scripts/                         public/data/
  fetch-osm-data.ts  ──────────▶   osm-sochi.json
  fetch-elevation.ts ──────────▶   elevation-grid.json
  build-city-chunks.ts ────────▶   chunks/*.json + world-index.json
                                      │
                                      ▼
src/main.ts ──▶ core/Engine.ts ──▶ core/ChunkManager.ts
                    │                    │
                    ├── world/TerrainBuilder.ts
                    ├── world/RoadNetwork.ts
                    ├── world/BuildingBuilder.ts
                    ├── world/FoliageSystem.ts
                    ├── world/StreetProps.ts
                    ├── entities/Player.ts
                    └── ui/GtaHud.ts

src/api/WeatherService.ts  ──▶ Open-Meteo
src/api/AviationService.ts ──▶ OpenSky Network
```

The browser runtime owns rendering and interaction. Data collection and spatial preprocessing run separately in Node, so the static site does not depend on Overpass or elevation APIs at startup. The chunk manager loads nearby 250 m JSON files and unloads distant chunks. The first implementation uses placeholder geometry where the generated datasets are absent; detailed OSM geometry integration is the next world-rendering milestone.
