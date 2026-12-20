"""Review building matches. Run from repository root with Python, osmium, shapely.
python audit-building-matches.py 36 input.osm.pbf candidates.json
© OpenStreetMap contributors, ODbL 1.0. No automatic publication.
"""
import gzip
import json
import math
import re
import sys
import hashlib
from pathlib import Path
from collections import defaultdict, Counter

import osmium
from shapely.geometry import Polygon, Point

code, source, target = sys.argv[1:]
root = Path("data/empire")


def read(path):
    raw = path.read_bytes()
    return json.loads(gzip.decompress(raw) if path.suffix == ".gz" else raw)


def norm(s):
    return " ".join(s.lower().replace("ё", "е").split())


def key(s):
    s = re.sub(r"\b(?:им\.|имени)\s*", "", norm(s))
    match = re.fullmatch(r"(улица|ул\.|пер\.|переулок|проспект|пр-т)\s*(.+)", s)
    if not match:
        match = re.fullmatch(r"(.+?) (улица|переулок|проспект|ул\.|пер\.)", s)
        if not match:
            return None
        name, kind = match.groups()
    else:
        kind, name = match.groups()
    return kind[:2], re.sub(r"\s+", " ", name).strip()


facts = read(root / "details.json.gz")
blocked = {p["reg"] for p in read(Path("data/coordinate-review.json"))}
blocked.update(read(root / "point-expansion.json"))
pattern = re.compile(
    r"(?:^|,\s*)(?:(?:г\.|город |с\.|село |деревня |поселок |п\.|станица |ст-ца |р\.п\.|пгт\.?)\s*)?([^,]+),\s*"
    r"([^,;/]+?)(?:,\s*|\s+)(?:дом |д\.\s*|здание |№\s*)?(\d+\s*[а-я]?)$"
)
rows = defaultdict(list)
addresses = Counter()
for reg, title, year, raw, point, *_ in read(root / (code + ".gz")):
    f = facts[reg]
    address = raw or f.get("address") or ""
    normalized = norm(address).replace(" (улица)", " улица")
    # Keep the town when the registry inserts a municipal district before the street.
    normalized = re.sub(r"(\bг\.\s*[^,]+),\s*[^,]+ район,\s*", r"\1, ", normalized)
    m = pattern.search(normalized)
    if not m or not key(m[2]):
        continue
    city, street, num = m.groups()
    k = (key(street), num.replace(" ", ""))
    addresses[city, k] += 1
    if reg in blocked or point or f.get("pt") or f.get("lostYear") or f.get("approx"):
        continue
    if re.search(r"археолог|могил|захорон|кладбищ|раскоп|стоянка|курган|парк |ограда|ворота|памятник |ансамбль|комплекс|флигель|амбар|служб|усадьба|воинск|утрачен|постамент|бюст|доска", title, re.I):
        continue
    rows[k].append((city, reg, title, address))
places = []
for n in osmium.FileProcessor(source, osmium.osm.NODE).with_filter(osmium.filter.KeyFilter("place")):
    if n.tags.get("place") in ("city","town","village","hamlet") and n.tags.get("name"):
        places.append((norm(n.tags["name"]), n.location.lon, n.location.lat))
matches = defaultdict(list)
ways = (osmium.FileProcessor(source).with_locations()
        .with_filter(osmium.filter.EntityFilter(osmium.osm.WAY))
        .with_filter(osmium.filter.KeyFilter("addr:housenumber")))
numbers = {n for _, n in rows}
for w in ways:
    if not w.is_closed() or len(w.nodes) < 4:
        continue
    num = w.tags.get("addr:housenumber").lower().replace(" ","")
    if num not in numbers:
        continue
    st = w.tags.get("addr:street")
    if not st or not w.tags.get("building"):
        continue
    k = (key(st), num)
    if k not in rows or not all(n.location.valid() for n in w.nodes):
        continue
    poly = Polygon([(n.lon,n.lat) for n in w.nodes])
    if not poly.is_valid or poly.is_empty:
        continue
    pt = poly.representative_point()
    xy = [round(pt.x,6), round(pt.y,6)]
    if not poly.contains(Point(xy)):
        continue
    scale = math.cos(math.radians(pt.y))
    def distance(loc):
        return math.hypot((loc[1]-xy[0])*scale, loc[2]-xy[1])*111
    near = min(places,key=distance)
    city = norm(w.tags.get("addr:city",""))
    for place, reg, title, address in rows[k]:
        if addresses[place,k] != 1:
            continue
        if city and city != place:
            continue
        if not city and (near[0]!=place or distance(near)>3):
            continue
        if city and not any(p[0]==place and distance(p)<17 for p in places):
            continue
        matches[reg].append(dict(ref=facts[reg]["ref"],region=code,pt=xy,source="osm",
            revision=f"https://www.openstreetmap.org/way/{w.id}/history/{w.version}",
            approx=True,match="building-address",attribution="© OpenStreetMap contributors",
            licence="https://www.openstreetmap.org/copyright",
            review=[title,address,city,st,num,w.tags["building"],w.tags.get("name",""),near[0],round(distance(near),2),w.tags.get("start_date",""),w.tags.get("building:levels","")]))
out = {r:a[0] for r,a in matches.items() if len(a)==1}
Path(target).write_text(json.dumps(out,ensure_ascii=False,indent=2),encoding="utf-8")
print(code,len(out),hashlib.sha256(Path(source).read_bytes()).hexdigest(),flush=True)

