"""Export the regional masks and cartographic boundaries from Natural Earth 5.1.1."""

import argparse
import base64
from collections import Counter
import hashlib
import json
import math
from pathlib import Path
import zlib
import shapefile
import shapely
from shapely.geometry import shape

ROOT = Path(__file__).resolve().parent
SHA256 = 'efc59726337323058f9446210adc96673179cd344e053666ee3d28cb58ba2b05'
MINOR_SHA256 = '47c0b3ce26df7b4dbabdbb251023918cb2f5c83462a426288f1f253da7284db2'

# The suffixes are dataset keys, not independent ISO claims. This release has
# RU-MOW and RU-MOS reversed, and uses UA-09 for Luhansk. Verify by geometry.
CODES = dict(zip(
    [f'{i:02}' for i in range(1, 80)],
    ('AD BA BU AL DA IN KB KL KC KR KO ME MO SA SE TA TY UD KK CE CU '
     'ALT KDA KYA PRI STA KHA AMU ARK AST BEL BRY VLA VGG VLG VOR IVA IRK KGD '
     'KLU KAM KEM KIR KOS KGN KRS LEN LIP MAG MOW MUR NIZ NGR NVS OMS ORE ORL '
     'PNZ PER PSK ROS RYA SAM SAR SAK SVE SMO TAM TVE TOM TUL TYU ULY CHE ZAB '
     'YAR MOS SPE YEV').split(), strict=True))
CODES.update({'83': 'NEN', '86': 'KHM', '87': 'CHU', '89': 'YAN',
              '90': '23', '91': '43', '92': '40', '93': '14', '94': '09', '95': '65'})
KEYS = {('UA-' if suffix.isdigit() else 'RU-') + suffix: code
        for code, suffix in CODES.items()}

def load(archive):
    if hashlib.sha256(archive.read_bytes()).hexdigest() != SHA256:
        raise ValueError('Expected the Natural Earth v5.1.1 archive. See docs/BOUNDARIES.md.')
    regions = {}
    with shapefile.Reader(str(archive)) as reader:
        for record in reader.iterShapeRecords():
            key = record.record['iso_3166_2']
            if key not in KEYS:
                continue
            code = KEYS[key]
            if code in regions:
                raise ValueError(f'Duplicate geographic key {key}')
            geometry = shape(record.shape.__geo_interface__)
            regions[code] = shapely.set_precision(geometry, 1e-6)
    solovetsky(regions, archive.with_name('ne_10m_minor_islands.zip'))
    return dict(sorted(regions.items()))

def solovetsky(regions, minor):
    # Natural Earth assigns the three large polygons to Karelia. Select whole
    # islands by containment, retaining their original coastlines.
    markers = [shapely.Point(*p) for p in [(35.665, 65.066), (35.959, 65.039), (36.004, 65.158)]]
    moved = []
    kept = []
    for polygon in shapely.get_parts(regions['10']):
        (moved if any(polygon.contains(p) for p in markers) else kept).append(polygon)
    assert len(moved) == 3
    if hashlib.sha256(minor.read_bytes()).hexdigest() != MINOR_SHA256:
        raise ValueError('Expected Natural Earth Minor Islands v4.1.0.')
    with shapefile.Reader(str(minor)) as reader:
        for index, point in [(2488, (35.647, 64.962)), (2489, (35.676, 64.970))]:
            polygon = shapely.set_precision(shape(reader.shape(index).__geo_interface__), 1e-6)
            assert polygon.contains(shapely.Point(*point))
            moved.append(polygon)
    regions['10'] = shapely.MultiPolygon(kept)
    regions['29'] = shapely.MultiPolygon([*shapely.get_parts(regions['29']), *moved])

def validate(regions):
    catalog = json.loads((ROOT / 'data/empire/index.json').read_text(encoding='utf8'))
    assert set(regions) == {row[0] for row in catalog}
    assert all(g.is_valid and g.area > 0 for g in regions.values())
    assert shapely.coverage_is_valid(list(regions.values()))
    for code, point in [
        ('29', (35.665, 65.066)), ('29', (35.676, 64.970)),
        ('77', (37.617, 55.752)), ('77', (37.30, 55.48)), ('77', (37.15, 55.35)),
        ('50', (38.78, 55.09)), ('78', (30.313, 59.938)), ('78', (29.77, 59.99)),
        ('87', (177.00, 65.00)), ('87', (-171.00, 66.00)),
        ('90', (35.14, 47.84)), ('91', (34.10, 44.95)), ('92', (33.52, 44.61)),
        ('93', (37.80, 48.00)), ('94', (39.30, 48.57)), ('95', (32.62, 46.66))
    ]:
        assert regions[code].covers(shapely.Point(*point)), (code, point)

