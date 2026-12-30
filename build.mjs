import photoExpansion from './data/empire/photo-expansion.json' with { type: 'json' };
import { municipalPhotos } from './municipal-photos.mjs';
import { bridgePhotos } from './src/sharedHouses.mjs';
import { publishedCatalogue } from './src/catalogue.mjs';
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
import { atlasRoot, readingPages, voronezhRoot } from './pages.mjs';
import { nekrasovSection } from './src/battleGeography.mjs';
import { streetLines } from './src/streetLines.mjs';
import { dirname } from 'node:path';
import { inventory, publicCredits, digest } from './media-inventory.mjs';
import { checkedSources, checkPublicDomain, checkWebTree, useExternalLinks } from './public-rights.mjs';
import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync, deflateRawSync } from 'node:zlib';
import { build, context } from 'esbuild';
import { readFileSync as read, writeFileSync as write, mkdirSync, existsSync, openSync, closeSync, lstatSync, unlinkSync, rmdirSync } from 'node:fs';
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
// Keep these short street traces available even when the map uses overview tiles.
const battleNames = [
  'ул. 8 Марта', 'ул. Ленина', 'ул. Коммунаров', 'ул. Комиссаржевской',
  'Никитинская улица', 'просп. Революции', 'ул. Карла Маркса', 'ул. Софьи Перовской',
  'ул. Льва Толстого', 'Гродненская улица', 'ул. Веры Фигнер', 'ул. Одоевского',
  'Невский переулок', 'ул. Чехова', 'ул. Чапаева',
  'Плехановская улица', 'ул. 20-летия Октября', 'ул. Сакко и Ванцетти',
  'ул. Степана Разина', 'Большая Чернавская улица', 'ул. Помяловского',
];
data.geo.battleStreets = Object.fromEntries(battleNames.map(name => {
  const traces = data.geo.labels.filter(row => row[0] === name).map(row => row[2]);
  if (!traces.length) throw Error('Нет улицы для военной хроники: ' + name);
  return [name, traces];
}));
data.geo.nekrasovSection = nekrasovSection(data.geo.labels);
const metro = json('metro');
// Restrict the trace to the Rossosh tile. Voronezh also has a street with this name.
const rossoshStreet = metro['15,106'].labels.filter(([name]) => name === 'ул. Карла Либкнехта');
if (rossoshStreet.length !== 1) throw Error('Проверьте участок улицы Карла Либкнехта в Россоши');
data.geo.battleStreets.rossoshLiebknecht = [rossoshStreet[0][2]];
data.geo.battleStreets.rossoshFebruary = ['16,106', '16,107', '17,106', '17,107']
  .flatMap(key => metro[key].labels.filter(([name]) => name === 'Февральская улица').map(row => row[2]));
