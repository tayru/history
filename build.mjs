import photoExpansion from './data/empire/photo-expansion.json' with { type: 'json' };
import { municipalPhotos } from './municipal-photos.mjs';
import { readDetails } from './catalogue-details.mjs';
import { cityName } from './src/cityNames.mjs';
import { streetNamesFor } from './src/imperialStreets.mjs';
import { oldNamesIndex } from './src/address.mjs';
import { archiveCredit } from './src/photoCredits.mjs';
import { mapFiles } from './mapFiles.mjs';
import { attachDetails } from './src/empireDetails.mjs';
import { regionalMedia } from './regional-media.mjs';
import { transportJSON } from './transport.mjs';
import { permissionsFor } from './regional-access.mjs';
import { readingPages } from './pages.mjs';
import { streetLines } from './src/streetLines.mjs';
import { dirname } from 'node:path';
import { inventory, publicCredits, digest } from './media-inventory.mjs';
import { checkPublicDomain, checkWebTree, useExternalLinks } from './public-rights.mjs';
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
// These source files belong to the detailed catalogue, including embedded pictures.
data.research = Object.fromEntries(
  ['multi-dates', 'temple-links', 'stories', 'registry', 'galleries', 'research', 'imperial-photos'].map(
    (name) => [name, json(name)]
  )
);
for (const name of ['dates', 'additions'])
  data.research[name] = JSON.parse(read('src/' + name + '.json', 'utf8'));
