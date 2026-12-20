"""Build the independent regional vector maps. See docs/BOUNDARIES.md for inputs."""
from pathlib import Path
import argparse
import gzip
import hashlib
import json
import math
import shapefile
from shapely import STRtree, make_valid, box, union_all
from shapely.geometry import shape
from shapely import transform

SHA256 = {
    'lakes': '0803a06f9c3cb4671d89b68c48b142aad9366ba40f665245e12a913fbc61722a',
    'rivers_lake_centerlines': 'ded71b01870855ccfe19b51f2ec14c9bb48fae23c0e9f3c11974d426433b5c38',
    'roads': '880b235383a1e1ccf33f4ea6f82b6755a2ffbce07e3974e412b43e88fe954ae9',
    'populated_places': 'cd149186f03d2603e0410da399b980a4357d0ac32d3a2305a49ed3dffcc41d7b'
}

def features(folder, layer):
    path = folder / (layer + '.zip')
    if hashlib.sha256(path.read_bytes()).hexdigest() != SHA256[layer]:
        raise ValueError(f'Unexpected revision of {layer}')
    geoms, names = [], []
    with shapefile.Reader(str(path)) as reader:
        for record in reader.iterShapeRecords():
            item = record.shape
            if layer == 'populated_places':
                if item.points[0][1] < 40 or not record.record.NAME_RU:
                    continue
                names.append((record.record.NAME_RU, record.record.POP_MAX or 0))
            else:
                x, y, xx, yy = item.bbox
                if yy < 40 or y > 83 or (xx < 18 and x > -165):
                    continue
                if layer == 'roads' and record.record.featurecla != 'Road':
                    continue
            geom = shape(item.__geo_interface__)
            geoms.append(geom if geom.is_valid else make_valid(geom))
    return STRtree(geoms), names

def project(lon, lat):
    return (round(((lon % 360 + 180) / 360 * 256 - 155) * 4096, 1),
            round(((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) * 128 - 83) * 4096, 1))

def rings(geom):
    if geom.is_empty:
        return
    if geom.geom_type == 'Polygon':
        yield geom.exterior
        yield from geom.interiors
    elif geom.geom_type == 'LineString':
        yield geom
    elif hasattr(geom, 'geoms'):
        for part in geom.geoms:
            yield from rings(part)

def encode(geom, bounds=None):
    parts = []
    for line in rings(geom):
        coords = [project(x, y) for x, y in line.coords]
        if bounds is not None:
            bounds.extend(coords)
        if line.is_closed:
            coords.pop()
        parts.append('M' + ' '.join(f'{x} {y}' for x, y in coords) + ('Z' if line.is_closed else ''))
    return ''.join(parts)

def generate(code, coords, layers):
    polygon = shape({'type':'MultiPolygon','coordinates':coords})
    bounds = []
    # Dissolve Natural Earth's artificial cuts at the antimeridian.
    outline = polygon
    if code == '87':
        outline = union_all([transform(part, lambda x, y: (x % 360, y), interleaved=False)
                             for part in polygon.geoms])
    mask = encode(outline, bounds)
    x, y = zip(*bounds)
    extent = [min(x), min(y), max(x), max(y)]
    tol = min(.012, max(.0004, max(max(x)-min(x), max(y)-min(y))/4000000))
    layers_out = [extent, mask]
    for tree, names in layers:
        indexes = sorted(tree.query(polygon, predicate='intersects'))
        if names:
            cities = [[*project(*tree.geometries[i].coords[0]), *names[i]] for i in indexes]
            layers_out.append(sorted(cities, key=lambda city:-city[3]))
        else:
            layers_out.append(''.join(encode(tree.geometries[i].intersection(polygon).simplify(tol))
                                      for i in indexes))
    return gzip.compress(json.dumps(layers_out, ensure_ascii=False, separators=(',', ':')).encode(),
                         compresslevel=9, mtime=0)

def national_mask(maps):
    # Centre the first view on the entire country, even on a tall viewport.
    # Retain island groups and join parts split by the antimeridian.
    polygons = []
    for code, coords in maps.items():
        feature = shape({'type':'MultiPolygon','coordinates':coords})
        if code == '87':
            feature = transform(feature, lambda x, y: (x % 360, y), interleaved=False)
        polygons.append(feature)
    outline = union_all(polygons).simplify(.026, preserve_topology=True)
    parts, points = [], []
    for ring in rings(outline):
        coords = [tuple(round(c) for c in project(x,y)) for x,y in ring.coords[:-1]]
        if len(set(coords)) < 3:
            continue
        points.extend(coords)
        x, y = coords[0]
        commands = [f'M{x} {y}l']
        for a,b in coords[1:]:
            commands.append(f'{a-x} {b-y} ')
            x,y = a,b
        parts.append(''.join(commands)+'Z')
    xs, ys = zip(*points)
    return [[min(xs), min(ys), max(xs), max(ys)], ''.join(parts)]


def local_boundary_zones(maps):
    # Raster providers draw their own international boundaries. Keep the local
    # vector layer wherever disputed lines could appear, even at street zoom.
    border = union_all([shape({'type': 'MultiPolygon', 'coordinates': maps[str(i)]}).boundary
                        for i in range(90, 96)]).buffer(.12)
    west, south, east, north = border.bounds
    zones = []
    for row in range(math.floor(south*5), math.ceil(north*5)):
        start = None
        for col in range(math.floor(west*5), math.ceil(east*5)+1):
            hit = border.intersects(box(col/5, row/5, (col+1)/5, (row+1)/5))
            if hit and start is None:
                start = col
            if not hit and start is not None:
                zones.append([*project(start/5,(row+1)/5),*project(col/5,row/5)])
                start = None
    return zones

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('regions', type=Path)
    parser.add_argument('layers', type=Path)
    opts = parser.parse_args()
    maps = json.loads(opts.regions.read_text(encoding='utf-8'))
    assert len(maps) == 89
    layers = [features(opts.layers, name) for name in SHA256]
    out = Path(__file__).resolve().parent / 'data/region-maps'
    out.mkdir(exist_ok=True)
    (out.parent / 'boundary-zones.json').write_text(
        json.dumps(local_boundary_zones(maps), separators=(',', ':'))+'\n', encoding='utf8')
    (out.parent / 'country.json').write_text(
        json.dumps(national_mask(maps), separators=(',', ':'))+'\n', encoding='utf8')
    for code, coords in maps.items():
        data = generate(code, coords, layers)
        (out / (code+'.gz')).write_bytes(data)
        print(code, len(data))

