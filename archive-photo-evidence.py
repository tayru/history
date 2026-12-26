"""Make a private, content-addressed evidence snapshot. Never changes publication policy."""
import argparse
import csv
import gzip
import hashlib
import json
import runpy
import re
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin

HERE = Path(__file__).resolve().parent
DATA = HERE / 'data'
DIST = HERE / 'dist'
DOMO = 'https://domophoto.ru/'
verify_domo = runpy.run_path(str(HERE / 'verify-domophoto.py'))['verify_domo']
HEX = re.compile('[0-9a-f]{64}')


def encode(value):
    return json.dumps(value, ensure_ascii=False, separators=(',', ':'), allow_nan=False).encode()


def read(path):
    raw = path.read_bytes()
    return json.loads(gzip.decompress(raw) if path.suffix == '.gz' else raw)


def sha(raw):
    return hashlib.sha256(raw).hexdigest()


def validate(raw, expected):
    if sha(raw) != expected:
        raise ValueError(f'Несовпадение SHA-256 {expected}')


class Vault:
    def __init__(self, base):
        self.base = base.resolve()
        if self.base.is_relative_to(HERE):
            raise ValueError('Архив должен находиться вне репозитория')
        self.objects = self.base / 'objects'
        self.index = {}

    def put(self, raw, expected=None):
        key = sha(raw)
        if expected is not None:
            validate(raw, expected)
        dest = self.objects / key[:2] / key
        dest.parent.mkdir(parents=True, exist_ok=True)
        if not dest.exists():
            with dest.open('xb') as f:
                f.write(raw)
        validate(dest.read_bytes(), key)
        self.index[key] = len(raw)
        return key

    def check(self, snapshot):
        index = (snapshot / 'manifest.json').read_bytes()
        validate(index, (snapshot / 'SHA256').read_text().strip())
        files = json.loads(index)
        for key in files['objects']:
            if not HEX.fullmatch(key):
                raise ValueError(key)
            validate((self.objects / key[:2] / key).read_bytes(), key)
        for name, key in files['tables'].items():
            if Path(name).name != name or name in ('.', '..'):
                raise ValueError(name)
            validate((snapshot / name).read_bytes(), key)
        print(json.dumps(files['stats'], ensure_ascii=False))


def save_domo(vault, folder, ident, p, evidence):
    from bs4 import BeautifulSoup
    pid = p['source'].split('/')[-2]
    if not pid.isdecimal():
        raise ValueError(ident)
    original = p['sha256']
    archive = evidence / 'review-3' / 'objects'
    options = [archive / (original + '.jpg'), DIST / f'domo-{pid}.jpg',
               DIST / 'boris' / f'domo-{pid}.jpg',
               evidence / 'review-4' / (original + '.jpg'),
               evidence / 'oblast-4' / (original + '.jpg'),
               evidence / 'district-6' / f'domo-{pid}.jpg',
               evidence / 'industrial-7' / f'domo-{pid}.jpg',
               evidence / 'barracks-8' / f'domo-{pid}.jpg',
               evidence / 'east-9' / f'domo-{pid}.jpg',
               evidence / 'east-10' / f'domo-{pid}.jpg']
    cached = vault.objects / original[:2] / original
    raw = next(f for f in [cached, *options] if f.exists()).read_bytes()
    vault.put(raw, original)
    archived = {p['url']: raw}
    for field in ('photoPageSha256', 'buildingPageSha256'):
        key = p[field]
        if not HEX.fullmatch(key):
            raise ValueError(key)
        paths = [vault.objects / key[:2] / key, archive / (key + '.html'),
                 evidence / 'domophoto-voronezh' / (key + '.html'),
                 evidence / 'review-4' / (key + '.html'),
                 evidence / 'oblast-4' / (key + '.html')]
        for batch in ('district-6', 'industrial-7', 'barracks-8', 'east-9', 'east-10'):
            building = p['building'].rstrip('/').split('/')[-1]
            source = f'domo-photo-{pid}.html' if field == 'photoPageSha256' else f'domo-building-{building}.html'
            paths.append(evidence / batch / source)
        raw = next(f for f in paths if f.exists()).read_bytes()
        vault.put(raw, key)
        archived[p['source' if field == 'photoPageSha256' else 'building']] = raw
        if field == 'photoPageSha256':
            page = BeautifulSoup(raw, 'html.parser')
    validate(verify_domo(p, fetch_bytes=archived.__getitem__), p['localSha256'])
    author = page.select_one('a[href^="/author/"]')
    text = page.get_text(' ', strip=True)
    date = re.search(r'Дата: (.+?\d{4}) г\.', text)
    if not date or 'Лицензия: ' + p['license'].replace('CC ', 'CC-') not in text:
        raise ValueError(p['source'])
    return dict(p, key=ident, group=folder, photoId=pid, dateLabel=date[1],
                authorProfile=urljoin(DOMO,author['href']) if author else None,
                buildings=sorted(set(urljoin(DOMO, a['href']) for a in
                    page.select('.pwrite a[href^="/building/"]'))))


