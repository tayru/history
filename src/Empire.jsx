import { CityEpochs } from './CityEpochs';
import { citySamples, cityNames, epochYear } from './cityEpochs.mjs';
import { planYear, planSet, precisionNote, calibrated } from './planRegistry.mjs';
import { insidePlan } from './planTransform.mjs';
import { PlanOverlay } from './PlanOverlay';
import { places1913 } from './year1913.mjs';
import episodes from '../data/in-1913.json';
import { earlyNames, firstPlaces } from './discoverPlaces.mjs';
import { cityPairs } from './data';
import { Comparisons, WalkDirectory, WalkPanel, PairLink, pairFor } from './Discovery';
import { geographicPoint } from './nearby.mjs';
import { makeWalk, nearby, routes, distance } from './journeys.mjs';
import { period } from './period.mjs';
import { streetQueryTerms } from './imperialStreets.mjs';
import { describe, coordinateSource } from './empireDetails.mjs';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { gunzipSync, strFromU8 } from 'fflate';
import regions from '../data/empire/index.json';
import {
  registerPictures,
  picturesFor,
  hasPictures,
  hasLocalPicture,
  Preview,
  recordPhotos,
} from './EmpireGallery';
import { toPoint, lite, empireData, fmt, formerIndex, bridge } from './data';
import { useApp, Link, Button, Icon, PhotoCredit } from './ui';
import { readRoute, mapLink, regionName, totalPlaces, dating } from './mapRoute.mjs';
import { regionalLayer } from './regionalLayer';
import { regionShapes } from './data';
import { mountRegion } from './regionMap';
import { Row, Record } from './Records';

import { PlanReader, planFor, planLink } from './PlanReader';
import './empire.css';
import './mobile-atlas.css';

const pairedPlaces = new Set(cityPairs.map((p) => p.reg));
const queryTerms = streetQueryTerms(lite);
const pilotByNumber = new Map(bridge.filter((o) => o.reg).map((o) => [o.reg, o.id]));
const stories = new Map(bridge.filter((o) => o.reg && o.story?.text).map((o) => [o.reg, o.story]));
const regionNames = new Map(regions.map(([id, name]) => [id, name]));
// Reuse prepared rows when returning to the map from the pilot or a city story.
// Only one national catalogue and the last two smaller regions are retained.
const catalogues = new Map();
const datesByYear = new Map();
function readDate(year) {
  let parsed = datesByYear.get(year);
  if (!parsed) {
    const era = period(year);
    parsed = { ...dating(year), era, epochs: era ? [era] : [] };
    datesByYear.set(year, parsed);
  }
  return parsed;
}

