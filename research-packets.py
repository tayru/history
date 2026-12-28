"""Join regional research logs without changing publication status."""
import csv
import sys
from pathlib import Path
from collections import defaultdict, Counter
from urllib.parse import urlsplit

root = Path(sys.argv[1])
def read(name):
    with (root / f'atlas-{name}.csv').open(encoding='utf-8-sig', newline='') as f:
        return list(csv.reader(f, delimiter=';'))

header, *rows = read(sys.argv[2])
assert header[2] == 'ID' and len(rows) == len({r[2] for r in rows})
notes, links, wd = defaultdict(list), defaultdict(dict), {}
for name, fields in [('review',[4,5]), ('review-26',[0,8]), ('review50',[6,7]),
                     ('56',[3,4]), ('57',[4]), ('58',[5,6]), ('59',[2,3]),
                     ('photo-queue',[]), ('photo-sources',[6,11]), ('photo-batches',[])]:
    columns, *data = read(name)
    idx = next(i for i, v in enumerate(columns) if v in ('ID','ID атласа'))
    for data_row in data:
        key = data_row[idx]
        if fields:
            notes[key].append(name + ' · ' + ' '.join(data_row[i] for i in fields))
        if name == 'photo-batches' and data_row[9].startswith('Q'):
            wd[key] = data_row[9]
        if name.startswith('photo-'):
            for url in (data_row[11:] if name == 'photo-queue' else data_row[7:9]):
                if url.startswith(('https://','http://')):
                    links[key][url] = name

out = []
for r in rows:
    group, _, key, district, town = r[:5]
    photo = group == 'Фотографии'
    scope = ' · '.join([group, district, town])
    if photo and links[key]:
        scope = group + ' · ' + urlsplit(next(iter(links[key]))).hostname
    out.append([scope, ' | '.join(notes[key]), wd.get(key,''), len(links[key]), *r])
sizes = Counter(r[0] for r in out)
out.sort(key=lambda r: (-sizes[r[0]], r[0], r[10]))
def save(name, columns, records):
    with (root / name).open('w', encoding='utf-8-sig', newline='') as f:
        writer = csv.writer(f, delimiter=';')
        writer.writerow(columns)
        writer.writerows(records)
save('atlas-packets.csv',['Пакет','Ранее зафиксировано','Викиданные','Старые ссылки',*header],out)
save('atlas-leads.csv',['ID','Название','Журнал','Ссылка для проверки'],
     ([r[2],r[5],source,url] for r in rows for url,source in links[r[2]].items()))
photos = [r[2] for r in rows if r[0]=='Фотографии']
print(len(rows), sum(bool(r[1]) for r in out), len(photos), sum(bool(links[k]) for k in photos),
      sum(len(links[k]) for k in photos), sum(k in wd for k in photos))
print(sizes.most_common(8))

# Preserve every past decision. Only skip the same source for the same object
# and issue, never suppress an entire object because a different search failed.
checked = set()
history = defaultdict(list)
for log in sorted(root.glob('*-batch[0-9]*.csv')):
    if not log.stem.split('-batch')[-1].isdigit():
        continue
    with log.open(encoding='utf-8-sig', newline='') as f:
        for record in csv.DictReader(f, delimiter=';'):
            key = record['ID']
            url = record['Источник'].strip()
            area = log.name.split('-')[0]
            status = record['Решение'].strip()
            history[key].append(f"{log.stem} · {status} · {record['Обоснование']}")
            if url.startswith(('https://','http://')) and status in ('Контекст', 'Не найдено на Commons', 'Нет прямого фото по ID') and area == 'photo':
                checked.add((key,url))
save('atlas-repeat-check.csv',['ID','Название','Группа','Ранее проверено','Проверки пакетов','Новых фотоссылок'],
     ([r[2],r[5],r[0],' | '.join(notes[r[2]]),' | '.join(history[r[2]]),
       sum((r[2],url) not in checked for url in links[r[2]])] for r in rows))
save('atlas-photo-next.csv',['ID','Название','Ссылка для проверки'],
     ([r[2],r[5],url] for r in rows if r[0]=='Фотографии'
      for url in links[r[2]] if (r[2],url) not in checked))
