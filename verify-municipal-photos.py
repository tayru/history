"""Recheck curated government lead images and their stored derivatives."""
from pathlib import Path
from functools import lru_cache
import datetime, hashlib, html, io, json, re, urllib.request as ur
from PIL import Image, ImageOps

BASE='https://www.mos.ru'
TERMS=BASE+'/legal/rules/'
LICENSE_URL='https://creativecommons.org/licenses/by/4.0/'
HERE=Path(__file__).resolve().parent
def check(test,msg):
    if not test: raise ValueError(msg)
RT='https://rais.tatarstan.ru'
def fetch(url,host=BASE):
    check(url.startswith(host+'/'),'unexpected host')
    with ur.urlopen(url,timeout=25) as result:
        check(result.url.startswith(host+'/'),'unexpected redirect')
        data=result.read(32*1024*1024)
        check(len(data)<32*1024*1024,'oversized response')
        return data
@lru_cache(maxsize=1)
def check_terms():
    path=re.search(r'src="(/assets/custom-pages/index\.[a-z0-9]+\.js)"',fetch(TERMS).decode())
    check(path,'rules moved')
    body=fetch(BASE+path[1]).decode()
    pos=body.index('Creative Commons Attribution')
    clause=body[pos-550:pos+950].encode().decode('unicode_escape',errors='ignore').replace('\xa0',' ')
    for token in ['2.6. Все материалы сайта',LICENSE_URL,'Creative Commons Attribution 4.0','интерактивная ссылка']:
        check(token in clause,'check terms manually: '+token)
def norm(s):return ' '.join(html.unescape(s).split())
def digest(b):return hashlib.sha256(b).hexdigest()
def render(data):
    with Image.open(io.BytesIO(data)) as im:
        check(im.format=='JPEG','require JPEG')
        image=ImageOps.exif_transpose(im).convert('RGB')
        image.thumbnail((1280,1280),Image.Resampling.LANCZOS)
        out=io.BytesIO()
        image.save(out,'JPEG',quality=90,optimize=True)
        return out.getvalue(),im.size,image.size
def verify_rt(e):
    m=re.fullmatch(r'https://rais\.tatarstan\.ru/pressa/photoreports/photoreport/(\d+)\.htm',e['source'])
    check(m and e['terms']==e['source'],'RT album')
    page=norm(fetch(e['source'],RT).decode())
    check('Все материалы сайта доступны по лицензии: Creative Commons Attribution 4.0 International' in page,'RT terms')
    check(e['license']=='CC BY 4.0' and e['licenseUrl']==LICENSE_URL,'RT attribution')
    check(norm(e['title']) in page,'RT title')
    api=RT+'/index.htm/news/?format=json&export=photos&measure_id='+m[1]
    check(api==e['metadata'],'RT metadata url')
    photos=json.loads(fetch(api,RT))
    check(RT+photos['url']==e['source'],'RT photo source')
    check(any(RT+i['image_print']==e['url'] and norm(i['author'])==e['author'] and norm(i['title'])==e['title'] for i in photos['items']),'RT caption')
    check(e['url'].startswith(RT+'/file/photoreport3/print_'+m[1]+'_'),'RT file')
    data=fetch(e['url'],RT)
    check(digest(data)==e['sha256'],'source hash')
    jpg,size,target=render(data)
    check(size==(e['width'],e['height']),'source resolution')
    check(target==(e['localWidth'],e['localHeight']),'derivative resolution')
    return jpg
PSKOV='https://pskov.ru'
def verify_pskov(e):
    m=re.fullmatch(r'https://pskov\.ru/photo/\d\d\.\d\d\.\d\d/(\d+)',e['source'])
    check(m and e['terms']==PSKOV+'/about/info','Pskov album')
    page=norm(fetch(e['source'],PSKOV).decode())
    terms=norm(re.sub('<[^>]+>',' ',fetch(e['terms'],PSKOV).decode()))
    check('ссылка на первоисточник' in terms and 'Все материалы портала могут быть воспроизведены' in terms,'Pskov terms')
    check('Уникальные материалы сайта доступны по лицензии' in page and LICENSE_URL in page,'Pskov license')
    check(e['license']=='CC BY 4.0' and e['licenseUrl']==LICENSE_URL,'Pskov attribution')
    check(norm(e['title']) in page,'Pskov title')
    check(e['url'].startswith(PSKOV+'/sites/default/files/galleries/'+m[1]+'/'),'Pskov file')
    check('href="'+e['url'][len(PSKOV):]+'"' in page,'Pskov gallery')
    data=fetch(e['url'],PSKOV)
    check(digest(data)==e['sha256']==e['localSha256'],'Pskov hash')
    with Image.open(io.BytesIO(data)) as im:
        from PIL import IptcImagePlugin
        check(im.format=='JPEG' and max(im.size)<=1280,'Pskov dimensions')
        check(im.size==(e['width'],e['height'])==(e['localWidth'],e['localHeight']),'Pskov resolution')
        check(im.getexif().get(315)==e['author']=='pskov.ru','Pskov EXIF')
        check(IptcImagePlugin.getiptcinfo(im).get((2,80))==b'pskov.ru','Pskov IPTC')
    return data
