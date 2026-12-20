"""Reproduce the reviewed Kizlyar subset. Run from the repository root.
Requires osmium and shapely. Input is the regional PBF documented in DAGESTAN-POINTS.md.
"""
import gzip
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

import osmium
from shapely.geometry import Polygon

review = {
    '051710958030005': 107574325,
    '051710958830005': 188706671,
    '051710956460005': 188772445,
    '051710958150005': 206005461,
    '051711212200005': 315745358,
    '051710958110005': 365067692,
    '051710958130005': 365067693,
    '051710956490005': 448943033,
    '051710956480005': 488936098,
}
folder = Path('data/empire')
facts = json.loads(gzip.decompress((folder / 'details.json.gz').read_bytes()))
rows = json.loads(gzip.decompress((folder / '05.gz').read_bytes()))
by_address = defaultdict(list)


def street_key(value):
    return re.sub(r'\bулица\b', '', value).strip().lower()


ways = (osmium.FileProcessor(sys.argv[1]).with_locations()
        .with_filter(osmium.filter.EntityFilter(osmium.osm.WAY))
        .with_filter(osmium.filter.TagFilter(('addr:city', 'Кизляр'))))
for way in ways:
    tags = way.tags
    if not way.is_closed() or len(way.nodes) < 4 or tags.get('building') in (None, 'no'):
        continue
    street, number = tags.get('addr:street'), tags.get('addr:housenumber')
    if not street or not number:
        continue
    shape = Polygon([(node.lon, node.lat) for node in way.nodes])
    by_address[street_key(street), number].append((way.id, way.version, shape, street))

result = {}
for reg, title, year, address, point, *_ in rows:
    if reg not in review:
        continue
    assert not point and not facts[reg].get('pt')
    city, number = address.rsplit(', ', 1)
    assert 'г. Кизляр, ул.' in city
    name = re.sub(r'К\.\s*Маркса', 'Карла Маркса', city.split('ул.')[-1])
    [(way_id, version, shape, street)] = by_address[street_key(name), number]
    assert way_id == review[reg] and shape.is_valid, reg
    inside = shape.representative_point()
    assert shape.contains(inside)
    result[reg] = dict(
        ref=facts[reg]['ref'], region='05', pt=[round(x, 7) for x in inside.coords[0]],
        checked='2026-12-19', source='osm',
        revision=f'https://www.openstreetmap.org/way/{way_id}/history/{version}',
        approx=True, match='building-address', attribution='© OpenStreetMap contributors',
        licence='https://www.openstreetmap.org/copyright', address=f'Кизляр, {street}, {number}',
    )
assert result.keys() == review.keys()
Path(sys.argv[2]).write_text(json.dumps(result, ensure_ascii=False, indent=2)+'\n', encoding='utf8')

