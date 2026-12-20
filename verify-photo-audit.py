"""Verify an exported photo audit against the registry and a local preview cache.

Works offline. Preview files are keyed by the 15-digit identifier, with a .jpg
suffix even for PNG conversions. Pillow detects the format from the contents.
"""
import argparse
import csv
import hashlib
import json
from pathlib import Path
import re
import subprocess
from PIL import Image

ROOT = Path(__file__).resolve().parent
DATA = ROOT / 'data'


def check(condition, message):
    if not condition:
        raise ValueError(message)


def verify(report, cache):
    commons = json.loads((DATA / 'empire/photo-expansion.json').read_text('utf-8'))
    local = json.loads((DATA / 'empire/municipal-photos.json').read_text('utf-8'))
    cards = []
    seen = set()
    originals = set()
    images = set()
    with report.open(encoding='utf-8-sig', newline='') as stream:
        for row in csv.DictReader(stream, delimiter=';'):
            ident = row['ЕГРОКН']
            check(re.fullmatch(r'[0-9]{15}', ident) and ident not in seen, 'Duplicate or invalid ID ' + ident)
            check((ident in commons) != (ident in local), 'Missing or conflicting record ' + ident)
            seen.add(ident)
            url = row['Карточка в локальной сборке']
            match = re.fullmatch(r'http://127[.]0[.]0[.]1:4173/#region=([0-9]{2})&object=' + ident, url)
            check(match, 'Invalid card URL ' + ident)
            cards.append((match[1], ident))
            if ident in commons:
                record = commons[ident]
                file = cache / (ident + '.jpg')
                preview = record['preview']
                original = record['originalSha1']
            else:
                record = local[ident]
                file = DATA / 'municipal' / (ident + '.jpg')
                preview = 'http://127.0.0.1:4173/municipal/' + ident + '.jpg'
                original = record['sha256']
            check(original not in originals, 'Repeated original ' + ident)
            originals.add(original)
            for column, value in {
                'Источник': record['source'],
                'Автор и указание источника': record['author'],
                'Лицензия': record['license'],
                'Условия': record.get('licenseUrl') or record['terms'],
                'Редакция или условия портала': record.get('revision') or record['terms'],
                'Хеш оригинала SHA-1 на Викискладе или SHA-256 у иных источников': original,
                'URL изображения в карточке': preview,
            }.items():
                expected = "'" + value if value.lstrip().startswith(('=', '+', '-', '@')) else value
                check(row[column] == expected, f'{ident} · {column}')
            digest = hashlib.sha256(file.read_bytes()).hexdigest()
            check(digest == row['SHA-256 изображения в карточке'], 'Preview changed ' + ident)
            check(digest not in images, 'Repeated preview ' + ident)
            images.add(digest)
            if ident in local:
                check(record['localSha256'] == digest, 'Local copy changed ' + ident)
            with Image.open(file) as im:
                check(im.size == (int(row['Ширина']), int(row['Высота'])), 'Invalid dimensions ' + ident)
                im.verify()
    check(seen, 'Empty report')
    return sorted(cards)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('report', type=Path)
    parser.add_argument('cache', type=Path)
    parser.add_argument('--browser', action='store_true', help='Check local atlas with Chrome on port 4173')
    args = parser.parse_args()
    cards = verify(args.report, args.cache)
    print('Проверено фотографий —', len(cards), flush=True)
    if args.browser:
        subprocess.run(['node', str(ROOT / 'audit-photo-cards.mjs'), str(args.cache.resolve())],
                       input=json.dumps(cards).encode(), check=True)

