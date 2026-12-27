// Run after node build.mjs --web --voronezh. Keep this editorial report outside the site.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { prepareCatalogue } from './src/catalogue.mjs';
import { publicationGaps } from './src/catalogVisibility.mjs';
import { hasPhotoSource } from './src/photoSources.mjs';

const root = 'dist/voronezh/';
const html = readFileSync(root + 'index.html', 'utf8');
const shell = JSON.parse(html.split('id="data">')[1].split('</script>')[0]);
const archive = JSON.parse(gunzipSync(readFileSync(root + 'voronezh.gz')));
const { fullCatalog, cat } = prepareCatalogue(archive, shell.images);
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
  'Областной каталог', 'Номер ЕГРОКН',
];
function quote(value) {
  const text = String(value ?? '').replace(/[\r\n]+/g, ' ').trim();
  return '"' + (/^[=+@-]/.test(text) ? "'" : '') + text.replaceAll('"', '""') + '"';
}
const table = [fields, ...rows.map(({ o, gaps, area }) => [
  gaps.length ? 'Скрыт' : 'Показан', gaps.length, gaps.map((k) => labels[k]).join(' · '),
  o.id, o.title, area, o.town ?? 'Воронеж', o.address, o.year,
  o.dates.filter((d) => !d.era).map((d) => d.date).join(', '), o.lat, o.lon,
  gaps.includes('coordinates') ? '' : ({ yes: 'Точные', no: 'Приблизительные' }[o.precise] || 'Неизвестна'),
  o.hasPicture ? 'Встроенное фото' : hasPhotoSource(o) ? 'Только ссылка' : 'Нет',
  o.preview?.url, o.preview?.credit?.[0], o.preview?.credit?.[1], o.story?.url, o.regionUrl, o.reg,
])];
const csv = table.map((row) => row.map(quote).join(';')).join('\r\n');
writeFileSync('dist/atlas-visibility.csv', '\uFEFF' + csv + '\r\n');
console.log({ total: rows.length, visible: cat.length, hidden: rows.length - cat.length });
for (const [key, label] of Object.entries(labels)) {
  const matching = rows.filter(({ gaps }) => gaps.includes(key));
  console.log(label, matching.length, '· единственный пробел', matching.filter(({ gaps }) => gaps.length === 1).length);
}
