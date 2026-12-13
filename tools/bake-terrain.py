#!/usr/bin/env python3
"""Bake one deterministic Sochi heightfield from public AWS Mapzen Terrarium tiles."""

import io
import json
import math
import time
import urllib.error
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

SOUTH, NORTH = 43.35, 44.08
WEST, EAST = 39.10, 40.05
ORIGIN_LAT, ORIGIN_LON = 43.5815, 39.73
STEP_METRES = 80.0
ZOOM = 12
TILE_SIZE = 256
OUTPUT = Path("public/data")
TILE_URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"


def tile_x(lon):
    return (lon + 180.0) / 360.0 * (2 ** ZOOM)


def tile_y(lat):
    # Accept both scalar coordinates and NumPy arrays used by the heightfield baker.
    lat = np.clip(np.asarray(lat, dtype=np.float64), -85.05112878, 85.05112878)
    rad = np.radians(lat)
    return (1.0 - np.arcsinh(np.tan(rad)) / math.pi) * 0.5 * (2 ** ZOOM)


def fetch_tile(x, y):
    url = TILE_URL.format(z=ZOOM, x=x, y=y)
    request = urllib.request.Request(
        url,
        headers={"User-Agent": "GrandTheftSochi/0.1 (https://github.com/zmlsaggg/gtasochi; terrain baker)"}
    )
    last_error = None
    for attempt in range(4):
        try:
            with urllib.request.urlopen(request, timeout=40) as response:
                image = Image.open(io.BytesIO(response.read())).convert("RGBA")
                # Mapzen/Tilezen may disclose the exact contributing raster files for this tile.
                # Preserve the header for audit and source-specific attribution.
                sources = response.headers.get("X-Imagery-Sources", "")
                return image, sources
        except Exception as error:
            last_error = error
            print(f"[terrain] {url} attempt {attempt + 1}: {error}", flush=True)
            time.sleep(2 * (attempt + 1))
    raise RuntimeError(f"Could not fetch terrain tile {x}/{y}: {last_error}")