async function load(id, signal) {
  if (catalogues.has(id)) return catalogues.get(id);
  const [rows, geometry] = await Promise.all([readArchive(id, signal), readMap(id, signal)]);
  signal.throwIfAborted();
  const result = {
    rows: orderByRelevance(rows),
    layer: geometry && regionalLayer(geometry, rows),
    indexed: 0,
  };
  if (!empireData || id === 'all') {
    if (id !== 'all' && [...catalogues.keys()].filter((k) => k !== 'all').length >= 2)
      catalogues.delete([...catalogues.keys()].find((k) => k !== 'all'));
    catalogues.set(id, result);
  }
  return result;
}
async function readMap(id, signal) {
  if (id === 'all') return null;
  let bytes;
  if (regionShapes) bytes = Uint8Array.from(atob(regionShapes[id]), (c) => c.charCodeAt(0));
  else {
    const response = await fetch('regions/' + id + '/map.gz', { signal });
    if (!response.ok) throw Error('map ' + id);
    bytes = new Uint8Array(await response.arrayBuffer());
  }
  signal.throwIfAborted();
  return JSON.parse(strFromU8(bytes[0] === 31 && bytes[1] === 139 ? gunzipSync(bytes) : bytes));
}
async function readArchive(id, signal) {
  if (id === 'all' && empireData) {
    const rows = [];
    let start = performance.now();
    for (const [key] of regions) {
      signal.throwIfAborted();
      rows.push(...(await readArchive(key, signal)));
      if (performance.now() - start > 12) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        start = performance.now();
      }
    }
    return rows;
  }

  let bytes;
  if (empireData) bytes = Uint8Array.from(atob(empireData[id]), (c) => c.charCodeAt(0));
  else {
    const response = await fetch('empire/' + id + '.gz', { signal });
    if (!response.ok) throw Error('region');
    bytes = new Uint8Array(await response.arrayBuffer());
  }
  const compressed = bytes[0] === 31 && bytes[1] === 139;
  const text =
    compressed && typeof DecompressionStream !== 'undefined' && bytes.length > 200000
      ? await new Response(
          new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
        ).text()
      : strFromU8(compressed ? gunzipSync(bytes) : bytes);
  signal.throwIfAborted();
  const source = JSON.parse(text);
  const records = [];
  let lastYield = performance.now();
  for (let offset = 0; offset < source.length; offset += 380) {
    if (offset && performance.now() - lastYield > 7) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      signal.throwIfAborted();
      lastYield = performance.now();
    }
    const chunk = source.slice(offset, offset + 380);
    registerPictures(chunk);
    const batch = chunk.map((raw) => {
      const [reg, title, year, address, pt, kind, category, key = id, , facts] = raw;
      const date = readDate(year);
      const historicalCity = formerIndex[facts.townRef];
      const former = facts.streetRefs?.map((i) => formerIndex[i]) || [];
      return {
        historicalCity,
        episode: episodes[reg],
        former,
        facts,
        century: date.century,
        order: date.order,
        marker: date.marker,
        hasPhoto: hasPictures(reg),
        code: key,
        pilot: pilotByNumber.get(reg),
        raw,
        reg,
        title,
        year,
        address,
        kind,
        category,
        id: 'ru-' + reg,
        area: regionNames.get(key),
        era: date.era,
        epochs: date.epochs,
        dates: [],
        views: [],
        pt,
        pos: pt.length ? toPoint({ lon: pt[0] < 0 ? 360 + pt[0] : pt[0], lat: pt[1] }) : null,
        search: '',
      };
    });
    records.push(...batch);
  }
  return records;
}
function searchValue({
  reg,
  title,
  address,
  year,
  facts,
  area,
  former,
  historicalCity,
  kind,
  category,
}) {
  return lite(
    [
      reg,
      title,
      address,
      year,
      episodes[reg]?.text,
      facts.dateInfo?.original,
      area,
      ...former.map((row) => row.before),
      historicalCity?.former,
      historicalCity?.former.replaceAll('-', ''),
      historicalCity?.city,
      facts.alternate,
      facts.registryName,
      facts.author,
      facts.style,
      facts.ref,
      facts.article,
      facts.material,
      facts.qid,
      facts.doc,
      ...(facts.types || []),
      ...(facts.tags || []),
      kind,
      category,
    ].join(' ')
  );
}
// Return control to the browser between short chunks. An interrupted catalogue
// keeps its cursor so returning from a record or another region resumes the work.
function useSearchIndex(catalogue) {
  const [ready, done] = useState(null);
  useEffect(() => {
    if (!catalogue || catalogue.indexed === catalogue.rows.length) return;
    let cancelled = false;
    const { rows } = catalogue;
    async function prepare() {
      while (!cancelled && catalogue.indexed < rows.length) {
        if (globalThis.scheduler?.yield) await globalThis.scheduler.yield();
        else await new Promise((resolve) => setTimeout(resolve, 0));
        if (cancelled) return;
        const start = performance.now();
        do {
          const end = Math.min(catalogue.indexed + 80, rows.length);
          while (catalogue.indexed < end) {
            const row = rows[catalogue.indexed++];
            row.search = searchValue(row);
          }
        } while (catalogue.indexed < rows.length && performance.now() - start < 5);
      }
      if (!cancelled) done(catalogue);
    }
    if (globalThis.scheduler?.postTask)
      globalThis.scheduler.postTask(prepare, { priority: 'background' });
    else prepare();
    return () => {
      cancelled = true;
    };
  }, [catalogue]);
  return !!catalogue && (ready === catalogue || catalogue.indexed === catalogue.rows.length);
}
function Sheet({ o, pin, items }) {
  const { close } = useApp();
  const d = o.facts,
    story = stories.get(o.reg),
    [lon, lat] = o.pt;
  const place = o.address || d.locality;
  const record = {
    ...o,
    lon,
    lat,
    story,
    category: null,
    address:
      place && (d.locality ? 'Населённый пункт · ' : '') + place + (d.via ? ' · по Викигиду' : ''),
    summary: describe(o.raw),
    pairLink: pairFor(o) && mapLink({ id: o.code, view: 'compare', pair: pairFor(o).id }),
    tourLink: (() => {
      const walk = routes.find((w) => w.stops.some((s) => s.reg === o.reg));
      if (walk)
        return {
          href: mapLink({
            id: o.code,
            view: 'walks',
            tour: walk.id,
            step: walk.stops.findIndex((s) => s.reg === o.reg) + 1,
          }),
          title: walk.title,
        };
      const near = nearby(items, o);
      if (near.length)
        return {
          href: mapLink({ id: o.code, view: 'walks', tour: 'near-' + o.reg }),
          title: 'Места поблизости · ' + (near.length - 1),
        };
    })(),
    coordinateNote:
      (d.complexSource ? 'Приблизительно, по комплексу · ' : d.approx ? 'Приблизительно · ' : '') +
      coordinateSource(d),
    views: recordPhotos(o).filter(
      (p) =>
        !p.remote ||
        typeof location === 'undefined' ||
        (location.protocol !== 'file:' && navigator.onLine)
    ),
    contextPhotos: [],
    pastIds: [],
    neighbours: [],
    inspection: [],
    references: (
      <>
        {d.registryName && <p>В реестре · {d.registryName}</p>}
        {d.pointRevision && (
          <p>
            <Link url={d.pointRevision}>Координаты · {coordinateSource(d)}</Link>
            {d.complexSource && (
              <> · <Link url={d.complexSource}>Расположение комплекса</Link></>
            )}
            {d.source === 'osm' && (
              <>
                {' '}· ориентир по {d.pointByName ? 'названию и местоположению' : 'современному адресу'}, внутри контура здания.{' '}
                <Link url="https://www.openstreetmap.org/copyright">© Участники OpenStreetMap</Link>
                {' '}· <Link url="https://opendatacommons.org/licenses/odbl/1-0/">ODbL 1.0</Link>
                {typeof location !== 'undefined' && location.protocol !== 'file:' && (
                  <> · <a href="./osm-points.json" download>Скачать координаты OSM</a></>
                )}
              </>
            )}
            {d.pointByAddress && ' · по совпадению названия и адреса'}
            {d.source === 'voyage' && (
              <>
                {' '}
                · <Link url="https://creativecommons.org/licenses/by-sa/4.0/deed.ru">CC BY-SA 4.0</Link>
              </>
            )}
          </p>
        )}
        {d.photoSource && (
          <p>
            <Link url={d.photoSource}>Фотография на Викискладе</Link> · условия требуют проверки
          </p>
        )}
        {/^\d{15}$/.test(o.reg) && (
          <Link url={'https://ru-monuments.toolforge.org/get_info.php?id=' + o.reg}>
            ЕГРОКН · № {o.reg} (копия)
          </Link>
        )}
        {typeof location !== 'undefined' &&
          (location.protocol === 'file:' || !navigator.onLine) &&
          recordPhotos(o)
            .filter((p) => p.remote)
            .map((p) => (
              <p key={p.url}>
                <Link url={p.url}>Фотография · {p.author}</Link> ·{' '}
                <Link url={p.terms}>{p.license === 'FAL' ? 'FAL 1.3' : p.license}</Link>
              </p>
            ))}
        {d.noteUrl && !(d.rev && d.noteUrl === 'https://ru.wikivoyage.org/w/index.php?oldid=' + d.rev + '#' + d.voyageId) && (
          <p>
            {d.noteUrl.startsWith('https://ru.wikipedia.org/') ? (
              <>
                <Link url={d.noteUrl}>Участники Википедии, пересказ</Link>{' '}
                · <Link url="https://creativecommons.org/licenses/by-sa/4.0/deed.ru">CC BY-SA 4.0</Link>
              </>
            ) : (
              <Link url={d.noteUrl}>Историческая справка</Link>
            )}
          </p>
        )}
        {story?.url && (
          <p>
            <Link url={story.url}>{story.source || 'Историческая справка'}</Link>
          </p>
        )}
        {d.rev && (
          <p>
            <Link
              url={
                'https://ru.wikivoyage.org/w/index.php?oldid=' +
                d.rev +
                (d.voyageId ? '#' + d.voyageId : '')
              }
            >
              {d.noteUrl?.startsWith('https://ru.wikivoyage.org/')
                ? 'Историческая справка по материалам участников Викигида'
                : 'Участники Викигида · список памятников'}
            </Link>{' '}
            · <Link url="https://creativecommons.org/licenses/by-sa/4.0/deed.ru">CC BY-SA 4.0</Link>
          </p>
        )}
        {d.article && (
          <p>
            <Link
              url={'https://ru.wikipedia.org/wiki/' + encodeURIComponent(d.article.replaceAll(' ', '_'))}
            >
              Читать в Википедии
            </Link>
          </p>
        )}
        {d.qid && (
          <p>
            <Link
              url={
                'https://www.wikidata.org/wiki/' + d.qid + (d.wdRevision ? '?oldid=' + d.wdRevision : '')
              }
            >
              Викиданные · {d.qid}
            </Link>
          </p>
        )}
        {d.doc &&
          (d.tags || d.author || d.style || d.material || d.alternate || d.lostYear || d.floors) && (
            <p>{d.doc}</p>
          )}
      </>
    ),
  };
  return (
    <Record
      id={o.id}
      national={record}
      onLocate={() => {
        close();
        pin(o);
      }}
    />
  );
}
export function Empire(props) {
  if (props.route.id === 'all' && props.route.view === 'walks' && !props.route.tour)
    return <WalkDirectory {...props} />;
  if (props.route.view === 'plans') return <PlanReader {...props} />;
  if (props.route.view === 'compare') return <Comparisons {...props} />;
  return <Region key={props.route.id} {...props} />;
}
const centuryLabels = { 18: 'XVIII', 19: 'XIX', 20: 'XX', other: 'Другие' };
// The same landmarks introduce both the national atlas and their own regions.
const highlights = [
  '781520368460006',
  '401410253900006',
  '361510406010005',
  '571410037360005',
  '521410071710006',
  '221410060380005',
];
function orderByRelevance(rows) {
  const featured = new Map(),
    illustrated = [],
    rest = [];
  for (const o of rows) {
    if (o.hasPhoto && highlights.includes(o.reg)) featured.set(o.reg, o);
    else if (o.hasPhoto && o.pos && !o.facts.approx) illustrated.push(o);
    else rest.push(o);
  }
  const ordered = [...highlights.map((k) => featured.get(k)).filter(Boolean), ...illustrated, ...rest];
  if (location.protocol === 'file:' || !navigator.onLine) {
    const local = [],
      linked = [];
    for (const o of ordered) (hasLocalPicture(o.reg) ? local : linked).push(o);
    return [...local, ...linked];
  }
  return ordered;
}

