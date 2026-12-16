import { recordDates } from './period.mjs';
import multiDates from '../data/multi-dates.json';
import templeLinks from '../data/temple-links.json';
import { recordPhotos } from './sharedHouses.mjs';
import stories from '../data/stories.json';
import registry from '../data/registry.json';
import galleries from '../data/galleries.json';
import research from '../data/research.json';
import dates from './dates.json';
import { indexEvidence } from './evidence';
import { addressIndex, oldNamesIndex, modernSpelling } from './address.mjs';
import imperialPhotos from '../data/imperial-photos.json';
import { eras } from './eras';
import oldStreets from '../data/old-streets.json';
import { streetRecords, streetName } from './street.mjs';
const source = document.getElementById('data');
export const {
  empireMedia,
  empire: empireData,
  history: fullHistory,
  region: fullRegion,
  geo,
  reg_base: regionBase,
  icons,
  relations: fullRelations,
  descriptions,
  supplement,
  collection,
  heritage,
  nearby: past,
  'past-matches': matched,
  'past-extra': extraPast,
  personal,
  images: catalogueImages,
  pictures: photos,
  licenses,
  photos: album,
} = JSON.parse(source.textContent);
source.remove();
export const archiveData = { ...fullHistory, catalog: [] },
  regionData = { ...fullRegion, catalog: [] };
export const fullCatalog = fullHistory.catalog.concat(fullRegion.catalog);
const normalize = (s) => modernSpelling(s).trim();
const city = 'Воронеж';
const fmt = (n) => n.toLocaleString('ru');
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

