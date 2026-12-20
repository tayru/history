"""Verify direct author-licensed photographs on DomoPhoto."""
import gzip, hashlib, html, io, re, urllib.request as ur
from PIL import Image, ImageOps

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

def verify_domo(entry):
    e=entry
    photo=re.fullmatch(r'https://domophoto\.ru/photo/(\d+)/',e['source'])
    building=re.fullmatch(r'https://domophoto\.ru/building/(\d+)/',e['building'])
    check(photo and building,'DomoPhoto publication URLs')
    pid,vid=photo[1],building[1]
    check(re.fullmatch(r'https://domophoto\.ru/photo/\d\d/\d\d/\d\d/'+pid+r'\.jpg(?:\?\d+)?',e['url']),'DomoPhoto original URL')
    check(e['license'] in ('CC BY 4.0','CC BY-SA 4.0'),'DomoPhoto opened license')
    code='by-sa' if e['license']=='CC BY-SA 4.0' else 'by'
    check(e['licenseUrl']=='https://creativecommons.org/licenses/'+code+'/4.0/' and e['terms']==e['source'],'DomoPhoto terms')
    page=fetch(e['source']).decode('utf-8')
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
    page=fetch(e['building']).decode('utf-8')
    title=re.search(r'<title>(.*?)</title>',page,re.S)
    check(title and normalize(title[1])==normalize(e['buildingTitle']),'DomoPhoto building title')
    ids=set(re.findall(r'(?<!\d)\d{15}(?!\d)',page))
    check(set(e.get('registryIds',[])).issubset(ids),'DomoPhoto register number')
    data=fetch(e['url'])
    check(hashlib.sha256(data).hexdigest()==e['sha256'],'DomoPhoto original hash')
    with Image.open(io.BytesIO(data)) as im:
        check(im.format=='JPEG' and im.size==(e['width'],e['height']),'DomoPhoto original size')
        im=ImageOps.exif_transpose(im).convert('RGB')
        if max(im.size)<=1280:
            check((e['localWidth'],e['localHeight'])==(e['width'],e['height']),'DomoPhoto local size')
            return data
        im.thumbnail((1280,1280))
        check(im.size==(e['localWidth'],e['localHeight']),'DomoPhoto resized size')
        out=io.BytesIO();im.save(out,format='JPEG',quality=90)
        return out.getvalue()

