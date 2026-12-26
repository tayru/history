"""Verify direct author-licensed photographs on DomoPhoto."""
import gzip, hashlib, html, io, re, urllib.request as ur
from PIL import Image, ImageOps, IptcImagePlugin
from xml.etree import ElementTree as ET

BASE='https://domophoto.ru'

def check(condition,message):
    if not condition: raise ValueError(message)

def fetch(url):
    check(url.startswith(BASE+'/'),'DomoPhoto host')
    req=ur.Request(url,headers={'User-Agent':'HistoryAtlasResearch/1.0 (https://github.com/tayru/history)','Accept-Encoding':'gzip'})
    with ur.urlopen(req,timeout=25) as result:
        check(result.url.startswith(BASE+'/'),'DomoPhoto redirect')
        data=result.read(32*1024*1024)
    check(len(data)<32*1024*1024,'DomoPhoto response too large')
    return gzip.decompress(data) if data.startswith(b'\x1f\x8b') else data

def normalize(s):
    return ' '.join(html.unescape(s).split())

def credit_metadata(im):
    """Keep author and rights tags only. Never copy camera or location data into a thumbnail."""
    meta = {}
    exif = Image.Exif()
    for tag in (315, 33432):
        value = im.getexif().get(tag)
        if value and str(value).strip('\0 '):
            exif[tag] = value
    if exif:
        meta['exif'] = exif.tobytes()
    iptc = IptcImagePlugin.getiptcinfo(im) or {}
    payload = bytearray()
    for record, field in ((1, 90), (2, 80), (2, 85), (2, 110), (2, 115), (2, 116)):
        values = iptc.get((record, field), [])
        for value in values if isinstance(values, list) else [values]:
            payload += bytes([0x1c, record, field]) + len(value).to_bytes(2, 'big') + value
    if any(iptc.get((2, field)) for field in (80, 85, 110, 115, 116)):
        block = b'Photoshop 3.0\0' + b'8BIM\x04\x04\0\0' + len(payload).to_bytes(4, 'big') + payload
        block += b'\0' * (len(block) % 2)
        meta['extra'] = b'\xff\xed' + (len(block) + 2).to_bytes(2, 'big') + block
    packet = im.info.get('xmp')
    if packet:
        check(b'<!DOCTYPE' not in packet.upper(), 'Unexpected XMP DTD')
        source = ET.fromstring(packet)
        rdf = '{http://www.w3.org/1999/02/22-rdf-syntax-ns#}'
        dc = '{http://purl.org/dc/elements/1.1/}'
        root = ET.Element(rdf + 'RDF')
        description = ET.SubElement(root, rdf + 'Description', {rdf + 'about': ''})
        for name, kind in [('creator', 'Seq'), ('rights', 'Alt')]:
            field = source.find('.//' + dc + name)
            if field is None:
                continue
            items = field.findall('.//' + rdf + 'li')
            check(items, 'Review nonstandard XMP rights')
            group = ET.SubElement(ET.SubElement(description, dc + name), rdf + kind)
            for item in items:
                lang = '{http://www.w3.org/XML/1998/namespace}lang'
                attrs = {lang: item.get(lang)} if item.get(lang) else {}
                ET.SubElement(group, rdf + 'li', attrs).text = item.text
        if len(description):
            meta['xmp'] = ET.tostring(root, encoding='utf-8')
    return meta

def strip_gps(data, im):
    """Replace the original EXIF segment without re-encoding the image."""
    exif = im.getexif()
    if 34853 not in exif:
        return data
    old = im.info['exif']
    del exif[34853]
    new = exif.tobytes()
    def app1(body):
        return b'\xff\xe1' + (len(body) + 2).to_bytes(2, 'big') + body
    check(data.count(app1(old)) == 1, 'Review GPS metadata')
    return data.replace(app1(old), app1(new), 1)

