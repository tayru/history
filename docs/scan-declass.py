"""python docs/scan-declass.py path/to/declassI-meta.7z [--ii] (requires bsdtar).
Use --ii with https://gis-lab.info/data/declass-meta/declassII-meta.7z instead.
Source https://gis-lab.info/data/declass-meta/declassI-meta.7z
USGS DECLASS I and II. Approximate footprints only. No imagery or rights inferred.
"""
import csv
import math
import re
import subprocess
import sys
from pathlib import Path

POINTS = {'Shilovo': (39.1542408, 51.5579947), 'Tavrovo': (39.1917273, 51.5546527),
          'Peschanka': (39.22791, 51.61152), 'Voronezh': (39.2, 51.665)}


def degrees(value):
    d, m, s = map(float, re.findall(r'[\d.]+', value))
    return (d + m/60 + s/3600) * (-1 if value.endswith(('W','S')) else 1)


def covers(point, polygon):
    x, y = point
    return sum((b > y) != (d > y) and x < a + (c-a)*(y-b)/(d-b)
               for (a,b), (c,d) in zip(polygon, polygon[1:] + polygon[:1])) % 2 == 1


def margin_km(poly):
    # Local tangent plane at each landmark. A screening estimate, not accuracy.
    def distance(point, a, b):
        lon, lat = point
        k = 111.32 * math.cos(math.radians(lat))
        x, y = (a[0]-lon)*k, (a[1]-lat)*111.32
        u, v = (b[0]-a[0])*k, (b[1]-a[1])*111.32
        t = min(1, max(0, -(x*u+y*v)/(u*u+v*v))) if u or v else 0
        return math.hypot(x+t*u, y+t*v)

    return min((distance(p, a, b), name) for name, p in POINTS.items()
               for a, b in zip(poly, poly[1:] + poly[:1]))


def scan(archive, second=False):
    matches = {}
    total = april = skipped = 0
    with subprocess.Popen(['tar','-xOf',archive], stdout=subprocess.PIPE,
                          encoding='latin1') as process:
        for line in process.stdout:
            f = line.rstrip().split(',')
            if not f[0].startswith(('DZB', 'DZC') if second else 'DS'):
                continue
            total += 1
            april += f[1] == '1964/04/27'
            if not ('1960/01/01' <= f[1] < '1972/01/01'):
                continue
            try:
                poly = []
                for i in ([4,5,7,6] if second else [5,6,8,7]):
                    lat, lon = f[i].split()
                    poly.append((degrees(lon), degrees(lat)))
            except (ValueError, IndexError):
                skipped += 1
                continue
            xs, ys = zip(*poly)
            if max(xs)-min(xs) > 180 or min(ys)>52 or max(ys)<51:
                continue
            hits = [name for name, point in POINTS.items() if covers(point, poly)]
            if hits:
                matches[f[0]] = [f[1], f[0], f[2], f[10+second], f[11+second], '|'.join(hits),
                                 *[round(v,6) for p in poly for v in p]]
    if process.returncode or not matches:
        raise RuntimeError('Invalid or incomplete archive')
    print(total, 'rows;', april, 'dated 1964/04/27;', skipped, 'invalid geometries')
    return sorted(matches.values())


if __name__ == '__main__':
    second = '--ii' in sys.argv[2:]
    rows = scan(sys.argv[1], second)
    with Path(__file__).with_name('voronezh-declass-ii.csv' if second else 'voronezh-declass.csv').open('w', encoding='utf8', newline='') as out:
        writer = csv.writer(out, lineterminator='\n')
        writer.writerow(['date','entity','mission','resolution','camera','approx_coverage',
                         'nw_lon','nw_lat','ne_lon','ne_lat','se_lon','se_lat','sw_lon','sw_lat'])
        if second:
            for row in rows:
                if row[5].split('|') == list(POINTS):
                    margin, name = margin_km(list(zip(row[6::2], row[7::2])))
                    print(row[1], name, round(margin, 2), 'km')
        writer.writerows(rows)
    print(len(rows), 'candidates;', sum(r[5].startswith('Shilovo|Tavrovo|Peschanka') for r in rows), 'south')
