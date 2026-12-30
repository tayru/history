import { individualPlaces, splitPlaces } from './sharedHouses.mjs';
import { SupportFooter } from './SupportFooter';
import { memo, useMemo, useLayoutEffect, useRef, useState } from 'react';
import {
  all,
  hasObjectPhoto,
  events,
  districts,
  city,
  cityDistricts,
  areaLabel,
  lite,
  fmt,
  dataIndex,
  addressMatches,
  avenue,
  oldVoronezh,
  historicStreets,
  toPoint,
  idMap,
  uniq,
  archiveData,
  supplement,
  places,
  pairs,
} from './data';
import { epochKeys, filterEpoch, filterEpochs } from './period.mjs';
import { streetQuery } from './street.mjs';
import { streetView } from './streetLines.mjs';
import { StreetLink } from './StreetLink';
import { EraSwitch } from './Era';

import { featured } from './eras';
import { formerKey, readView, viewHash } from './voronezhView.mjs';
import { Row } from './Records';
import { FormerFilter, FormerSymbol, formerOptions, formerView } from './FormerLocality';
import { useApp, Select, Button, Icon, SearchBox, MapCredit } from './ui';
import { mountRegion } from './regionMap';

// In the dedicated locality filters, a newspaper title or a neighbouring
// village in the notes must not count as a match for the settlement name.
const formerIndex = new WeakMap();
function formerSearch(row) {
  if (!formerIndex.has(row))
    formerIndex.set(row, lite([row.before, ...(row.aliases || []), row.area, row.place, row.kind === 'Присоединение' ? row.after : '', row.date].join(' ')));
  return formerIndex.get(row);
}

// Keep partial results, but put «хутор Деев» ahead of Деевка and Колодеевка.
function rankNames(rows, query, local = false) {
  if (!query || rows.length < 2) return;
  const ranks = new Map();
  for (const row of rows) {
    const names = local
      ? [row[1], ...row.names.flatMap(x => [x.before, ...(x.aliases || [])])]
      : [row.before, row.after, ...(row.aliases || [])];
    const keys = names.filter(Boolean).map(lite);
    for (const name of [...keys]) {
      const short = name.replace(/^(?:рабочий поселок|поселок|село|деревня|хутор|слобода|кордон|станция) /, '');
      if (short !== name) keys.push(short);
    }
    ranks.set(row, keys.includes(query) ? 0 : keys.some(name => name.startsWith(query)) ? 1 :
      keys.some(name => name.includes(query)) ? 2 : 3);
  }
  rows.sort((a, b) => ranks.get(a) - ranks.get(b));
}
import { hasPhotoSource } from './photoSources.mjs';
import { byCollection, pickPlace } from './discoveries.mjs';
import './pilot.css';
import './directory.css';

const photoFilter = 'С фото';
const archiveFilter = 'Архивные фото';
const pairFilter = 'Фото до 1990 года и с 2000 года';

function CompareButton({ focus, items }) {
  const { show } = useApp();
  const preferred = focus || items.find((o) => pairs[o.photo]);
  if (!pairs[preferred?.photo]) return null;
  const p = places[preferred.photo];
  return (
    <button
      id="pilotCompare"
      title={'Сравнить фотографии разных лет · ' + p.title}
      aria-haspopup="dialog"
      onClick={() => show('compare', { p })}
    >
      <Icon name="columns-2" />
      Тогда и сейчас
    </button>
  );
}

const labels = {
  districts: 'Районы и округа',
  local: 'Города и сёла',
  catalog: 'Объекты',
  events: 'Хроника',
  renames: 'Старые названия',
  library: 'Библиотека',
};
const kinds = { events: 'topic', catalog: 'placeType', renames: 'kind', library: 'category', local: 2 };
// Sources use both singular and plural forms and distinguish sections of a street.
// Group them for browsing, retaining the original wording in the records.
const nameGroups = {
  Улица: 'Улицы и переулки',
  'Участок улицы': 'Улицы и переулки',
  Переулок: 'Улицы и переулки',
  Проспект: 'Улицы и переулки',
  Площадь: 'Площади',
  Село: 'Названия поселений',
  Деревня: 'Названия поселений',
  Город: 'Названия поселений',
  'Название поселения': 'Названия поселений',
  Переименование: 'Названия поселений',
  Разделение: 'Изменения границ поселений',
  Выделение: 'Изменения границ поселений',
};
function category(x, m) {
  const kind = x[kinds[m]];
  return m === 'renames' ? nameGroups[kind] ?? kind : kind;
}
const searches = {
  districts: 'Район или его центр',
  local: 'Название поселения или район',
  catalog: 'Название, адрес или год',
  events: 'Событие, место или год',
  renames: 'Старое или новое название',
  library: 'Название или организация',
};
const filters = {
  [photoFilter]: hasObjectPhoto,
  'Фото только по ссылке': (x) => !hasObjectPhoto(x) && hasPhotoSource(x),
  'Имперские объекты': (x) => epochKeys(x).includes('Имперский'),
  'Советские объекты': (x) => epochKeys(x).includes('Советский'),
  [archiveFilter]: (x) => x.archive || x.regionArchive || x.imperialPhotos?.length,
  [pairFilter]: (x) => x.pair,
  'Архив до 1990 года': (x) => x.archive,
  'Снимки с 2020 года': (x) => x.recent,
  'Ссылка на областной каталог': (x) => x.regionUrl,
  'Галереи храмов': (x) => x.gallery || x.templeLinks?.length,
  'Архивные фото по ссылке': (x) => x.imperialPhotos?.length,
  'Архивные фото на PastVu': (x) =>
    x.pastId || x.imperialPhotos?.some(({ url }) => url.startsWith('https://pastvu.com/p/')),
  'Снимки в радиусе 100 м': (x) => x.hasNearby,
  'Несколько изображений': (x) => x.pictureCount > 1,
  'С описанием Викигида': (x) => supplement.notes[x.id],
  'С фото на Викискладе': (x) => x.hasCommonsPhoto,
  'С фотоисториями': (x) => x.photo != null,
  Утраченные: (x) => x.lost,
  'Без датировки': (x) => epochKeys(x).includes('undated'),
  'С номером ЕГРОКН': (x) => x.reg,
  'С координатами': (x) => x.pos,
  'Без координат': (x) => !x.pos,
};
// The original keys remain valid in shared map links.
const objectChoices = new Map([
  [archiveFilter, 'Архивные фото и ссылки'],
  [pairFilter, 'Тогда и сейчас'],
  ['Несколько изображений', 'Два фото и больше'],
  ['Снимки с 2020 года', 'Фото с 2020 года'],
]);
const filterLabel = (key) => objectChoices.get(key) || key;