def check_capture_year(page, year):
    dates = re.findall(r'Дата:\s*<b>\s*([^<>]+?)\s+г\.\s*</b>', page)
    check(len(dates) == 1 and re.fullmatch(r'(?:\d{1,2}\s+)?[а-яё]+\s+\d{4}', dates[0], re.I)
          and dates[0][-4:] == year, 'DomoPhoto capture year')

def verify_domo(entry, fetch_bytes=None):
    e=entry
    photo=re.fullmatch(r'https://domophoto\.ru/photo/(\d+)/',e['source'])
    building=re.fullmatch(r'https://domophoto\.ru/building/(\d+)/',e['building'])
    check(photo and building,'DomoPhoto publication URLs')
    pid,vid=photo[1],building[1]
    check(re.fullmatch(r'https://domophoto\.ru/photo/\d\d/\d\d/\d\d/'+pid+r'\.jpg(?:\?\d+)?',e['url']),'DomoPhoto original URL')
    check(e['license'] in ('CC BY 4.0','CC BY-SA 4.0'),'DomoPhoto opened license')
    code='by-sa' if e['license']=='CC BY-SA 4.0' else 'by'
    check(e['licenseUrl']=='https://creativecommons.org/licenses/'+code+'/4.0/' and e['terms']==e['source'],'DomoPhoto terms')
    load=fetch_bytes or fetch
    page=load(e['source']).decode('utf-8')
    if 'year' in e:
        check_capture_year(page, e['year'])
    match=re.search(r'<img\b[^>]+\bid="ph"[^>]*>',page)
    check(match,'DomoPhoto image tag')
    attrs=dict(re.findall(r'(\w+)="([^"]*)"',match[0]))
    check(BASE+html.unescape(attrs['src'])==e['url'] and normalize(attrs['alt'])==normalize(e['title']),'DomoPhoto image title')
    au=re.search(r'Автор:\s*<b>\s*<a href="/author/\d+/">(.*?)</a>',page)
    check(au and normalize(re.sub('<[^>]*>',' ',au[1]))==e['author'],'DomoPhoto direct author')
    check(not re.search(r'Источник:\s*<',page),'DomoPhoto third-party source')
    lic='CC-BY-SA 4.0' if code=='by-sa' else 'CC-BY 4.0'
    check('Лицензия: <b>'+lic+'</b>' in page,'DomoPhoto explicit license')
    check(any('/building/'+vid+'/' in x for x in re.findall(r'<div class="pwrite">.*?</div>',page,re.S)),'DomoPhoto depicted building')
    page=load(e['building']).decode('utf-8')
    title=re.search(r'<title>(.*?)</title>',page,re.S)
    check(title and normalize(title[1])==normalize(e['buildingTitle']),'DomoPhoto building title')
    ids=set(re.findall(r'(?<!\d)\d{15}(?!\d)',page))
    check(set(e.get('registryIds',[])).issubset(ids),'DomoPhoto register number')
    data=load(e['url'])
    check(hashlib.sha256(data).hexdigest()==e['sha256'],'DomoPhoto original hash')
    with Image.open(io.BytesIO(data)) as im:
        check(im.format=='JPEG' and im.size==(e['width'],e['height']),'DomoPhoto original size')
        if max(im.size)<=1280:
            check((e['localWidth'],e['localHeight'])==(e['width'],e['height']),'DomoPhoto local size')
            return strip_gps(data, im)
        metadata = credit_metadata(im)
        im=ImageOps.exif_transpose(im).convert('RGB')
        im.thumbnail((1280,1280))
        check(im.size==(e['localWidth'],e['localHeight']),'DomoPhoto resized size')
        out=io.BytesIO();im.save(out,format='JPEG',quality=90,**metadata)
        with Image.open(io.BytesIO(out.getvalue())) as rendered:
            check(credit_metadata(rendered) == metadata, 'Photo credit metadata lost during encoding')
        return out.getvalue()

