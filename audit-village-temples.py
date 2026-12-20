"""Generate review candidates only. Run with region, regional PBF and output JSON.
© OpenStreetMap contributors, ODbL 1.0. Requires osmium and shapely.
"""
import gzip
import json
import math
import re
import sys
from pathlib import Path
from collections import defaultdict

import osmium
from shapely.geometry import Polygon, Point


def read(name):
    path = Path("data/empire") / name
    raw = path.read_bytes()
    return json.loads(gzip.decompress(raw) if name.endswith(".gz") else raw)


def norm(text):
    return text.lower().replace("ё", "е").replace("–", "-").strip()


code, source, target = sys.argv[1:]
details = read("details.json.gz")
used = set(read("point-expansion.json")) | set(read("osm-points.json")["records"])
used.update(x["reg"] for x in json.loads(Path("data/coordinate-review.json").read_bytes()))
candidates = defaultdict(list)
for reg, title, year, raw, pt, *_ in read(code + ".gz"):
    d = details[reg]
    if pt or reg in used or d.get("pt") or d.get("lostYear") or d.get("approx"):
        continue
    if not re.search("церков|храм|собор|мечет|часовн|кирх", title, re.I):
        continue
    address = raw or d.get("address", "")
    match = re.search(r"(?:^|,\s*)(?:с\.|село |д\.|деревня |поселок |п\.|станица |ст-ца |р\.п\.|пгт\.?|хут\.|хутор )\s*([^,]+)", norm(address))
    if match:
        candidates[norm(match[1])].append([reg, title, address, year])

places = []
if candidates:
    for n in osmium.FileProcessor(source, osmium.osm.NODE).with_filter(osmium.filter.KeyFilter("place")):
        if n.tags.get("place") in ("city", "town", "village", "hamlet") and n.tags.get("name"):
            places.append((norm(n.tags["name"]), n.location.lon, n.location.lat))
out = defaultdict(list)
if places:
    ways = (osmium.FileProcessor(source).with_locations()
            .with_filter(osmium.filter.EntityFilter(osmium.osm.WAY))
            .with_filter(osmium.filter.KeyFilter("amenity", "name")))
    for w in ways:
        if not w.tags.get("building") or not w.tags.get("name"):
            continue
        if w.tags.get("amenity") != "place_of_worship" and w.tags.get("building") not in ("church", "chapel", "mosque", "cathedral"):
            continue
        if not w.is_closed() or len(w.nodes) < 4 or not all(n.location.valid() for n in w.nodes):
            continue
        poly = Polygon([(n.lon, n.lat) for n in w.nodes])
        if not poly.is_valid or poly.is_empty:
            continue
        x, y = [round(a, 6) for a in poly.representative_point().coords[0]]
        if not poly.contains(Point(x, y)):
            continue
        scale = math.cos(math.radians(y))
        dist, name = min((math.hypot((lon-x)*scale, lat-y)*111, name) for name, lon, lat in places)
        if dist > 1.5 or name not in candidates:
            continue
        for reg, title, address, year in candidates[name]:
            out[reg].append(dict(ref=details[reg]["ref"], region=code, pt=[x,y], address=address,
                                 revision=f"https://www.openstreetmap.org/way/{w.id}/history/{w.version}",
                                 title=title, year=year, distanceKm=round(dist,3), tags=dict(w.tags)))
Path(target).write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