if (!data.geo.battleStreets.rossoshFebruary.length) throw Error('Нет Февральской улицы в Россоши');
data.geo.streetGeometry = json('street-geometry');
data.geo.streetLines = streetLines(json('old-streets'), [
  ...data.geo.labels,
  ...data.geo.streetGeometry.features.map((f) => f.label),
]);
// Separate compressed blocks keep the atlas offline while decoding only the current viewport.
data.geo.blocks = Object.fromEntries(
  Object.entries({ ...metro, ...json('area') }).map(([key, tile]) => [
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
const voronezhOnly = process.argv.includes('--voronezh');
if (voronezhOnly && !web) throw Error('Use npm run build:voronezh for the regional web edition');
const webDir = voronezhOnly ? 'dist/voronezh/' : 'dist/web/';
const local = process.argv.includes('--personal');
if (local && (web || process.argv.includes('--dev'))) throw Error('Personal copies must remain offline');
const { photos: reviewed, linked, pilotPhotos, commons } = inventory((k) =>
  JSON.parse(read(k + '.json', 'utf8'))
);
if (!local) useExternalLinks(data, catalog, index);
for (const place of catalog) if (commons.has(place.id)) place.hasCommonsPhoto = true;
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
if (web) for (const dir of ['images', 'collection']) mkdirSync(webDir + dir, { recursive: true });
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
  mkdirSync(webDir + 'tiles', { recursive: true });
  for (const group of groups.values()) {
    const content = 'document.currentScript.tiles=' + JSON.stringify(group) + ';';
    const path = 'tiles/' + createHash('sha256').update(content).digest('hex').slice(0, 20) + '.js';
    expected.add(path);
    write(webDir + path, content);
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
for (const entry of data.region.library) {
  if (entry.sheet) entry.sheet.src = image('collection/' + entry.sheet.file);
}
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
const output = web ? webDir + 'index.html' : local ? 'dist/Personal.html' : 'dist/Voronezh.html';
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
    write((local ? 'dist/' : webDir) + url, file);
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
// An ensemble and one of its buildings can have the same photo. Only share
// the asset when its bytes match, retaining each caption and credit.
if (web) {
  const imagePaths = new Map(Object.values(data.images).map(path => [reviewed.get(path).hash, path]));
  for (const album of Object.values(data.research.additions)) {
    for (const photo of album) {
      const embedded = /^data:image\/(?:jpeg|png);base64,(.+)$/.exec(photo.src);
      if (!embedded) continue;
      const path = imagePaths.get(digest(Buffer.from(embedded[1], 'base64')));
      if (path) photo.src = path;
    }
  }
}
function publishLocalPhoto({ id, file, bytes, p }) {
  if (web || local) {
    const url = (local ? 'atlas-files/' : '') + file;
    const dest = (local ? 'dist/' : webDir) + url;
    mkdirSync(dirname(dest), { recursive: true });
    write(dest, bytes);
    if (web) expected.add(file);
    data.images[file] = url;
  } else data.images[file] = 'data:image/jpeg;base64,' + bytes.toString('base64');
  data.licenses += '\n\n' + [id, p.author, p.source, p.license, p.licenseUrl, p.terms, p.changes].join(' · ');
}
for (const entry of municipalPhotos()) {
  if (voronezhOnly) continue;
  municipalIds.add(entry.id);
  publishLocalPhoto(entry);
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
for (const o of catalog) {
  const views = pilotPhotos.get(o.id);
  if (!views) continue;
  o.licensedViews = views.map((entry) => {
    const { file, p, caption, year } = entry;
    if (!data.images[file]) publishLocalPhoto(entry);
    data.cardNotes[p.source] = {
      note: caption + '. ' + p.changes,
      url: p.building,
      label: 'Здание на ДомоФото',
    };
    return {
      image: file,
      catalogueReg: p.national?.reg,
      title: caption,
      date: year,
      url: p.source,
      author: p.author,
      license: p.license,
      terms: p.licenseUrl,
    };
  });
}
// Wait for licensed views to be attached before counting the public catalogue.
const visiblePlaces = publishedCatalogue(data);
data.pilotInfo.count = visiblePlaces.length;
data.pilotInfo.epochs = [...new Set(visiblePlaces.flatMap((o) => o.epochs))];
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
  const { note, url, label, publication, revision } = entry;
  data.cardNotes[source] = { note, url, label, publication, revision };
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
for (const [id] of voronezhOnly ? [] : json('empire/index')) {
  const regionPath = 'regions/' + id + '/map.gz';
  const geometry = read('data/region-maps/' + id + '.gz');
  if (web || dev) {
    const dir = web ? webDir : 'dist/';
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
    const dir = web ? webDir : 'dist/';
    mkdirSync(dir + 'empire', { recursive: true });
    write(dir + file, bytes);
    nationwide.push(...rows);
    if (web) expected.add(file);
  } else (data.empire ??= {})[id] = bytes.toString('base64');
}
if (!voronezhOnly && (web || dev)) {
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
  write((web ? webDir : 'dist/') + path, gzipSync(JSON.stringify(nationwide)));
  if (web) expected.add(path);
}
for (const [file, record] of reviewed)
  if (record.mode === 'В атласе' && !file.startsWith('embedded/') && !expected.has(file))
    throw Error('Файл из реестра не вошёл в сборку · ' + file);
const audit = json('source-audit');
// Only four scans differ from the map-sized JPEGs. Match every download
// to the original in the existing source register, including the tram sheet.
const embeddedPlans = new Map();
for (const year of [1760, 1773, 1774, 1866, 1871, 1910, 1989]) {
  const picture = data.pictures[year];
  const evidence = audit.evidence.find((e) => e.file === year + '.jpg');
  const full = 'plan-originals/' + year + '.jpg';
  const separate = existsSync('data/' + full);
  const bytes = read('data/' + (separate ? full : evidence.file));
  if (createHash('sha1').update(bytes).digest('hex') !== evidence.originalSha1)
    throw Error('Исходник не совпадает с реестром · ' + year);
  picture.originalBytes = bytes.length;
  if (!separate) continue;
  if (web || local) {
    const dir = web ? webDir : 'dist/atlas-files/';
    mkdirSync(dir + 'plan-originals', { recursive: true });
    write(dir + full, bytes);
    if (web) expected.add(full);
    picture.original = (web ? '' : 'atlas-files/') + full;
  } else {
    // Don't parse full scans into React state in the single-file edition.
    embeddedPlans.set(year, bytes);
  }
}
if (!local) {
  checkPublicDomain(reviewed, audit.evidence);
  for (const [source, entry] of checkedSources(reviewed, audit.evidence)) {
    const meta = data.cardNotes[source] ??= {};
    meta.revision = entry.revision;
    meta.sourceTitle = entry.sourceTitle;
    if (entry.conversion) meta.reencoded = entry.conversion.resized ? 'scaled' : 'same-size';
    meta.checked = entry.checked.slice(0, 10).split('-').reverse().join('.');
    const frame = localFrames[entry.file];
    if (frame?.basis === 'mey') {
      meta.attributed = true;
      meta.note = 'Ателье «Шерер, Набгольц и К°». Викисклад приписывает снимок Альберту Мею. В описании альбома 1868 года РОСФОТО не называет фотографа этого листа.';
      meta.url = 'https://rosphoto.org/wp-content/uploads/2016/07/photography_in_museum_2012.pdf#page=57';
      meta.label = 'РОСФОТО, с. 112';
    } else if (entry.file === 'collection/138918076.jpg') {
      meta.note = 'На Викискладе указан 1869 год. Тогда подготовили проект вокзала, а в эксплуатацию его ввели в 1871 году. Точная дата съёмки неизвестна.';
      meta.url = 'https://dzv.rzdsupport.ru/stations/borisoglebsk';
      meta.label = 'Дирекция железнодорожных вокзалов';
    } else if (entry.file === 'collection/138918078.jpg') {
      meta.note = 'На общем виде станции различимы пути и служебные постройки. Точная дата съёмки неизвестна.';
      meta.url = frame.book;
      meta.label = 'Альбом видов железной дороги, лист 11';
    } else if (frame?.basis?.startsWith('railway-guide-')) {
      const issue = frame.basis === 'railway-guide-1900' ? 2 : 3;
      meta.note = `Выпуск ${issue} путеводителя вышел в ${frame.dateText} году. Снимок мог быть сделан раньше. В скане это лист ${frame.folio}.`;
      meta.url = frame.book;
      meta.label = frame.printedPage
        ? 'НЭБ · «Спутник пассажира», с. ' + frame.printedPage
        : 'НЭБ · «Спутник пассажира», вкладка после с. 226';
      if (!frame.printedPage) meta.note = 'План опубликован в третьем выпуске путеводителя в 1899 году. В скане это лист ' + frame.folio + '.';
      meta.originalSize = createHash('sha1').update(read('data/' + entry.file)).digest('hex') === entry.originalSha1;
    } else if (frame?.basis === 'nikitin-1913') {
      meta.note = 'И. С. Никитин. Полное собрание сочинений. 3-е изд. Москва, А. С. Панафидина, 1913. Фотограф не указан. Год издания задаёт верхнюю границу даты снимка.';
      meta.url = frame.book;
      meta.label = 'Скан РГБ, лист ' + frame.folio;
      meta.originalSize = createHash('sha1').update(read('data/' + entry.file)).digest('hex') === entry.originalSha1;
    }
  }
}
{
  if (!web) data.cityScans = {};
  const planEvidence = json('city-plans-evidence');
  if (web && !voronezhOnly) mkdirSync(webDir + 'plans', { recursive: true });
  for (const plan of voronezhOnly ? [] : json('city-plans')) {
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
      write(webDir + dest, copy);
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
    ...(voronezhOnly ? [] : [['osm-points.json', read('data/empire/osm-points.json', 'utf8')]]),
    ['sources.json', JSON.stringify({ creditsSha256: audit.creditsSha256, evidence: sourceRows })],
  ]) {
    expected.add(file);
    write(webDir + file, contents);
  }
  if (read('transport-1989.geojson', 'utf8').replaceAll('\r\n', '\n') !== transportJSON)
    throw Error('Обновите геометрию командой npm run transport');
  // Static articles, street links and the sitemap must follow the same rule as the app.
  // Keep the full input untouched for the downloadable archive and future research.
  const visibleIds = new Set(visiblePlaces.map((o) => o.id));
  const history = { ...data.history, catalog: visiblePlaces.filter((o) => o.town === undefined) };
  const pages = readingPages({ history, region: data.region }, { voronezhOnly });
  // An older build may still have articles for now-hidden IDs. Only retire unchanged
  // generated HTML. Leave unexpected files and links to the existing checkWebTree guard.
  const excluded = data.history.catalog.filter((o) => !visibleIds.has(o.id));
  const placesDir = webDir + 'places';
  if (lstatSync(placesDir, { throwIfNoEntry: false })?.isDirectory()) {
    const previous = readingPages({
      history: { ...data.history, catalog: excluded }, region: data.region,
    }, { voronezhOnly, placesOnly: true });
    for (const [file, contents] of previous) {
      const path = webDir + file;
      if (!pages.has(file) && lstatSync(dirname(path), { throwIfNoEntry: false })?.isDirectory() &&
          lstatSync(path, { throwIfNoEntry: false })?.isFile() && read(path, 'utf8') === contents) {
        unlinkSync(path);
        rmdirSync(dirname(path));
      }
    }
  }
  for (const [file, contents] of pages) {
    expected.add(file);
    mkdirSync(dirname(webDir + file), { recursive: true });
    write(webDir + file, contents);
  }
  if (existsSync('experiments/maplibre/dist/earth.pmtiles')) {
    for (const [file, source] of Object.entries(mapFiles)) {
      expected.add(file);
      write(webDir + file, read(source));
    }
  }
  // Keep the national catalogue independent of the pilot. Only carry cross-links,
  // verified direct photographs and short stories for records shared by both catalogues.
  const numbers = new Set(nationwide.map((row) => row[0]));
  const bridge = catalog
    .filter((o) => numbers.has(o.reg))
    .map((o) => ({
      id: o.id,
      reg: o.reg,
      story: data.research.stories[o.id],
      items: bridgePhotos(o, data.collection, data.images, data.research.research.rejectedPhotoMatches?.[o.id]),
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
  for (const { items } of bridge)
    for (const v of items || [])
      if (pilot.cardNotes[v.url]) cardNotes[v.url] = pilot.cardNotes[v.url];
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
  if (voronezhOnly) {
    Object.assign(shell, {
      walkPreview: [], empireMedia: {}, formerIndex: [], cityPairs: [], bridge: [],
    });
  }
  if (voronezhOnly) {
    // Only downsample public photos already admitted by image(). Never include plans or private copies.
    const { default: sharp } = await import('sharp');
    const originals = [...expected].filter(file => /^(?:images\/)?\d+\.jpg$/.test(file)
      && !/^(?:1694|1760|1773|1774|1866|1871|1910|1989)\.jpg$/.test(file) && reviewed.has(file) && !linked[file]);
    mkdirSync(webDir + 'previews/images', { recursive: true });
    const previews = [];
    async function worker() {
      while (originals.length) {
        const file = originals.pop();
        const original = read(webDir + file);
        if (original.length < 16000) continue;
        const small = await sharp(original).rotate()
          .resize(256, 256, { fit: 'inside', withoutEnlargement: true })
          .keepXmp().jpeg({ quality: 80 }).toBuffer();
        if (small.length >= original.length) continue;
        const path = 'previews/' + file;
        write(webDir + path, small);
        expected.add(path);
        previews.push(file);
      }
    }
    await Promise.all(Array.from({ length: 4 }, worker));
    shell.previews = previews.sort();
  }
  expected.add(archive);
  write(webDir + archive, bytes);
  checkWebTree(webDir.slice(0, -1), expected);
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
    __ATLAS_ROOT__: JSON.stringify(atlasRoot),
    __VORONEZH_ONLY__: JSON.stringify(voronezhOnly),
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
  '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#113f38"><title>' +
  (voronezhOnly ? 'Воронеж и область · Исторический атлас' : 'Исторический атлас России') + '</title>' +
  (voronezhOnly
    ? `<link rel="canonical" href="${voronezhRoot.replaceAll('&', '&amp;')}"><link rel="preload" href="${shell.archive}" as="fetch" crossorigin="anonymous">`
    : web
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
const bodyStart =
  '</head><body><div id="root">' +
  (voronezhOnly ? '<div class="pilotLoading" role="status"><span aria-hidden="true"></span>Загружаем Воронеж и область…</div>' : '') +
  '</div>' +
  (web
    ? '<noscript>' + (voronezhOnly ? '' : '<a href="regions/">Регионы</a> · ') + '<a href="streets/bolshaya-dvoryanskaya/">Большая Дворянская и проспект Революции</a></noscript>'
    : '') +
  '<script type="application/json" id="data">';

// Keep the portable atlas in one file without constructing a single 500+ MB JS string.
// The web build still has one JSON block and fetches the pilot catalogue on demand.
function writePage(path, prefix, suffix) {
  const fd = openSync(path, 'w');
  const safeJson = (value) => JSON.stringify(value).replaceAll('<', '\\u003c');
  const sections = web || local ? [] : ['collection', 'images'];
  try {
    const main = { ...shell };
    if (sections.length) main.splitMedia = true;
    for (const key of sections) delete main[key];
    write(fd, prefix + bodyStart);
    write(fd, safeJson(main));
    write(fd, '</script>');
    for (const key of sections) {
      let chunk = [];
      let size = 0;
      function flush() {
        if (!chunk.length) return;
        write(fd, '<script type="application/json" data-section="' + key + '">{');
        write(fd, chunk.join(','));
        write(fd, '}</script>');
        chunk = [];
        size = 0;
      }
      for (const [id, value] of Object.entries(shell[key])) {
        const row = safeJson(id) + ':' + safeJson(value);
        if (size + row.length > 8 * 1024 * 1024) flush();
        chunk.push(row);
        size += row.length + 1;
      }
      flush();
    }
    for (const [year, bytes] of embeddedPlans) {
      write(fd, '<script type="application/octet-stream" id="plan-file-' + year + '">');
      write(fd, bytes.toString('base64'));
      write(fd, '</script>');
    }
    write(fd, suffix);
  } finally {
    closeSync(fd);
  }
}
if (dev) {
  writePage(
    'dist/index.html',
    head + '<link rel="stylesheet" href="app.css">',
    '<script src="app.js"></script></body></html>'
  );
  const ctx = await context(opts);
  await ctx.watch();
  const server = await ctx.serve({ servedir: 'dist', host: '127.0.0.1', port: 5173 });
  console.log('http://127.0.0.1:' + server.port);
} else {
  const { outputFiles } = await build({ ...opts, write: false });
  const get = (ext) => outputFiles.find((f) => f.path.endsWith(ext)).text;
  writePage(
    output,
    head + '<style>' + get('.css') + '</style>',
    '<script>' +
      get('.js').replace(/<\/script/gi, '<\\/script') +
      '</script></body></html>'
  );
  console.log(output, catalog.length, Object.keys(index).length, ids.size);
}
