"""Read public MSK-36 survey scans into a private review queue, never into the catalogue.
Usage: python survey-territories.py <review.json> <act id or official PDF URL> ...
Use <index.json> --list to discover acts, then <review.json> --review to check area hints.
Use <review.json> --recover to print additional candidates from split or noisy tables.
Use distinct paths for the index and review queue. Scans are read into memory.
Requires PyMuPDF, tesserocr with rus, Pillow, numpy, opencv-python, pyproj and bs4.
The operator must check scan, numbering, legal object, all rings, area and map by hand.
"""
import json
import re
import sys
import urllib.request
from pathlib import Path
from tempfile import NamedTemporaryFile
from functools import lru_cache
from urllib.parse import urljoin

import cv2
import numpy as np
import pymupdf
import tesserocr
from PIL import Image
from pyproj import Transformer
from bs4 import BeautifulSoup

BASE = 'https://pravo.riavrn.ru/pubs/ispolnitelnye-organy-voronezhskoy-oblasti/upravlenie-po-okhrane-obektov-kulturnogo-naslediya-voronezhskoy-oblasti/'
OFFICIAL = 'https://pravo.riavrn.ru/upload/iblock/'


def save(path, records):
    content = json.dumps(records, ensure_ascii=False, indent=2) + '\n'
    tmp = NamedTemporaryFile(mode='w', encoding='utf8', newline='\n', dir=path.parent, delete=False)
    try:
        with tmp:
            tmp.write(content)
        Path(tmp.name).replace(path)
    finally:
        Path(tmp.name).unlink(missing_ok=True)


def fetch(url):
    if not (url.startswith(BASE) or (url.startswith(OFFICIAL) and url.endswith('.pdf'))):
        raise ValueError('unrecognized source')
    with urllib.request.urlopen(url, timeout=35) as res:
        data = res.read(48 * 1024 * 1024 + 1)
        if len(data) > 48 * 1024 * 1024:
            raise ValueError('oversize document')
        return data


@lru_cache(maxsize=2)
def projection(zone):
    # https://terraingis.ru/msk-36.html  X=north, Y=east in the printed tables
    if zone not in (1, 2):
        raise ValueError('unexpected zone')
    proj = (f'+proj=tmerc +lat_0=0 +lon_0={35+3*zone+29/60} +k=1 '
            f'+x_0={zone*1000000+250000} +y_0=-5212900.566 +ellps=krass '
            '+towgs84=23.57,-140.95,-79.8,0,0.35,0.79,-0.22 +units=m +no_defs')
    return Transformer.from_crs(proj, 'EPSG:4326', always_xy=True)


def check(rows):
    if len(rows) < 4 or rows[0] != rows[-1] or [a for a, _, _ in rows[:-1]] != list(range(1, len(rows))):
        return None
    zones = {int(y // 1000000) for _, x, y in rows}
    if len(zones) != 1 or not zones <= {1, 2}:
        return None
    ring = np.array([(y, x) for _, x, y in rows], dtype=np.float64)
    if len(set(map(tuple, ring[:-1]))) < len(ring)-1:
        return None
    # Keep double precision for area and centroid. OpenCV contour moments
    # require float32, which loses precision on the larger sites.
    local = ring - ring[0]
    a, b = local[:-1], local[1:]
    cross = a[:, 0]*b[:, 1] - b[:, 0]*a[:, 1]
    twice_area = cross.sum()
    if not twice_area:
        return None
    center = tuple(((a + b).T @ cross) / (3*twice_area))
    if cv2.pointPolygonTest(local.astype('float32'), center, False) <= 0:
        return None
    lon, lat = projection(zones.pop()).transform(*(ring[0]+center))
    if not (49 < lat < 53 and 38 < lon < 43):
        return None
    return dict(area=round(float(abs(twice_area)/2), 3), lat=round(lat, 7), lon=round(lon, 7))


def scan(pdf, api):
    with pymupdf.open(stream=fetch(pdf), filetype='pdf') as doc:
        for i, page in enumerate(doc):
            if i < 2:
                continue
            scale = 1850 / page.rect.width
            pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), colorspace=pymupdf.csGRAY)
            img = np.frombuffer(pix.samples, dtype=np.uint8).reshape((pix.height, pix.width))
            bw = cv2.threshold(img, 175, 255, cv2.THRESH_BINARY_INV)[1]
            h = cv2.morphologyEx(bw, cv2.MORPH_OPEN, np.ones((1, 105), np.uint8))
            v = cv2.morphologyEx(bw, cv2.MORPH_OPEN, np.ones((48, 1), np.uint8))
            hits = np.where(np.sum(h > 0, axis=1) > 650)[0]
            if len(hits) < 4:
                continue
            cleaned = cv2.subtract(bw, cv2.dilate(h | v, np.ones((3, 3), np.uint8)))
            clip = cleaned[max(0, hits.min()-20):hits.max()+30]
            api.SetImage(Image.fromarray(255-clip))
            text = api.GetUTF8Text().replace(',', '.')
            lines = [l.strip() for l in text.splitlines() if re.search(r'\d{5}', l)]
            if not lines:
                continue
            valid = parse_lines(lines)
            yield dict(page=i+1, lines=lines, candidate=valid)


def parse_lines(lines):
    rows = []
    for line in lines:
        m = re.fullmatch(r'(\d{1,3})\.?\s+(\d{6}\.\d{1,3})\s+([12]\d{6}\.\d{1,3})', line.strip(' .'))
        if not m:
            return None
        rows.append((int(m[1]), float(m[2]), float(m[3])))
    return check(rows)