function catalogOptions(objects) {
  const areas = new Set();
  for (const o of objects) {
    areas.add(o.area);
    if (o.area === city) areas.add(o.district);
  }
  // Only offer filters that can narrow this catalogue without emptying it.
  const available = new Set();
  for (const [name, test] of Object.entries(filters)) {
    if (objects.some(test) && !objects.every(test)) available.add(name);
  }
  return { areas, available };
}
function ObjectFilter({ counts, history, value, change }) {
  const keys = [...objectChoices.keys()];
  if (history) keys.push('Имперские объекты', 'Советские объекты', 'Без датировки');
  if (value && !keys.includes(value)) keys.push(value);
  return (
    <select
      id={history ? 'hLast' : 'rgState'}
      aria-label="Фотографии места"
      value={value}
      onChange={(e) => change(e.target.value)}
    >
      <option value="">Любые фото · {fmt(counts.get('') || 0)}</option>
      {keys.map((key) => {
        const count = counts.get(key) || 0;
        return (count > 0 || key === value) && (
          <option key={key} value={key}>{filterLabel(key)} · {fmt(count)}</option>
        );
      })}
    </select>
  );
}
const eras = [
  'Сначала новые',
  'До 1585',
  '1585–1799',
  '1800–1916',
  '1917–1940',
  '1941–1945',
  '1946–1990',
  '1991–2026',
];
const CatalogueRow = memo(Row);
const initial = {
  former: '',
  collection: '',
  lost: false,
  epoch: '',
  overview: false,
  oldCity: false,
  a: '',
  k: '',
  t: '',
  q: '',
  town: '',
  subset: null,
  focus: null,
  page: 0,
  limit: 24,
};
function fits(x, s, m, history, atlas) {
  if (s.collection && !byCollection.get(s.collection)?.ids.includes(x.id)) return false;
  if (s.nameGroup && !s.nameGroup.places.has(x)) return false;
  if (!atlas && s.subset && !s.subset.has(x)) return false;
  if (s.town && lite(x.town ?? city) !== lite(s.town)) return false;
  if (s.related != null && !x.places?.includes(s.related)) return false;
  if (s.a) {
    if (history) {
      if ((m === 'events' ? x.era : x.district) !== s.a) return false;
    } else if (
      m === 'events'
        ? !x.areas.includes(s.a)
        : (m === 'districts' ? x.name : m === 'local' ? x[0] : x.area) !== s.a
    )
      return false;
  }
  if (s.k && category(x, m) !== s.k) return false;
  if (!s.t) return true;
  if (m === 'library') return x.accessGroup === s.t;
  if (s.t === 'С фотографиями') return x.places?.length;
  if (s.t === 'С пометками') return x.flag;
  if (s.t === 'Сначала новые') return true;
  const [lo, hi] = s.t === 'До 1585' ? [-Infinity, 1584] : s.t.split('–').map(Number);
  return x.year >= lo && x.year <= hi;
}
function savedMapView() {
  try {
    const v = JSON.parse(sessionStorage.getItem('atlas-view-v1'));
    if (
      v &&
      [v.X, v.Y, v.S].every(Number.isFinite) &&
      v.S > 0 &&
      v.S <= 36 &&
      v.X >= 0 &&
      v.X <= 16000 &&
      v.Y > 0 &&
      v.Y < 20000
    )
      return v;
  } catch {}
  return null;
}
function sharedEntry(hash) {
  if (!hash) return null;
  const mapped = all.catalog.filter((o) => o.pos);
  const { areas, available } = catalogOptions(mapped);
  const entry = readView(hash, toPoint, {
    area: (v) => areas.has(v),
    formerPlaces: all.renames,
    collection: (id) => byCollection.get(id)?.ids.some((key) => idMap.get(key)?.pos),
    era: (v) => mapped.some((o) => filterEpochs(o).includes(filterEpoch(v))),
    filter: (v) => available.has(v === 'До 1990 и после 1999' ? pairFilter : v),
    kind: (v) => mapped.some((o) => o.placeType === v || o.kind === v),
    town: (v) => mapped.some((o) => (o.town ?? city) === v),
    streets: historicStreets,
    places: idMap,
  });
  if (entry?.state.epoch) {
    const { epoch, focus } = entry.state;
    // A shared pre-migration view may focus either a building or a burial.
    const reclassified = (epoch === 'Революция' && (focus?.transition ||
      focus?.dates.some(d => d.date === focus.laterDate?.date && d.era === epoch))) ||
      (epoch === 'Современный' && focus?.laterDate);
    entry.state.epoch = filterEpoch(reclassified ? focus.era : epoch);
  }
  if (entry?.state.t === 'До 1990 и после 1999') entry.state.t = pairFilter;
  if (entry?.state.t === 'Утраченные') {
    entry.state.lost = true;
    entry.state.t = '';
  }
  return entry;
}
export function Directory({ mode, request, onEmpire, sharedMap, shareMap }) {
  const { show, go, openMap } = useApp();
  const history = mode === 'history',
    atlas = mode === 'atlas';
  // The key changes only when a new shared URL opens. Returning from a card preserves live pans.
  const [entry] = useState(() => sharedEntry(sharedMap));
  const [states, setStates] = useState(() =>
    entry ? { atlascatalog: { ...initial, ...entry.state } } : {}
  ),
    [dir, setDir] = useState('catalog'),
    [hist, setHist] = useState('events'),
    [mapOpen, setMapOpen] = useState(false),
    [expanded, setExpanded] = useState(false);
  const m = atlas ? 'catalog' : history ? hist : dir,
    key = mode + m;
  const s = states[key] || initial;
  const former = atlas && s.former;
  const formerDirectory = m === 'renames' && ['Упразднение', 'Исчезнувшее поселение', 'Присоединение'].includes(s.k);
  const formerPlaces = useMemo(() => all.renames.filter(r => r.locationHint)
    .map(row => ({ ...row, pos: toPoint(row.locationHint), title: row.before, search: formerSearch(row) }))
    .sort((a, b) => a.before.localeCompare(b.before, 'ru')), [all.renames]);
  const root = useRef(),
    rows = useRef(),
    engine = useRef(),
    mapTrail = useRef([]),
    otherTrail = useRef([]),
    trail = atlas ? mapTrail : otherTrail,
    restore = useRef(entry ? { view: entry.view } : null);
  useLayoutEffect(() => {
    if (mode === 'region') root.current.scrollTop = 0;
  }, [mode]);
  const mapScroll = useRef({ scroll: 0, outer: 0 });
  const parked = useRef(null);
  const lastMapView = useRef(null);
  const hasSavedView = useRef(false);
  const [wide, setWide] = useState(false);
  const [pastMap, setPastMap] = useState(false);
  const filtersFromMap = useRef(false);
  const savedList = useRef(null);
  const isStacked = () => matchMedia('(max-width: 850px)').matches;
  function showList() {
    const el = root.current;
    if (!el || !isStacked()) return;
    const panel = el.querySelector('#rgPanel');
    if (panel) el.scrollTop += panel.getBoundingClientRect().top - el.getBoundingClientRect().top;
  }
  function jumpToList() {
    const saved = savedList.current;
    savedList.current = null;
    if (saved && saved.state === s && !expanded) root.current.scrollTop = saved.offset;
    else showList();
  }
  function jumpToMap() {
    savedList.current = expanded ? null : { state: s, offset: root.current.scrollTop };
    setExpanded(false);
    root.current.scrollTop = 0;
  }
  useLayoutEffect(() => {
    if (!atlas || wide) return;
    const el = root.current;
    const scene = el.querySelector('#rgScene');
    function sync() {
      setPastMap(isStacked() && el.scrollTop > scene.offsetHeight * 0.6);
    }
    const observer = new ResizeObserver(sync);
    observer.observe(scene);
    el.addEventListener('scroll', sync);
    sync();
    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', sync);
    };
  }, [atlas, wide]);
  const [stack, setStack] = useState(null);
  const panelScroll = useRef(0);
  function toggleMap() {
    if (!wide) panelScroll.current = rows.current.scrollTop;
    setWide(!wide);
  }
  useLayoutEffect(() => {
    if (!wide && atlas && panelScroll.current) {
      rows.current.scrollTop = panelScroll.current;
      panelScroll.current = 0;
    }
  }, [wide, atlas]);
  const [paged, setPaged] = useState(false);
  const [listScrolled, setListScrolled] = useState(false);
  function trackScroll(part, offset) {
    const current = mapScroll.current;
    current[part] = offset;
    const mapHeight = isStacked() ? root.current.querySelector('#rgScene')?.offsetHeight || 0 : 0;
    setListScrolled(current.scroll + current.outer > mapHeight + 150);
  }
  const pageMode = useRef(paged);
  pageMode.current = paged;
  const sentinel = useRef(null);
  const lastRandom = useRef();
  const current = useRef(s);
  current.current = s;
  function update(patch, reset = false) {
    panelScroll.current = 0;
    if (reset && !patch.subset && !restore.current) trail.current = [];
    setStates((prev) => ({
      ...prev,
      [key]: { ...(reset ? initial : s), focus: null, fromFilter: false, page: 0, limit: 24, ...patch },
    }));
    if (rows.current) rows.current.scrollTop = 0;
    if (history) root.current.scrollTop = 0;
  }
  const change = (patch) => {
    trail.current = [];
    const leaving = 'a' in patch || patch.oldCity === false;
    update({
      subset: null,
      ...('k' in patch ? { mappedOnly: false } : {}),
      ...('a' in patch ? { collection: '', nameGroup: null } : {}),
      ...(leaving || 'q' in patch ? { street: null } : {}),
      ...(leaving && s.street && s.q === s.street.before ? { q: '' } : {}),
      ...patch,
    });
  };
  function select(section, a = '', params = {}) {
    if (atlas) {
      setWide(!!params.oldCity && window.matchMedia('(max-width: 850px)').matches);
      panelScroll.current = 0;
    }
    trail.current = [];
    if (history) setHist(section);
    else setDir(section);
    setStates((prev) => ({ ...prev, [mode + section]: { ...initial, a, ...params } }));
    root.current.scrollTop = 0;
  }
  function explore(selection) {
    // The trail owns the previous query, page and viewport until Back is pressed.
    setPaged(false);
    update({
      ...initial,
      ...(s.oldCity ? { oldCity: true, a: city } : {}),
      ...selection,
      fromFilter: hasFilters,
    });
  }
  function drill(items, source) {
    setWide(false);
    if (s.subset?.size === items.length && items.every((item) => s.subset.has(item))) {
      rows.current.querySelector('button')?.focus();
      return;
    }
    trail.current.push({
      ...current.current,
      paged: pageMode.current,
      view: engine.current?.position(),
      scroll: panelScroll.current || rows.current.scrollTop,
      outer: root.current.scrollTop,
    });
    const group = { subset: new Set(items) };
    if (atlas) explore(group);
    else update(group);
    root.current.scrollTop = 0;
    if (source === 'viewport' && atlas && isStacked()) requestAnimationFrame(showList);
  }
  function back() {
    setWide(false);
    const last = trail.current.pop() || initial;
    restore.current = last;
    const { view, scroll, outer, paged: previousMode, ...previous } = last;
    if (previousMode != null) setPaged(previousMode);
    update(previous, true);
  }
  const seen = useRef();
  useLayoutEffect(() => {
    if (!request || request === seen.current || request.mode !== mode) return;
    seen.current = request;
    const { section, a, point, ...params } = request;
    if (params.former) {
      const { anchor, ...selection } = params;
      // Switching from the directory mounts the atlas once with its previous filters.
      // Consume this view only after the new selection has reached the map.
      restore.current = { formerRequest: request, view: anchor ? formerView(anchor) : null };
      setExpanded(false);
      setPaged(false);
      select('catalog', a, { ...selection, formerRequest: request, former: anchor ? 'all' : params.former });
      return;
    }
    if (point) {
      if (s.focus === point) {
        if (request.togglePin) back();
        else {
          root.current.scrollTop = 0;
          if (engine.current) engine.current.fit();
          else parked.current = { ...parked.current, view: null, outer: 0 };
        }
        return;
      }
      if (!s.focus)
        trail.current.push({
          paged,
          ...s,
          // When returning from another directory the map engine mounts after this effect.
          view: parked.current?.view ?? engine.current?.position(),
          scroll: parked.current?.scroll ?? (panelScroll.current || rows.current.scrollTop),
          outer: parked.current?.outer ?? root.current.scrollTop,
        });
      if (atlas && hasFilters)
        explore({
          focus: point,
          ...(s.oldCity && !oldVoronezh.has(point) ? { oldCity: false, a: '' } : {}),
        });
      else setStates((prev) => ({ ...prev, [key]: { ...s, focus: point } }));
      root.current.scrollTop = 0;
    } else if (section) {
      if (params.street) restore.current = { view: streetView(params.street.paths) };
      select(section, a, params);
    }
  }, [request, mode]);
  // Keep the map, list, epoch totals and random selection on the same set of places.
  const source = useMemo(() => {
    if (former) return formerPlaces;
    if (atlas) return all.catalog.filter((o) => o.pos);
    if (history) return m === 'catalog' ? archiveData.catalog : archiveData.events;
    return all[m];
  }, [atlas, history, m, former, formerPlaces]);
  const catalog = useMemo(() => m === 'catalog' && !former ? catalogOptions(source) : null, [m, source, former]);
  const categories = useMemo(() => {
    if (!kinds[m] || former) return [];
    if (m !== 'renames') return uniq(source, kinds[m]);
    return [...new Set(source.map((x) => category(x, m)))].sort((a, b) => a.localeCompare(b, 'ru'));
  }, [source, m, former]);
  // A saved registry filter may cover several of today's visitor categories.
  const legacyKind = catalog && s.k && !categories.includes(s.k);
  const mapCounts = useMemo(() => {
    const counts = Object.fromEntries(formerOptions.map(({ kind }) => [kind, 0]));
    const words = former ? lite(s.q).split(' ') : [];
    for (const row of formerPlaces) {
      if (former && s.a && s.a !== row.area) continue;
      if (!words.every(word => row.search.includes(word))) continue;
      counts.all++;
      counts[row.kind]++;
    }
    return counts;
  }, [formerPlaces, s.a, s.q, former]);
  const formerCounts = useMemo(() => {
    if (m !== 'local' || s.k) return {};
    const counts = { 'Упразднение': 0, 'Исчезнувшее поселение': 0, 'Присоединение': 0 };
    const words = lite(s.q).split(' ');
    for (const row of all.renames) {
      if (!Object.hasOwn(counts, row.kind) || (s.a && row.area !== s.a)) continue;
      const search = formerSearch(row);
      if (words.every(word => search.includes(word))) counts[row.kind]++;
    }
    return counts;
  }, [m, s.a, s.k, s.q]);
  const oldStreet = s.oldCity && s.q && historicStreets.find((r) => lite(r.before) === lite(s.q));
  const streetHits = useMemo(() => {
    const query = lite(s.q);
    if (former || m !== 'catalog' || (s.a && s.a !== city) || query.length < 3 || streetQuery(query)) return [];
    return historicStreets.filter((row) =>
      [row.before, row.after, ...(row.aliases || [])].some((name) => lite(name) === query)
    );
  }, [former, m, s.a, s.q]);
  const { matches, facets } = useMemo(() => {
    const words = lite(s.q).split(' ');
    const exact =
      m === 'catalog' &&
      (s.a === city && streetQuery(lite(s.q)) ? new Set(avenue) : addressMatches(s.q));
    // Count each menu with the other filters applied, excluding its own selection.
    const facets = { lost: 0, area: new Map(), kind: new Map(), status: new Map() };
    if (former) {
      const matches = source.filter(row =>
        (former === 'all' || former === row.kind) &&
        (!s.a || row.area === s.a) &&
        words.every(w => row.search.includes(w)));
      rankNames(matches, words.join(' '));
      return { matches, facets };
    }
    const add = (map, key) => map.set(key, (map.get(key) || 0) + 1);
    const base = m === 'catalog' ? { ...s, a: '', k: '', t: '' } : s;
    const tests = catalog ? [...catalog.available].filter((name) =>
      objectChoices.has(name) || history || name === s.t) : [];
    const filtered = source.filter(
      (x) =>
        (!s.oldCity ||
          (oldVoronezh.has(x) &&
            (!oldStreet ||
              x.former?.some((v) => (s.street ? v === s.street : v.before === oldStreet.before))))) &&
        fits(x, base, m, history, atlas) &&
        (formerDirectory
          ? words.every(w => formerSearch(x).includes(w))
          : exact
          ? exact.has(x)
          : words.every(
              (w) =>
                (dataIndex.get(x) || lite([x.title, x.date, x.text, x.topic].join(' '))).includes(w) ||
                (x.streetAliases && lite(x.streetAliases).includes(w))
            ))
    );
    const selected = !catalog ? filtered : filtered.filter((x) => {
      const area = history ? x.district : x.area;
      const district = !history && area === city ? x.district : null;
      const inArea = !s.a || s.a === area || s.a === district;
      const kind = category(x, m);
      const inKind = !s.k || s.k === (legacyKind ? x.kind : kind);
      const inStatus = !s.t || !filters[s.t] || filters[s.t](x);
      const inLoss = !s.lost || x.lost;
      if (!s.epoch || filterEpochs(x).includes(s.epoch)) {
        if (inArea && inKind && inStatus && x.lost) facets.lost++;
        if (!inLoss) return false;
        if (inKind && inStatus) {
          add(facets.area, area);
          if (district) add(facets.area, district);
        }
        if (inArea && inStatus) {
          add(facets.kind, kind);
          if (legacyKind && inKind) add(facets.kind, s.k);
        }
        if (inArea && inKind) {
          add(facets.status, '');
          for (const name of tests) if (filters[name](x)) add(facets.status, name);
        }
      }
      return inArea && inKind && inStatus && inLoss;
    });
    if (s.t === 'Сначала новые') selected.reverse();
    // Лиски also matches the district Лискинский. Put actual place names and
    // their historic equivalents first without dropping district matches.
    if (m === 'local' || m === 'renames') rankNames(selected, words.join(' '), m === 'local');
    if (atlas)
      selected.sort(
        (a, b) =>
          (featured.get(a.id)?.rank ?? 100) - (featured.get(b.id)?.rank ?? 100) ||
          (a.photo ?? 999) - (b.photo ?? 999) ||
          Number(b.hasPicture) - Number(a.hasPicture)
      );
    return { matches: selected, facets };
  }, [
    source,
    former,
    formerDirectory,
    catalog,
    s.epoch,
    m,
    atlas,
    history,
    s.a,
    s.q,
    s.k,
    s.t,
    s.lost,
    s.collection,
    s.town,
    s.subset,
    s.nameGroup,
    s.related,
    s.oldCity,
    oldStreet,
    s.street,
  ]);
  const showEpoch = m === 'catalog' && !history && !former;
  const epochCounts = useMemo(() => {
    const counts = { '': 0 };
    if (showEpoch)
      for (const o of matches) {
        for (const k of filterEpochs(o)) counts[k] = (counts[k] || 0) + 1;
        counts['']++;
      }
    return counts;
  }, [matches, showEpoch]);
  const filtered = useMemo(
    () => {
      if (formerDirectory && s.mappedOnly)
        return matches.filter(row => row.locationHint);
      return s.epoch ? matches.filter((o) => filterEpochs(o).includes(s.epoch)) : matches;
    },
    [matches, s.epoch, s.mappedOnly, formerDirectory]
  );
  const mappedCount = formerDirectory
    ? matches.filter(row => row.locationHint).length : 0;
  const listItems = useMemo(() => {
    if (!atlas || (!s.subset && !(s.focus && s.fromFilter))) return filtered;
    const first = s.subset ? new Set(individualPlaces([...s.subset])) : new Set([s.focus]);
    return [...filtered.filter((x) => first.has(x)), ...filtered.filter((x) => !first.has(x))];
  }, [filtered, atlas, s.subset, s.focus, s.fromFilter]);
  const n = filtered.length;
  const group = byCollection.get(s.collection);
  function discover() {
    show('discover', {
      title: 'Воронеж · Архитекторы и семьи',
      count: listItems.length,
      random: () => {
        const o = pickPlace(listItems, lastRandom.current);
        if (!o) return;
        lastRandom.current = o.id;
        show('record', { id: o.id });
      },
    });
  }
  function focusFormer(row) {
    engine.current?.centreFormer(formerView(row));
    root.current.scrollTop = 0;
  }
  function showFormer(rows) {
    show('former', {
      title: rows.length === 1 ? rows[0].before : 'Поселения рядом',
      rows,
      onMap: focusFormer,
    });
  }
  const noMap = !atlas && m === 'catalog' &&
    (s.t === 'Без координат' || (s.nameGroup && !filtered.some((o) => o.pos)));
  const reader = noMap || ['events', 'library', 'renames'].includes(m);
  // Capture before the map engine is destroyed when another directory replaces it.
  useLayoutEffect(() => {
    if (!atlas) return;
    function persist() {
      const view = engine.current?.position();
      if (view?.S > 0 && !view.userPoint && !current.current.former)
        try {
          sessionStorage.setItem('atlas-view-v1', JSON.stringify(view));
        } catch {}
    }
    window.addEventListener('pagehide', persist);
    return () => {
      window.removeEventListener('pagehide', persist);
      parked.current = { ...mapScroll.current, view: engine.current?.position() };
    };
  }, [atlas]);
  useLayoutEffect(() => {
    if (history || reader) return;
    if (restore.current?.formerRequest && restore.current.formerRequest !== s.formerRequest) return;
    const prev = restore.current || (atlas && parked.current);
    if (atlas) parked.current = null;
    restore.current = null;
    const instance = mountRegion(root.current, {
      atlas,
      section: m,
      former,
      filtered,
      focus: s.focus,
      centre:
        atlas &&
        !former &&
        !s.epoch &&
        !s.overview &&
        !s.collection &&
        (!s.a || s.a === city) &&
        !s.subset &&
        !s.q &&
        !s.k &&
        !s.lost &&
        !s.t &&
        !s.town,
      subset: s.subset,
      open: select,
      activeEra: s.epoch,
      oldCity: s.oldCity,
      selectedStreet: s.oldCity && s.street,
      openHeritage: former ? x => showFormer([x]) : (x) => show('record', { id: x.id, activeEra: s.epoch }),
      drillInto: former ? showFormer : drill,
      onStack: setStack,
      view:
        prev?.view || (atlas && !filtered.length && lastMapView.current) ||
        (atlas && !s.focus && !s.subset && !hasSavedView.current ? savedMapView() : null),
    });
    engine.current = instance;
    if (atlas && shareMap)
      shareMap.current = () => {
        const view = instance.sharePosition();
        return {
          hash: viewHash(view, current.current),
          atUser: view.userPoint?.[0] === view.X && view.userPoint?.[1] === view.Y,
        };
      };
    if (atlas) hasSavedView.current = true;
    if (prev) {
      rows.current.scrollTop = prev.scroll || 0;
      root.current.scrollTop = prev.outer || 0;
    }
    return () => {
      if (atlas && shareMap) shareMap.current = null;
      if (atlas) lastMapView.current = instance.position();
      instance.destroy();
      engine.current = null;
    };
  }, [filtered, key, s.overview, s.focus, s.epoch, s.oldCity, s.street, s.formerRequest]);
  useLayoutEffect(() => {
    if (!atlas || (!wide && !s.focus && !s.subset)) return;
    const escape = (e) => {
      if (
        e.key === 'Escape' &&
        !e.defaultPrevented &&
        !document.querySelector('dialog[open]') &&
        !e.target.closest('input,select') &&
        root.current?.getClientRects().length
      ) {
        if (wide) setWide(false);
        else back();
      }
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [atlas, wide, s.focus, s.subset]);
  const shown = atlas ? Math.max(40, s.limit) : s.limit;
  function more() {
    setStates((prev) => {
      const active = prev[key] || initial;
      if (active !== s) return prev;
      return { ...prev, [key]: { ...active, limit: shown + 40 } };
    });
  }
  useLayoutEffect(() => {
    const next = sentinel.current;
    if (!atlas || paged || shown >= n || !next || !window.IntersectionObserver) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) more();
      },
      { rootMargin: '500px 0px' }
    );
    obs.observe(next);
    return () => obs.disconnect();
  }, [atlas, s, paged, n, shown]);
  function resetList() {
    trail.current = [];
    restore.current = null;
    update({}, true);
    setPaged(false);
    root.current.scrollTop = 0;
    engine.current?.centre();
  }
  function togglePages() {
    const boundary = Math.max(
      0,
      root.current.getBoundingClientRect().top,
      rows.current.getBoundingClientRect().top
    );
    const index = Array.from(rows.current.querySelectorAll('.placeRow')).findIndex(
      (el) => el.getBoundingClientRect().bottom > boundary
    );
    const offset = (paged ? s.page : 0) + Math.max(index, 0);
    const page = paged ? 0 : Math.floor(offset / 40) * 40;
    setStates((prev) => ({ ...prev, [key]: { ...s, page, limit: offset + 40 } }));
    setPaged(!paged);
    requestAnimationFrame(() =>
      rows.current?.querySelectorAll('.placeRow')[offset - page]?.scrollIntoView({ block: 'start' })
    );
  }
  const target = cityDistricts.includes(s.a) ? city : s.a;
  const options = history
    ? m === 'catalog'
      ? cityDistricts
      : archiveData.eras
    : [
        ...districts
          .filter((d) => former
            ? d.name === s.a || source.some(row => row.area === d.name && (former === 'all' || row.kind === former))
            : !catalog || catalog.areas.has(d.name) || d.name === s.a)
          .flatMap((d) => [
            [d.name, areaLabel(d.name)],
            ...(catalog && d.name === city ? cityDistricts.map((name) => [name, name + ' район']) : []),
          ]),
      ];
  const status =
    m === 'events'
      ? history
        ? ['Сначала новые', 'С фотографиями', 'С пометками']
        : eras
      : m === 'library'
        ? uniq(source, 'accessGroup')
        : [];
  const hasFilters = !!(
    former ||
    s.collection ||
    s.nameGroup ||
    s.epoch ||
    s.q ||
    s.k ||
    s.a ||
    s.t ||
    s.lost ||
    s.town ||
    s.related != null
  );
  const clear = hasFilters || !!s.subset;
  const shortcuts = [photoFilter, archiveFilter].filter((name) => catalog?.available.has(name));
  const visibleStatus = shortcuts.includes(s.t) ? '' : filterLabel(s.t);
  function counted(items, counts, current) {
    return items.flatMap((item) => {
      const [key, label] = Array.isArray(item) ? item : [item, item];
      const count = counts.get(key) || 0;
      return count || key === current ? [[key, label + ' · ' + fmt(count)]] : [];
    });
  }
  // Changing area also clears these constraints, so totals would be misleading.
  const countAreas = catalog && !s.town && !s.oldCity && !s.collection && !s.nameGroup &&
    !s.subset && !streetQuery(lite(s.q));
  const extraFilters = [s.k, s.a, visibleStatus].filter(Boolean).length;
  function toggleFilters() {
    setExpanded(!expanded);
    if (!isStacked()) return;
    if (!expanded) filtersFromMap.current = !pastMap;
    requestAnimationFrame(() => {
      const el = root.current;
      if (!el?.classList.contains('atlas')) return;
      if (expanded && filtersFromMap.current) el.scrollTop = 0;
      else showList();
    });
  }
  function showAllHere() {
    trail.current = [];
    restore.current = { view: engine.current?.position() };
    setPaged(false);
    update({}, true);
    root.current.scrollTop = 0;
  }
  const prefix = history ? 'h' : 'rg';
  function pageTo(page) {
    setStates((prev) => ({ ...prev, [key]: { ...s, page } }));
    rows.current.scrollTop = 0;
    if (root.current.scrollTop > 0) {
      if (isStacked()) showList();
      else root.current.scrollTop = 0;
    }
    requestAnimationFrame(() => rows.current?.querySelector('button')?.focus({ preventScroll: true }));
  }
  const tools = (
    <>
      <SearchBox
        id={history ? 'hFind' : 'rgQuery'}
        label={former ? 'Поселение, район или год' : searches[m]}
        onFocus={() => {
          if (atlas && isStacked()) requestAnimationFrame(showList);
        }}
        onSubmit={() => {
          const el = root.current;
          if (!el || !isStacked()) return;
          const header = el.querySelector('.atlasTitle');
          const y = rows.current.getBoundingClientRect().top - el.getBoundingClientRect().top;
          el.scrollTop += y - (header?.offsetHeight || 0);
        }}
        value={s.q}
        change={(q) => change({ q })}
      />
      {former && (
        <div className="formerModes" role="group" aria-label="Статус поселений">
          {formerOptions.map(({ kind, label, hint }) => (
            <button key={kind} aria-pressed={former === kind} title={hint}
              disabled={!mapCounts[kind] && kind !== 'all' && former !== kind}
              onClick={() => change({ former: kind })}>
              <FormerSymbol kind={kind} />{label}
            </button>
          ))}
        </div>
      )}
      {showEpoch && <EraSwitch counts={epochCounts} value={s.epoch} change={(epoch) => change({ epoch })} />}
      <Select
        id={history ? 'hFirst' : 'rgArea'}
        label={history && m === 'events' ? 'Период' : 'Район или округ'}
        hidden={m === 'library'}
        placeholder={history ? (m === 'events' ? 'Все эпохи' : 'Все районы') : 'Вся область'}
        value={s.a}
        options={countAreas ? counted(options, facets.area, s.a) : options}
        change={(a) =>
          change({ a, town: '', oldCity: !!s.oldCity && (a === city || cityDistricts.includes(a)) })
        }
      />
      <Select
        id={history ? 'hSecond' : 'rgKind'}
        label={catalog ? "Тип места" : "Рубрика"}
        hidden={!!former || !kinds[m]}
        placeholder={catalog ? 'Все типы мест' : m === 'events' ? 'Все темы' : 'Все виды'}
        value={s.k}
        options={catalog ? counted(legacyKind ? [...categories, [s.k, s.k + ' (реестр)']] : categories, facets.kind, s.k) : categories}
        change={(k) => change({ k })}
      />
      {m === 'catalog' && !former ? (
        <ObjectFilter counts={facets.status} history={history} value={s.t} change={(t) => change({ t })} />
      ) : (
        <Select
          id={history ? 'hLast' : 'rgState'}
          label={m === 'library' ? 'Условия доступа' : 'Период или порядок записей'}
          hidden={!status.length}
          placeholder={m === 'events' ? 'Сначала старые' : 'Любой доступ'}
          options={status}
          value={s.t}
          change={(t) => change({ t })}
        />
      )}
      {showEpoch && !wide && (
        <div className="pilotShortcuts" role="group" aria-label="Быстрые фильтры">
          <button
            id="lostPlaces"
            aria-pressed={s.lost}
            disabled={!s.lost && !facets.lost}
            onClick={() => change({ lost: !s.lost })}
          >
            Утраченные · {fmt(facets.lost)}
          </button>
          {atlas && expanded && formerPlaces.length > 0 && (
            <button id="formerMap" onClick={() => go('atlas', { section: 'catalog', former: 'all' })}>
              Бывшие поселения · {fmt(formerPlaces.length)}
            </button>
          )}
          {atlas && !expanded && !visibleStatus && shortcuts.map((filter) => (
            <button
              key={filter}
              aria-pressed={s.t === filter}
              disabled={!facets.status.has(filter) && s.t !== filter}
              title={filter === archiveFilter ? 'Старые снимки в атласе и по ссылкам на архивы' : 'Фото в атласе'}
              onClick={() => change({ t: s.t === filter ? '' : filter })}
            >
              {filter} · {fmt(facets.status.get(filter) || 0)}
            </button>
          ))}
        </div>
      )}
      <div className={history ? 'hsummary' : 'rgMeta'}>
        <span id={history ? 'hCount' : 'rgTotal'} role="status">
          {n === source.length ? 'Всего ' + fmt(n) : 'Найдено ' + fmt(n) + ' из ' + fmt(source.length)}
        </span>
        {!atlas && !history && m === 'events' && (
          <button id="cityChronicle" onClick={() => go('history', { section: 'events' })}>
            Хроника Воронежа <Icon name="arrow-right" />
          </button>
        )}
        {!atlas && m === 'renames' && (
          <button id="oldVoronezh" onClick={() => show('oldCity')}>Воронеж до 1917 года</button>
        )}
        {atlas && expanded && !former && (
          <button id="discoverPlaces" onClick={discover} aria-haspopup="dialog">Архитекторы и семьи</button>
        )}
        {atlas && expanded && (
          <button id="allEvents" onClick={() => go('region', { section: 'events', a: target })}>
            Хроника <Icon name="arrow-right" />
          </button>
        )}
        <button
          hidden={!clear || (atlas && !expanded)}
          id={history ? 'hReset' : 'rgClear'}
          onClick={atlas ? resetList : () => update({}, true)}
        >
          Сбросить
        </button>
      </div>
    </>
  );
  const contents = (
    <>
      <div id={prefix + 'List'}>
        {listItems
          .slice(atlas && paged ? s.page : 0, atlas && paged ? s.page + 40 : shown)
          .map((x, i) => (
            <CatalogueRow
              key={x.locationHint ? formerKey(x) : x.id || i}
              x={
                history && m === 'events'
                  ? { ...x, sources: x.sources.map((k) => archiveData.sources[k]) }
                  : x
              }
              section={former ? 'renames' : m}
              onFormer={former ? focusFormer : undefined}
              sequence={m === 'catalog' ? listItems : undefined}
              oldCity={s.oldCity}
              activeEra={s.epoch}
              atlas={atlas}
              selected={s.focus === x}
              history={history}
            />
          ))}
        {atlas && !paged && shown < n && (
          <button ref={sentinel} id="loadPlaces" onClick={more}>
            Показать ещё {Math.min(40, n - shown)}
          </button>
        )}
        {!n && (atlas && !former && source.length < all.catalog.length ? (
          <div className="hNone">
            На карте таких мест нет.
            <button
              className="searchFullCatalog"
              onClick={() => go('region', {
                section: 'catalog', q: s.q, k: s.k, town: s.town, a: s.a, t: s.t, lost: s.lost, epoch: s.epoch,
              })}
            >
              {s.q ? 'Искать во всём каталоге' : 'Открыть полный каталог'}
            </button>
          </div>
        ) : atlas ? (
          <div className="noPlaces" role="status">
            <strong>Совпадений нет</strong>
            <span>{s.q ? 'Проверьте название или попробуйте другой адрес.' : 'Попробуйте изменить фильтры.'}</span>
            {s.q ? (
              <button type="button" onClick={() => {
                const input = root.current.querySelector('#rgQuery');
                input.focus();
                input.select();
              }}>Изменить запрос</button>
            ) : <button type="button" onClick={resetList}>Показать все места</button>}
          </div>
        ) : <p className="hNone">Совпадений нет. Измените запрос или сбросьте фильтры.</p>)}
      </div>
      <button
        hidden={atlas || s.limit >= n}
        id={history ? 'hMore' : 'rgNext'}
        onClick={() => {
          setStates((prev) => ({ ...prev, [key]: { ...s, limit: s.limit + 24 } }));
          requestAnimationFrame(() => {
            const el = document.getElementById(prefix + 'List').children[s.limit];
            if (el) {
              el.tabIndex = -1;
              el.focus({ preventScroll: true });
              el.scrollIntoView({ block: 'nearest' });
            }
          });
        }}
      >
        Показать ещё {Math.min(24, n - s.limit)}
      </button>
      {m === 'events' && n > 0 && <SupportFooter compact />}
    </>
  );
  const { places: groupItems, overview } = splitPlaces(stack ? [...stack] : []);
  const groupList = atlas && stack && stack === s.subset && !s.focus && (
    <section className="mapStack" aria-label="Объекты в группе">
      <div className="stackTitle">
        <strong>Места в группе · {fmt(groupItems.length)}</strong>
        <button aria-label="Скрыть список группы" onClick={() => setStack(null)}>
          {wide ? 'Закрыть' : 'К каталогу'}
        </button>
      </div>
      <div className="stackList">
        {overview.map((o) => (
          <button key={o.id} className="overviewLink" onClick={() => show('record', { id: o.id })}>
            {o.id === '3630120000' ? 'Оба дома' : 'Общая карточка · ' + o.title}
          </button>
        ))}
        {groupItems.map((o) => (
          <button
            key={o.id}
            data-stack-id={o.id}
            onClick={() => show('record', { id: o.id, sequence: groupItems })}
          >
            <span>
              <strong>{o.title}</strong>
              <small>
                {[o.showCatalogId && '№ ' + o.id, o.year, o.address || o.town || o.area]
                  .filter(Boolean)
                  .join(' · ') || '№ ' + o.id}
              </small>
            </span>
            <Icon name="chevron-right" />
          </button>
        ))}
      </div>
    </section>
  );
  if (history)
    return (
      <section id="chronicle" ref={root}>
        <div className="histwrap">
          <div className="histhead">
            <button onClick={() => go('region', { section: 'events' })}>← К хронике области</button>
            <h2>Хроника Воронежа</h2>
            <button id="aboutData" onClick={() => show('rights', { title: 'Источники и права' })}>
              Об источниках <Icon name="info" />
            </button>
          </div>
          <div className="histgrid">
            <div className="hfilters">
              <div className="hswitch">
                {['events', 'catalog'].map((k, i) => (
                  <button
                    key={k}
                    id={i ? 'rMode' : 'eMode'}
                    aria-pressed={m === k}
                    onClick={() => setHist(k)}
                  >
                    {labels[k]} <span>{archiveData[k].length}</span>
                  </button>
                ))}
              </div>
              {tools}
              <p id="hIntro">
                {m === 'events'
                  ? 'Снимки и события могут относиться к разным годам.'
                  : 'Дата может относиться к постройке, перестройке или событию.'}
              </p>
            </div>
            <div id="hContent">{contents}</div>
          </div>
        </div>
      </section>
    );
  return (
    <section
      id="region"
      onScroll={
        atlas
          ? (e) => {
              trackScroll('outer', e.currentTarget.scrollTop);
            }
          : undefined
      }
      ref={root}
      className={[
        atlas && 'atlas',
        atlas && wide && 'mapWide',
        former && 'formerAtlas',
        !atlas && mapOpen && 'directoryMapOpen',
        reader && 'reader',
        expanded && 'moreFilters',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="rgTitle">
        <h2>Воронеж и область</h2>
        {!atlas && !reader && (
          <button
            className="directoryMapToggle"
            aria-controls="rgScene"
            aria-expanded={mapOpen}
            aria-label={mapOpen ? 'Скрыть схему каталога' : 'Показать схему каталога'}
            onClick={() => setMapOpen(!mapOpen)}
          >
            <Icon name="map" />Схема
          </button>
        )}
        <button id="rgHelp" aria-label="Источники" onClick={() => show('rights', { title: 'Источники и права' })}>
          <span>Источники</span>
          <Icon name="info" />
        </button>
      </div>
      <div className="rgTabs">
        {[
          ['Места', ['catalog', 'local', 'districts']],
          ['Материалы', ['renames', 'events', 'library']],
        ].map(([label, keys]) => (
          <div className="directoryGroup" role="group" aria-label={label} key={label}>
            <strong>{label}</strong>
            {keys.map((k) => (
              <button
                key={k}
                data-rg={k}
                aria-pressed={m === k}
                onClick={() => {
                  if (k === m) return;
                  const next = states['region' + k];
                  // A city district is only valid in the object catalogue.
                  const area = k === 'library' ? '' : target;
                  if (next && (next.a === area || m === 'library' ||
                    (k === 'catalog' && area === city && cityDistricts.includes(next.a)))) {
                    setDir(k);
                    root.current.scrollTop = 0;
                    rows.current.scrollTop = 0;
                  } else select(k, area);
                }}
              >
                {labels[k]} <span>{fmt(all[k].length)}</span>
              </button>
            ))}
          </div>
        ))}
      </div>
      <div className="rgInner">
        <div id="rgPanel">
          {atlas && (
            <div className="atlasTitle atlasOnly">
              <h2>{former ? 'Бывшие поселения' : 'Места на карте'}</h2>
              <button
                className="mobileJump"
                aria-controls={pastMap ? 'rgScene' : 'rgRows'}
                onClick={pastMap ? jumpToMap : jumpToList}
              >
                <Icon name={pastMap ? 'map' : 'list-ordered'} />
                {pastMap ? 'К карте' : 'Список'}{n > 0 && ' · ' + fmt(n)}
              </button>
              <span id="placeCount" className="sr" role="status" aria-label="Количество мест">
                {fmt(n)}
              </span>
              <button
                id="atlasOptions"
                className="atlasOnly"
                aria-controls="rgTools"
                aria-expanded={expanded}
                onClick={toggleFilters}
              >
                <svg
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  aria-hidden="true"
                >
                  <path d="M3 7h3m5 0h10M3 17h10m5 0h3" />
                  <circle cx="8.5" cy="7" r="2.5" />
                  <circle cx="15.5" cy="17" r="2.5" />
                </svg>
                <span className="filterTitle">Фильтры</span>
                {expanded && <span className="filterDone">Готово</span>}
                {extraFilters ? ' · ' + extraFilters : ''}
              </button>
            </div>
          )}
          <div id="rgTools">
            {tools}
            {atlas && !former &&
              !s.subset &&
              clear &&
              !expanded &&
              (group || s.a || s.k || visibleStatus || s.town || s.q) && (
                <div className="activeFilters">
                  <span>
                    {[
                      group?.title || (s.oldCity ? 'До 1917 года' : s.a),
                      s.k,
                      visibleStatus,
                      s.town,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  <button id="clearCompact" onClick={resetList}>
                    Весь список <Icon name="x" />
                  </button>
                </div>
              )}
          </div>
          {!wide && groupList}
          {atlas && !groupList && (s.focus || s.subset) && (
            <div className="selectionRow">
              <button onClick={back} aria-label="Вернуться к списку">
                <Icon name="chevron-left" />
                Назад
              </button>
              {s.focus ? (
                <button className="selectedTitle" onClick={() => show('record', { id: s.focus.id })}>
                  {s.focus.title}
                </button>
              ) : (
                <span>В начале списка · {fmt(individualPlaces([...s.subset]).length)}</span>
              )}
            </div>
          )}
          <div
            id="rgRows"
            tabIndex={0}
            ref={rows}
            onScroll={
              atlas
                ? (e) => {
                    trackScroll('scroll', e.currentTarget.scrollTop);
                  }
                : undefined
            }
          >
            <div id="rgTitleNote">
              {former && <p className="formerNotice">
                {former === 'Присоединение' ? 'Показаны примерные места поселений, вошедших в состав других населённых пунктов.'
                  : former === 'all' ? '«Исчезли» — по свидетельствам жителей и краеведов. Упразднение документально не подтверждено.'
                  : former === 'Исчезнувшее поселение'
                  ? 'Об исчезновении известно по свидетельствам жителей и краеведов. Дата снятия с учёта неизвестна.'
                  : 'Места указаны примерно. Дата снятия с учёта может отличаться от года отъезда жителей.'}
              </p>}
              {s.nameGroup && (
                <button onClick={() => change({ nameGroup: null })} title="Снять отбор по старому названию">
                  {s.nameGroup.title} <Icon name="x" />
                </button>
              )}
              {noMap && n > 0 && <div>У этих объектов пока нет координат.</div>}
              {s.town && s.namesake && (
                <div>В районе несколько мест с таким названием. В списке собраны совпадения по названию.</div>
              )}
              {s.town && 'По названию «' + s.town + '» '}
              {(s.town || (s.subset && !atlas)) && (
                <button id="allArea" onClick={() => change({ town: '' })}>
                  ← Все результаты
                </button>
              )}
              {!atlas && s.subset && (n === 1 ? 'Выбранное место' : 'Места в выбранной группе')}
              {Object.entries(formerCounts).map(([k, count]) => count > 0 && (
                <button type="button" key={k}
                  className={k === 'Упразднение' ? 'removedLocalities' : k === 'Присоединение' ? 'joinedLocalities' : 'reportedLocalities'}
                  onClick={() => select('renames', s.a, { k, q: s.q })}>
                  {k === 'Упразднение' ? 'Упразднённые поселения' : k === 'Присоединение' ? 'Присоединённые поселения' : 'Исчезнувшие по свидетельствам'} · {fmt(count)} →
                </button>
              ))}
              {mappedCount > 0 && (
                <button className="formerOverview" onClick={() =>
                  go('atlas', { section: 'catalog', former: s.k, q: s.q, a: s.a })}>
                  На карте · {fmt(mappedCount)} →
                </button>
              )}
              {formerDirectory && (
                <>
                  {(mappedCount > 0 || s.mappedOnly) && (
                    <label className="mappedLocalities">
                      <input type="checkbox" checked={!!s.mappedOnly}
                        onChange={e => change({ mappedOnly: e.target.checked })} />
                      Только с картой · {fmt(mappedCount)}
                    </label>
                  )}
                  {s.k === 'Присоединение' ? 'Поселения вошли в состав других населённых пунктов. Некоторые названия сохранились.'
                    : s.k === 'Упразднение'
                    ? 'Дата снятия с учёта может отличаться от года отъезда последних жителей.'
                    : 'Об этих местах рассказали жители и краеведы. Дата официального упразднения не установлена.'}
                </>
              )}
              {m === 'renames' && (!s.k || s.k === 'Улицы и переулки' || s.k === 'Исторический адрес') &&
                'Прежняя нумерация домов может отличаться от современной.'}
            </div>
            {!former && m === 'catalog' && streetQuery(lite(s.q)) && (!s.a || s.a === city) && <StreetLink />}
            {!former && streetHits.length > 0 && (
              <button
                className="streetLink streetResults"
                onClick={() => streetHits.length === 1
                  ? show('oldStreet', { row: streetHits[0] })
                  : show('oldCity', { query: s.q })}
              >
                <span>
                  {streetHits.length === 1 ? 'История улицы' : 'Исторические улицы · ' + streetHits.length}
                  {streetHits.length === 1 && <small>{streetHits[0].before} → {streetHits[0].after}</small>}
                </span>
                <Icon name="chevron-right" />
              </button>
            )}
            {atlas && group && group.ids.every((id) => idMap.get(id)?.pos) && (
              <p className="historicalNote"><b>{group.title}.</b> {group.note}</p>
            )}
            {atlas && s.a === city && s.lost && (
              <p className="historicalNote">
                Утраченный Воронеж · В каталоге эти объекты отмечены как утраченные.
              </p>
            )}
            {s.oldCity && (
              <p className="historicalNote">
                Границы улиц и номера домов на карте современные. Бордовым выделены старые названия.
              </p>
            )}
            {contents}
            {atlas && n > 0 && (paged || shown >= n) && <SupportFooter />}
          </div>
          {atlas && (
            <div className="atlasOnly" id="atlasPages" hidden={n <= 40 || (!paged && !expanded && !listScrolled)}>
              {paged ? (
                <>
                  <Button
                    name="chevron-left"
                    id="pageBack"
                    label="Предыдущая страница"
                    disabled={!s.page}
                    onClick={() => pageTo(s.page - 40)}
                  />
                  <Select
                    id="placePage"
                    label="Страница"
                    value={s.page}
                    change={(p) => pageTo(+p)}
                    options={Array.from({ length: Math.ceil(n / 40) }, (_, i) => [
                      i * 40,
                      fmt(i * 40 + 1) + '–' + fmt(Math.min(n, i * 40 + 40)) + ' из ' + fmt(n),
                    ])}
                  />
                  <Button
                    name="chevron-right"
                    id="pageNext"
                    label="Следующая страница"
                    disabled={s.page + 40 >= n}
                    onClick={() => pageTo(s.page + 40)}
                  />
                </>
              ) : (
                <button
                  id="listTop"
                  onClick={() => {
                    rows.current.scrollTop = 0;
                    root.current.scrollTop = 0;
                  }}
                >
                  ↑ В начало
                </button>
              )}
              <button id="listMode" onClick={togglePages}>
                {paged ? 'Без страниц' : 'По страницам'}
              </button>
            </div>
          )}
        </div>
        <div id="rgScene" hidden={reader}>
          <div className="tileStatus" role="status">
            <span id="tileBusy" hidden>
              Загружаем карту…
            </span>
            <button type="button" id="tileRetry" hidden>
              Карта загружена частично · Повторить
            </button>
          </div>
          <canvas
            id="rgCanvas"
            tabIndex={0}
            aria-label="Карта Воронежа и области. Стрелки перемещают карту, плюс и минус меняют масштаб. Home возвращает к объекту или обзору. Esc возвращает к списку."
          />
          {wide && groupList}
          <div className="atlasOnly atlasBar regionToolbar">
            <div className="mapSelection">
              {former ? (
                <div className="atlasScope">
                  <button id="leaveFormer" onClick={resetList}>
                    <Icon name="chevron-left" /> Все места
                  </button>
                </div>
              ) : <div className="atlasScope" role="group" aria-label="Территория для карты и списка">
                {atlas && onEmpire && (
                  <button className="backToRussia" onClick={onEmpire} title="Общая карта регионов" aria-label="Россия">
                    <Icon name="chevron-left" /><span>Россия</span>
                  </button>
                )}
                <button
                  id="cityOnly"
                  title="Оставить на карте и в списке только Воронеж"
                  aria-pressed={s.a === city}
                  onClick={() => {
                    change({ a: city, town: '', overview: false });
                    engine.current?.centre();
                  }}
                >
                  {s.oldCity ? 'До 1917 г.' : <span><span className="scopePrefix">Только </span>Воронеж</span>}
                </button>
                <button
                  id="whole"
                  title="Показать всю область и Воронеж на карте и в списке"
                  aria-pressed={!s.a && s.overview}
                  onClick={() => {
                    change({ a: '', town: '', overview: true, oldCity: false });
                    engine.current?.fit(true);
                  }}
                >
                  <span><span className="areaPrefix">Вся </span>область</span>
                </button>
              </div>}
            </div>
            {atlas && (
              <div className="mapTools" role="group" aria-label="Слои, карты и обозначения">
                {formerPlaces.length > 0 && (
                  <FormerFilter value={former} counts={mapCounts} choose={kind => former
                    ? change({ former: kind })
                    : go('atlas', { section: 'catalog', former: kind })} />
                )}
                <div className="mapActions">
                  <button id="atlasStories" title="Фотоистории Воронежа" aria-label="Фотоистории Воронежа" onClick={() => openMap()}>
                    <Icon name="images" />
                    <span>Фото<span className="storySuffix">истории</span></span>
                  </button>
                  <button id="atlasPlans" title="Исторические карты" aria-label="Исторические карты" onClick={() => openMap('plans')}>
                    <Icon name="layers" />
                    <span><span className="mapsPrefix">Исторические </span>карты</span>
                  </button>
                  <button id="mapKey" title="Легенда" aria-label="Легенда" aria-haspopup="dialog" onClick={() => show('legend', { title: 'Как читать карту' })}>
                    <Icon name="map" />
                    Легенда
                  </button>
                </div>
              </div>
            )}
          </div>
          <div className="rgBtns">
            <Button
              name="scan"
              label={s.focus ? 'К выбранному месту' : 'Показать все места'}
              id="rgFit"
            />
            <Button name="plus" label="Приблизить" id="rgZoomIn" />
            <Button name="minus" label="Отдалить" id="rgZoomOut" />
            {atlas && (
              <Button
                name={wide ? 'columns-2' : 'maximize-2'}
                id="toggleMap"
                label={wide ? 'Показать список' : 'Развернуть карту'}
                aria-controls="rgPanel"
                aria-expanded={!wide}
                onClick={toggleMap}
              />
            )}
          </div>
          <div id="rgLegend" className={atlas && n > 0 && !clear ? 'quietLegend' : undefined} />
          {atlas && wide && (
            <div className="pilotMapActions">
              <button id="listReturn" onClick={() => {
                toggleMap();
                requestAnimationFrame(jumpToList);
              }}>
                <Icon name="list-ordered" />К списку · {fmt(n)}
              </button>
              {!former && !groupList && <CompareButton focus={s.focus} items={listItems} />}
            </div>
          )}
          {atlas && !former && (clear || s.focus) && (
            <div className="mapReturn">
              {s.oldCity && !s.focus && !s.subset && (
                <button
                  className="oldListButton"
                  onClick={() => show('oldCity', { query: s.street?.before })}
                >
                  {s.street?.before || oldStreet?.before || 'Старые улицы'}
                </button>
              )}
              <button id="atlasBack" className="atlasOnly" hidden={!s.subset && !s.focus} onClick={back}>
                <Icon name="chevron-left" />
                {s.fromFilter ? 'К результатам' : s.focus ? 'К списку' : 'Назад'}
              </button>
              <button
                id="atlasAll"
                title="Снять выделение и сбросить все фильтры здесь"
                onClick={showAllHere}
              >
                Все места
              </button>
            </div>
          )}
          <div className="rgAttribution">
            <MapCredit />
          </div>
        </div>
      </div>
    </section>
  );
}