def candidates(approved):
    from bs4 import BeautifulSoup
    results = {}
    for path in sorted([*DIST.glob('domo-building-*.html'), *DIST.glob('*/domo-building-*.html')]):
        vid = path.stem.split('-')[-1]
        if not vid.isdecimal():
            continue
        page = BeautifulSoup(path.read_bytes(), 'html.parser')
        for link in page.select('a.prw[href^="/photo/"]'):
            pid = link['href'].split('/')[2]
            if not pid.isdecimal():
                continue
            block = link.find_parent('tr').select_one('.pb_descr .sm')
            info = block.get_text(' ', strip=True) if block else ''
            license = re.search(r'CC-BY(?:-SA)? [\d.]+|Copyright ©', info)
            author = block.select_one('a[href^="/author/"]') if block else None
            source = f'{DOMO}photo/{pid}/'
            building = f'{DOMO}building/{vid}/'
            status = 'unpublished' if license and license[0].startswith('CC-') else 'no-open-license'
            if (source, building) in approved:
                status = 'registered'
            results[pid, vid] = dict(source=source, building=building, status=status,
                label=page.title.get_text(strip=True) if page.title else None, listing=info,
                author=author.get_text(strip=True) if author else None,
                profile=urljoin(DOMO, author['href']) if author else None,
                licenseLabel=license[0] if license else None, listingSha256=sha(path.read_bytes()))
    return list(results.values())


def page_key(page):
    rev = (page.get('revisions') or [{}])[0].get('revid')
    original = (page.get('imageinfo') or [{}])[0].get('sha1')
    return (rev, original) if rev and original else None


def wiki(vault, evidence):
    # A cached response with the right file and revision is not necessarily the
    # exact response used in an earlier audit. Preserve both facts independently.
    pages = {}
    for folder in (DIST / 'rights/sources', DIST / 'rights/commons', evidence / 'commons-verified',
                   evidence / 'vrn-6/commons', evidence / 'vrn-11/commons', evidence / 'vrn-12/commons',
                   evidence / 'vrn-13/commons'):
        for file in sorted(folder.glob('*.json*')):
            if not file.name.endswith(('.json', '.json.gz')):
                continue
            body = file.read_bytes()
            info = json.loads(gzip.decompress(body) if file.suffix == '.gz' else body)
            for page in info.get('query', {}).get('pages', []) or [info.get('page')]:
                if page and (key := page_key(page)):
                    pages.setdefault(key, []).append((file, sha(body), sha(encode(page))))
    stored = {}
    for name in ('source-audit', 'empire/commons-review', 'empire/rights-review',
                 'empire/exception-review', 'empire/photo-expansion'):
        file = DATA / (name + ('.json.gz' if name.endswith('commons-review') else '.json'))
        table = read(file)
        rows = ([(p['file'],p) for p in table['evidence']] if 'evidence' in table
                else table.get('records',table).items())
        for ident, entry in rows:
            rev = re.search(r'oldid=(\d+)', entry.get('revision') or '')
            key = (int(rev[1]), entry.get('originalSha1')) if rev else None
            choices = pages.get(key, [])
            match = next((t for t in choices if entry.get('responseSha256') in t[1:]), None)
            state = 'exact' if match else 'same-revision' if choices else 'metadata-only'
            row = dict(register=name, key=ident, evidence=entry, snapshot=state)
            if choices:
                path, hash_, _ = match or choices[0]
                if hash_ not in stored:
                    stored[hash_] = vault.put(path.read_bytes(), hash_)
                row.update(rawSha256=hash_, format=path.suffix)
            yield row