const expected = new Set(['index.html']);
let shell = data;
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
const { main, extra: moreMedia, withheld } = regionalMedia(index, linked);
data.empireMedia = main;
const municipalIds = new Set();
data.images = Object.fromEntries(
  Object.entries(index).map(([name, id]) => [name, image('images/' + id)])
);
for (const { id, file, bytes, p } of municipalPhotos()) {
  municipalIds.add(id);
  if (web || local) {
    const url = (local ? 'atlas-files/' : '') + file;
    const dest = (local ? 'dist/' : 'dist/web/') + url;
    mkdirSync(dirname(dest), { recursive: true });
    write(dest, bytes);
    if (web) expected.add(file);
    data.images[file] = url;
  } else data.images[file] = 'data:image/jpeg;base64,' + bytes.toString('base64');
  data.licenses += '\n\n' + [id, p.author, p.source, p.license, p.licenseUrl, p.terms, p.changes].join(' · ');
}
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
// The common help and licensing dialogs must not fetch the city database.
data.pilotInfo = {
  count: catalog.length,
  transport: data.pictures[1989].source,
  city: data.history.license,
  area: data.region.license,
  terms: data.history.terms,
  locations: data.region.locurl,
  references: [
    ...Object.values(data.history.library),
    ...Object.values(data.history.editions),
    ...Object.values(data.region.editions),
  ],
};
// Keep a small, rights-filtered comparison index available outside the pilot.
// The offline edition uses the existing photo map so large data URLs are never duplicated.
const detailsForPair = readDetails();
const mappedPilot = new Set(
  JSON.parse(gunzipSync(read('data/empire/36.gz')))
    .filter((row) => row[4].length || detailsForPair[row[0]]?.pt)
    .map((row) => row[0])
);
data.cityPairs = Object.entries(data.photos.pairs).map(([id, [a, b, note]]) => {
  const place = data.photos.places[Number(id)];
  const o = catalog.find((item) => item.photo === Number(id));
  function frame(index) {
    const f = place.frames[index];
    const [author, license, terms] = archiveCredit(f, data.photos.credits);
    const picture = data.pictures[f[0]];
    if (!picture || !author || !license) throw Error('Нет сведений о кадре сравнения ' + id);
    return {
      pic: f[0],
      url: picture.source,
      src: web ? picture.url : undefined,
      year: f[2],
      author,
      license,
      terms,
    };
  }
  const shared = mappedPilot.has(o?.reg);
  return {
    id: 'vrn-' + id,
    city: 'Воронеж',
    region: '36',
    title: place.title,
    note,
    reg: shared ? o.reg : undefined,
    pilot: o?.id,
    before: frame(a),
    after: frame(b),
  };
});
// Reuse existing album and collection credits. The offline atlas resolves the
// two IDs at startup rather than embedding a second copy of either image.
for (const [placeId, oldId, newId, note] of json('pilot-comparisons')) {
  const place = data.photos.places[placeId];
  const item = catalog.find((o) => o.photo === placeId);
  const frame = place.frames.find((f) => f[0] === oldId);
  const recent = data.collection[item.id]?.find((i) => i.file === newId && !i.context);
  if (!frame || !recent) continue;
  const [author, license, terms] = archiveCredit(frame, data.photos.credits);
  const pic = data.pictures[oldId];
  if (!recent.date || !pic?.source || !author || !license) throw Error('Проверить пару ' + placeId);
  data.cityPairs.push({
    id: 'vrn-' + placeId,
    city: 'Воронеж',
    region: '36',
    title: place.title,
    note,
    pilot: item.id,
    reg: mappedPilot.has(item.reg) ? item.reg : undefined,
    before: {
      pic: oldId,
      url: pic.source,
      src: web ? pic.url : undefined,
      year: frame[2],
      author,
      license,
      terms,
    },
    after: {
      collection: newId,
      url: recent.url,
      src: web ? recent.src : undefined,
      year: recent.date,
      author: recent.author,
      license: recent.license,
      terms: recent.terms,
    },
  });
}
// Only publish checked, reader-facing facts. Catalogue leads stay in the editorial ledger.
// The old and current views show the square from different positions.
{
  const pilot = '3640128000';
  const frame = (id) => {
    const item = data.collection[pilot]?.find((x) => x.file === id && !x.context);
    if (!item?.date || !item.author || !item.url || !item.license) return;
    return {
      collection: id,
      url: item.url,
      src: web ? item.src : undefined,
      year: item.date,
      author: item.author,
      license: item.license,
      terms: item.terms,
    };
  };
  const before = frame('15924456'),
    after = frame('58968544');
  if (before && after)
    data.cityPairs.push({
      id: 'vrn-university',
      city: 'Воронеж',
      region: '36',
      pilot,
      before,
      after,
      adjacent: true,
      title: 'От Митрофановского монастыря к Университетской площади',
      note: 'На открытке за торговыми рядами видны купола и колокольня монастыря. На месте монастырского комплекса стоит главный корпус ВГУ. Площадь снята с разных сторон.',
    });
}
const pairFrames = new Map(json('city-pairs').map((p) => ['city:' + p.id, p.before]));
const localFrames = json('pd-review');
data.cardNotes = {};
for (const [id, entry] of Object.entries(json('card-provenance'))) {
  const local = localFrames[id];
  const frame = pairFrames.get(id);
  const source = frame?.url || data.pictures[id.split('.')[0]]?.source || local?.source;
  if (
    !source ||
    (frame || local)?.revision !== entry.revision ||
    (local && local.originalSha1 !== entry.originalSha1)
  )
    throw Error('Проверить подпись ' + id);
  const { note, url, label } = entry;
  if (note) data.cardNotes[source] = { note, url, label };
}
const dev = process.argv.includes('--dev');
// Resolve old street names once at build time. Keep reference identity across
// records, which is also how the map recognises a street shared by a cluster.
const former = oldNamesIndex(json('old-streets'));
const namesIndex = new Map();
data.formerIndex = [];
function nameRef(item) {
  if (!namesIndex.has(item)) {
    namesIndex.set(item, data.formerIndex.length);
    data.formerIndex.push(item);
  }
  return namesIndex.get(item);
}
const nationwide = [];
const walkStops = new Set(json('city-walks').flatMap((w) => w.stops.map((o) => o.reg)));
data.walkPreview = [];
const details = detailsForPair;
for (const [id] of json('empire/index')) {
  const regionPath = 'regions/' + id + '/map.gz';
  const geometry = read('data/region-maps/' + id + '.gz');
  if (web || dev) {
    const dir = web ? 'dist/web/' : 'dist/';
    mkdirSync(dir + 'regions/' + id, { recursive: true });
    write(dir + regionPath, geometry);
    if (web) expected.add(regionPath);
  } else (data.regionShapes ??= {})[id] = geometry.toString('base64');
  const file = 'empire/' + id + '.gz',
    rows = JSON.parse(gunzipSync(read('data/' + file))).map((row) => {
      municipalIds.delete(row[0]);
      const meta = moreMedia.get(row[0]);
      if (meta) moreMedia.delete(row[0]);
      const result = attachDetails(row, id, meta, details[row[0]]);
      const frame = photoExpansion[row[0]];
      if (frame?.depictedPart && meta?.[0] === frame.file) result[9].depictedPart = frame.depictedPart;
      if (withheld.has(row[0])) result[9].photoSource = withheld.get(row[0]);
      if (walkStops.has(result[0])) data.walkPreview.push([result[0], result[4], result[8]]);
      const town = cityName(id, result[3], result[4]);
      const streets = streetNamesFor(id, result[3], result[4], former);
      if (town) result[9].townRef = nameRef(town);
      if (streets.length) result[9].streetRefs = streets.map(nameRef);
      return result;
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
  if (municipalIds.size || moreMedia.size) throw Error('Фото без объекта');
  // Fit the initial viewport before the browser finishes unpacking the catalogue.
  const positions = nationwide.filter((r) => r[4].length).map((r) => r[4]);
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
const audit = json('source-audit');
if (!local) checkPublicDomain(reviewed, audit.evidence);
{
  if (!web) data.cityScans = {};
  const planEvidence = json('city-plans-evidence');
  if (web) mkdirSync('dist/web/plans', { recursive: true });
  for (const plan of json('city-plans')) {
    const evidence = planEvidence[plan.region];
    if (
      !evidence ||
      evidence.source !== plan.url ||
      !evidence.revision ||
      !evidence.basis ||
      !evidence.checked ||
      evidence.linkOnly !== !plan.image
    )
      throw Error('Проверьте источник плана ' + plan.region);
    if (evidence.linkOnly) continue;
    const png = plan.format === 'png';
    const dest = 'plans/' + plan.region + (png ? '.png' : '.jpg');
    const copy = read('data/' + dest);
    if (
      plan.license !== 'Public domain' ||
      (png ? copy.readUInt32BE(0) !== 0x89504e47 : copy.readUInt16BE(0) !== 0xffd8) ||
      plan.image !== evidence.original ||
      !evidence.templates.some(
        (t) =>
          /^PD-old(?:-|$)/i.test(t) ||
          (t === 'PD-Russia-1996' &&
            plan.url === 'https://commons.wikimedia.org/wiki/File:1903_Saratov.png' &&
            evidence.originalSha1 === '90d4f3d857609aceae1f4b3322ecfa0397ae489d')
      ) ||
      !/^[a-f0-9]{40}$/.test(evidence.originalSha1) ||
      createHash('sha256').update(copy).digest('hex') !== evidence.copySha256 ||
      (!evidence.preview && createHash('sha1').update(copy).digest('hex') !== evidence.originalSha1)
    )
      throw Error('Требуется проверка прав на план ' + plan.city);
    if (web) {
      expected.add(dest);
      write('dist/web/' + dest, copy);
    } else
      data.cityScans[plan.region] =
        (png ? 'data:image/png;base64,' : 'data:image/jpeg;base64,') + copy.toString('base64');
  }
}
if (web) {
  const csv = read('data/CREDITS.csv', 'utf8').replaceAll('\r\n', '\n');
  if (
    audit.creditsSha256 !== digest(csv) ||
    audit.evidence.length !== csv.trim().split('\n').length - 1 ||
    audit.evidence.some(
      (v) => !v.revision || !v.checked || !v.license || !v.originalSha1 || v.objectWarning
    )
  )
    throw Error('Реестр изменён или неполон. Выполните npm run audit:sources и проверьте расхождения.');
  // These public files travel with the exact build they describe. No internal notes or grants.
  const sourceRows = audit.evidence.map(({ file, checked, revision, originalSha1, license }) => ({
    file,
    checked,
    revision,
    originalSha1,
    license,
  }));
  for (const [file, contents] of [
    ['CREDITS.csv', csv],
    ['osm-points.json', read('data/empire/osm-points.json', 'utf8')],
    ['sources.json', JSON.stringify({ creditsSha256: audit.creditsSha256, evidence: sourceRows })],
  ]) {
    expected.add(file);
    write('dist/web/' + file, contents);
  }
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
  // Keep the national catalogue independent of the pilot. Only carry cross-links,
  // verified direct photographs and short stories for records shared by both catalogues.
  const numbers = new Set(nationwide.map((row) => row[0]));
  const bridge = catalog
    .filter((o) => numbers.has(o.reg))
    .map(({ id, reg }) => ({
      id,
      reg,
      story: data.research.stories[id],
      items: data.collection[id]?.filter((item) => !item.context),
    }));
  const {
    walkPreview,
    pilotInfo,
    icons,
    licenses,
    empireMedia,
    images,
    initialExtent,
    formerIndex,
    cityPairs,
    ...pilot
  } = data;
  const cardNotes = {};
  for (const { url } of [...pairFrames.values(), ...cityPairs.map((p) => p.before)]) {
    if (pilot.cardNotes[url]) {
      cardNotes[url] = pilot.cardNotes[url];
      delete pilot.cardNotes[url];
    }
  }
  const bytes = gzipSync(JSON.stringify(pilot), { level: 8 });
  const revision = digest(bytes).slice(0, 16);
  const archive = 'voronezh.gz';
  shell = {
    cardNotes,
    walkPreview,
    pilotInfo,
    icons,
    licenses,
    empireMedia,
    images,
    initialExtent,
    formerIndex,
    cityPairs,
    bridge,
    archive: archive + '?v=' + revision,
  };
  expected.add(archive);
  write('dist/web/' + archive, bytes);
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
    __PUBLISHED__: JSON.stringify(web),
    __HAS_LIBRE__: JSON.stringify(web && existsSync('experiments/maplibre/dist/earth.pmtiles')),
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
  '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#113f38"><title>Исторический атлас России</title>' +
  (web
    ? `<script>{
        const p = new URLSearchParams(location.hash.slice(1));
        const code = p.get("region") || "all";
        if (p.has("place") || location.hash === "#voronezh" || location.hash === "#old-voronezh" ||
            new URLSearchParams(location.search).has("plans")) {
          const preload = document.createElement("link");
          preload.rel="preload";preload.as="fetch";preload.crossOrigin="anonymous";
          preload.href=${JSON.stringify(shell.archive)};document.head.append(preload);
        }
        if (!new URLSearchParams(location.search).has("plans") &&
            p.get("view") !== "plans" && p.get("view") !== "compare" && !(p.get("view")==="walks" && code==="all" && !p.has("tour")) && (!location.hash || p.has("region")) &&
            ${JSON.stringify(['all', ...json('empire/index').map(([id]) => id)])}.includes(code)) {
          const preload = document.createElement("link");
          preload.rel="preload";preload.as="fetch";preload.crossOrigin="anonymous";
          preload.href="empire/"+code+".gz";document.head.append(preload);
        }
      }</script>`
    : '');
const payload =
  '</head><body><div id="root"></div>' +
  (web
    ? '<noscript><a href="regions/">Регионы</a> · <a href="streets/bolshaya-dvoryanskaya/">Большая Дворянская и проспект Революции</a></noscript>'
    : '') +
  '<script type="application/json" id="data">' +
  JSON.stringify(shell).replaceAll('<', '\\u003c') +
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