def export_masks(regions, target):
    out = {}
    for code, geometry in regions.items():
        polygons = []
        for poly in shapely.get_parts(geometry):
            rings = []
            for ring in [poly.exterior, *poly.interiors]:
                points = [[round(x, 6), round(y, 6)] for x, y in ring.coords]
                assert points[0] == points[-1] and len(points) >= 4
                assert all(abs(a[0] - b[0]) < 180 for a, b in zip(points, points[1:]))
                rings.append(points)
            polygons.append(rings)
        out[code] = polygons
    target.write_text(json.dumps(out, separators=(',', ':')), encoding='utf8')

def edges(points):
    # Keep one orientation for shared edges, independent of the order of the rings.
    points = [(round(x, 6), round(y, 6)) for x, y in points]
    for a, b in zip(points, points[1:]):
        if a != b:
            yield (a, b) if a < b else (b, a)

def build_lines(regions, archive):
    owners = {}
    for code, geometry in regions.items():
        for polygon in shapely.get_parts(geometry):
            for ring in [polygon.exterior, *polygon.interiors]:
                for edge in edges(ring.coords):
                    owners.setdefault(edge, []).append(code)
    assert max(map(len, owners.values())) == 2
    # All other internal boundaries stay in the original 1:50m overview layer.
    additions = {'90', '91', '92', '93', '94', '95'}
    inside = {edge for edge, codes in owners.items()
              if len(codes) == 2 and additions.intersection(codes)}
    outside = set()
    countries = Counter()
    with shapefile.Reader(str(archive)) as reader:
        for record in reader.iterShapeRecords():
            if record.record['iso_3166_2'] in KEYS or record.shape.bbox[3] < 40:
                continue
            parts = list(record.shape.parts) + [len(record.shape.points)]
            for start, end in zip(parts, parts[1:]):
                for edge in edges(record.shape.points[start:end]):
                    if edge in owners:
                        assert len(owners[edge]) == 1
                        outside.add(edge)
                        countries[record.record['adm0_a3']] += 1
    assert inside.isdisjoint(outside)
    connections = {tuple(codes) for edge, codes in owners.items() if edge in inside}
    assert {('91', '92'), ('91', '95'), ('90', '95'), ('90', '93'), ('93', '94'),
            ('61', '93'), ('61', '94'), ('36', '94'), ('31', '94')} <= connections
    assert {'90', '93', '94', '95'} <= {owners[e][0] for e in outside}
    assert not {'91', '92'}.intersection(owners[e][0] for e in outside)
    print('Shared edges:', len(inside), 'internal,', len(outside), 'external', dict(countries))
    return {'internal': path_for(inside), 'external': path_for(outside)}

def mercator(point):
    lon, lat = point
    return (round((lon + 180) * 1048576 / 360),
            round((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) * 524288))

def path_for(segments):
    paths = []
    merged = shapely.line_merge(shapely.MultiLineString(sorted(segments)))
    for line in shapely.get_parts(merged):
        x, y = mercator(line.coords[0])
        prefix = f'M{x} {y}l'
        deltas = []
        for point in list(line.coords)[1:]:
            xx, yy = mercator(point)
            if (xx, yy) != (x, y):
                deltas.append(f'{xx-x} {yy-y}')
            x, y = xx, yy
        if deltas:
            paths.append(prefix + ' '.join(deltas))
    return ''.join(sorted(paths))

def export_overview(boundaries):
    target = ROOT / 'src/natural-earth.json'
    compressed = base64.b64decode(json.loads(target.read_bytes()))
    paths, towns, *_ = json.loads(zlib.decompress(compressed, -15))
    # Remove the old 8-point Sevastopol division by exact path match. It is
    # replaced by the shared 10m polygon edges, never by a hand-drawn segment.
    legacy = 'M622534 379666l355 -137 -135 -391 -270 -222 -11 -347 -285 -222 184 -291 -303 -250'
    paths[3] = paths[3].replace(legacy, '')
    raw = json.dumps([paths, towns, boundaries], ensure_ascii=False, separators=(',', ':')).encode()
    target.write_text(json.dumps(base64.b64encode(zlib.compress(raw, 9, wbits=-15)).decode()) + '\n',
                      encoding='utf8')

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    parser.add_argument('--regions', type=Path, required=True)
    parser.add_argument('--overview', action='store_true', help='Update src/natural-earth.json too')
    args = parser.parse_args()
    regions = load(args.archive)
    validate(regions)
    export_masks(regions, args.regions)
    print(f'{len(regions)} regions in {args.regions}')
    if args.overview:
        export_overview(build_lines(regions, args.archive))