def main():
    n = 2 ** ZOOM
    tx0 = math.floor(tile_x(WEST))
    tx1 = math.floor(tile_x(EAST))
    ty0 = math.floor(tile_y(NORTH))
    ty1 = math.floor(tile_y(SOUTH))

    mosaic_width = (tx1 - tx0 + 1) * TILE_SIZE
    mosaic_height = (ty1 - ty0 + 1) * TILE_SIZE
    mosaic = Image.new("RGBA", (mosaic_width, mosaic_height), (0, 0, 0, 0))

    total_tiles = (tx1 - tx0 + 1) * (ty1 - ty0 + 1)
    fetched = 0
    tile_sources = {}
    for y in range(ty0, ty1 + 1):
        for x in range(tx0, tx1 + 1):
            tile, sources = fetch_tile(x, y)
            mosaic.paste(tile, ((x - tx0) * TILE_SIZE, (y - ty0) * TILE_SIZE))
            tile_sources[f"{ZOOM}/{x}/{y}"] = [s.strip() for s in sources.split(",") if s.strip()]
            fetched += 1
            if fetched % 10 == 0 or fetched == total_tiles:
                print(f"[terrain] fetched {fetched}/{total_tiles} tiles", flush=True)

    rgba = np.asarray(mosaic, dtype=np.uint8)
    red = rgba[:, :, 0].astype(np.float32)
    green = rgba[:, :, 1].astype(np.float32)
    blue = rgba[:, :, 2].astype(np.float32)
    alpha = rgba[:, :, 3]

    # The Terrarium RGB encoding stores metre elevation as (R*256 + G + B/256) - 32768.
    terrain = (red * 256.0 + green + blue / 256.0) - 32768.0
    valid = alpha > 0
    if not np.any(valid):
        raise RuntimeError("Downloaded Terrarium tiles contain no valid elevation pixels.")

    # Use the surrounding valid land/sea values for transparent no-data pixels at tile edges.
    terrain[~valid] = 0.0

    metres_per_degree_lon = 111320.0 * math.cos(math.radians(ORIGIN_LAT))
    min_x = (WEST - ORIGIN_LON) * metres_per_degree_lon
    max_x = (EAST - ORIGIN_LON) * metres_per_degree_lon
    min_y = (SOUTH - ORIGIN_LAT) * 111320.0
    max_y = (NORTH - ORIGIN_LAT) * 111320.0
    nx = int(math.ceil((max_x - min_x) / STEP_METRES)) + 1
    ny = int(math.ceil((max_y - min_y) / STEP_METRES)) + 1

    # Heightfield rows are stored south-to-north because the simulation's map Y axis points north.
    local_x = min_x + np.arange(nx, dtype=np.float64) * STEP_METRES
    local_y = min_y + np.arange(ny, dtype=np.float64) * STEP_METRES
    longitude = ORIGIN_LON + local_x / metres_per_degree_lon
    latitude = ORIGIN_LAT + local_y / 111320.0

    px = (tile_x(longitude)[None, :] - tx0) * TILE_SIZE
    py = (tile_y(latitude)[:, None] - ty0) * TILE_SIZE
    # Pixel centres are half a pixel inside the tile. The -0.5 aligns the bilinear sample to them.
    px = np.broadcast_to(px - 0.5, (ny, nx))
    py = np.broadcast_to(py - 0.5, (ny, nx))

    x0 = np.floor(px).astype(np.int32)
    y0 = np.floor(py).astype(np.int32)
    fx = (px - x0).astype(np.float32)
    fy = (py - y0).astype(np.float32)
    x0 = np.clip(x0, 0, mosaic_width - 2)
    y0 = np.clip(y0, 0, mosaic_height - 2)
    x1, y1 = x0 + 1, y0 + 1

    h00 = terrain[y0, x0]
    h10 = terrain[y0, x1]
    h01 = terrain[y1, x0]
    h11 = terrain[y1, x1]
    north_south_0 = h00 + (h10 - h00) * fx
    north_south_1 = h01 + (h11 - h01) * fx
    sampled = north_south_0 + (north_south_1 - north_south_0) * fy

    if not np.isfinite(sampled).all():
        raise RuntimeError("Non-finite elevation samples found; refusing to publish terrain.")

    # Signed decimetres keep the downloaded world grid small (roughly 2–3 MB for this region).
    encoded = np.clip(np.rint(sampled * 10.0), -32768, 32767).astype("<i2")
    OUTPUT.mkdir(parents=True, exist_ok=True)
    (OUTPUT / "heightfield.bin").write_bytes(encoded.tobytes(order="C"))
    source_manifest = {
        "service": "AWS Terrain Tiles / Mapzen Terrarium",
        "urlTemplate": TILE_URL,
        "zoom": ZOOM,
        "tiles": tile_sources,
        "uniqueSources": sorted({source for values in tile_sources.values() for source in values}),
        "sourceHeader": "X-Imagery-Sources",
        "attributionGuide": "https://github.com/tilezen/joerd/blob/master/docs/attribution.md"
    }
    (OUTPUT / "terrain-sources.json").write_text(json.dumps(source_manifest, separators=(",", ":")), encoding="utf-8")
    metadata = {
        "nx": nx,
        "ny": ny,
        "minX": min_x,
        "maxX": min_x + (nx - 1) * STEP_METRES,
        "minY": min_y,
        "maxY": min_y + (ny - 1) * STEP_METRES,
        "step": STEP_METRES,
        "encoding": "int16-decimeters",
        "file": "heightfield.bin",
        "source": "AWS Terrain Tiles / Mapzen Terrarium, zoom 12",
        "sourceManifest": "terrain-sources.json",
        "bounds": {"south": SOUTH, "north": NORTH, "west": WEST, "east": EAST}
    }
    (OUTPUT / "heightfield.json").write_text(json.dumps(metadata, separators=(",", ":")), encoding="utf-8")
    print(
        f"[terrain] baked {nx}×{ny} ({nx * ny:,}) height samples at {STEP_METRES:g}m; "
        f"elevation range {sampled.min():.1f}..{sampled.max():.1f}m; "
        f"binary {(OUTPUT / 'heightfield.bin').stat().st_size / 1024 / 1024:.2f} MiB; "
        f"{len(source_manifest['uniqueSources'])} unique upstream source files recorded",
        flush=True
    )


if __name__ == "__main__":
    main()
