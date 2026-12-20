import { permissionsFor } from './regional-access.mjs';
import { inventory, publicCredits, digest } from './media-inventory.mjs';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const load = (k) => JSON.parse(readFileSync(k + '.json', 'utf8'));
const data = (k) => load('data/' + k);
const out = 'dist/rights/';
const { catalog, photos, local, additions, add, linked } = inventory(load);
const regional = data('heritage'),
  extra = data('past-extra');
const link = (k) => 'https://denisbrudanin.ru/history/#place=' + k;
const status = (l) =>
  l === 'Public domain'
    ? 'Общественное достояние по источнику'
    : /^(CC BY(-SA)? (?:[234]\.0|2\.5)|CC0)$/.test(l)
      ? 'Открытая лицензия по метаданным'
      : l === 'Attribution'
        ? 'С указанием авторства по источнику'
        : 'Проверить условия';
const base = 'https://vrn-heritage.ru/wp-content/themes/heritage/places_page/mainTemplate.php?q=';
for (const [id, h] of Object.entries(regional))
  for (const [name, year] of h.images)
    add('VrnHeritage/' + name + '.jpg', id, base + h.id, '', '', '', 'Ссылка и закрытая копия', year);
for (const [id, n] of Object.entries(data('past-matches')))
  for (const ref of [n, ...(extra[id] || [])])
    add(
      'PastVu/' + id + '-' + ref + '.jpg',
      id,
      'https://pastvu.com/p/' + ref,
      '',
      '',
      '',
      'Ссылка и закрытая копия'
    );
const rows = [
  [
    'Файл',
    'ID мест',
    'Автор по источнику',
    'Лицензия',
    'Статус',
    'Показ',
    'Источник',
    'Условия',
    'Подпись или год',
    'SHA-256',
    'Дата сверки',
    'Подтверждение',
    'Проверить права на объект при ином использовании',
  ],
];
const authors = new Map();
const evidence = existsSync('rights-local.json') ? load('rights-local') : {};
for (const v of photos.values()) {
  const path =
    (v.mode === 'В атласе' ? 'data/' : linked[v.file] ? '../../outputs/limited/' : '../../outputs/') +
    v.file;
  const embedded = v.file.startsWith('embedded/');
  const bytes = embedded
    ? Buffer.from(additions[[...v.ids][0]][v.file.split('-').at(-1)].src.split(',')[1], 'base64')
    : existsSync(path)
      ? readFileSync(path)
      : null;
  if (v.mode === 'В атласе') assert.ok(bytes?.length, path);
  const hash = bytes ? digest(bytes) : '';
  if (v.mode === 'В атласе') v.hash = hash;
  const note = evidence[v.file];
  if (note)
    assert.ok(
      note.url === v.url && hash && hash === note.sha256 && note.date && note.proof,
      'Нужно обновить сверку ' + v.file
    );
  if (note?.author && v.mode !== 'В атласе') v.author = note.author;
  const state =
    linked[v.file]?.reason ||
    note?.status ||
    (v.mode === 'В атласе' ? status(v.license) : 'Нет подтверждения на публикацию');
  rows.push([
    v.file,
    [...v.ids].join(', '),
    v.author,
    v.license,
    state,
    v.mode,
    v.url,
    v.terms,
    v.caption,
    hash,
    note?.date,
    note?.proof,
    v.mode === 'В атласе' &&
    [...v.ids].some((k) => {
      const o = catalog.get(k);
      return o.kind === 'Монументы' || /памятник|бюст|скульптур|монумент/i.test(o.title);
    })
      ? 'Справочный контекст · проверка по названию или типу'
      : '',
  ]);
  if (v.author && v.author !== 'Автор неизвестен') {
    const set = authors.get(v.author) || new Set();
    set.add(decodeURIComponent(v.url).replaceAll('_', ' '));
    authors.set(v.author, set);
  }
}
for (const k in evidence) assert.ok(photos.has(k), k);
if (process.argv.includes('--credits')) writeFileSync('data/CREDITS.csv', publicCredits(photos));
function csv(name, values) {
  const cell = (x) =>
    '"' +
    String(x ?? '')
      .replace(/^([\s]*[=+@-])/, "'$1")
      .replaceAll('"', '""') +
    '"';
  writeFileSync(
    out + name + '.csv',
    '\uFEFF' + values.map((row) => row.map(cell).join(';')).join('\r\n') + '\r\n'
  );
}
mkdirSync(out, { recursive: true });
writeFileSync(out + 'covered.json', JSON.stringify([...local]));
csv('photos', rows);
csv('authors', [
  ['Автор по метаданным', 'Разных страниц источника', 'Пример'],
  ...[...authors].sort((a, b) => b[1].size - a[1].size).map(([a, s]) => [a, s.size, [...s][0]]),
]);
const list = Object.entries(regional).map(([k, h]) => {
  const o = catalog.get(k);
  return [
    k,
    o.title,
    o.town || (String(o.src).startsWith('r') ? '' : 'Воронеж'),
    o.address,
    o.reg,
    h.images.length,
    base + h.id,
    link(k),
    local.has(k) ? 'да' : 'нет',
    permissionsFor(h.id).length,
  ];
});
const header = [
  'ID',
  'Объект',
  'Населённый пункт',
  'Адрес',
  'ЕГРОКН',
  'Кадров по указателю',
  'Статья',
  'Атлас',
  'Фото объекта в публичной сборке',
  'Согласованных ссылок для показа в карточке',
];
csv('regional', [header, ...list]);
const queue = list.filter((x) => x[8] === 'нет').sort((a, b) => b[5] - a[5]);
csv('replace', [header, ...queue]);
console.log({
  files: photos.size,
  local: local.size,
  regional: list.length,
  replace: queue.length,
  checked: Object.keys(evidence).length,
});
