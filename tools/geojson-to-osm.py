#!/usr/bin/env python3
"""Convert an Osmium GeoJSON export into the compact OSM node/way JSON used by the Sochi baker."""

import json
import sys
from pathlib import Path


def main():
    if len(sys.argv) != 3:
        raise SystemExit("usage: geojson-to-osm.py INPUT.geojson OUTPUT.json")

    source = Path(sys.argv[1])
    target = Path(sys.argv[2])
    with source.open("r", encoding="utf-8") as handle:
        document = json.load(handle)

    nodes = {}
    ways = []
    coordinate_nodes = {}
    next_synthetic_node = -1
    next_synthetic_way = -1

    def node_for_coordinate(coordinate, preferred_id=None):
        nonlocal next_synthetic_node
        lon, lat = float(coordinate[0]), float(coordinate[1])
        if preferred_id is not None:
            node_id = int(preferred_id)
        else:
            key = (round(lon, 7), round(lat, 7))
            node_id = coordinate_nodes.get(key)
            if node_id is None:
                node_id = next_synthetic_node
                next_synthetic_node -= 1
                coordinate_nodes[key] = node_id
        existing = nodes.get(node_id)
        tags = existing.get("tags", {}) if existing else {}
        nodes[node_id] = {"type": "node", "id": node_id, "lat": lat, "lon": lon, "tags": tags}
        return node_id

    def properties_without_attributes(properties):
        return {
            key: value for key, value in properties.items()
            if not key.startswith("@") and key not in {"way_nodes"}
        }

    def add_way(geometry, tags, properties, part_index=0):
        nonlocal next_synthetic_way
        coordinates = geometry
        if not isinstance(coordinates, list) or len(coordinates) < 2:
            return

        raw_type = properties.get("@type", "way")
        raw_id = properties.get("@id", properties.get("@fid"))
        try:
            raw_id = int(raw_id)
        except (TypeError, ValueError):
            raw_id = None

        if raw_type in {"way", "w"} and raw_id is not None and part_index == 0:
            way_id = raw_id
        else:
            way_id = next_synthetic_way
            next_synthetic_way -= 1

        referenced = properties.get("@way_nodes")
        if isinstance(referenced, str):
            try:
                referenced = json.loads(referenced)
            except json.JSONDecodeError:
                referenced = None
        if not isinstance(referenced, list) or len(referenced) != len(coordinates):
            referenced = [None] * len(coordinates)

        node_ids = [
            node_for_coordinate(coordinate, referenced[i])
            for i, coordinate in enumerate(coordinates)
        ]
        if len(node_ids) < 2:
            return
        ways.append({
            "type": "way",
            "id": way_id,
            "nodes": node_ids,
            "tags": tags
        })

    features = document.get("features", [])
    for feature in features:
        properties = feature.get("properties") or {}
        tags = properties_without_attributes(properties)
        if not tags:
            continue
        geometry = feature.get("geometry") or {}
        kind = geometry.get("type")
        coordinates = geometry.get("coordinates")

        if kind == "Point":
            raw_id = properties.get("@id", properties.get("@fid"))
            try:
                node_id = int(raw_id)
            except (TypeError, ValueError):
                node_id = node_for_coordinate(coordinates)
            node_for_coordinate(coordinates, node_id)
            nodes[node_id]["tags"] = tags
        elif kind == "LineString":
            add_way(coordinates, tags, properties)
        elif kind == "MultiLineString":
            for index, line in enumerate(coordinates or []):
                add_way(line, tags, properties, index)
        elif kind == "Polygon":
            # The first ring is the outer shell. Interior rings are deliberately not used by
            # this game's current building collision representation.
            if coordinates:
                add_way(coordinates[0], tags, properties)
        elif kind == "MultiPolygon":
            for index, polygon in enumerate(coordinates or []):
                if polygon:
                    add_way(polygon[0], tags, properties, index)

    elements = list(nodes.values()) + ways
    target.parent.mkdir(parents=True, exist_ok=True)
    with target.open("w", encoding="utf-8") as handle:
        json.dump({
            "generatedFrom": str(source.name),
            "coverage": {"source": "Geofabrik South Federal District PBF", "elements": len(elements)},
            "elements": elements
        }, handle, separators=(",", ":"), ensure_ascii=False)

    print(
        f"Converted {len(features):,} GeoJSON features into "
        f"{len(nodes):,} nodes and {len(ways):,} ways ({len(elements):,} elements)."
    )


if __name__ == "__main__":
    main()
