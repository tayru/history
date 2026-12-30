"""Read the first IFD of large USGS scans without decoding pixels or extracting archives."""
import argparse
import json
import tarfile
import zipfile
from pathlib import Path
from PIL.TiffImagePlugin import ImageFileDirectory_v2

SCENE = 'DZB00401100058H018001'


def inspect(stream, name, size):
    header = stream.read(8)
    if len(header) != 8 or header[:2] not in (b'II', b'MM'):
        raise ValueError(f'Bad TIFF header: {name}')
    if int.from_bytes(header[2:4], 'little' if header[:2] == b'II' else 'big') == 43:
        header += stream.read(8)
    directory = ImageFileDirectory_v2(header)
    stream.seek(directory.next)
    directory.load(stream)
    width, height = directory[256], directory[257]
    if width <= 0 or height <= 0:
        raise ValueError(f'Invalid raster size: {name}')
    offsets, counts = (directory.get(k) for k in ((324, 325) if 324 in directory else (273, 279)))
    if not offsets or not counts or len(offsets) != len(counts):
        raise ValueError(f'Invalid raster block table: {name}')
    if any(o < 0 or n <= 0 or o + n > size for o, n in zip(offsets, counts)):
        raise ValueError(f'Truncated raster: {name}')
    return dict(name=name, bytes=size, width=width, height=height,
                bits=directory.get(258), orientation=directory.get(274, 1),
                geo_tags=sorted(set(directory) & {33550, 33922, 34264, 34735}),
                scene_in_filename=SCENE in name.upper())


def is_scan(name):
    return name.lower().endswith(('.tif', '.tiff'))


def inventory(path):
    if is_scan(path.name):
        with path.open('rb') as stream:
            yield inspect(stream, path.name, path.stat().st_size)
    elif zipfile.is_zipfile(path):
        with zipfile.ZipFile(path) as archive:
            for info in archive.infolist():
                if is_scan(info.filename):
                    with archive.open(info) as stream:
                        yield inspect(stream, info.filename, info.file_size)
    else:
        with tarfile.open(path, 'r:*') as archive:
            for info in archive:
                if info.isfile() and is_scan(info.name):
                    with archive.extractfile(info) as stream:
                        yield inspect(stream, info.name, info.size)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('paths', nargs='+', type=Path)
    files = [item for path in parser.parse_args().paths for item in inventory(path)]
    if not files:
        parser.error('No TIFF scans found')
    print(json.dumps(files, ensure_ascii=False, indent=2))
