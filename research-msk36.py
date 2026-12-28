import csv,json,sys,re
from pathlib import Path
from pyproj import Transformer
features=[]
for f in sys.argv[1:]:
 for row in csv.DictReader(Path(f).open(encoding='utf-8-sig'),delimiter=';'):
    note=row['Обоснование']
    if 'X,Y: ' not in note:continue
    pts=[tuple(map(float,v.split(','))) for v in note.split('X,Y: ')[1].split()]
    zone=int(pts[0][1]//1000000)
    assert zone in (1,2) and len(pts)>=3
    area=abs(sum(x*v-y*u for (x,y),(u,v) in zip(pts,pts[1:]+pts[:1])))/2
    expected=re.search(r'(\d+) кв',note)
    assert expected and abs(area-int(expected[1]))<1
    # https://terraingis.ru/msk-36.html  Output is for review only.
    tr=Transformer.from_crs(f'+proj=tmerc +lat_0=0 +lon_0={35.48333333333+3*zone} +k=1 +x_0={zone*1000000+250000} +y_0=-5212900.566 +ellps=krass +towgs84=23.57,-140.95,-79.8,0,0.35,0.79,-0.22 +units=m +no_defs','EPSG:4326',always_xy=True)
    poly=[tr.transform(y,x) for x,y in pts]
    assert all(37<x<44 and 48<y<53 for x,y in poly)
    features.append(dict(type='Feature',geometry=dict(type='Polygon',coordinates=[poly+[poly[0]]]),properties=dict(id=row['ID'],source=row['Источник'],zone=zone,area=round(area,2),note=note)))
assert features
print(json.dumps(dict(type='FeatureCollection',features=features),ensure_ascii=False))
