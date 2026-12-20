"""python audit-building-identifiers.py pairs.json input.osm.pbf candidates.json

pairs.json maps a registration number to a Wikidata ID. Check both the
Wikidata revision and object identity before using any candidate.
© OpenStreetMap contributors, ODbL 1.0.
"""
import json
import sys
from collections import defaultdict
from pathlib import Path

import osmium
from shapely.geometry import Point, Polygon

pairs, source, target = sys.argv[1:]
ids = defaultdict(list)
for reg, qid in json.loads(Path(pairs).read_text(encoding="utf-8")).items():
    ids[qid].append(reg)

hits = defaultdict(list)
ways = (osmium.FileProcessor(source).with_locations()
        .with_filter(osmium.filter.EntityFilter(osmium.osm.WAY))
        .with_filter(osmium.filter.KeyFilter("wikidata")))
for way in ways:
    qid = way.tags["wikidata"]
    if qid not in ids or len(ids[qid]) != 1 or not way.tags.get("building"):
        continue
    hits[qid].append(None)
    if not way.is_closed() or len(way.nodes) < 4 or not all(n.location.valid() for n in way.nodes):
        continue
    poly = Polygon([(n.lon, n.lat) for n in way.nodes])
    if not poly.is_valid or poly.is_empty:
        continue
    pt = [round(x, 6) for x in poly.representative_point().coords[0]]
    if poly.contains(Point(pt)):
        hits[qid][-1] = dict(pt=pt, qid=qid, tags=dict(way.tags),
                             revision=f"https://www.openstreetmap.org/way/{way.id}/history/{way.version}")
out = {ids[q][0]: rows[0] for q, rows in hits.items() if len(rows) == 1 and rows[0]}
Path(target).write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
