import { streetName, streetPath, streetHash, streetRecords, streetNumber } from './src/street.mjs';

const domain = 'https://denisbrudanin.ru/history/';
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
  'body{background:#fffcf5;color:#352d27;margin:0;font:17px/1.6 system-ui,sans-serif}' +
  'header{background:#792234;color:#ffdd93;padding:14px 5%}header a{color:inherit;text-decoration:none}' +
  'main,footer{max-width:740px;margin:auto;padding:20px 5%;overflow-wrap:anywhere}' +
  'h1,h2{font:700 clamp(29px,5vw,41px)/1.14 Georgia,serif;color:#792234}h2{font-size:25px}' +
  'a{color:#8f2f28;text-underline-offset:3px}li{padding:10px 0;border-bottom:1px solid #e1d9cb}' +
  'ul{list-style:none;padding:0}small,footer{display:block;color:#695c4e;font-size:14px}' +
  'main>a{display:inline-block;padding:10px 15px;border-radius:4px;background:#792234;color:white;text-decoration:none}';
function page(path, title, lead, content) {
  return (
    '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
    '<title>' +
    esc(title) +
    ' · Исторический атлас Воронежа</title><link rel="canonical" href="' +
    domain +
    path +
    '">' +
    '<meta name="description" content="' +
    esc(lead.slice(0, 200)) +
    '"><style>' +
    style +
    '</style></head>' +
    '<body><header><a href="../../">Воронеж и область · Исторический атлас</a></header>' +
    '<main><h1>' +
    esc(title) +
    '</h1>' +
    content +
    '</main>' +
    '<footer>Автор проекта — <a href="https://denisbrudanin.ru/">Денис Бруданин</a> · <a href="../../#about">О проекте и правах</a></footer></body></html>'
  );
}

// Only publish records with a sourced chronology. No client-side code or copied images.
export function readingPages({ history, region }) {
  const pages = new Map();
  const street = streetRecords(history.catalog);
  const rename = region.renames.find((r) => r.place === 'Воронеж' && r.after === streetName);
  const paths = new Map();
  for (const o of history.catalog) {
    const timeline = history.events.filter((x) => x.objectId === o.id && x.sources?.length);
    if (!timeline.length || o.kind === 'Археология') continue;
    if (!/^\d+$/.test(o.id)) throw Error('Некорректный номер места');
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
      '<p><small>' +
      link(info[1] + '#' + o.id, 'Викигид · ' + info[0]) +
      ' · ' +
      link(history.terms, 'CC BY-SA 4.0') +
      '</small></p>' +
      (street.includes(o)
        ? '<p><a href="../../' + streetPath + '">Все дома на проспекте Революции</a></p>'
        : '');
    paths.set(o.id, path);
    pages.set(path + 'index.html', page(path, title, timeline[0].text, text));
  }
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
        '</ul><small>Адреса по материалам Викигида · ' +
        link(history.terms, 'CC BY-SA 4.0') +
        '</small>' +
        refs([...new Set(street.map((o) => history.editions[o.src]))])
    )
  );
  const pathsToIndex = ['', streetPath, ...paths.values()];
  pages.set(
    'sitemap.xml',
    '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      pathsToIndex.map((path) => '<url><loc>' + domain + path + '</loc></url>').join('') +
      '</urlset>'
  );
  return pages;
}