def recover(tables):
    """Retry OCR with stray punctuation removed. Keep the original table intact."""
    def rows(lines):
        return [' '.join(token for token in line.split() if token != '.') for line in lines]

    for i, t in enumerate(tables):
        if t.get('candidate') or t.get('checked'):
            continue
        lines = rows(t['lines'])
        pages = [t['page']]
        ring = parse_lines(lines)
        if not ring and i+1 < len(tables) and tables[i+1]['page'] == t['page'] + 1:
            following = tables[i+1]
            if following.get('candidate') or following.get('checked'):
                continue
            # A header such as OCR '3 134918.006 .' is the printed area, not a vertex.
            if lines and re.fullmatch(r'3 \d{5,7}(?:\.\d{1,3})?', lines[0]):
                lines = lines[1:]
            lines += rows(following['lines'])
            pages.append(following['page'])
            ring = parse_lines(lines)
        if ring:
            yield dict(pages=pages, lines=lines, candidate=ring)


def review(doc, tables, api):
    api.SetVariable('tessedit_char_whitelist', '')
    api.SetVariable('preserve_interword_spaces', '0')
    def read(page, frac):
        p = doc[page-1]
        rect = p.rect
        rect.y1 *= frac
        scale = 1360 / rect.width
        pix = p.get_pixmap(matrix=pymupdf.Matrix(scale, scale), clip=rect, colorspace=pymupdf.csGRAY)
        api.SetImage(Image.frombytes('L', (pix.width, pix.height), pix.samples))
        return ' '.join(api.GetUTF8Text().split())

    for table in tables:
        if table.get('checked'):
            continue
        table['lines'] = [' '.join(l.split()) for l in table['lines']]
        ring = parse_lines(table['lines'])
        table['candidate'] = ring
        if not ring:
            continue
        page = table['page']
        prev = read(page-1, .52)
        # Keep a short locator, never publish automatic transcriptions as historical facts.
        names = re.findall(r'«([^»]{2,130})»', prev)
        table['headingHint'] = names[-1] if names else None
        text = read(page, .37)
        m = re.search(r'[Ss5$]\s*[=:—-]\s*(\d{1,7}(?:[.,]\d+)?)\s*кв', text)
        if m:
            value = m[1].replace(',', '.')
            table['printedAreaHint'] = float(value)
            table['areaConsistent'] = abs(float(value)-ring['area']) <= (0.5 if '.' not in value else 0.1)
    return tables


def enrich(path, results, api):
    for key, entry in results.items():
        if 'tables' not in entry or entry.get('reviewedByOCR'):
            continue
        try:
            with pymupdf.open(stream=fetch(entry['pdf']), filetype='pdf') as doc:
                review(doc, entry['tables'], api)
            entry['reviewedByOCR'] = True
            save(path, results)
            print(key, sum(t.get('areaConsistent', False) for t in entry['tables']), flush=True)
        except Exception as exc:
            print(key, exc, flush=True)


def discover(path):
    """Capture only public identifiers and titles. Listing changes must not prune prior checks."""
    records = json.loads(path.read_text('utf8')) if path.exists() else {}
    if not isinstance(records, dict) or not all(isinstance(v, str) for v in records.values()):
        raise ValueError('Expected an order index, not the survey file')
    first = BeautifulSoup(fetch(BASE), 'html.parser')
    links = first.select('a[href*="PAGEN_1="]')
    pages = max([int(m[1]) for a in links if (m := re.search(r'PAGEN_1=(\d+)', a['href']))], default=1)
    for i in range(1, pages + 1):
        tree = first if i == 1 else BeautifulSoup(fetch(BASE + '?PAGEN_1=' + str(i)), 'html.parser')
        for link in tree.select('a[href]'):
            url = urljoin(BASE, link['href'])
            key = url.rstrip('/').split('/')[-1]
            if not key.isdigit() or url != BASE + key + '/':
                continue
            title = ' '.join(link.get_text(' ', strip=True).split())
            if not title.startswith('Приказ'):
                continue
            records[key] = title
    if not records:
        raise ValueError('empty order list')
    save(path, records)
    print(len(records), 'orders')


def main(out, ids):
    if ids == ['--list']:
        return discover(Path(out))
    path = Path(out)
    results = json.loads(path.read_text('utf-8')) if path.exists() else {}
    if not isinstance(results, dict) or not all(isinstance(v, dict) for v in results.values()):
        raise ValueError('Expected a survey file, not the order index')
    if ids == ['--recover']:
        # No network access and no mutation of the reviewed queue.
        recovered = {key: retry for key, entry in results.items()
                     if (retry := list(recover(entry.get('tables', []))))}
        print(json.dumps(recovered, ensure_ascii=False, indent=2))
        return
    cv2.setNumThreads(1)
    with tesserocr.PyTessBaseAPI(lang='rus', psm=tesserocr.PSM.SINGLE_BLOCK) as api:
        api.SetVariable('tessedit_char_whitelist', '0123456789., ')
        api.SetVariable('preserve_interword_spaces', '1')
        if ids == ['--review']:
            return enrich(path, results, api)
        for key in ids:
            if key in results and 'tables' in results[key]:
                continue
            try:
                pdf = key
                if key.isdigit():
                    page = BeautifulSoup(fetch(BASE + key + '/'), 'html.parser')
                    pdf = urljoin(BASE, page.select_one('a[href$=".pdf"]')['href'])
                if not pdf.startswith(OFFICIAL) or not pdf.endswith('.pdf'):
                    raise ValueError('unrecognized source')
                tables = list(scan(pdf, api))
                results[key] = dict(pdf=pdf, tables=tables)
                print(key, len(tables), sum(bool(t['candidate']) for t in tables), flush=True)
            except Exception as exc:
                results[key] = dict(error=str(exc))
                print(key, exc, flush=True)
            save(path, results)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2:])
