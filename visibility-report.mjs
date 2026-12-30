// Run after node build.mjs --web --voronezh. Keep this editorial report outside the site.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { prepareCatalogue } from './src/catalogue.mjs';
import { publicationGaps } from './src/catalogVisibility.mjs';
import { hasPhotoSource } from './src/photoSources.mjs';

// Pass the directory printed by regional-photos.mjs to audit the actual release.
const edition = process.argv[2];
if (edition && !/^regional-site-[a-zA-Z0-9_-]+$/.test(edition))
  throw Error('Укажите имя папки regional-site-… из dist');
const root = 'dist/' + (edition || 'voronezh') + '/';
const html = readFileSync(root + 'index.html', 'utf8');
const shell = JSON.parse(html.split('id="data">')[1].split('</script>')[0]);
const archive = JSON.parse(gunzipSync(readFileSync(root + 'voronezh.gz')));
const { fullCatalog, cat } = prepareCatalogue(archive, shell.images);
if (edition && archive.regionalPhotos !== true) throw Error('В сборке нет областного фотоархива');
const visible = new Set(cat.map(o => o.id));
const exhibits = new Map(cat.flatMap((host) => (host.exhibits || []).map((e) => [e.id, host.id])));
if (cat.length !== shell.pilotInfo.count) throw Error('Пересоберите региональный атлас перед выгрузкой');

const labels = {
  coordinates: 'Нет координат',
  approximate: 'Приблизительные координаты',
  precision: 'Не указана точность координат',
  date: 'Нет датировки',
  period: 'Эпоха не определена для одной или нескольких дат',
  photo: 'Нет встроенного фото',
  credit: 'Неполная подпись или нет источника фотографии',
  story: 'Нет справки с источником',
};
const rows = fullCatalog.map((o) => ({
  o, gaps: publicationGaps(o), area: o.town === undefined ? 'Воронеж' : o.district,
}));
// List the smallest editorial fixes first. Keep visible records for reconciliation.
rows.sort((a, b) => (a.gaps.length || Infinity) - (b.gaps.length || Infinity) ||
  a.area.localeCompare(b.area, 'ru') || a.o.title.localeCompare(b.o.title, 'ru'));
const fields = [
  'Статус', 'Число пробелов', 'Что уточнить', 'ID атласа', 'Название', 'Территория',
  'Населённый пункт', 'Адрес', 'Датировка', 'Спорные даты', 'Широта', 'Долгота',
  'Точность', 'Фотографии', 'Источник обложки', 'Автор', 'Лицензия', 'Источник справки',
  'Областной каталог', 'Номер ЕГРОКН', 'Карточка музея', 'Карточка некрополя',
];
function quote(value) {
  const text = String(value ?? '').replace(/[\r\n]+/g, ' ').trim();
  return '"' + (/^[=+@-]/.test(text) ? "'" : '') + text.replaceAll('"', '""') + '"';
}
const table = [fields, ...rows.map(({ o, gaps, area }) => [
  exhibits.has(o.id) ? 'В карточке музея' : o.burialAt ? 'В карточке некрополя' : visible.has(o.id) ? 'Показан' : 'Скрыт',
  gaps.length, gaps.map((k) => labels[k]).join(' · '),
  o.id, o.title, area, o.town ?? 'Воронеж', o.address, o.year,
  o.dates.filter((d) => !d.era).map((d) => d.date).join(', '), o.lat, o.lon,
  gaps.includes('coordinates') ? '' : ({ yes: 'Точные', no: 'Приблизительные' }[o.precise] || 'Неизвестна'),
  o.hasPicture ? 'Встроенное фото' : hasPhotoSource(o) ? 'Только ссылка' : 'Нет',
  o.preview?.url, o.preview?.credit?.[0], o.preview?.credit?.[1], o.story?.url, o.regionUrl, o.reg, o.exhibitAt, o.burialAt,
])];
function writeTable(name, entries) {
  const csv = entries.map((row) => row.map(quote).join(';')).join('\r\n');
  writeFileSync('dist/' + (edition ? 'regional-' : '') + name + '.csv', '\uFEFF' + csv + '\r\n');
}
writeTable('atlas-visibility', table);

// Editorial leads only. Never count nearby views or use a link as permission to publish.
function leads(o) {
  return [...new Set([
    o.story?.photoLink,
    ...o.pastIds.map((id) => 'https://pastvu.com/p/' + id),
    ...(o.imperialPhotos || []).map((p) => p.url),
    ...(o.templeLinks || []).map((p) => p.url),
    o.domophotoBuilding && 'https://domophoto.ru/building/' + o.domophotoBuilding + '/',
    o.gallery && 'https://sobory.ru/article/?object=' + o.gallery,
    o.story?.photoReport?.url,
    o.story?.sourceHasPhoto && o.story.url,
    o.regionUrl,
    ...(o.externalPhotos || []).map(([, url]) => url),
  ].filter((url) => /^https?:\/\//.test(url)))];
}
const pending = rows.filter(({ o, gaps }) =>
  !o.exhibitAt && gaps.length === 1 && gaps[0] === 'photo'
).map(({ o, area }) => ({ o, area, links: leads(o) }));
console.log('Только без фотографии', pending.length, '· со ссылками', pending.filter(p => p.links.length).length);
const maxLinks = Math.max(0, ...pending.map(({ links }) => links.length));
writeTable('atlas-photo-queue', [
  ['ID атласа', 'Название', 'Территория', 'Населённый пункт', 'Адрес', 'Датировка', 'Номер ЕГРОКН',
    'Широта', 'Долгота', 'Проверить до публикации', 'Число ссылок',
    ...Array.from({ length: maxLinks }, (_, i) => 'Источник для проверки ' + (i + 1))],
  ...pending.map(({ o, area, links }) => [
    o.id, o.title, area, o.town ?? 'Воронеж', o.address, o.year, o.reg, o.lat, o.lon,
    [links.length ? 'Сверить объект, автора и условия использования' : 'Найти фото с подтверждёнными правами',
      o.epochs.includes('Революция') && 'Уточнить смысл даты 1917–1922 годов'].filter(Boolean).join(' · '),
    links.length, ...links, ...Array(maxLinks - links.length).fill(''),
  ]),
]);
const burials = rows.filter(({ o }) => o.burialAt).length;
console.log({ total: rows.length, visible: cat.length, exhibits: exhibits.size, burials, hidden: rows.length - cat.length - exhibits.size - burials });
for (const [key, label] of Object.entries(labels)) {
  const matching = rows.filter(({ gaps }) => gaps.includes(key));
  console.log(label, matching.length, '· единственный пробел', matching.filter(({ gaps }) => gaps.length === 1).length);
}
