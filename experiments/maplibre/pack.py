import sys,json,base64
sys.path.insert(0,'node_modules/.python')
from pmtiles.writer import Writer
from pmtiles.tile import zxy_to_tileid, TileType, Compression
world=len(sys.argv)>1
with open('dist/earth.pmtiles' if world else 'dist/city.pmtiles','wb') as f:
    w=Writer(f)
    for i,b in sorted((zxy_to_tileid(x,y,z),b) for x,y,z,b in json.load(sys.stdin)):
        w.write_tile(i,base64.b64decode(b))
    w.finalize(dict(tile_type=TileType.MVT,tile_compression=Compression.GZIP,**({} if world else dict(min_lon_e7=391500000,max_lon_e7=392600000,min_lat_e7=516300000,max_lat_e7=517100000))),dict(vector_layers=[dict(id='earth' if world else 'city',fields=dict(k='Number',name='String'))]))