def verify(entry):
    if entry['source'].startswith(PSKOV+'/'):return verify_pskov(entry)
    if entry['source'].startswith(RT+'/'):return verify_rt(entry)
    check_terms()
    e=entry
    check(e['license']=='CC BY 4.0' and e['terms']==TERMS and e['licenseUrl']==LICENSE_URL,'license')
    check(re.fullmatch(r'https://www\.mos\.ru/news/item/\d+/',e['source']),'article url')
    check(e['url'].startswith((BASE+'/upload/newsfeed/articles/',BASE+'/upload/newsfeed/newsfeed/')),'media path')
    page=norm(fetch(e['source']).decode())
    if e.get("gallery"):
        if e.get('galleryAnchor'):
            src=e['url'][len(BASE):]
            index=page.index('src="'+src+'"')
            before=page[:index]
            section=before[max(0,before.rfind('<h2'),before.rfind('<h3')):]
            prose=norm(re.sub('<[^>]+>',' ',section))
            check(e['galleryAnchor'] in prose[-1700:],'gallery section mismatch')
        tags=[dict(re.findall('([a-z-]+)="([^"]*)"',m)) for m in re.findall(r'<img [^>]+>',page)]
        check(any(tag.get("src")==e["url"][len(BASE):] and not tag.get("data-copyright") and norm(tag.get("data-title") or tag.get("alt",""))==e["author"] for tag in tags),"gallery credit")
    else:
        check('"contentUrl": "'+e['url'][len(BASE):]+'"' in page,'article photo')
        check(norm(e['author']) in [norm(c) for c in re.findall(r'"creditText": "([^"]+)"',page)],'article credit')
    check('департамента культурного наследия города москвы' in e['author'].lower() or e['author'] in ('Департамент культурного наследия города Москвы','Пресс-служба Департамента городского имущества города Москвы') or e['author']=='Фото: mos.ru. Юлия Иванко' or 'Mos.ru' in e['author'] or 'Пресс-служба Мэра и Правительства Москвы' in e['author'],'review credit')
    check(norm(e['title']) in page,'article title')
    data=fetch(e['url'])
    check(digest(data)==e['sha256'],'source hash')
    jpg,size,target=render(data)
    check(size==(e['width'],e['height']),'source resolution')
    check(target==(e['localWidth'],e['localHeight']),'derivative resolution')
    return jpg
def verify_flickr(entry):
    source = entry['source']
    check(re.fullmatch(r'https://www\.flickr\.com/photos/trolleway/\d+', source), 'Flickr page')
    text = fetch(source + '/', 'https://www.flickr.com').decode()
    nodes = (item for graph in re.findall(r'application/ld\+json">(.*?)</script>', text, re.S)
             for item in json.loads(graph).get('@graph', []))
    record = next(item for item in nodes if item.get('@type') == 'ImageObject')
    check(record['acquireLicensePage'] == source, 'Flickr identifier')
    check(record['author']['name'] == entry['author'], 'Flickr author')
    check(record['license'] == entry['licenseUrl'] == LICENSE_URL, 'Flickr terms')
    check(record['contentUrl'] == entry['url'], 'Flickr file')
    data = fetch(entry['url'], 'https://live.staticflickr.com')
    check(digest(data) == entry['sha256'] == entry['localSha256'], 'Flickr checksum')
    return data


if __name__=='__main__':
    import importlib.util
    spec = importlib.util.spec_from_file_location('domophoto', HERE / 'verify-domophoto.py')
    domophoto = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(domophoto)
    for ident,e in json.loads((HERE/'data/empire/municipal-photos.json').read_text('utf8')).items():
        check(re.fullmatch(r'\d{15}',ident),'object id')
        jpg=verify_flickr(e) if e['source'].startswith('https://www.flickr.com/') else domophoto.verify_domo(e) if e['source'].startswith('https://domophoto.ru/') else verify(e)
        disk=(HERE/'data/municipal'/(ident+'.jpg')).read_bytes()
        check(digest(disk)==e['localSha256'],'local hash')
        print(ident,'verified', 'same render' if jpg==disk else 'different JPEG encoder')
    for ident,e in json.loads((HERE/'data/pilot-domophoto.json').read_text('utf8')).items():
        check(re.fullmatch(r'\d+',ident) and e['source']==f'https://domophoto.ru/photo/{ident}/','photo id')
        jpg=domophoto.verify_domo(e)
        disk=(HERE/'data/domophoto'/(ident+'.jpg')).read_bytes()
        check(digest(disk)==e['localSha256'],'local hash')
        print(ident,'verified', 'same render' if jpg==disk else 'different JPEG encoder')