def source_dates(vault, entry, pages):
    """Keep publication time separate from dates attributed to the actual photo."""
    url = entry['source']
    key = pages.get(url) or pages.get(url.rstrip('/') + '/')
    if not key:
        return {}
    data = {'photoPageSha256': key}
    page = (vault.objects / key[:2] / key).read_text('utf8', errors='replace')
    if url.startswith('https://www.flickr.com/photos/'):
        taken = re.search(r'Taken on ([A-Za-z]+ [0-9]{1,2}, [0-9]{4})', page)
        if taken:
            data.update(dateLabel=taken[1], dateSource='Flickr • Taken on')
    elif url.startswith('https://pskov.ru/photo/') and entry['sha256'] in vault.index:
        from PIL import Image
        sha256 = entry['sha256']
        with Image.open(vault.objects / sha256[:2] / sha256) as image:
            taken = image.getexif().get_ifd(34665).get(36867)
            if taken:
                data.update(dateLabel=str(taken), dateSource='EXIF DateTimeOriginal')
    elif url.startswith('https://www.mos.ru/news/'):
        published = re.search(r'property="article:published_time" content="([^"]+)"', page)
        structured = re.search(r'"datePublished"\s*:\s*"([^"]+)"', page)
        if published:
            data['articlePublished'] = published[1]
        if structured:
            data['articlePublishedJsonLd'] = structured[1]
    return data


