import { mapFiles } from './mapFiles.mjs';
import { attachDetails } from './src/empireDetails.mjs';
import { additionalMedia } from './empire-import.mjs';
import { empireMedia } from './empire-media.mjs';
import { transportJSON } from './transport.mjs';
import { permissionsFor } from './regional-access.mjs';
import { readingPages } from './pages.mjs';
import { streetLines } from './src/streetLines.mjs';
import { dirname } from 'node:path';
import { inventory, publicCredits, digest } from './media-inventory.mjs';
import { checkWebTree, useExternalLinks } from './public-rights.mjs';
import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync, deflateRawSync } from 'node:zlib';
import { build, context } from 'esbuild';
import { readFileSync as read, writeFileSync as write, mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const json = (name) => JSON.parse(read('data/' + name + '.json', 'utf8'));
const data = Object.fromEntries(
  [
    'photos',
    'history',
    'region',
    'geo',
    'reg_base',
    'icons',
    'relations',
    'descriptions',
    'supplement',
    'collection',
    'heritage',
    'nearby',
    'past-matches',
    'past-extra',
  ].map((k) => [k, json(k)])
);
data.geo.streetGeometry = json('street-geometry');
data.geo.streetLines = streetLines(json('old-streets'), [
  ...data.geo.labels,
  ...data.geo.streetGeometry.features.map((f) => f.label),
]);
// Separate compressed blocks keep the atlas offline while decoding only the current viewport.
data.geo.blocks = Object.fromEntries(
  Object.entries({ ...json('metro'), ...json('area') }).map(([key, tile]) => [
    key,
    deflateRawSync(JSON.stringify(tile)).toString('base64'),
  ])
);
const index = json('image-index'),
  names = json('names');
const catalog = [...data.history.catalog, ...data.region.catalog];
if (new Set(catalog.map((o) => o.id)).size !== catalog.length) throw Error('Duplicate id');
for (const o of catalog)
  if (!data.descriptions[o.id] || (o.image && !index[o.image])) throw Error('Missing data for ' + o.id);
const web = process.argv.includes('--web');
const local = process.argv.includes('--personal');
if (local && (web || process.argv.includes('--dev'))) throw Error('Personal copies must remain offline');
const { photos: reviewed, linked } = inventory((k) => JSON.parse(read(k + '.json', 'utf8')));
if (!local) useExternalLinks(data, catalog, index);
const expected = new Set(['index.html']);
if (web) for (const dir of ['images', 'collection']) mkdirSync('dist/web/' + dir, { recursive: true });
// Only the web version fetches outlying neighbourhoods on demand.
if (web) {
  const groups = new Map();
  // Keep the 5 × 6 centre together so labels crossing a tile boundary remain intact.
  const { data: paths, labels } = data.geo;
  groups.set('centre', {
    core: deflateRawSync(JSON.stringify({ data: paths, labels })).toString('base64'),
  });
  delete data.geo.data;
  delete data.geo.labels;
  for (const [key, packed] of Object.entries(data.geo.blocks)) {
    const [i, j] = key.split(',').map(Number);
    const size = Math.abs(i) < 12 && Math.abs(j) < 16 ? 4 : 8;
    const group = key.startsWith('r')
      ? 'r' +
        key
          .slice(1)
          .split(',')
          .map((x) => Math.floor(x / 2))
          .join(',')
      : [size, Math.floor(i / size), Math.floor(j / size)].join(',');
    if (!groups.has(group)) groups.set(group, {});
    groups.get(group)[key] = packed;
  }
  mkdirSync('dist/web/tiles', { recursive: true });
  for (const group of groups.values()) {
    const content = 'document.currentScript.tiles=' + JSON.stringify(group) + ';';
    const path = 'tiles/' + createHash('sha256').update(content).digest('hex').slice(0, 20) + '.js';
    expected.add(path);
    write('dist/web/' + path, content);
    // Keep the complete tile manifest and preload the central overview for first paint.
    if ('r1247,679' in group) data.geo.preview = group;
    for (const key in group) data.geo.blocks[key] = path;
  }
}
if (local)
  for (const dir of ['images', 'collection', 'PastVu', 'VrnHeritage'])
    mkdirSync('dist/atlas-files/' + dir, { recursive: true });
function copyPersonal(folder, name) {
  if (!/^[0-9]+-[0-9]+$/.test(name)) throw Error('Incorrect image id');
  const file = folder + '/' + name + '.jpg',
    url = 'atlas-files/' + file;
  write('dist/' + url, read('../../outputs/' + file));
  return url;
}
const validIds = new Set(catalog.map((x) => x.id));
for (const [id, items] of Object.entries(data.collection)) {
  if (!validIds.has(id)) throw Error(id);
  for (const item of items) {
    if (!/^\d+$/.test(item.file) || !item.url.startsWith('https://commons.wikimedia.org/'))
      throw Error(item.file);
    item.src = image('collection/' + item.file);
  }
}
for (const [id, entry] of Object.entries(data.heritage)) {
  if (!validIds.has(id) || !Number.isInteger(entry.id) || !entry.images.length)
    throw Error('Invalid regional source ' + id);
  delete entry.copies;
  delete entry.liveCount;
  delete entry.permissions;
  if (local)
    entry.copies = entry.images.map(([name, year]) => [copyPersonal('VrnHeritage', name), year]);
  const permissions = web ? permissionsFor(entry.id) : [];
  if (permissions.length) entry.permissions = permissions;
  delete entry.images;
}
data.personal = {};
if (local)
  for (const [id, first] of Object.entries(data['past-matches']))
    for (const ref of [first, ...(data['past-extra'][id] || [])]) {
      if (!validIds.has(id) || !Number.isInteger(ref)) throw Error(id);
      data.personal[ref] = copyPersonal('PastVu', id + '-' + ref);
    }
const output = web ? 'dist/web/index.html' : local ? 'dist/Personal.html' : 'dist/Voronezh.html';
function image(path) {
  const png = existsSync('data/' + path + '.png');
  const filename = path + (png ? '.png' : '.jpg');
  if (!reviewed.has(filename) || (!local && linked[filename]))
    throw Error('Нет публичной записи о правах на ' + filename);
  expected.add(filename);
  const file = read((linked[filename] ? '../../outputs/limited/' : 'data/') + filename);
  reviewed.get(filename).hash = digest(file);
  if (web || local) {
    const url = (local ? 'atlas-files/' : '') + path + (png ? '.png' : '.jpg');
    write((local ? 'dist/' : 'dist/web/') + url, file);
    return url;
  }
  return 'data:image/' + (png ? 'png' : 'jpeg') + ';base64,' + file.toString('base64');
}
data.licenses =
  read('data/LICENSES.txt', 'utf8') +
  '\n\n' +
  ['react', 'react-dom', 'scheduler', 'fflate']
    .map((name) => name + '\n' + read('node_modules/' + name + '/LICENSE', 'utf8'))
    .join('\n\n');
data.empireMedia = empireMedia(json('empire/links'), index, linked);
data.images = Object.fromEntries(
  Object.entries(index).map(([name, id]) => [name, image('images/' + id)])
);
const ids = new Set([
  1694,
  1760,
  1773,
  1774,
  1866,
  1871,
  1910,
  1989,
  ...data.photos.places.flatMap((p) => p.frames.map((f) => f[0])),
  ...data.supplement.extra.map((f) => f[0]),
]);
data.pictures = Object.fromEntries(
  [...ids].map((id) => [
    id,
    {
      url: image(id),
      source:
        'https://commons.wikimedia.org/wiki/File:' +
        encodeURIComponent(names[id].slice(5).replaceAll(' ', '_')),
    },
  ])
);
const dev = process.argv.includes('--dev');
const nationwide = [];
const details = JSON.parse(gunzipSync(read('data/empire/details.json.gz')));
const moreMedia = additionalMedia(
  JSON.parse(gunzipSync(read('data/empire/commons.json.gz'))),
  linked,
  json('empire/links')
);
for (const [id] of json('empire/index')) {
  const file = 'empire/' + id + '.gz',
    rows = JSON.parse(gunzipSync(read('data/' + file))).map((row) => {
      const meta = moreMedia.get(row[0]);
      if (meta) moreMedia.delete(row[0]);
      return attachDetails(row, id, meta, details[row[0]]);
    }),
    bytes = gzipSync(JSON.stringify(rows));
  if (web || dev) {
    const dir = web ? 'dist/web/' : 'dist/';
    mkdirSync(dir + 'empire', { recursive: true });
    write(dir + file, bytes);
    nationwide.push(...rows);
    if (web) expected.add(file);
  } else (data.empire ??= {})[id] = bytes.toString('base64');
}
if (web || dev) {
  if (moreMedia.size) throw Error('Фото без объекта');
  // Fit the initial viewport before the browser finishes unpacking the catalogue.
  const positions = nationwide.filter((r) => r[8] && r[4].length).map((r) => r[4]);
  if (positions.length) {
    const xs = positions.map(([x]) => (x < 0 ? x + 360 : x)),
      ys = positions.map(([, y]) => y);
    data.initialExtent = [
      [Math.min(...xs), Math.min(...ys)],
      [Math.max(...xs), Math.max(...ys)],
    ];
  }
  const path = 'empire/all.gz';
  write((web ? 'dist/web/' : 'dist/') + path, gzipSync(JSON.stringify(nationwide)));
  if (web) expected.add(path);
}
for (const [file, record] of reviewed)
  if (record.mode === 'В атласе' && !file.startsWith('embedded/') && !expected.has(file))
    throw Error('Файл из реестра не вошёл в сборку · ' + file);
if (web) {
  const audit = json('source-audit');
  const csv = read('data/CREDITS.csv', 'utf8').replaceAll('\r\n', '\n');
  if (
    audit.creditsSha256 !== digest(csv) ||
    audit.evidence.length !== csv.trim().split('\n').length - 1 ||
    audit.evidence.some((v) => !v.revision || !v.checked || !v.license || !v.originalSha1)
  )
    throw Error('Реестр изменён или неполон. Выполните npm run audit:sources и проверьте расхождения.');
  if (read('transport-1989.geojson', 'utf8').replaceAll('\r\n', '\n') !== transportJSON)
    throw Error('Обновите геометрию командой npm run transport');
  for (const [file, contents] of readingPages(data)) {
    expected.add(file);
    mkdirSync(dirname('dist/web/' + file), { recursive: true });
    write('dist/web/' + file, contents);
  }
  if (existsSync('experiments/maplibre/dist/earth.pmtiles')) {
    for (const [file, source] of Object.entries(mapFiles)) {
      expected.add(file);
      write('dist/web/' + file, read(source));
    }
  }
  checkWebTree('dist/web', expected);
  if (publicCredits(reviewed) !== read('data/CREDITS.csv', 'utf8').replaceAll('\r\n', '\n'))
    throw Error(
      'Изменились файлы или подписи. Сверьте права и обновите таблицу командой npm run credits.'
    );
}
const opts = {
  absWorkingDir: process.cwd(),
  entryPoints: ['src/main.jsx'],
  bundle: true,
  loader: { '.png': 'dataurl' },
  jsx: 'automatic',
  outfile: 'dist/app.js',
  minify: !dev,
  define: {
    __YA_KEY__: JSON.stringify(
      web
        ? process.env.YANDEX_MAPS_KEY ||
            (existsSync('.env.yandex.local') ? read('.env.yandex.local', 'utf8').trim() : '')
        : ''
    ),
    'process.env.NODE_ENV': JSON.stringify(dev ? 'development' : 'production'),
  },
};
mkdirSync('dist', { recursive: true });
const head =
  '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#792234"><title>Воронеж и область · Исторический атлас</title>' +
  (web
    ? '<link rel="preload" href="empire/all.gz" as="fetch" crossorigin="anonymous"><link rel="preconnect" href="https://tile.openstreetmap.org">'
    : '');
const payload =
  '</head><body><div id="root"></div>' +
  (web
    ? '<noscript><a href="streets/bolshaya-dvoryanskaya/">Большая Дворянская и проспект Революции</a></noscript>'
    : '') +
  '<script type="application/json" id="data">' +
  JSON.stringify(data).replaceAll('<', '\\u003c') +
  '</script>';
if (dev) {
  write(
    'dist/index.html',
    head +
      '<link rel="stylesheet" href="app.css">' +
      payload +
      '<script src="app.js"></script></body></html>'
  );
  const ctx = await context(opts);
  await ctx.watch();
  const server = await ctx.serve({ servedir: 'dist', host: '127.0.0.1', port: 5173 });
  console.log('http://127.0.0.1:' + server.port);
} else {
  const { outputFiles } = await build({ ...opts, write: false });
  const get = (ext) => outputFiles.find((f) => f.path.endsWith(ext)).text;
  write(
    output,
    head +
      '<style>' +
      get('.css') +
      '</style>' +
      payload +
      '<script>' +
      get('.js').replace(/<\/script/gi, '<\\/script') +
      '</script></body></html>'
  );
  console.log(output, catalog.length, Object.keys(index).length, ids.size);
}
