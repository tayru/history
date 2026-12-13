import { indexEvidence } from './evidence';
const source = document.getElementById('data');
export const {
  history: archiveData,
  region: regionData,
  geo,
  reg_base: regionBase,
  icons,
  relations: related,
  descriptions,
  supplement,
  images: catalogueImages,
  pictures: photos,
  licenses,
  photos: album,
} = JSON.parse(source.textContent);
source.remove();
const normalize = (s) => s.toLowerCase().trim().replaceAll('ё', 'е');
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
    descriptions[o.id],
    supplement.notes[o.id],
    ...(supplement.meta[o.image] || []),
    ...supplement.extra.filter((f) => f[5] === o.id).map((f) => f[4]),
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
const cat = archiveData.catalog.concat(regionData.catalog),
  all = { districts, local, catalog: cat, events, library, renames };
const areaOf = (o) => (o.town === undefined ? city : o.district);
const areaLabel = (n) => (['Воронеж', 'Борисоглебск', 'Нововоронеж'].includes(n) ? n : n + ' район');
const toPoint = (o) => [
  (((o.lon + 180) / 360) * 256 - 155) * 4096,
  ((1 - Math.asinh(Math.tan((o.lat * Math.PI) / 180)) / Math.PI) * 128 - 83) * 4096,
];
const dataIndex = new Map(),
  settle = new Map(),
  idMap = new Map(cat.map((o) => [o.id, o]));
const lite = (s) =>
  normalize(s)
    .replace(/[«»,.()№"–—-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const locKey = (a, n) => a + '|' + lite(n);
for (const o of cat) {
  const a = areaOf(o);
  o.area = a;
  indexEvidence(o, places, supplement);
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
        o.era,
        o.style,
        o.author,
        o.reg,
        o.id,
        photoText(o),
      ].join(' ')
    )
  );
  const key = locKey(a, o.town ?? city);
  settle.set(key, (settle.get(key) || 0) + 1);
}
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
const planSheets = {
  1871: {
    src: 'File:Voronezh_plan_1871_Ilyin.jpg',
    name: 'А. А. Ильин, 1871',
    m: [1.78, 0.061, -0.063, 1.77, -101, -294],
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