def export(evidence):
    import base64
    vault = Vault(evidence / 'vault')
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    run = vault.base / 'snapshots' / stamp
    run.mkdir(parents=True)
    metadata = {}
    stats = {}
    def table(name, items):
        (run / name).write_bytes(b''.join(encode(item) + b'\n' for item in items))

    attached = []
    other = evidence / 'review-3/other'
    if (other / 'cache-index.jsonl').is_file():
        for line in (other / 'cache-index.jsonl').read_text('utf8').splitlines():
            item = json.loads(line)
            path = (other / item['path']).resolve()
            if not path.is_relative_to(other.resolve()):
                raise ValueError(path)
            vault.put(path.read_bytes(), item['sha256'])
            attached.append(item)
    table('additional-sources.jsonl', attached)
    pages = {item['url']: item['sha256'] for item in attached}
    media = []
    for group, name in [('domophoto','pilot-domophoto'), ('municipal','empire/municipal-photos')]:
        for ident, entry in read(DATA / (name + '.json')).items():
            if not ident.isdecimal():
                raise ValueError(ident)
            vault.put((DATA / group / (ident+'.jpg')).read_bytes(), entry['localSha256'])
            if entry['source'].startswith(DOMO):
                row = save_domo(vault, group, ident, entry, evidence)
                if row.get('dateLabel'):
                    row['dateSource'] = 'ДомоФото'
            else:
                row = dict(entry, key=ident, group=group)
                row.update(source_dates(vault, entry, pages))
            row['hasOriginal'] = entry['sha256'] in vault.index
            media.append(row)
    stats['media'] = len(media)
    stats['originals'] = sum(p['hasOriginal'] for p in media)
    stats['domophoto'] = sum('photoId' in p for p in media)
    table('media.jsonl', media)
    listings = candidates({(p['source'], p.get('building')) for p in media})
    stats['listings'] = dict(Counter(x['status'] for x in listings))
    table('listings.jsonl', listings)
    # Copy only files named in the public credits. Do not copy closed archives.
    embedded = read(HERE / 'src/additions.json')
    with (DATA / 'CREDITS.csv').open(encoding='utf-8-sig', newline='') as f:
        rows = csv.reader(f)
        next(rows)
        local = {}
        for file, author, license, source, terms, expected in rows:
            if file.startswith('embedded/'):
                key, pos = file[9:].rsplit('-', 1)
                raw = base64.b64decode(embedded[key][int(pos)]['src'].split(',', 1)[1], validate=True)
            else:
                path = (DATA / file).resolve()
                if not path.is_relative_to(DATA):
                    raise ValueError(file)
                raw = path.read_bytes()
            local[file] = vault.put(raw, expected)
    stats['creditedLocal'] = len(local)
    references = list(wiki(vault, evidence))
    originals = {}
    for folder in ('city-4', 'east-4', 'oblast-4', 'review-4',
                   'city-5', 'archive-5', 'coords-5', 'vrn-5',
                   'center-6', 'district-6', 'check-6', 'vrn-6',
                   'lost-7', 'industrial-7', 'check-7', 'vrn-7',
                   'barracks-8', 'check-8', 'tavrovo-8', 'vrn-8',
                   'east-9', 'industrial-9', 'check-9', 'vrn-9',
                   'east-10', 'lost-10', 'check-10', 'check-10/sources', 'vrn-10',
                   'center-11', 'industrial-11', 'check-11', 'vrn-11',
                   'center-12', 'industrial-12', 'check-12', 'vrn-12',
                   'lost-13', 'industrial-13', 'check-13', 'vrn-13',
                   'center-14', 'industrial-14', 'check-14', 'vrn-14',
                   'center-15', 'industrial-15', 'check-15', 'vrn-15',
                   'center-16', 'industrial-16', 'check-16', 'vrn-16',
                   'center-17', 'industrial-17', 'check-17', 'vrn-17',
                   'check-19', 'vrn-19', 'streets-19', 'coords-19', 'dates-19', 'vrn-20',
                   'vrn-21', 'city-21', 'archive-21', 'oblast-21',
                   'vrn-22', 'city-22', 'archive-22', 'stories-22',
                   'vrn-23', 'names-23', 'city-23', 'archive-23', 'oblast-23', 'grave-23'):
        for path in sorted((evidence / folder).glob('*')):
            if not path.is_file() or path.suffix not in ('.html', '.json', '.jsonl', '.csv', '.md', '.osm'):
                continue
            metadata['research/' + folder + '/' + path.name] = vault.put(path.read_bytes())
    proof = read(DATA / 'empire/towiki-review.json')
    for name, field in [('towiki.json', 'pagesSha256'), ('towiki-templates.json', 'templateSha256')]:
        vault.put((evidence / 'review-4' / name).read_bytes(), proof[field])
    for reg, photo in proof['records'].items():
        raw = (evidence / 'oblast-4' / ('towiki-' + reg + '.jpg')).read_bytes()
        if hashlib.sha1(raw).hexdigest() != photo['originalSha1']:
            raise ValueError(reg)
        originals[photo['originalSha1']] = vault.put(raw, photo['sha256'])
    for batch, folder in [('round4', 'oblast-4'), ('round5', 'vrn-5'), ('round6', 'vrn-6'), ('round7', 'vrn-7'),
                          ('round11', 'vrn-11'), ('round12', 'vrn-12'), ('round13', 'vrn-13')]:
        matches = evidence / folder / 'wiki-matches.json'
        if not matches.is_file():
            continue
        previous = 0 if batch == 'round4' else len(originals)
        for photo in read(matches):
            path = (evidence / photo['originalFile']).resolve()
            if not path.is_relative_to(evidence):
                raise ValueError(path)
            raw = path.read_bytes()
            key = hashlib.sha1(raw).hexdigest()
            if key != photo['evidence']['originalSha1']:
                raise ValueError(path)
            originals[key] = vault.put(raw, photo['sha256'])
        stats[batch + 'WikiOriginals'] = len(originals) - previous
    for entry in read(DATA / 'pd-review.json').values():
        if entry['basis'] == 'nikitin-1913':
            name = f"folio-{entry['folio']}-980.png"
            metadata['research/check-6/' + name] = vault.put(
                (evidence / 'check-6' / name).read_bytes(), entry['folioSha256'])
    album = evidence / 'archive-5' / 'verified.json'
    if album.is_file():
        for item in read(album).values():
            original = item['original']['sha256']
            if not HEX.fullmatch(original):
                raise ValueError(original)
            raw = (album.parent / (original + '.jpg')).read_bytes()
            if hashlib.sha1(raw).hexdigest() != item['evidence']['originalSha1']:
                raise ValueError(original)
            metadata['research/album/' + original] = vault.put(raw, original)
            proof = album.parent / 'sources' / (item['pdReview']['copySha256'] + '.json')
            if proof.resolve().parent != (album.parent / 'sources').resolve():
                raise ValueError(proof)
            metadata['research/album/' + proof.name] = vault.put(
                proof.read_bytes(), item['evidence']['responseSha256'])
    for row in references:
        original = originals.get(row['evidence'].get('originalSha1'))
        if original:
            row['originalSha256'] = original
        if row['register'] == 'source-audit':
            row['copySha256'] = local[row['key']]
    stats['wiki'] = dict(Counter(row['snapshot'] for row in references))
    stats['wikiLocal'] = dict(Counter(row['snapshot'] for row in references
                                    if row['register'] == 'source-audit'))
    table('wiki.jsonl', references)
    for name in ('CREDITS.csv','pd-review.json','source-audit.json','links-only.json',
                 'pilot-photo-links.json','pilot-domophoto.json','empire/municipal-photos.json',
                 'pd-credits.json','card-provenance.json','stories.json','collection.json',
                 'empire/subject-review.json','empire/photo-holds.json','empire/photo-audit.json',
                 'empire/commons.json.gz','empire/links.json','empire/pair-replacements.json',
                 'empire/towiki-review.json'):
        metadata['data/'+name] = vault.put((DATA / name).read_bytes())
    for base, prefix, names in [
        (evidence, 'research/', ['review-3/domophoto-rules.html','review-3/sources.jsonl',
            'review-3/cache-index.jsonl','review-3/other/verification.jsonl','review-3/verification.jsonl',
            'review-3/lost-credits.json','ramon-3/decisions.json','south-3/review.json',
            'south-3/extra-metadata.json','south-3/public-file-info.json']),
        (DIST, 'search/', ['vrn-rights/reviewed.json'])
    ]:
        for name in names:
            if (base / name).is_file():
                metadata[prefix+name] = vault.put((base / name).read_bytes())
    for folder in ('photo-search', 'photo-search/city', 'photo-search/towns',
                   'vrn-wide', 'vrn-priority', 'replacements'):
        for path in sorted((DIST / folder).glob('*.json')):
            metadata['search/' + path.relative_to(DIST).as_posix()] = vault.put(path.read_bytes())
    for file in ('commons-verified/retrieval.jsonl', 'review-3/decisions-extra.json'):
        if (evidence / file).is_file():
            metadata['research/' + file] = vault.put((evidence / file).read_bytes())
    for path in sorted((evidence / 'license-texts').glob('*')):
        if path.is_file() and path.suffix in ('.html', '.json'):
            metadata['terms/' + path.name] = vault.put(path.read_bytes())
    for file in ('domo-map.html', 'domo-rules.html', 'oblast-targets.json', 'next-map.json'):
        if (DIST / file).is_file():
            metadata['search/' + file] = vault.put((DIST / file).read_bytes())
    for path in sorted(DIST.glob('domo-photo-*.html')):
        if path.stem.split('-')[-1] in {row.get('photoId') for row in media}:
            metadata['search/' + path.name] = vault.put(path.read_bytes())
    for file in ('src/sharedHouses.mjs', 'dist/third-approved.json', 'data/image-index.json',
                 'data/collection.json', 'data/research.json', 'data/supplement.json',
                 'data/stories.json', 'data/old-streets.json', 'data/imperial-photos.json'):
        if (HERE / file).is_file():
            metadata[file] = vault.put((HERE / file).read_bytes())
    stats['objects'] = len(vault.index)
    tables = {file.name:sha(file.read_bytes()) for file in run.glob('*.jsonl')}
    manifest = encode(dict(created=stamp, stats=stats, objects=vault.index,
                           tables=tables, metadata=metadata))
    (run / 'manifest.json').write_bytes(manifest)
    (run / 'SHA256').write_text(sha(manifest)+'\n', encoding='ascii')
    vault.check(run)
    print(run)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('evidence', type=Path, help='Private evidence directory, outside Git')
    parser.add_argument('--verify', help='Verify an existing snapshot by folder name')
    args = parser.parse_args()
    if args.verify:
        if not re.fullmatch(r'\d{8}T\d{12}Z', args.verify):
            parser.error('Invalid snapshot identifier')
        vault = Vault(args.evidence / 'vault')
        vault.check(vault.base / 'snapshots' / args.verify)
    else:
        export(args.evidence.resolve())