const extraFrames = supplement.extra.map((f) => ({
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

function catalogueSource(o) {
  const site = supplement.localFiles.includes(o.image)
    ? 'https://ru.wikivoyage.org/wiki/Файл:'
    : 'https://commons.wikimedia.org/wiki/File:';
  return site + encodeURIComponent(o.image.replaceAll(' ', '_'));
}
const { districts, local, library, renames } = regionData;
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
const cat = [],
  all = { districts, local, catalog: cat, events, library, renames };
const areaOf = (o) => (o.town === undefined ? city : o.district);
const areaLabel = (n) => (['Воронеж', 'Борисоглебск', 'Нововоронеж'].includes(n) ? n : n + ' район');
export const toPoint = (o) => [
  (((o.lon + 180) / 360) * 256 - 155) * 4096,
  ((1 - Math.asinh(Math.tan((o.lat * Math.PI) / 180)) / Math.PI) * 128 - 83) * 4096,
];
const dataIndex = new Map(),
  settle = new Map(),
  fullIndex = new Map(fullCatalog.map((o) => [o.id, o]));
const lite = (s) =>
  normalize(s)
    .replace(/[«»,.()№"–—-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
export const heritageLink = (id) =>
  'https://vrn-heritage.ru/wp-content/themes/heritage/places_page/mainTemplate.php?q=' + id;
// Additional dating only when the original register has no date.
const dating = {
  3600024000: [
    '1780 г.',
    'https://museum-vrn.ru/muzej/dom-gubernatora/istoriya-dom-gubernatora/',
    'Первоначальная постройка',
  ],
  3600532000: [
    '1909–1913 гг.',
    'https://cchgeu.ru/science/nauchnye-izdaniya/arkhitekturnye-issledovaniya/%D0%90%D0%98%202-38-2024%20%D0%BD%D0%B0%20%D1%81%D0%B0%D0%B9%D1%82.pdf#page=57',
    'Архитектурные исследования, 2024',
  ],
  3600022002: ['1820-е гг.', heritageLink(2599), 'Начало строительства комплекса'],
};
const locKey = (a, n) => a + '|' + lite(n);
// Separate buildings can have identical names and street addresses.
const byAddress = new Map();
for (const o of fullCatalog) {
  if (!o.address) continue;
  const key = JSON.stringify([o.district, o.town, o.address, o.title]);
  const first = byAddress.get(key);
  if (first) first.showCatalogId = o.showCatalogId = true;
  else byAddress.set(key, o);
}
for (const o of fullCatalog) {
  const a = areaOf(o);
  o.area = a;
  o.story = stories[o.id];
  o.registry = registry[o.reg];
  if (o.registry) {
    if (!o.address && research.addresses[o.reg]) {
      o.address = research.addresses[o.reg];
      o.registryAddress = true;
    }
    o.registryHistory = research.historyNotes[o.reg];
  }
  o.gallery = galleries[o.id];
  o.templeLinks = templeLinks[o.id];
  o.imperialPhotos = imperialPhotos[o.id];
  o.catalogYear = o.year;
  const images = recordPhotos(collection, o.id);
  o.contextPhotos = images.filter((v) => v.context);
  const source = heritage[o.id];
  const date = research.years[o.id];
  if (!o.year && date) [o.year, o.yearUrl, o.yearNote] = [date.year, date.url, date.note];
  const point = research.coordinates[o.id];
  if (point && !Number.isFinite(o.lat)) {
    o.lat = point.lat;
    o.lon = point.lon;
    o.precise = point.precise;
    o.locationSource = point;
  }
  o.landmark = research.landmarks[o.id];
  if (source) {
    o.regionUrl = heritageLink(source.id);
    if (source.permissions?.length)
      o.article = { id: source.id, url: o.regionUrl, title: o.title, permissions: source.permissions };
    o.inspection =
      source.copies?.map(([src, date]) => ({
        src,
        date,
        url: o.regionUrl,
        title: o.title,
        author: 'Воронежская область',
        regional: true,
      })) || [];
  }
  if (!o.year) {
    const info = dating[o.id] || (source?.date && [source.date, o.regionUrl, 'Региональный каталог']);
    if (info) [o.year, o.yearUrl, o.yearNote] = info;
  }
  if (o.id === '3600047000') {
    o.year = '1826 г.';
    o.yearNote = 'Центр охраны наследия';
    o.yearUrl = 'https://vrn-heritage.ru/wp-content/themes/heritage/virtual_exc/karl/';
    o.note = 'В Викигиде приведена другая датировка — первая четверть XIX века.';
  }
  o.dating = multiDates[o.id];
  o.dates = recordDates(o.year, o.dating);
  if (o.dating) o.year = o.dating.dates.join(', ');
  o.epochs = [...new Set(o.dates.map((item) => item.era).filter(Boolean))];
  o.pastId = matched[o.id];
  o.pastIds = o.pastId ? [o.pastId, ...(extraPast[o.id] || [])] : [];
  o.neighbours = (past.nearby[o.id] || []).filter(
    ([cid]) =>
      !o.pastIds.includes(cid) &&
      !o.imperialPhotos?.some(({ url }) => url === 'https://pastvu.com/p/' + cid)
  );
  o.hasNearby = o.neighbours.length > 0;
  o.personal = personal[o.pastId];
  const parts = (research.ensembles[o.id] || []).map(({ id, title }) => {
    const child = fullIndex.get(id);
    const [author, license, terms] = supplement.meta[child.image];
    return {
      title,
      author,
      license,
      terms,
      date: dates[child.image],
      src: catalogueImages[child.image],
      url: catalogueSource(child),
      part: id,
    };
  });
  indexEvidence(o, places, supplement, [...images.filter((v) => !v.context), ...parts], {
    catalogueImages,
    catalogueSource,
    personal,
    past,
    photos,
    credits,
  });
  // Keep the source records for enrichment, but only index photos of the object itself.
  if (!o.hasPicture && !o.article?.permissions?.length) continue;
  cat.push(o);
  if (Number.isFinite(o.lat) && Number.isFinite(o.lon)) o.pos = toPoint(o);
  dataIndex.set(
    o,
    lite(
      [
        o.title,
        o.address,
        o.town,
        a,
        o.district,
        o.kind,
        o.year,
        ...o.epochs.flatMap((key) => [key, eras[key]?.name]),
        o.epochs.includes('Имперский') ? 'Российской империи' : '',
        ...(o.imperialPhotos || []).map((link) => link.title),
        o.style,
        o.author,
        o.story?.text,
        o.story?.source,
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
const idMap = new Map(cat.map((o) => [o.id, o]));
archiveData.catalog = fullHistory.catalog.filter((o) => idMap.has(o.id));
regionData.catalog = fullRegion.catalog.filter((o) => idMap.has(o.id));
export const related = Object.fromEntries(
  Object.entries(fullRelations).map(([id, ids]) => [id, ids.filter((key) => idMap.has(key))])
);
export const formerNames = oldNamesIndex(oldStreets);
export const addressMatches = addressIndex(cat, renames, city, formerNames);
export const historicStreets = oldStreets;
for (const [i, row] of historicStreets.entries()) {
  row.paths = geo.streetLines[i];
  row.lookup = lite([row.before, row.after, ...(row.aliases || [])].join(' '));
}
export const oldVoronezh = new Set(
  archiveData.catalog.filter((o) =>
    o.epochs.some((e) => ['Средневековье', 'Царство', 'Имперский'].includes(e))
  )
);
export const avenue = streetRecords(archiveData.catalog);
export const avenueRename = renames.find((r) => r.place === city && r.after === streetName);
const clarify = (slug) => {
  const s = slug.match(/\(([^()]*)\)$/)?.[1]?.replaceAll('_', ' ') || '';
  return /поселение|сельсовет|округ/.test(s) ? s : '';
};
for (const x of local)
  dataIndex.set(
    x,
    lite(x.slice(0, 3).join(' ') + ' ' + clarify(x[3]) + ' ' + (regionData.localNotes[x[3]]?.[0] || ''))
  );
for (const x of renames)
  dataIndex.set(
    x,
    lite(
      [x.before, x.after, x.area, x.place, x.date, x.note, x.kind, ...x.sources.map((s) => s[0])].join(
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
const uniq = (arr, key) => [...new Set(arr.map((x) => x[key]))].sort((a, b) => a.localeCompare(b, 'ru'));
export const photoObjects = new Map(cat.filter((o) => o.photo != null).map((o) => [o.photo, o]));
const routeIDs = [9, 8, 19, 12, 20, 1, 15, 2];
const routeStops = routeIDs.map((i) => places[i]);
const routeHints = [
  'Начало маршрута у памятника Петру I в Петровском сквере.',
  'От сквера по проспекту Революции до дома № 22 с балконом над входом.',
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
const cityDistricts = uniq(archiveData.catalog, 'district');
export {
  normalize,
  city,
  fmt,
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
  areaLabel,
  dataIndex,
  settle,
  idMap,
  lite,
  locKey,
  clarify,
  uniq,
  routeStops,
  routeHints,
  planSheets,
  cityDistricts,
};
