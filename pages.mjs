import { readDetails } from './catalogue-details.mjs';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import regions from './data/empire/index.json' with { type: 'json' };
import { mapLink, regionName, totalPlaces } from './src/mapRoute.mjs';
import { pairs, routes } from './src/journeys.mjs';
import { attachDetails } from './src/empireDetails.mjs';
import { streetName, streetPath, streetHash, streetRecords, streetNumber } from './src/street.mjs';

function publicationRoot(value) {
  if (!value) return '';
  const root = new URL(value);
  if (!/^https?:$/.test(root.protocol) || root.search || root.hash || root.username || root.password)
    throw Error('ATLAS_PUBLIC_URL должен быть корневым адресом атласа без параметров и логина');
  if (!root.pathname.endsWith('/')) root.pathname += '/';
  return root.href;
}
const site = publicationRoot(process.env.ATLAS_PUBLIC_URL);
export const atlasRoot = site || 'https://denisbrudanin.ru/history/';
export const voronezhRoot = new URL('voronezh/', atlasRoot).href;
const esc = (s) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
function link(url, label) {
  if (!/^https:\/\//.test(url)) throw Error('Недопустимый источник ' + url);
  return '<a href="' + esc(url) + '">' + esc(label) + '</a>';
}
const refs = (sources) =>
  '<small>' + sources.map(([label, url]) => link(url, label)).join(' · ') + '</small>';
const style =
  'body{background:#fcfbf8;color:#20272f;margin:0;font:17px/1.6 system-ui,sans-serif}' +
  'header{background:#20272f;color:white;padding:16px 5%}header a{color:inherit;text-decoration:none;font-weight:650}' +
  'header a::after{content:"";display:inline-block;width:7px;height:7px;background:#ed5751;border-radius:50%;margin-left:5px}' +
  'main,footer{max-width:740px;margin:auto;padding:20px 5%;overflow-wrap:anywhere}' +
  'h1,h2{font:700 clamp(29px,5vw,41px)/1.14 Georgia,serif;color:#20272f}h2{font-size:25px}' +
  'a{color:#075e80;text-underline-offset:3px}a:focus-visible{outline:3px solid #d65347;outline-offset:4px}' +
  'li{padding:10px 0;border-bottom:1px solid #dce1e4}ul{list-style:none;padding:0}' +
  'small,footer{display:block;color:#515e69;font-size:14px}' +
  'main>a{display:inline-block;padding:10px 15px;border-radius:4px;background:#075e80;color:white;text-decoration:none}' +
  'nav{display:flex;flex-wrap:wrap;gap:8px 18px;margin:18px 0}nav a{padding:4px 0}' +
  '.regions{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(290px,100%),1fr));gap:0 24px}' +
  '.regions li{padding:0}.regions a{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:12px 4px}' +
  '.regions a:hover{background:#e7f1f5}.regions small{white-space:nowrap;font-variant-numeric:tabular-nums}';
function page(path, title, lead, content, voronezhOnly = false) {
  const national = path.startsWith('regions/');
  const root = path === 'regions/' ? '../' : '../../';
  const name = voronezhOnly ? 'Воронеж и область · Исторический атлас' : 'Исторический атлас России';
  const domain = voronezhOnly ? voronezhRoot : atlasRoot;
  const canonical = national && !site ? '' : '<link rel="canonical" href="' + esc(domain + path) + '">';
  return (
    '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' +
    esc(title) +
    ' · ' +
    name +
    '</title>' +
    canonical +
    '<meta name="description" content="' +
    esc(lead.slice(0, 200)) +
    '"><style>' +
    style +
    '</style></head>' +
    '<body><header><a href="' +
    root +
    '">' +
    name +
    '</a></header>' +
    '<main><h1>' +
    esc(title) +
    '</h1>' +
    content +
    '</main>' +
    '<footer>' +
    (national ? '' : '<a href="../../' + (voronezhOnly ? '' : '#voronezh') + '">Воронеж и область · Все эпохи</a> · ') +
    'Автор проекта — <a href="https://denisbrudanin.ru/">Денис Бруданин</a> · <a href="' +
    root +
    '#rights">Источники и права</a></footer></body></html>'
  );
}

const number = (n) => n.toLocaleString('ru');
const unpack = (file) =>
  JSON.parse(gunzipSync(readFileSync(new URL('./data/empire/' + file + '.gz', import.meta.url))));

// Keep the directory useful even without JavaScript. Prefer short, sourced names and
// several distinct objects instead of three buildings with the same generic label.
function examples(rows) {
  function rank([, title, , , pt, , , , , d]) {
    return (
      (d.note ? 8 : 0) +
      (d.article ? 4 : 0) +
      (pt.length && !d.approx ? 2 : 0) +
      (title.length < 75 ? 1 : 0)
    );
  }
  const result = new Map();
  for (const row of rows.sort((a, b) => rank(b) - rank(a))) {
    if (!result.has(row[1])) result.set(row[1], row);
    if (result.size === 3) break;
  }
  return [...result.values()];
}
function example([object, title, date, , , , , id, , d]) {
  const sources = [];
  if (d.ref) sources.push('ЕГРОКН № ' + esc(object));
  if (d.qid)
    sources.push(link('https://www.wikidata.org/wiki/' + encodeURIComponent(d.qid), 'Викиданные'));
  if (d.rev)
    sources.push(
      link(
        'https://ru.wikivoyage.org/w/index.php?oldid=' +
          encodeURIComponent(d.rev) +
          (d.voyageId ? '#' + encodeURIComponent(d.voyageId) : ''),
        'Участники Викигида'
      )
    );
  if (d.dateInfo?.url) sources.push(link(d.dateInfo.url, 'Уточнение датировки'));
  return (
    '<li><a href="../../' +
    esc(mapLink({ id, object })) +
    '">' +
    esc(title) +
    '</a>' +
    '<small>' +
    esc(date) +
    ' · ' +
    sources.join(' · ') +
    '</small></li>'
  );
}
function regionSources(rows) {
  const sources = [];
  if (rows.some((row) => row[9].ref)) sources.push('ЕГРОКН · открытые данные Минкультуры России.');
  if (rows.some((row) => row[9].qid))
    sources.push(link('https://www.wikidata.org/wiki/Wikidata:Licensing', 'Викиданные · CC0') + '.');
  if (rows.some((row) => row[9].rev))
    sources.push(
      'Отредактированные выборки из списков участников Викигида · ' +
        link('https://creativecommons.org/licenses/by-sa/4.0/deed.ru', 'CC BY-SA 4.0') +
        '.'
    );
  return sources.length ? '<h2>Источники</h2><small>' + sources.join(' ') + '</small>' : '';
}
function regionViews(id) {
  const all = id === 'all';
  const root = all ? '../' : '../../';
  const views = all
    ? []
    : [
        ['photos', 'Фото'],
        ['timeline', 'По датировке'],
      ];
  if (all || routes.some((walk) => walk.region === id))
    views.push(['walks', all ? 'Все прогулки' : 'Прогулки']);
  if (all || id === '36' || pairs.some((pair) => pair.region === id))
    views.push(['compare', 'Тогда и сейчас']);
  const links = views.map(
    ([view, title]) => '<a href="' + root + esc(mapLink({ id, view })) + '">' + title + '</a>'
  );
  if (id === '36') links.push('<a href="../../#voronezh">Воронеж и область · Все эпохи</a>');
  return '<nav aria-label="Разделы атласа">' + links.join('') + '</nav>';
}
function regionPages(pages) {
  const details = readDetails();
  const ordered = [...regions].sort(([a], [b]) => regionName(a).localeCompare(regionName(b), 'ru'));
  const links = [];
  for (const [id, , count] of ordered) {
    if (!/^\d{2}$/.test(id)) throw Error('Некорректный код региона');
    const name = regionName(id);
    const rows = unpack(id).map((row) => attachDetails(row, id, null, details[row[0]]));
    if (rows.length !== count) throw Error('Расхождение с индексом региона ' + id);
    const mapped = rows.filter((row) => row[4].length).length;
    const intro = 'Записей в подборке — ' + number(count) + ', с координатами — ' + number(mapped) + '.';
    const path = 'regions/' + id + '/';
    const content =
      '<p><a href="../">Все регионы</a> · <a href="../../' +
      mapLink({ id: 'all' }) +
      '">Общая карта</a></p>' +
      '<p>' +
      intro +
      ' Часть координат может быть приблизительной.</p>' +
      '<a href="../../' +
      mapLink({ id }) +
      '">Открыть карту региона</a>' +
      regionViews(id) +
      (count
        ? '<h2>Места в каталоге</h2><ul>' +
          examples(rows).map(example).join('') +
          '</ul><small>Дата может относиться к событию или перестройке. Подробности указаны в карточке места.</small>'
        : '') +
      regionSources(rows);
    pages.set(path + 'index.html', page(path, name, name + '. ' + intro, content));
    links.push(
      '<li><a href="' + id + '/">' + esc(name) + '<small>' + number(count) + '</small></a></li>'
    );
  }
  const lead =
    'Регионов в атласе — ' + number(regions.length) + ', записей — ' + number(totalPlaces) + '.';
  pages.set(
    'regions/index.html',
    page(
      'regions/',
      'Карты регионов',
      lead,
      '<p>' +
        lead +
        ' Справа указано число записей в региональной подборке.</p>' +
        '<a href="../' +
        mapLink({ id: 'all' }) +
        '">Открыть общую карту</a>' +
        regionViews('all') +
        '<ul class="regions">' +
        links.join('') +
        '</ul>'
    )
  );
}

// Only publish records with a sourced chronology. No client-side code or copied images.
export function readingPages({ history, region }, { voronezhOnly = false, placesOnly = false } = {}) {
  const pages = new Map();
  const street = streetRecords(history.catalog);
  const rename = region.renames.find((r) => r.place === 'Воронеж' && r.after === streetName);
  const paths = new Map();
  for (const o of history.catalog) {
    const timeline = history.events.filter((x) => x.objectId === o.id && x.sources?.length);
    if (!timeline.length || o.kind === 'Археология') continue;
    if (!/^(?:\d+|vrn-[a-z0-9]+(?:-[a-z0-9]+)*)$/.test(o.id)) throw Error('Некорректный номер места');
    const path = 'places/' + (o.id === '3600047000' ? 'kamenny-most' : o.id) + '/';
    const info = history.editions[o.src];
    const title = o.title + ' · Воронеж';
    const text =
      '<p>' +
      esc(o.address || o.district + ' район') +
      '</p>' +
      '<a href="../../#place=' +
      o.id +
      '">Открыть карточку в атласе</a>' +
      timeline
        .map(
          (x) =>
            '<article><h2>' +
            esc(x.date) +
            ' · ' +
            esc(x.title) +
            '</h2><p>' +
            esc(x.text) +
            '</p>' +
            refs(x.sources.map((k) => history.sources[k])) +
            '</article>'
        )
        .join('') +
      (info
        ? '<p><small>' + link(info[1] + '#' + o.id, 'Викигид · ' + info[0]) +
          ' · ' + link(history.terms, 'CC BY-SA 4.0') + '</small></p>'
        : refs(o.sources || [])) +
      (street.includes(o)
        ? '<p><a href="../../' + streetPath + '">Все дома на проспекте Революции</a></p>'
        : '');
    paths.set(o.id, path);
    pages.set(path + 'index.html', page(path, title, timeline[0].text, text, voronezhOnly));
  }
  if (placesOnly) return pages;
  const intro =
    'В ' +
    rename.date +
    ' году Большую Дворянскую переименовали в проспект Революции. В атласе собраны сведения о ' +
    street.length +
    ' местах на проспекте.';
  pages.set(
    streetPath + 'index.html',
    page(
      streetPath,
      'Большая Дворянская и проспект Революции',
      intro,
      '<p>' +
        esc(intro) +
        '</p>' +
        refs(rename.sources) +
        '<br><a href="../../' +
        streetHash +
        '">Посмотреть улицу в разные годы</a>' +
        '<h2>По современным номерам домов</h2><ul>' +
        street
          .map(
            (o) =>
              '<li>№ ' +
              esc(streetNumber(o)) +
              ' · <a href="../../' +
              (paths.get(o.id) || '#place=' + o.id) +
              '">' +
              esc(o.title) +
              '</a></li>'
          )
          .join('') +
        '</ul><small>Адреса из Викигида · ' +
        link(history.terms, 'CC BY-SA 4.0') +
        '</small>' +
        refs([...new Set(street.flatMap((o) => history.editions[o.src] ? [history.editions[o.src]] : o.sources || []))]),
      voronezhOnly
    )
  );
  const domain = voronezhOnly ? voronezhRoot : atlasRoot;
  const pathsToIndex = ['', streetPath, ...paths.values()];
  if (!voronezhOnly) regionPages(pages);
  if (!voronezhOnly && site) pathsToIndex.push('regions/', ...regions.map(([id]) => 'regions/' + id + '/'));
  pages.set(
    'sitemap.xml',
    '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      pathsToIndex.map((path) => '<url><loc>' + esc(domain + path) + '</loc></url>').join('') +
      '</urlset>'
  );
  return pages;
}