function PanelHandle({ root }) {
  const drag = useRef(null);
  const [raised, setRaised] = useState(false);
  useEffect(() => {
    const box = root.current;
    const sync = () => setRaised(box.scrollTop > box.querySelector('#rgScene')?.clientHeight / 2);
    sync();
    box.addEventListener('scroll', sync, { passive: true });
    return () => box.removeEventListener('scroll', sync);
  }, [root]);
  function move(open) {
    const box = root.current;
    box.scrollTo({
      top: open ? box.querySelector('#rgScene').clientHeight : 0,
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    });
  }
  return (
    <button
      type="button"
      className="panelHandle"
      aria-expanded={raised}
      aria-controls="rgPanel"
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        drag.current = { y: e.clientY, top: root.current.scrollTop, moved: false };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const start = drag.current;
        if (!start || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const delta = start.y - e.clientY;
        if (Math.abs(delta) > 6) start.moved = true;
        if (start.moved) root.current.scrollTop = start.top + delta;
      }}
      onPointerCancel={() => (drag.current = null)}
      onPointerUp={(e) => {
        if (drag.current?.moved) move(e.clientY < drag.current.y);
      }}
      onClick={(e) => {
        if (!e.detail || !drag.current?.moved) move(!raised);
        drag.current = null;
      }}
    >
      {raised ? 'К карте' : 'К списку'}
      <Icon name="chevron-right" />
    </button>
  );
}
function Region({ route, change, select, back }) {
  const { show } = useApp();
  const { id, view, photos, names, early, collection, mapped, century, object, q } = route;
  const overlay = view === 'map' && planYear(id) && route.sheet;
  const gallery = view === 'photos';
  const timeline = view === 'timeline';
  const walking = view === 'walks';
  const map = useRef(),
    root = useRef(),
    list = useRef(),
    live = useRef();
  const [[base, message], setBase] = useState(['osm', '']);
  const [catalogue, set] = useState(() => catalogues.get(id) || null),
    [focus, pin] = useState(null),
    [group, groupBy] = useState(null),
    [limit, more] = useState(24),
    [wide, expand] = useState(false),
    [retry, reload] = useState(0);
  const locationRequest = useRef(0);
  const [localInfo, info] = useState(null);
  const [query, applyQuery] = useState(q);
  const searchable = useSearchIndex(catalogue);
  const indexing = !!catalogue && !!query && !searchable;
  const data = catalogue && catalogue.rows;
  const name = regionName(id);
  const lookup = useMemo(() => data && new Map(data.map((o) => [o.reg, o])), [data]);
  const count = id === 'all' ? totalPlaces : regions.find(([key]) => key === id)?.[2];
  const photoOnly = photos || gallery;
  const walk = useMemo(() => makeWalk(data, lookup, route), [data, lookup, route.id, route.tour, view]);
  const step = walk ? Math.min(route.step || 1, walk.points.length) - 1 : 0;
  const chooseStop = useRef();
  chooseStop.current = (i) => {
    if (!walk) return;
    change({ ...live.current, tour: walk.id, step: i + 1, object: '' }, true);
  };
  useEffect(() => {
    if (lookup && view === 'map') {
      const o = lookup.get(route.pin);
      pin(o?.pos ? o : null);
    }
  }, [lookup, route.pin, view]);
  useEffect(() => {
    if (id === 'all' && location.pathname.endsWith('/maplibre.html') && __HAS_LIBRE__)
      map.current?.selectBase('gl');
  }, []);
  useEffect(() => {
    if (!message || base !== 'osm') return;
    const timeout = setTimeout(() => setBase(['osm', '']), 5000);
    return () => clearTimeout(timeout);
  }, [message, base]);
  useEffect(() => {
    const c = new AbortController();
    if (!catalogues.has(id)) set(null);
    load(id, c.signal)
      .then((rows) => {
        if (!c.signal.aborted) set(rows);
      })
      .catch((error) => {
        if (!c.signal.aborted) {
          console.error(error);
          set(false);
        }
      });
    return () => c.abort();
  }, [id, retry]);
  useEffect(() => {
    if (!q) {
      applyQuery('');
      return;
    }
    const timer = setTimeout(() => applyQuery(q), 130);
    return () => clearTimeout(timer);
  }, [q]);
  function cancelLocal() {
    locationRequest.current++;
    info(null);
  }
  function clear() {
    cancelLocal();
    pin(null);
    groupBy(null);
  }
  function filter(patch) {
    clear();
    change({ ...route, ...patch, pin: '', object: '' }, true);
  }
  function reset() {
    clear();
    change(readRoute(mapLink({ id, view })), true);
  }
  const first = useMemo(
    () => (data && id !== 'all' && !walking ? firstPlaces(data, pairedPlaces) : []),
    [data, id, walking]
  );
  const lost = useMemo(() => (data ? data.filter((o) => o.facts.lostYear) : []), [data]);
  const byPlan = collection === 'plan' && planYear(id);
  const planNote = useMemo(() => (planYear(id) ? precisionNote(id, toPoint) : ''), [id]);
  const epoch = epochYear(id, collection);
  const added = collection?.startsWith('new');
  const samples = useMemo(() => (data && epoch ? citySamples(id, data) : []), [data, id, !!epoch]);
  const yearMode = !!epoch || !!byPlan || collection === '1913' || collection === 'stories1913';
  const past = useMemo(() => {
    if (!data || !yearMode) return [];
    if (epoch) return samples.find((s) => s.year === epoch)?.[added ? 'added' : 'all'] || [];
    if (!byPlan) return places1913(data, collection === 'stories1913');
    const area = calibrated(id, toPoint);
    return places1913(data, false, byPlan).filter((o) => o.pos && insidePlan(area, o.pos));
  }, [data, collection, yearMode, id, byPlan, epoch, samples, added]);
  const pool = yearMode ? past : collection === 'lost' ? lost : collection === 'first' ? first : data;
  // A former name can postdate this selection (e.g. Petrograd, 1914).
  // Suppress undated labels until the reader explicitly asks for name history.
  const datedRows = useMemo(
    () =>
      yearMode && !names
        ? past.map((o) =>
            o.historicalCity || o.former.length ? { ...o, historicalCity: undefined, former: [] } : o
          )
        : null,
    [yearMode, names, past]
  );
  const named = useMemo(
    () => (pool ? pool.filter((o) => o.historicalCity || o.former.length) : []),
    [pool]
  );
  const historic = useMemo(() => (names ? named.map(earlyNames).filter(Boolean) : []), [names, named]);
  const matches = useMemo(() => {
    const source = names ? (early ? historic : named) : datedRows || pool;
    if (source && !query && !mapped && !photoOnly) return source;
    if (indexing) return [];
    const words = queryTerms(query);
    return (source || []).filter(
      (o) =>
        (!mapped || o.pos) &&
        (!photoOnly || o.hasPhoto) &&
        (!words.length ||
          words.every((w) => (early || datedRows ? lookup.get(o.reg).search : o.search).includes(w)))
    );
  }, [pool, datedRows, query, mapped, photoOnly, names, named, early, historic, lookup, indexing]);
  const counts = useMemo(() => {
    const n = {};
    for (const o of matches) n[o.century] = (n[o.century] || 0) + 1;
    return n;
  }, [matches]);
  const filtered = useMemo(() => {
    const result = century ? matches.filter((o) => o.century === century) : matches;
    return timeline ? [...result].sort((a, b) => a.order - b.order) : result;
  }, [century, timeline, matches]);
  const currentFocus =
    (early || datedRows) && focus ? (datedRows || historic).find((o) => o.reg === focus.reg) : focus;
  const rows = useMemo(() => {
    const focus = currentFocus;
    const list = group || filtered;
    if (!focus || walking || gallery || list[0] === focus || !list.includes(focus)) return list;
    return [focus, ...list.filter((o) => o !== focus)];
  }, [group, filtered, currentFocus, walking, gallery]);
  function around(mode) {
    const token = ++locationRequest.current;
    const fail = (text) => {
      if (locationRequest.current === token) info({ text });
    };
    function find({ latitude, longitude, accuracy }) {
      if (token !== locationRequest.current) return;
      if (accuracy > 1000) return fail('Низкая точность геолокации. Попробуйте выбрать центр карты.');
      const positions = filtered
        .filter(
          (o) => o.pos && !o.facts.approx && !o.facts.locality && Math.abs(o.pt[1] - latitude) < 0.01
        )
        .map((o) => [o, distance(o.pt, [longitude, latitude])])
        .filter(([, d]) => d <= 1000)
        .sort((a, b) => a[1] - b[1]);
      if (!positions.length) return fail('В радиусе 1 км по текущей выборке мест нет.');
      const metres = new Map(positions.map(([o, d]) => [o.reg, Math.round(d)]));
      info({
        metres,
        text: mode === 'gps' ? 'От вас по прямой · до 1 км' : 'От центра карты по прямой · до 1 км',
      });
      pin(null);
      if (route.pin) change({ ...route, pin: '' }, true);
      groupBy(positions.map(([o]) => o));
    }
    if (mode === 'centre') {
      const { X, Y } = map.current.position();
      const { lat, lon } = geographicPoint(X, Y);
      find({ latitude: lat, longitude: lon });
    } else {
      if (!navigator.geolocation) return fail('Геолокация недоступна. Выберите центр карты.');
      info({ text: 'Определяем местоположение…' });
      navigator.geolocation.getCurrentPosition(
        ({ coords }) => find(coords),
        () => fail('Не удалось определить место. Выберите центр карты.'),
        { timeout: 10000, maximumAge: 60000 }
      );
    }
  }
  const active = q || collection || century || names || mapped || (!gallery && photos);
  useEffect(
    () => () => {
      locationRequest.current++;
    },
    [filtered]
  );
  const selected = lookup && lookup.get(object);
  function detail(o) {
    change({ ...live.current, object: o.reg });
  }
  live.current = route;
  function showPoint(o) {
    const current = live.current;
    if (current.sheet && current.hideMarks) change({ ...current, hideMarks: false }, true);
    const switchView = current.view !== 'map';
    pin(o);
    expand(false);
    if (switchView) {
      // Pop the record before replacing its gallery entry with the selected map.
      const showMap = () => {
        change({ ...current, object: '', pin: o.reg, view: 'map' }, true);
        pin(o);
      };
      if (history.state?.atlasEmpire) window.addEventListener('popstate', showMap, { once: true });
      else showMap();
    }
    if (matchMedia('(max-width:850px)').matches) root.current.scrollTop = 0;
  }
  useEffect(() => {
    if (selected)
      show('empire', {
        id: selected.id,
        title: selected.title,
        content: <Sheet key={selected.id} o={selected} items={data} pin={showPoint} />,
      });
  }, [selected]);
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = 0;
    more(24);
  }, [rows, view]);
  useLayoutEffect(() => {
    expand(false);
    cancelLocal();
    groupBy(null);
    if (gallery) pin(null);
    root.current.scrollTop = 0;
  }, [view]);
  useLayoutEffect(() => {
    if (group && !wide && view === 'map' && matchMedia('(max-width:850px)').matches) {
      root.current.scrollTop = root.current.querySelector('#rgScene').clientHeight;
    }
  }, [group, wide, view]);
  useEffect(() => {
    function escape(e) {
      if (e.key !== 'Escape' || e.defaultPrevented || document.querySelector('dialog[open]')) return;
      if (wide) expand(false);
      else if (group || focus) resetGroup();
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [wide, group, focus]);
  useLayoutEffect(() => {
    if (gallery) return;
    const engine = mountRegion(root.current, {
      national: true,
      notifyBase: (name, text) => setBase([name, text]),
      atlas: true,
      section: 'catalog',
      waiting: true,
      filtered: [],
      focus: null,
      subset: null,
      openHeritage: detail,
      onStop: (i) => chooseStop.current(i),
      onOverview: () => {
        clear();
        if (live.current.pin) change({ ...live.current, pin: '' }, true);
      },
      drillInto: (items) => {
        cancelLocal();
        if (live.current.pin) change({ ...live.current, pin: '' }, true);
        groupBy(items);
        pin(null);
        expand(false);
      },
      onStack: (items) => {
        if (!items) return;
        expand(false);
        list.current.scrollTop = 0;
        list.current.querySelector('.placeDetails')?.focus({ preventScroll: true });
      },
    });
    map.current = engine;
    if (base !== 'osm') engine.selectBase(base);
    return () => {
      map.current = null;
      engine.destroy();
    };
  }, [gallery]);
  useLayoutEffect(() => {
    if (data && !gallery && !indexing)
      map.current?.updateNational({
        layer: catalogue.layer,
        epoch: epoch && !walking ? epoch : 0,
        cityExtent: epoch && !walking ? samples.at(-1)?.all : null,
        unfiltered:
          !walk && !collection && !query && !names && !mapped && !photos && !century && !focus && !group,
        filtered: walk?.points || filtered,
        walkStep: walk ? step : null,
        focus: walking ? null : currentFocus,
        subset: !walking && group ? new Set(group) : null,
      });
  }, [filtered, focus, currentFocus, group, data, gallery, walking, walk, step, indexing, collection]);
  const resetGroup = () => {
    if (route.pin) change({ ...route, pin: '' }, true);
    clear();
    map.current?.fit(true);
  };
  function surprise() {
    const choices = rows.filter((o) => o.hasPhoto && o.pos);
    const pool = choices.length ? choices : rows;
    if (pool.length) detail(pool[Math.floor(Math.random() * pool.length)]);
  }
  return (
    <section
      id="region"
      className={
        'atlas national' +
        (id === 'all' && view === 'map' ? ' countryView' : '') +
        (wide ? ' mapWide' : '') +
        (overlay ? ' planActive' : '') +
        (gallery ? ' photoAtlas' : '') +
        (timeline ? ' timeAtlas' : '') +
        (walking ? ' walkingAtlas' : '')
      }
      ref={root}
    >
      <div className="rgInner">
        <div id="rgPanel">
          {view === 'map' && <PanelHandle root={root} />}
          {walking && data && (
            <WalkPanel
              walk={walk}
              route={route}
              step={step}
              onStep={(i) => chooseStop.current(i)}
              change={change}
              detail={detail}
            />
          )}
          <div className="nationalControls" hidden={walking && !!data}>
            <div className="scopeTitle">
              <label className="regionSelect">
                <h2>{byPlan ? planFor(id).city : name}</h2>
                <Icon name="chevron-right" />
                <select
                  id="rgArea"
                  aria-label="Регион России"
                  value={id}
                  onChange={(e) =>
                    change(
                      readRoute(
                        mapLink({ id: e.target.value, view, collection: yearMode ? '1913' : '' })
                      )
                    )
                  }
                >
                  <option value="all">Вся Россия</option>
                  {regions.map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="surprise"
                title="Открыть случайное место"
                aria-label="Открыть случайное место"
                onClick={surprise}
                disabled={!rows.length}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M3 6h2.5c5.5 0 7 12 13 12H21M3 18h2.5c2 0 3.2-1.6 4.1-3M14 9c1-1.5 2-3 4.5-3H21M18 3l3 3-3 3m0 6 3 3-3 3" />
                </svg>
              </button>
            </div>
            <label className="catalogueQuery">
              <Icon name="search" />
              <input
                id="rgQuery"
                type="search"
                value={q}
                aria-label="Поиск по региону"
                maxLength={160}
                aria-keyshortcuts="/"
                placeholder="Место, адрес или год"
                onChange={(e) => filter({ q: e.target.value })}
              />
              {!q && <kbd>/</kbd>}
            </label>
            <div className="catalogueFilters">
              {!gallery && (
                <button aria-pressed={photos} onClick={() => filter({ photos: !photos })}>
                  <Icon name="images" />С фото
                </button>
              )}
              <button aria-pressed={mapped} onClick={() => filter({ mapped: !mapped })}>
                <Icon name="map-pin" />
                На карте
              </button>
              {!timeline && (
                <label className="centuryFilter" data-active={!!century}>
                  <Icon name="calendar-days" />
                  {century
                    ? century === 'other'
                      ? 'Другие'
                      : centuryLabels[century] + ' век'
                    : 'Все века'}
                  <Icon name="chevron-right" />
                  <select
                    value={century}
                    aria-label="Век по датировке"
                    onChange={(e) => filter({ century: e.target.value })}
                  >
                    <option value="">Все века · {fmt(matches.length)}</option>
                    {Object.entries(centuryLabels).map(([v, t]) => (
                      <option key={v} value={v}>
                        {v === 'other' ? 'Другие и спорные даты' : t + ' век'} · {fmt(counts[v] || 0)}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
            {timeline && (
              <div>
                <div role="group" aria-label="Объекты по векам" className="timeBands">
                  {Object.entries(centuryLabels).map(([v, t]) => {
                    const amount = counts[v] || 0;
                    return (
                      <button
                        key={v}
                        disabled={!amount && v !== century}
                        aria-pressed={century === v}
                        onClick={() => filter({ century: century === v ? '' : v })}
                      >
                        <span>{v === 'other' ? 'Прочие' : t + ' век'}</span>
                        <b>{fmt(amount)}</b>
                        <i
                          style={{ width: (amount * 100) / Math.max(1, ...Object.values(counts)) + '%' }}
                        />
                      </button>
                    );
                  })}
                </div>
                <p className="dateHint">
                  По первой датировке объекта или события. В «Прочие» входят переходные периоды и
                  остальные века.
                </p>
              </div>
            )}
          </div>
          {!walking && (
            <div className="discoveryTools">
              {(names || named.length > 0) && (
                <button
                  aria-pressed={names}
                  title="Улицы и населённые пункты с прежними названиями"
                  onClick={() => filter({ names: !names, early: false })}
                >
                  Прежние названия <span>{fmt(named.length)}</span>
                </button>
              )}
              <PairLink id={id} change={change} />
            </div>
          )}
          {!walking && !!epoch && (
            <CityEpochs
              id={id}
              year={epoch}
              added={added}
              samples={samples}
              route={route}
              filter={filter}
              change={change}
            />
          )}
          {!walking && yearMode && !epoch && (
            <div className="pastInfo">
              <b>К {byPlan || 1913} году</b>
              <span>
                {byPlan
                  ? 'В пределах плана, по датам реестра и источникам. ' + (overlay ? planNote : '')
                  : overlay
                    ? 'План ' + planYear(id) + ' года. ' + planNote
                    : collection === 'stories1913'
                      ? 'Места с историей и ссылкой на источник.'
                      : 'Здания по датировке реестра и места с историей. Карта современная.'}
              </span>
              <div>
                {byPlan && past[0]?.episode && (
                  <button onClick={() => filter({ collection: 'stories1913' })}>
                    Рассказы 1913 года
                  </button>
                )}
                {byPlan && (
                  <button onClick={() => filter({ collection: '1913' })}>
                    К 1913 году · весь регион
                  </button>
                )}
                {!byPlan && planYear(id) && (
                  <button onClick={() => filter({ collection: 'plan' })}>
                    К {planYear(id)} году · на плане
                  </button>
                )}
                {!byPlan && (collection === 'stories1913' || past[0]?.episode) && (
                  <button
                    onClick={() =>
                      filter({ collection: collection === '1913' ? 'stories1913' : '1913' })
                    }
                  >
                    {collection === '1913' ? 'Только с рассказом' : 'Включить здания по датировке'}
                  </button>
                )}
                {id === '36' && location.protocol !== 'file:' && (
                  <a href="?plans=1910">План Воронежа 1910 года</a>
                )}
                {!overlay && planYear(id) && (
                  <a href={mapLink({ ...route, view: 'map', sheet: 'split', amount: 50 })}>
                    Наложить план
                  </a>
                )}
                {(id === 'all' || (planFor(id) && id !== '36')) && (
                  <a href={planLink(id)}>
                    {id === 'all' ? 'Планы городов' : 'План ' + planFor(id).year + ' года'}
                  </a>
                )}
              </div>
            </div>
          )}
          {!walking && names && (historic.length > 0 || early) && (
            <label className="earlyFilter">
              <input type="checkbox" checked={early} onChange={() => filter({ early: !early })} />
              Подтверждены до 1917 года · {fmt(historic.length)}
            </label>
          )}
          <div className="resultBar" hidden={walking && !!data}>
            <span role="status">
              {!group && view === 'map' && data ? (
                <label className="placeSet">
                  {epoch
                    ? added
                      ? 'За ' + (epoch === 1913 ? 1901 : epoch - 49) + '–' + epoch
                      : 'К ' + epoch + ' году'
                    : yearMode
                      ? collection === 'stories1913'
                        ? 'С рассказом'
                        : 'К ' + (byPlan || 1913) + ' году'
                      : collection === 'first'
                        ? 'С чего начать'
                        : collection === 'lost'
                          ? 'Утраченные'
                          : 'Все объекты'}{' '}
                  <Icon name="chevron-right" />
                  <select
                    aria-label="Подборка объектов"
                    value={collection}
                    onChange={(e) =>
                      e.target.value === 'epochs'
                        ? change(readRoute(mapLink({ id: '76', collection: 'city1900' })))
                        : ['gps', 'centre'].includes(e.target.value)
                          ? around(e.target.value)
                          : filter({ collection: e.target.value })
                    }
                  >
                    <option value="">Все объекты</option>
                    {(cityNames[id] || id === 'all') && (
                      <option value={id === 'all' ? 'epochs' : epoch ? collection : 'city1900'}>
                        Как менялся город
                      </option>
                    )}
                    <option value="1913">К 1913 году</option>
                    {planYear(id) && <option value="plan">К {planYear(id)} году · на плане</option>}
                    {collection === 'stories1913' && (
                      <option value="stories1913">К 1913 году · с рассказом</option>
                    )}
                    <option value="gps" disabled={indexing}>
                      Рядом со мной · 1 км
                    </option>
                    <option value="centre" disabled={indexing}>
                      Вокруг центра карты · 1 км
                    </option>
                    {(first.length > 0 || collection === 'first') && (
                      <option value="first">С чего начать · {first.length}</option>
                    )}
                    {(lost.length > 0 || collection === 'lost') && (
                      <option value="lost">Утраченные · {fmt(lost.length)}</option>
                    )}
                  </select>
                </label>
              ) : group ? (
                localInfo?.metres ? (
                  'Рядом'
                ) : (
                  'В группе'
                )
              ) : gallery ? (
                'Места с фото'
              ) : timeline ? (
                'По датировке'
              ) : (
                'Объекты'
              )}{' '}
              <span id="placeCount">
                {indexing
                  ? '…'
                  : data
                    ? fmt(rows.length)
                    : data === null && !active && !gallery
                      ? fmt(count)
                      : '…'}
              </span>
            </span>
            {group || focus ? (
              <button onClick={resetGroup}>Все места</button>
            ) : active ? (
              <button onClick={reset}>
                Сбросить <Icon name="x" />
              </button>
            ) : (
              <a href="#rights" target="_blank" rel="noopener noreferrer">
                Источники и права
              </a>
            )}
          </div>
          {localInfo && view === 'map' && (
            <div className="locationHint" role="status">
              {localInfo.text}
              {!localInfo.metres && (
                <button aria-label="Закрыть сообщение" onClick={cancelLocal}>
                  <Icon name="x" />
                </button>
              )}
            </div>
          )}
          {!walking && id === '36' && (
            <button className="toPilot" onClick={back}>
              Воронеж · планы и архивы <Icon name="arrow-right" />
            </button>
          )}
          {data && object && !selected && (
            <p role="status" className="dateHint">
              Объект не найден в этом регионе. <button onClick={reset}>К каталогу</button>
            </p>
          )}
          <div
            id="rgRows"
            onPointerOver={(e) => {
              if (e.pointerType === 'mouse')
                map.current?.highlight?.(
                  e.target.closest('.placeRow')?.querySelector('[data-rid]')?.dataset.rid.slice(3) ||
                    null
                );
            }}
            onPointerLeave={() => map.current?.highlight?.(null)}
            onFocus={(e) =>
              map.current?.highlight?.(
                e.target.closest('.placeRow')?.querySelector('[data-rid]')?.dataset.rid.slice(3) || null
              )
            }
            onBlur={() => map.current?.highlight?.(null)}
            hidden={walking && !!data}
            ref={list}
            aria-busy={data === null || indexing}
          >
            {!data || indexing ? (
              data === false ? (
                <div className="noResults">
                  Не удалось загрузить каталог.{' '}
                  <button onClick={() => reload(retry + 1)}>Повторить загрузку региона</button>
                </div>
              ) : (
                <div className="loadingPlaces" role="status">
                  {indexing ? 'Ищем в каталоге…' : 'Загружаем объекты…'}
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} aria-hidden="true" />
                  ))}
                </div>
              )
            ) : !rows.length ? (
              <div className="noResults">
                <Icon name="search" />
                <h3>
                  {epoch && !past.length
                    ? 'За этот период в каталоге нет подходящих записей'
                    : gallery && !active
                      ? 'Пока нет фотографий'
                      : 'Нет совпадений'}
                </h3>
                {active ? (
                  <button onClick={reset}>Сбросить поиск и фильтры</button>
                ) : (
                  <button onClick={() => change(readRoute(mapLink({ id })))}>Показать карту</button>
                )}
              </div>
            ) : (
              !walking &&
              rows.slice(0, limit).map((o) => {
                const pictures = picturesFor(o.reg);
                const p = pictures?.find((v) => !v.remote) || pictures?.[0];
                if (gallery)
                  return (
                    <figure className="galleryTile" key={o.id}>
                      <button onClick={() => detail(o)} data-rid={o.id}>
                        <Preview p={p} />
                        <strong>{p.siteNote ? p.title : o.title}</strong>
                      </button>
                      <figcaption>
                        {regionName(o.code)} · {o.year}
                        <PhotoCredit credit={[p.author, p.license, p.terms]} url={p.url} />
                      </figcaption>
                    </figure>
                  );
                return (
                  <Row
                    key={o.id}
                    x={o}
                    section="catalog"
                    atlas
                    showEpisode={yearMode && (!epoch || epoch === 1913)}
                    metres={localInfo?.metres?.get(o.reg)}
                    selected={currentFocus === o}
                    preview={
                      timeline ? (
                        <span className="dateMarker">{o.marker}</span>
                      ) : p ? (
                        <Preview p={p} />
                      ) : null
                    }
                    rightsFlag={
                      p && !timeline ? (
                        <small
                          className="creditHint"
                          title={
                            p.author +
                            ' · ' +
                            p.license +
                            '. Перед повторным использованием проверьте права в карточке.'
                          }
                        >
                          {p.license}
                        </small>
                      ) : null
                    }
                    onDetail={() => detail(o)}
                    onPin={() => {
                      pin(o === currentFocus ? null : o);
                      change({ ...route, pin: o === currentFocus ? '' : o.reg }, true);
                      root.current.scrollTop = 0;
                    }}
                  />
                );
              })
            )}
            {limit < rows.length && (
              <button className="moreNational" onClick={() => more(limit + 40)}>
                Показать ещё <Icon name="chevron-right" />
              </button>
            )}
          </div>
        </div>
        {!gallery && (
          <div id="rgScene">
            <div className="tileStatus" role="status">
              {message && <span>{message}</span>}
              {data === null && <span>Загружаем метки…</span>}
              <span id="tileBusy" hidden>
                Уточняем карту…
              </span>
              <button id="tileRetry" hidden>
                Часть карты недоступна · Повторить
              </button>
            </div>
            {data && filtered.length > 0 && !filtered.some((o) => o.pos) && (
              <div className="emptyMarkers" role="status">
                У этих объектов нет координат
              </div>
            )}
            <canvas
              id="rgCanvas"
              tabIndex={0}
              aria-label={
                'Карта · ' +
                name +
                '. Стрелки перемещают карту, плюс и минус меняют масштаб. Home возвращает обзор, Esc снимает выделение.'
              }
            />
            {overlay && <PlanOverlay engine={map} route={route} change={change} />}
            <div className="atlasBar">
              <div className="atlasScope">
                <button
                  aria-pressed={id === 'all'}
                  onClick={() => {
                    select('all');
                    map.current?.fit(true);
                    clear();
                  }}
                >
                  Россия
                </button>
                {id === 'all' && !walking ? (
                  <button onClick={() => document.getElementById('regionPicker')?.click()}>
                    Выбрать регион
                  </button>
                ) : (
                  <button
                    aria-pressed={!walking}
                    onClick={() => {
                      change(readRoute(mapLink({ id })));
                      clear();
                      map.current?.fit(true);
                    }}
                  >
                    {walking ? 'К карте' : 'Весь регион'}
                  </button>
                )}
              </div>
            </div>

            {location.protocol !== 'file:' && (
              <label className="baseChoice">
                <Icon name="layers" />
                <span>
                  {base === 'osm'
                    ? 'Слои'
                    : base === 'atlas'
                      ? 'Атлас'
                      : base === 'street'
                        ? 'Улицы'
                        : base === 'gl'
                          ? 'MapLibre'
                          : 'Яндекс'}
                </span>
                <select
                  aria-label="Подложка карты"
                  value={base}
                  onChange={(e) =>
                    e.target.value === 'epochs'
                      ? change(
                          readRoute(mapLink({ id: id === 'all' ? '76' : id, collection: 'city1900' }))
                        )
                      : e.target.value === 'overlay'
                        ? change(
                            readRoute(
                              mapLink({ id, collection: planSet(id), sheet: 'split', amount: 50 })
                            )
                          )
                        : e.target.value === 'plans'
                          ? change(readRoute(planLink(id)))
                          : map.current?.selectBase(e.target.value)
                  }
                >
                  {planYear(id) && <option value="overlay">Сравнить с {planYear(id)} годом</option>}
                  {(id === 'all' || planFor(id)) && (
                    <option value="plans">
                      {id === 'all' ? 'Исторические планы' : 'План города · ' + planFor(id).year}
                    </option>
                  )}
                  {(cityNames[id] || id === 'all') && <option value="epochs">Как менялся город</option>}
                  <option value="osm">Авто · атлас и улицы</option>
                  <option value="atlas">Схема · Natural Earth</option>
                  <option value="street">Улицы · OpenStreetMap</option>
                  {id === 'all' && !!__YA_KEY__ && <option value="ya">Яндекс</option>}
                  {id === 'all' && __HAS_LIBRE__ && <option value="gl">MapLibre + PMTiles</option>}
                </select>
              </label>
            )}
            <div className="rgBtns">
              <Button name="scan" label="Обзор" id="rgFit" />
              <Button name="plus" label="Приблизить" id="rgZoomIn" />
              <Button name="minus" label="Отдалить" id="rgZoomOut" />
              <Button
                name={wide ? 'columns-2' : 'maximize-2'}
                id="toggleMap"
                label={wide ? 'К списку' : 'Развернуть карту'}
                onClick={() => expand(!wide)}
              />
            </div>
            <button id="rgLegend" title="Показать все метки" onClick={resetGroup} />
            <div className="nationalCredit">
              {base === 'gl' && (
                <>
                  <Link url="https://openmaptiles.org/">© OpenMapTiles</Link> ·{' '}
                </>
              )}
              <a href="#rights" target="_blank" rel="noopener noreferrer">
                Схема РФ
              </a>{' '}
              · <Link url="https://www.naturalearthdata.com/">Natural Earth</Link>
              <span className="alwaysCredit">
                {' '}
                · <Link url="https://www.openstreetmap.org/copyright">© Участники OpenStreetMap</Link>
              </span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
