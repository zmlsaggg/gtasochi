#!/usr/bin/env python3
"""Small, offline regression fixture for the Osmium GeoJSON-to-OSM adapter."""

import json
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CONVERTER = ROOT / "tools" / "geojson-to-osm.py"

fixture = {
    "type": "FeatureCollection",
    "features": [
        {
            "type": "Feature",
            "properties": {"@type": "n", "@id": 101, "highway": "traffic_signals"},
            "geometry": {"type": "Point", "coordinates": [39.73, 43.5815]},
        },
        {
            "type": "Feature",
            "properties": {
                "@type": "w", "@id": 202, "@way_nodes": [101, 102],
                "highway": "residential", "name": "Fixture Street", "oneway": "yes"
            },
            "geometry": {
                "type": "LineString",
                "coordinates": [[39.73, 43.5815], [39.731, 43.5815]]
            },
        },
        {
            "type": "Feature",
            "properties": {"@type": "w", "@id": 303, "building": "apartments", "building:levels": "5"},
            "geometry": {
                "type": "Polygon",
                "coordinates": [[
                    [39.73, 43.5815], [39.7302, 43.5815], [39.7302, 43.5817],
                    [39.73, 43.5817], [39.73, 43.5815]
                ]]
            },
        },
    ],
}

with tempfile.TemporaryDirectory() as directory:
    directory = Path(directory)
    source = directory / "fixture.geojson"
    output = directory / "osm.json"
    source.write_text(json.dumps(fixture), encoding="utf-8")
    subprocess.run([sys.executable, str(CONVERTER), str(source), str(output)], check=True)
    data = json.loads(output.read_text(encoding="utf-8"))

nodes = {element["id"]: element for element in data["elements"] if element["type"] == "node"}
ways = {element["id"]: element for element in data["elements"] if element["type"] == "way"}
assert 101 in nodes and nodes[101]["tags"]["highway"] == "traffic_signals"
assert 202 in ways and ways[202]["tags"]["highway"] == "residential"
assert ways[202]["nodes"][0] == 101
assert 303 in ways and ways[303]["tags"]["building"] == "apartments"
assert len(ways[303]["nodes"]) == 5
print("OSM conversion fixture PASS")
