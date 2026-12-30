import { gunzipSync, strFromU8 } from 'fflate';
import { bridgePhotos } from './sharedHouses.mjs';
import { prepareCatalogue } from './catalogue.mjs';
import { addressIndex, localityIndex, oldNamesIndex, modernSpelling } from './address.mjs';
import { eras } from './eras';
import oldStreets from '../data/old-streets.json';
import { streetRecords, streetName } from './street.mjs';

const source = document.getElementById('data');
let base = JSON.parse(source.textContent);
source.remove();
if (base.splitMedia) {
  for (const part of document.querySelectorAll('script[type="application/json"][data-section]')) {
    const key = part.dataset.section;
    if (key !== 'images' && key !== 'collection') continue;
    Object.assign(base[key] ??= {}, JSON.parse(part.textContent));
    part.remove();
  }
}
export const {
  cityScans,
  cardNotes = {},
  walkPreview,
  regionShapes,
  pilotInfo,
  formerIndex,
  cityPairs,
  empireMedia,
  initialExtent,
  empire: empireData,
  icons,
  images: catalogueImages,
  licenses,
} = base;
export const smallPhotos = new Set(base.previews);
const archive = base.archive;
const hasObjectPhoto = (o) => !!(o.hasPicture || o.article?.permissions?.length);
const normalize = (s) => modernSpelling(s).trim();
const city = 'Воронеж';
const fmt = (n) => n.toLocaleString('ru');
const toPoint = (o) => [
  (((o.lon + 180) / 360) * 256 - 155) * 4096,
  ((1 - Math.asinh(Math.tan((o.lat * Math.PI) / 180)) / Math.PI) * 128 - 83) * 4096,
];
const lite = (s) =>
  normalize(s)
    .replace(/[«»,.()№"–—-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const formerNames = oldNamesIndex(oldStreets);
const planSheets = {
  1694: { name: '1694 · Крепость и Успенский монастырь' },
  1760: {
    m: [-0.9067, 0.8262, -0.8262, -0.9067, 1514.2, 499.24],
    name: '1760-е (?) · Проект улиц, М. Еремковский',
  },
  1773: {
    m: [-1.0967, 1.0617, -1.0617, -1.0967, 1601.94, 427.2],
    name: '1773 · Город после пожара 10 августа',
  },
  1774: {
    m: [1.09624, -0.96514, 1.11281, 1.4597, -395.56, 373.99],
    name: '1774 · План губернского города',
  },
  1866: {
    m: [3.1488, 0.0386, -0.0386, 3.1488, -957.92, -1151.3],
    name: '1866 · План губернского правления',
  },
  1871: {
    src: 'File:Voronezh_plan_1871_Ilyin.jpg',
    name: 'А. А. Ильин, 1871',
    m: [1.78, 0.061, -0.063, 1.77, -101, -294],
  },
  1989: {
    name: '1989 · Электротранспорт',
    m: [4.82985, 0.03156, -0.46609, 4.92087, -1752.31, -2662.82],
  },
  1910: {
    src: 'File:Voronezh_plan_1910_2.jpg',
    name: 'План города, 1910',
    m: [1.02, 0.41, -0.41, 1.02, 395, -367],
  },
};

// Exact associations for the old-name catalogue, indexed once per edition.
export const placesByName = new WeakMap();
export const exhibitHosts = new Map();
export const areaLabel = (n) =>
  ['Воронеж', 'Борисоглебск', 'Нововоронеж'].includes(n) ? n : n + ' район';
export { hasObjectPhoto, normalize, city, fmt, toPoint, lite, formerNames, planSheets };
export let archiveData,
  regionData,
  geo,
  regionBase,
  related,
  descriptions,
  supplement,
  collection,
  heritage,
  past,
  matched,
  extraPast,
  personal,
  photos,
  album,
  fullCatalog,
  heritageLink,
  addressMatches,
  historicStreets,
  oldVoronezh,
  avenue,
  avenueRename,
  photoObjects,
  places,
  periods,
  credits,
  kindLabel,
  pairs,
  details,
  outside,
  material,
  archiveUrl,
  allFrames,
  yearKey,
  sortedFrames,
  extraFrames,
  photoText,
  catalogueSource,
  districts,
  local,
  library,
  renames,
  byName,
  events,
  cat,
  all,
  dataIndex,
  settle,
  idMap,
  locKey,
  clarify,
  uniq,
  routeStops,
  routeHints,
  cityDistricts;
// The offline file already contains the entire pilot. The web edition installs
// these same live bindings once, on demand, before mounting any pilot view.
const listeners = [];
export let pilotReady = false;
export function onPilot(fn) {
  if (pilotReady) fn();
  else listeners.push(fn);
}
function install(input) {
  Object.assign(cardNotes, input.cardNotes);
  ({
    archiveData,
    regionData,
    geo,
    regionBase,
    related,
    descriptions,
    supplement,
    collection,
    heritage,
    past,
    matched,
    extraPast,
    personal,
    photos,
    album,
    fullCatalog,
    heritageLink,
    addressMatches,
    historicStreets,
    oldVoronezh,
    avenue,
    avenueRename,
    photoObjects,
    places,
    periods,
    credits,
    kindLabel,
    pairs,
    details,
    outside,
    material,
    archiveUrl,
    allFrames,
    yearKey,
    sortedFrames,
    extraFrames,
    photoText,
    catalogueSource,
    districts,
    local,
    library,
    renames,
    byName,
    events,
    cat,
    all,
    dataIndex,
    settle,
    idMap,
    locKey,
    clarify,
    uniq,
    routeStops,
    routeHints,
    cityDistricts,
  } = indexPilot(input));
  pilotReady = true;
  for (const fn of listeners.splice(0)) fn();
}
let pending;
export function loadPilot() {
  if (pilotReady) return Promise.resolve();
  if (!pending) {
    // Limit both connection time and stalled response bodies, including on mobile.
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45000);
    pending = fetch(archive, { signal: controller.signal, cache: 'no-cache' })
      .then(async (response) => {
        if (!response.ok) throw Error('HTTP ' + response.status);
        const bytes = new Uint8Array(await response.arrayBuffer());
        const zipped = bytes[0] === 31 && bytes[1] === 139;
        const content =
          zipped && typeof DecompressionStream !== 'undefined'
            ? await new Response(
                new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
              ).text()
            : strFromU8(zipped ? gunzipSync(bytes) : bytes);
        const input = JSON.parse(content);
        if (
          !Array.isArray(input?.history?.catalog) || !Array.isArray(input.region?.catalog) ||
          !input.research?.dates || !input.geo?.blocks || !input.pictures ||
          !Array.isArray(input.photos?.places) || !input.photos.places.length ||
          input.photos.places.some(p => !Array.isArray(p?.frames) || !p.frames.length)
        ) throw Error('Некорректный архив Воронежа');
        install(input);
      })
      .finally(() => {
        clearTimeout(timeout);
        pending = undefined;
      });
  }
  return pending;
}
if (!archive) {
  install(base);
  for (const pair of cityPairs)
    for (const side of ['before', 'after']) {
      const f = pair[side];
      f.src = f.collection
        ? collection[pair.pilot].find((item) => item.file === f.collection).src
        : photos[f.pic].url;
    }
}
export const bridge =
  base.bridge ||
  fullCatalog
    .filter((o) => o.reg)
    .map((o) => ({
      id: o.id,
      reg: o.reg,
      story: o.story,
      items: bridgePhotos(o, collection, catalogueImages, base.research?.research?.rejectedPhotoMatches?.[o.id]),
    }));
base = undefined;
function indexPilot(input) {
  const {
    history: archiveData,
    region: regionData,
    geo,
    reg_base: regionBase,
    relations,
    descriptions,
    supplement,
    collection,
    heritage,
    nearby: past,
    'past-matches': matched,
    'past-extra': extraPast,
    personal,
    pictures: photos,
    photos: album,
  } = input;
  const { fullCatalog, cat, catalogueSource, heritageLink } = prepareCatalogue(input, catalogueImages,
    input.regionalReview === true && location.hostname === '127.0.0.1');
  const idMap = new Map(cat.map((o) => [o.id, o]));
  const visible = (o) => idMap.has(o.id);
  archiveData.catalog = archiveData.catalog.filter(visible);
  regionData.catalog = regionData.catalog.filter(visible);
  const related = {};
  for (const o of cat) {
    for (const exhibit of o.exhibits || []) exhibitHosts.set(exhibit.id, o.id);
    for (const grave of o.burials || []) exhibitHosts.set(grave.id, o.id);
    const ids = relations[o.id]?.filter((id) => idMap.has(id));
    if (ids?.length) related[o.id] = ids;
  }
  const { places, periods, credits, kindLabel, pairs, details, outside } = album;
  const material = (f) => kindLabel[f[0]] || 'Фотография';
  const archiveUrl = (link) =>
    link.startsWith('https:')
      ? link
      : 'https://photochronograph.net/2022/01/20/voronezh-v-raznye-gody/#:~:text=' +
        encodeURIComponent(link);
  const allFrames = places.flatMap((p) => p.frames.map((f, i) => ({ p, f, i })));
  const yearKey = (f) => f[1] * 10000 + Number(f[2].match(/\d{4}/)?.[0] || 0);
  const sortedFrames = (p) =>
    p.frames.map((f, i) => ({ f, i })).sort((a, b) => yearKey(a.f) - yearKey(b.f));

  // A single postcard can illustrate several addresses but appears once in the gallery.
  const seenFrames = new Set(allFrames.map(({ f }) => f[0]));
  const extraFrames = supplement.extra.filter(([id]) => {
    if (seenFrames.has(id)) return false;
    seenFrames.add(id);
    return true;
  }).map((f) => ({
    f,
    p: { title: f[3], address: 'Воронеж', lead: f[4] },
    extra: true,
  }));
  function photoText(o) {
    return [
      // Historical street segments are indexed separately by address and coordinates.
      descriptions[o.id]?.replace(/Прежнее название улицы по списку 1918 года — «[^»]+»\./, ''),
      supplement.notes[o.id],
      ...(supplement.meta[o.image] || []),
      ...supplement.extra.filter((f) => f[5] === o.id).flatMap((f) => [f[3], f[4], f[6]]),
      ...(places[o.photo]?.frames || []).flatMap((f) => [f[3], credits[f[0]]?.[0]]),
      ...[...o.views, ...o.contextPhotos].flatMap((v) => [v.title, v.author]),
    ].join(' ');
  }

  const { districts, local, library, renames } = regionData;
  const historicalPlace = localityIndex(local, renames);
  const byName = new Map(districts.map((d) => [d.name, d]));
  const events = regionData.events
    .concat(
      archiveData.events.map((e) => ({
        ...e,
        place: city,
        areas: [city],
        sources: e.sources.map((k) => archiveData.sources[k]),
      }))
    )
    .sort((a, b) => a.year - b.year);
  const all = { districts, local, catalog: cat, events, library, renames };
  const areaOf = (o) => (o.town === undefined ? city : o.district);

  const dataIndex = new Map(),
    settle = new Map();
  const locKey = (a, n) => a + '|' + lite(n);
  // Separate buildings can have identical names and street addresses.
  const byAddress = new Map();
  for (const o of cat) {
    if (!o.address) continue;
    const key = JSON.stringify([o.district, o.town, o.address, o.title]);
    const first = byAddress.get(key);
    if (first) first.showCatalogId = o.showCatalogId = true;
    else byAddress.set(key, o);
  }
  for (const o of fullCatalog) {
    const a = areaOf(o);
    o.area = a;
    if (o.town) o.historicalCity = historicalPlace(a, o.town);
    if (Number.isFinite(o.lat) && Number.isFinite(o.lon)) o.pos = toPoint(o);
    if (!visible(o)) continue;
    dataIndex.set(
      o,
      lite(
        [
          o.title,
          o.catalogTitle,
          o.address,
          o.town,
          o.historicalCity?.search,
          a,
          o.district,
          o.kind,
          o.placeType,
          o.year,
          o.transition?.label,
          o.transition?.era === 'Советский' ? 'Гражданская война' : '',
          ...o.epochs.flatMap((key) => [key, eras[key]?.name]),
          o.epochs.some((key) => key === 'Царство' || key === 'Имперский') ? 'Дореволюционная Россия' : '',
          o.epochs.includes('Имперский') ? 'Российской империи' : '',
          ...(o.imperialPhotos || []).map((link) => link.title),
          o.style,
          o.author,
          o.story?.text,
          o.story?.source,
          ...(o.exhibits || []).flatMap((e) => [e.id, e.title, e.museum, e.story.text, e.year]),
          ...(o.burials || []).flatMap((e) => [e.id, e.name, e.title, e.story.text, e.year]),
          o.registryHistory,
          o.dating?.note,
          ...(o.templeLinks || []).map((link) => link.title),
          o.note,
          o.reg,
          o.id,
          photoText(o),
        ].join(' ')
      )
    );
    const key = locKey(a, o.town ?? city);
    settle.set(key, (settle.get(key) || 0) + 1);
  }
  const addressMatches = addressIndex(cat, renames, city, formerNames);
  for (const o of cat) {
    if (o.addressVariants) dataIndex.set(o, dataIndex.get(o) + ' ' + lite(o.addressVariants));
    for (const name of [...(o.former || []), ...(o.historicalCity?.names || [])]) {
      if (!placesByName.has(name)) placesByName.set(name, new Set());
      placesByName.get(name).add(o);
    }
  }
  const historicStreets = oldStreets;
  for (const [i, row] of historicStreets.entries()) {
    row.paths = geo.streetLines[i];
    row.lookup = lite([row.before, row.after, ...(row.aliases || [])].join(' '));
  }
  const oldVoronezh = new Set(
    archiveData.catalog.filter((o) =>
      o.epochs.some((e) => ['Средневековье', 'Царство', 'Имперский'].includes(e))
    )
  );
  const avenue = streetRecords(archiveData.catalog);
  const avenueRename = renames.find((r) => r.place === city && r.after === streetName);
  const clarify = (slug) => {
    const s = slug.match(/\(([^()]*)\)$/)?.[1]?.replaceAll('_', ' ') || '';
    return /поселение|сельсовет|округ/.test(s) ? s : '';
  };
  for (const x of local)
    dataIndex.set(
      x,
      lite(
        [x.slice(0, 3).join(' '), clarify(x[3]), regionData.localNotes[x[3]]?.[0],
          ...x.names.flatMap((r) => [r.before, ...(r.aliases || [])])].join(' ')
      )
    );
  for (const x of renames)
    dataIndex.set(
      x,
      lite(
        [x.before, ...(x.aliases || []), x.after, x.area, x.place, x.date, x.note, x.kind, ...x.sources.map((s) => s[0])].join(
          ' '
        )
      )
    );
  for (const x of events)
    dataIndex.set(x, lite([x.date, x.title, x.text, x.place, x.topic, ...x.areas].join(' ')));
  for (const x of districts) {
    x.count = cat.filter((o) => o.area === x.name).length;
    x.nd = events.filter((o) => o.areas.includes(x.name)).length;
    x.ns = local.filter((o) => o[0] === x.name).length;
    dataIndex.set(x, lite([x.name, x.title, x.center, x.text].join(' ')));
  }
  for (const x of library) {
    x.accessGroup = /платн/.test(x.access)
      ? 'Есть платные услуги'
      : /регистрац/.test(x.access)
        ? 'С регистрацией'
        : /читальн/.test(x.access)
          ? 'В читальном зале'
          : /PDF/i.test(x.access)
            ? 'PDF'
            : /каталог|карточка|указатель|реестр/i.test(x.access)
              ? 'Каталоги и справки'
              : 'Онлайн';
  }
  for (const x of library)
    dataIndex.set(
      x,
      lite([x.org, x.place, x.period, x.title, x.description, x.category, x.access].join(' '))
    );
  const uniq = (arr, key) =>
    [...new Set(arr.map((x) => x[key]))].sort((a, b) => a.localeCompare(b, 'ru'));
  const photoObjects = new Map(cat.filter((o) => o.photo != null).map((o) => [o.photo, o]));
  const routeIDs = [9, 8, 19, 12, 20, 1, 15, 2];
  const routeStops = routeIDs.map((i) => places[i]);
  const routeHints = [
    'Начало маршрута у памятника Петру I в Петровском сквере.',
    'От сквера по проспекту Революции до дома № 22 с тремя высокими окнами под фронтоном.',
    'Дальше по проспекту до дома № 30. За деревьями видны колонны и треугольный фронтон.',
    'У домов № 42–44 над витринами сохранились кирпичные выступы карниза.',
    'Напротив, на углу, дом № 43 с округлыми балконами.',
    'Дальше по проспекту до памятника Ивану Никитину.',
    'Рядом с площадью, в доме № 55, театр драмы имени Кольцова.',
    'От площади по улице Карла Маркса к Каменному мосту над улицей Чернышевского.',
  ];
  // Source pixels normalised to width 1000. Early sheets use the Akatov and
  // Mitrofanovsky sites, Admiralty church and Chernavsky crossing. The 1774
  // affine fit also uses Zastava. The 1866 grid is matched to the 1871 sheet.
  const cityDistricts = uniq(archiveData.catalog, 'district');

  return {
    archiveData,
    regionData,
    geo,
    regionBase,
    related,
    descriptions,
    supplement,
    collection,
    heritage,
    past,
    matched,
    extraPast,
    personal,
    photos,
    album,
    fullCatalog,
    heritageLink,
    addressMatches,
    historicStreets,
    oldVoronezh,
    avenue,
    avenueRename,
    photoObjects,
    places,
    periods,
    credits,
    kindLabel,
    pairs,
    details,
    outside,
    material,
    archiveUrl,
    allFrames,
    yearKey,
    sortedFrames,
    extraFrames,
    photoText,
    catalogueSource,
    districts,
    local,
    library,
    renames,
    byName,
    events,
    cat,
    all,
    dataIndex,
    settle,
    idMap,
    locKey,
    clarify,
    uniq,
    routeStops,
    routeHints,
    cityDistricts,
  };
}
