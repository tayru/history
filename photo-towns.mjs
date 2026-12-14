import { readFileSync as read, writeFileSync as write, mkdirSync, existsSync } from 'node:fs';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const data = (n) => JSON.parse(read('data/' + n + '.json', 'utf8'));
const out = 'dist/photo-search/towns/';
mkdirSync(out, { recursive: true });
const covered = new Set(JSON.parse(read('dist/rights/covered.json', 'utf8')));
const records = ['history', 'region']
  .flatMap((n) => data(n).catalog)
  .filter((o) => o.town && !covered.has(o.id));
const towns = new Map(records.map((o) => [o.town, o.district]));
const queries = [
  ...new Set(
    [...towns].flatMap(([town, district]) => [
      town,
      town + ' (' + district + ' район)',
      town + ' (Воронежская область)',
    ])
  ),
];
const used = new Set(
  [
    ...Object.keys(data('image-index')),
    ...Object.values(data('collection'))
      .flat()
      .map((x) => decodeURIComponent(x.url.split('File:').at(-1))),
  ].map((x) => x.replaceAll('_', ' '))
);
const result = new Map();
for (let start = 0; start < queries.length; start += 42) {
  const titles = queries.slice(start, start + 42).join('|');
  const file = out + start + '.json';
  let response = existsSync(file) ? JSON.parse(read(file, 'utf8')) : null;
  if (!response || response.titles !== titles || process.argv.includes('--refresh')) {
    const pages = [];
    let next = {};
    do {
      await delay(600);
      const params = new URLSearchParams({
        action: 'query',
        format: 'json',
        prop: 'images|coordinates',
        imlimit: 500,
        colimit: 50,
        redirects: 1,
        titles,
        ...next,
      });
      const r = await fetch('https://ru.wikipedia.org/w/api.php?' + params, {
        headers: { 'User-Agent': 'VoronezhAtlas/1.4 (https://github.com/tayru/history)' },
        signal: AbortSignal.timeout(25000),
      });
      if (!r.ok) throw Error('Wikipedia HTTP ' + r.status);
      const json = await r.json();
      if (!json.query) throw Error(json.error?.code || 'Missing pages');
      pages.push(...Object.values(json.query.pages));
      next = json.continue;
    } while (next);
    response = { titles, pages };
    write(file, JSON.stringify(response));
  }
  for (const p of response.pages) {
    const town = p.title.split(' (')[0];
    const point = p.coordinates?.[0];
    if (
      !towns.has(town) ||
      !point ||
      point.lat < 49.4 ||
      point.lat > 52.2 ||
      point.lon < 38 ||
      point.lon > 43
    )
      continue;
    for (const image of p.images || []) {
      const title = image.title.replace(/^Файл:/, '');
      if (!/\.jpe?g$/i.test(title) || used.has(title)) continue;
      result.set(p.pageid + '|' + title, {
        town,
        article: p.title,
        file: title,
        places: records.filter((o) => o.town === town).map((o) => [o.id, o.title]),
      });
    }
  }
}
write(out + 'candidates.json', JSON.stringify([...result.values()], null, 2));
console.log(towns.size, 'населённых пунктов,', result.size, 'совпадений для проверки Кодексом');
