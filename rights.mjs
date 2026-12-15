import { canEmbedArticle } from './regional-access.mjs';
import { recordPhotos } from './src/sharedHouses.mjs';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const load = (k) => JSON.parse(readFileSync(k + '.json', 'utf8'));
const data = (k) => load('data/' + k);
const out = 'dist/rights/';
const items = [...data('history').catalog, ...data('region').catalog];
const catalog = new Map(items.map((o) => [o.id, o]));
const credits = data('photos'),
  sup = data('supplement'),
  index = data('image-index'),
  names = data('names');
const regional = data('heritage'),
  collection = data('collection'),
  extra = data('past-extra'),
  parts = data('research').ensembles;
const photos = new Map(),
  local = new Set(),
  additions = load('src/additions');
const wiki = 'https://commons.wikimedia.org/wiki/File:';
const fileUrl = (name, base = wiki) => base + encodeURIComponent(name.replaceAll(' ', '_'));
const link = (k) => 'https://denisbrudanin.ru/history/#place=' + k;
const status = (l) =>
  l === 'Public domain'
    ? 'Общественное достояние по источнику'
    : /^(CC BY(-SA)? [234]\.0|CC0)$/.test(l)
      ? 'Открытая лицензия по метаданным'
      : 'Проверить условия';
function add(
  file,
  id,
  url,
  author = '',
  license = '',
  terms = '',
  mode = 'В атласе',
  caption = '',
  direct = true
) {
  assert.ok(!id || catalog.has(id), String(id));
  assert.ok(url.startsWith('https://'), file);
  if (
    file.startsWith('images/') &&
    file.endsWith('.jpg') &&
    existsSync('data/' + file.slice(0, -4) + '.png')
  )
    file = file.slice(0, -4) + '.png';
  const record = photos.get(file) || {
    file,
    ids: new Set(),
    url,
    author,
    license,
    terms,
    mode,
    caption,
  };
  assert.equal(record.url, url, file);
  if (id) record.ids.add(id);
  if (direct && id && mode === 'В атласе') local.add(id);
  photos.set(file, record);
}
for (const o of items) {
  for (const obj of [o, ...(parts[o.id] || []).map((x) => catalog.get(x.id))]) {
    if (!obj.image) continue;
    const n = obj.image,
      [author, license, terms, title] = sup.meta[n];
    add(
      'images/' + index[n] + '.jpg',
      o.id,
      fileUrl(n, sup.localFiles.includes(n) ? 'https://ru.wikivoyage.org/wiki/Файл:' : wiki),
      author,
      license,
      terms,
      undefined,
      title
    );
  }
  for (const v of recordPhotos(collection, o.id))
    add(
      'collection/' + v.file + '.jpg',
      o.id,
      v.url,
      v.author,
      v.license,
      v.terms,
      undefined,
      v.title,
      !v.context
    );
}
for (const [id, list] of Object.entries(additions))
  for (const [i, v] of list.entries())
    add('embedded/' + id + '-' + i, id, v.url, v.author, v.license, v.terms, undefined, v.title);
function frame(id, key, title, override) {
  const [a, l] = credits.credits[id] || [];
  const label =
    l === 'pd' ? 'Public domain' : l === 'zero/1.0' ? 'CC0' : 'CC ' + l?.replace('/', ' ').toUpperCase();
  const info = override || [
    a,
    label,
    l === 'pd'
      ? ''
      : 'https://creativecommons.org/' +
        (l?.startsWith('zero') ? 'publicdomain/' : 'licenses/') +
        l +
        '/',
  ];
  assert.ok(info[0] && info[1], String(id));
  add(id + '.jpg', key, fileUrl(names[id].slice(5)), ...info, undefined, title);
}
credits.places.forEach((p, i) => {
  const ids = items.filter((o) => o.photo === i).map((o) => o.id);
  for (const f of p.frames) for (const id of ids.length ? ids : ['']) frame(f[0], id, f[3]);
});
for (const f of sup.extra) frame(f[0], f[5], f[3], f.slice(6, 9));
for (const id of [1694, 1760, 1773, 1774, 1866, 1871, 1910, 1989]) {
  const a =
    { 1760: 'М. Еремковский', 1871: 'А. А. Ильин', 1989: 'Антон Буслов' }[id] || 'Автор неизвестен';
  frame(id, '', names[id].slice(5), [
    a,
    id === 1989 ? 'CC BY-SA 3.0' : 'Public domain',
    id === 1989 ? 'https://creativecommons.org/licenses/by-sa/3.0/' : '',
  ]);
}
const base = 'https://vrn-heritage.ru/wp-content/themes/heritage/places_page/mainTemplate.php?q=';
for (const [id, h] of Object.entries(regional))
  for (const [name, year] of h.images)
    add(
      'VrnHeritage/' + name + '.jpg',
      id,
      base + h.id,
      '',
      '',
      '',
      canEmbedArticle(h.id) ? 'Показ с сайта источника и закрытая копия' : 'Ссылка и закрытая копия',
      year
    );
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
  ],
];
const authors = new Map();
const evidence = existsSync('rights-local.json') ? load('rights-local') : {};
for (const v of photos.values()) {
  const path = (v.mode === 'В атласе' ? 'data/' : '../../outputs/') + v.file;
  const embedded = v.file.startsWith('embedded/');
  const bytes = embedded
    ? Buffer.from(additions[[...v.ids][0]][v.file.split('-').at(-1)].src.split(',')[1], 'base64')
    : existsSync(path)
      ? readFileSync(path)
      : null;
  if (v.mode === 'В атласе') assert.ok(bytes?.length, path);
  const hash = bytes ? createHash('sha256').update(bytes).digest('hex') : '';
  const note = evidence[v.file];
  if (note)
    assert.ok(
      note.url === v.url && hash && hash === note.sha256 && note.date && note.proof,
      'Нужно обновить сверку ' + v.file
    );
  if (note?.author) v.author = note.author;
  const state =
    note?.status || (v.mode === 'В атласе' ? status(v.license) : 'Нет подтверждения на публикацию');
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
  ]);
  if (v.author && v.author !== 'Автор неизвестен') {
    const set = authors.get(v.author) || new Set();
    set.add(decodeURIComponent(v.url).replaceAll('_', ' '));
    authors.set(v.author, set);
  }
}
for (const k in evidence) assert.ok(photos.has(k), k);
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
