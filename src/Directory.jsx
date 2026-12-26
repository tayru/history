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
  uniq,
  archiveData,
  supplement,
  places,
  pairs,
} from './data';
import { epochKeys } from './period.mjs';
import { streetQuery } from './street.mjs';
import { streetView } from './streetLines.mjs';
import { StreetLink } from './StreetLink';
import { EraSwitch } from './Era';

import { featured } from './eras';
import { Row } from './Records';
import { useApp, Select, Button, Icon, SearchBox, MapCredit } from './ui';
import { mountRegion } from './regionMap';
import { hasPhotoSource } from './photoSources.mjs';
import './pilot.css';

const photoFilter = 'С фото';
const pairFilter = 'До 1990 и после 1999';

function CompareButton({ focus, items }) {
  const { show } = useApp();
  const curated = places.filter((place) => pairs[place.id]);
  if (!curated.length) return null;
  const preferred = pairs[focus?.photo] ? focus : items.find((o) => pairs[o.photo]);
  const p = places[preferred?.photo] || curated[0];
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

function LayerMenu({ openMap, show, engine, choosePoint, streetNames }) {
  const menu = useRef(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  useLayoutEffect(() => {
    function outside(e) {
      if (menu.current && !menu.current.contains(e.target)) menu.current.open = false;
    }
    function escape(e) {
      if (e.key === 'Escape' && menu.current?.open) {
        e.preventDefault();
        menu.current.open = false;
        menu.current.querySelector('summary').focus();
      }
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
    };
  }, []);
  function locate() {
    const instance = engine.current;
    if (!navigator.geolocation) {
      setMessage('Браузер не поддерживает геолокацию.');
      return;
    }
    setBusy(true);
    setMessage('Определяем местоположение…');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setBusy(false);
        if (!menu.current?.open || instance !== engine.current) {
          setMessage('');
          return;
        }
        if (!instance.locateUser(coords)) {
          setMessage('Вы за пределами карты.');
          return;
        }
        setMessage('');
        menu.current.open = false;
        menu.current.querySelector('summary').focus();
      },
      (e) => {
        setBusy(false);
        setMessage(
          e.code === 1 ? 'Нет доступа к геолокации.' : 'Местоположение недоступно. Попробуйте ещё раз.'
        );
      },
      { timeout: 10000, maximumAge: 60000 }
    );
  }
  return (
    <details className="layerMenu" ref={menu}>
      <summary>
        <Icon name="layers" />
        Слои
      </summary>
      <div
        className="layerOptions"
        onClick={(e) => {
          const button = e.target.closest('button');
          if (button && button.id !== 'locateUser') menu.current.open = false;
        }}
      >
        {streetNames && (
          <label className="streetNames">
            <input
              id="streetNames"
              type="checkbox"
              defaultChecked={streetNames.current}
              onChange={(e) => {
                streetNames.current = e.target.checked;
                engine.current?.redraw();
              }}
            />
            <span>
              Названия улиц<small>до 1917 года</small>
            </span>
          </label>
        )}
        <button id="atlasPlans" onClick={() => openMap('plans')}>
          <Icon name="layers" />
          Старые планы
        </button>
        <button id="oldVoronezh" onClick={() => show('oldCity')}>
          <Icon name="map" />
          Воронеж до 1917 года
        </button>
        <button id="storyMap" data-nav="map" onClick={() => openMap()}>
          <Icon name="images" />
          Фотоистории
        </button>
        <button id="atlasWalk" onClick={() => openMap('walk')}>
          <Icon name="footprints" />
          Прогулка
        </button>
        <button id="whatHere" onClick={choosePoint}>
          <Icon name="search" />
          Что здесь было?
        </button>
        <button id="locateUser" disabled={busy} onClick={locate}>
          <Icon name="map-pin" />
          Где я
        </button>
        <button id="mapKey" onClick={() => show('info')}>
          <Icon name="map" />
          Легенда
        </button>
        {message && <small role="status">{message}</small>}
      </div>
    </details>
  );
}
const labels = {
  districts: 'Территории',
  local: 'Города и сёла',
  catalog: 'Наследие',
  events: 'Хроника',
  renames: 'Старые названия',
  library: 'Библиотека',
};
const kinds = { events: 'topic', catalog: 'kind', renames: 'kind', library: 'category', local: 2 };
const filters = {
  [photoFilter]: hasObjectPhoto,
  'Фото только по ссылке': (x) => !hasObjectPhoto(x) && hasPhotoSource(x),
  'Имперские объекты': (x) => epochKeys(x).includes('Имперский'),
  'Советские объекты': (x) => epochKeys(x).includes('Советский'),
  [pairFilter]: (x) => x.pair,
  'Архив до 1990 года': (x) => x.archive,
  'Снимки с 2020 года': (x) => x.recent,
  'Ссылка на областной каталог': (x) => x.regionUrl,
  'Галереи храмов': (x) => x.gallery || x.templeLinks?.length,
  'Архивные фото по ссылке': (x) => x.imperialPhotos?.length,
  'Архивные фото на PastVu': (x) =>
    x.pastId || x.imperialPhotos?.some(({ url }) => url.startsWith('https://pastvu.com/p/')),
  'Снимки в радиусе 100 м': (x) => x.hasNearby,
  'Несколько изображений': (x) => x.pictureCount + (x.article?.count || 0) > 1,
  'С описанием Викигида': (x) => supplement.notes[x.id],
  'С фото на Викискладе': (x) => x.hasCommonsPhoto,
  'С фотоисториями': (x) => x.photo != null,
  Утраченные: (x) => x.lost,
  'Без датировки': (x) => !x.year,
  'С номером ЕГРОКН': (x) => x.reg,
  'С координатами': (x) => x.pos,
  'Без координат': (x) => !x.pos,
};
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
  epoch: '',
  overview: false,
  oldCity: false,
  a: '',
  k: '',
  t: '',
  q: '',
  coverage: '',
  town: '',
  subset: null,
  focus: null,
  page: 0,
  limit: 24,
};
function fits(x, s, m, history, atlas) {
  if (!atlas && s.subset && !s.subset.has(x)) return false;
  if (s.town && lite(x.town ?? city) !== lite(s.town)) return false;
  if (s.related != null && !x.places?.includes(s.related)) return false;
  if (s.a) {
    if (history) {
      if ((m === 'events' ? x.era : x.district) !== s.a) return false;
    } else if (m === 'catalog' && cityDistricts.includes(s.a)) {
      if (x.area !== city || x.district !== s.a) return false;
    } else if (
      m === 'events'
        ? !x.areas.includes(s.a)
        : (m === 'districts' ? x.name : m === 'local' ? x[0] : x.area) !== s.a
    )
      return false;
  }
  if (s.k && x[kinds[m]] !== s.k) return false;
  if (!s.t) return true;
  if (m === 'catalog') {
    const matches = filters[s.t];
    return matches ? Boolean(matches(x)) : true;
  }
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
export function Directory({ mode, request, onEmpire }) {
  const { show, go, openMap } = useApp();
  const history = mode === 'history',
    atlas = mode === 'atlas';
  const [states, setStates] = useState({}),
    [dir, setDir] = useState('districts'),
    [hist, setHist] = useState('events'),
    [expanded, setExpanded] = useState(false);
  const m = atlas ? 'catalog' : history ? hist : dir,
    key = mode + m;
  const s = states[key] || initial;
  const root = useRef(),
    rows = useRef(),
    engine = useRef(),
    mapTrail = useRef([]),
    otherTrail = useRef([]),
    trail = atlas ? mapTrail : otherTrail,
    restore = useRef(null);
  useLayoutEffect(() => {
    if (mode === 'region') root.current.scrollTop = 0;
  }, [mode]);
  const mapScroll = useRef({ scroll: 0, outer: 0 });
  const parked = useRef(null);
  const hasSavedView = useRef(false);
  const [wide, setWide] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const streetNames = useRef(true);
  const picking = useRef(false);
  function choosePoint(active) {
    picking.current = active;
    setChoosing(active);
    if (active) {
      setStack(null);
      root.current.querySelector('#rgCanvas').focus({ preventScroll: true });
    }
  }
  useLayoutEffect(() => {
    choosePoint(false);
  }, [mode, request]);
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
  const pageMode = useRef(paged);
  pageMode.current = paged;
  const sentinel = useRef(null);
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
  function drill(items) {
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
  const source = history ? (m === 'catalog' ? archiveData.catalog : archiveData.events) : all[m];
  const oldStreet = s.oldCity && s.q && historicStreets.find((r) => lite(r.before) === lite(s.q));
  const matches = useMemo(() => {
    const words = lite(s.q).split(' ');
    const exact =
      m === 'catalog' &&
      (s.a === city && streetQuery(lite(s.q)) ? new Set(avenue) : addressMatches(s.q));
    const filtered = source.filter(
      (x) =>
        (!s.oldCity ||
          (oldVoronezh.has(x) &&
            (!oldStreet ||
              x.former?.some((v) => (s.street ? v === s.street : v.before === oldStreet.before))))) &&
        fits(x, s, m, history, atlas) &&
        (exact
          ? exact.has(x)
          : words.every(
              (w) =>
                (dataIndex.get(x) || lite([x.title, x.date, x.text, x.topic].join(' '))).includes(w) ||
                (x.streetAliases && lite(x.streetAliases).includes(w))
            ))
    );
    if (s.t === 'Сначала новые') filtered.reverse();
    if (atlas)
      filtered.sort(
        (a, b) =>
          (featured.get(a.id)?.rank ?? 100) - (featured.get(b.id)?.rank ?? 100) ||
          (a.photo ?? 999) - (b.photo ?? 999) ||
          Number(b.hasPicture) - Number(a.hasPicture)
      );
    return filtered;
  }, [
    source,
    m,
    atlas,
    history,
    s.a,
    s.q,
    s.k,
    s.t,
    s.town,
    s.subset,
    s.related,
    s.oldCity,
    oldStreet,
    s.street,
  ]);
  const epochCounts = useMemo(() => {
    const counts = { '': 0 };
    if (atlas)
      for (const o of matches) {
        if (s.coverage && !!o.pos !== (s.coverage === 'mapped')) continue;
        for (const k of epochKeys(o)) counts[k] = (counts[k] || 0) + 1;
        counts['']++;
      }
    return counts;
  }, [matches, s.coverage, atlas]);
  const result = useMemo(
    () => (s.epoch ? matches.filter((o) => epochKeys(o).includes(s.epoch)) : matches),
    [matches, s.epoch]
  );
  const filtered = useMemo(
    () => (s.coverage ? result.filter((x) => !!x.pos === (s.coverage === 'mapped')) : result),
    [s.coverage, result]
  );
  const listItems = useMemo(() => {
    if (!atlas || (!s.subset && !(s.focus && s.fromFilter))) return filtered;
    const first = s.subset ? new Set(individualPlaces([...s.subset])) : new Set([s.focus]);
    return [...filtered.filter((x) => first.has(x)), ...filtered.filter((x) => !first.has(x))];
  }, [filtered, atlas, s.subset, s.focus, s.fromFilter]);
  const mapped = result.filter((o) => o.pos).length,
    n = filtered.length;
  const reader = ['events', 'library', 'renames'].includes(m);
  // Capture before the map engine is destroyed when another directory replaces it.
  useLayoutEffect(() => {
    if (!atlas) return;
    function persist() {
      const view = engine.current?.position();
      if (view?.S > 0 && !view.userPoint)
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
    const prev = restore.current || (atlas && parked.current);
    if (atlas) parked.current = null;
    restore.current = null;
    const instance = mountRegion(root.current, {
      atlas,
      section: m,
      filtered,
      focus: s.focus,
      centre:
        atlas &&
        !s.epoch &&
        !s.overview &&
        (!s.a || s.a === city) &&
        !s.subset &&
        !s.q &&
        !s.k &&
        !s.t &&
        !s.town,
      subset: s.subset,
      open: select,
      activeEra: s.epoch,
      oldCity: s.oldCity,
      selectedStreet: s.oldCity && s.street,
      streetNames: atlas && streetNames,
      openHeritage: (x) => show('record', { id: x.id, activeEra: s.epoch }),
      picking,
      onPoint: (point) => {
        choosePoint(false);
        show('nearby', { point });
      },
      drillInto: drill,
      onStack: setStack,
      view:
        prev?.view || (atlas && !s.focus && !s.subset && !hasSavedView.current ? savedMapView() : null),
    });
    engine.current = instance;
    if (atlas) hasSavedView.current = true;
    if (prev) {
      rows.current.scrollTop = prev.scroll || 0;
      root.current.scrollTop = prev.outer || 0;
    }
    return () => {
      instance.destroy();
      engine.current = null;
    };
  }, [filtered, key, s.overview, s.focus, s.epoch, s.oldCity, s.street]);
  useLayoutEffect(() => {
    if (!atlas || (!choosing && !wide && !s.focus && !s.subset)) return;
    const escape = (e) => {
      if (
        e.key === 'Escape' &&
        !e.defaultPrevented &&
        !document.querySelector('dialog[open]') &&
        !e.target.closest('input,select') &&
        root.current?.getClientRects().length
      ) {
        if (choosing) choosePoint(false);
        else if (wide) setWide(false);
        else back();
      }
    };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [atlas, wide, s.focus, s.subset, choosing]);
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
        ...districts.map((d) => [d.name, areaLabel(d.name)]),
        ...(atlas ? cityDistricts.map((d) => [d, d + ' район']) : []),
      ];
  const status =
    m === 'catalog'
      ? Object.keys(filters).filter(
          (t) => !atlas || (!t.includes('координат') && !t.endsWith('объекты'))
        )
      : m === 'events'
        ? history
          ? ['Сначала новые', 'С фотографиями', 'С пометками']
          : eras
        : m === 'library'
          ? uniq(source, 'accessGroup')
          : [];
  const hasFilters = !!(
    s.epoch ||
    s.q ||
    s.k ||
    s.a ||
    s.t ||
    s.town ||
    s.coverage ||
    s.related != null
  );
  const clear = hasFilters || !!s.subset;
  const visibleStatus = [photoFilter, pairFilter].includes(s.t) ? '' : s.t;
  const extraFilters = [s.k, s.a, visibleStatus, s.coverage].filter(Boolean).length;
  function toggleFilters() {
    setExpanded(!expanded);
    if (expanded || !matchMedia('(max-width: 850px)').matches) return;
    requestAnimationFrame(() => {
      const el = root.current;
      const panel = el?.querySelector('#rgPanel');
      if (!panel || !el.classList.contains('moreFilters')) return;
      const bounds = el.getBoundingClientRect();
      const footer = panel.querySelector('#atlasPages')?.getBoundingClientRect();
      const bottom = Math.min(bounds.bottom, footer?.top ?? bounds.bottom);
      const clipped = panel.querySelector('#rgTools').getBoundingClientRect().bottom - bottom;
      // Keep the map in view when the controls already fit above the sticky footer.
      if (clipped > 0) {
        const top = panel.getBoundingClientRect().top - bounds.top;
        el.scrollTop += Math.min(Math.max(0, top), clipped + 4);
      }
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
    if (root.current.scrollTop > 0)
      root.current.scrollTop = root.current.querySelector('#rgPanel').offsetTop;
    requestAnimationFrame(() => rows.current?.querySelector('button')?.focus({ preventScroll: true }));
  }
  const tools = (
    <>
      <SearchBox
        id={history ? 'hFind' : 'rgQuery'}
        label="Поиск по записям"
        placeholder={m === 'catalog' ? 'Название, адрес или год' : 'Название, место или год'}
        value={s.q}
        change={(q) => change({ q })}
      />
      {atlas && <EraSwitch counts={epochCounts} value={s.epoch} change={(epoch) => change({ epoch })} />}
      <Select
        id={history ? 'hFirst' : 'rgArea'}
        label="Территория или эпоха"
        hidden={m === 'library'}
        placeholder={history ? (m === 'events' ? 'Все эпохи' : 'Все районы') : 'Вся область'}
        value={s.a}
        options={options}
        change={(a) =>
          change({ a, town: '', oldCity: !!s.oldCity && (a === city || cityDistricts.includes(a)) })
        }
      />
      <Select
        id={history ? 'hSecond' : 'rgKind'}
        label="Рубрика"
        hidden={!kinds[m]}
        placeholder={m === 'events' ? 'Все темы' : 'Все виды'}
        value={s.k}
        options={kinds[m] ? uniq(source, kinds[m]) : []}
        change={(k) => change({ k })}
      />
      <Select
        id={history ? 'hLast' : 'rgState'}
        label="Отбор записей"
        hidden={!status.length}
        placeholder={m === 'events' ? 'Сначала старые' : 'Все записи'}
        options={status}
        value={s.t}
        change={(t) => change({ t })}
      />
      <div className={history ? 'hsummary' : 'rgMeta'}>
        <span id={history ? 'hCount' : 'rgTotal'} role="status">
          {n === source.length ? 'Всего ' + fmt(n) : 'Найдено ' + fmt(n) + ' из ' + fmt(source.length)}
        </span>
        {atlas && (
          <div className="atlasOnly" id="mappedStats">
            {['mapped', 'unmapped'].map((id, i) => (
              <button
                id={id}
                key={id}
                aria-pressed={s.coverage === id}
                onClick={() => change({ coverage: s.coverage === id ? '' : id })}
              >
                {i ? 'Без координат ' : 'На карте '}
                {fmt(i ? result.length - mapped : mapped)}
              </button>
            ))}
          </div>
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
              key={x.id || i}
              x={
                history && m === 'events'
                  ? { ...x, sources: x.sources.map((k) => archiveData.sources[k]) }
                  : x
              }
              section={m}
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
        {!n && <p className="hNone">Совпадений нет. Измените запрос или сбросьте фильтры.</p>}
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
            <h2>История Воронежа</h2>
            <button id="aboutData" onClick={() => show('info')}>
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
              mapScroll.current.outer = e.currentTarget.scrollTop;
            }
          : undefined
      }
      ref={root}
      className={[
        atlas && 'atlas',
        atlas && wide && 'mapWide',
        reader && 'reader',
        expanded && 'moreFilters',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="rgTitle">
        <h2>Воронежская область</h2>
        <button id="rgHelp" onClick={() => show('info')}>
          <span>Источники</span>
          <Icon name="info" />
        </button>
      </div>
      <div className="rgTabs">
        {Object.keys(labels).map((k) => (
          <button
            key={k}
            data-rg={k}
            aria-pressed={m === k}
            onClick={() => {
              if (k === m) return;
              const next = states['region' + k];
              if (next && (next.a === s.a || m === 'library')) setDir(k);
              else select(k, k === 'library' ? '' : s.a);
            }}
          >
            {labels[k]} <span>{fmt(all[k].length)}</span>
          </button>
        ))}
      </div>
      <div className="rgInner">
        <div id="rgPanel">
          {atlas && (
            <div className="atlasTitle atlasOnly">
              <h2>Каталог мест</h2>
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
                Фильтры
                {extraFilters ? ' · ' + extraFilters : ''}
              </button>
            </div>
          )}
          <div id="rgTools">
            {tools}
            {atlas && !expanded && !wide && (
              <div className="pilotShortcuts">
                <div role="group" aria-label="Фотографии в каталоге">
                  {[photoFilter, pairFilter].map((filter) => (
                    <button
                      key={filter}
                      aria-pressed={s.t === filter}
                      aria-label={
                        filter === pairFilter ? 'С парами снимков до 1990 года и с 2000 года' : undefined
                      }
                      title={
                        filter === pairFilter
                          ? 'Снимки до 1990 года и с 2000 года'
                          : 'Места с фотографиями'
                      }
                      onClick={() => change({ t: s.t === filter ? '' : filter })}
                    >
                      {filter === pairFilter ? 'С парами' : filter}
                    </button>
                  ))}
                </div>
                <CompareButton focus={s.focus} items={listItems} />
              </div>
            )}
            {atlas &&
              !s.subset &&
              clear &&
              !expanded &&
              (s.a || s.k || visibleStatus || s.town || s.coverage || s.q) && (
                <div className="activeFilters">
                  <span>
                    {[
                      s.oldCity ? 'До 1917 года' : s.a,
                      s.k,
                      visibleStatus,
                      s.town,
                      s.coverage === 'mapped' ? 'На карте' : s.coverage ? 'Без координат' : '',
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
                    mapScroll.current.scroll = e.currentTarget.scrollTop;
                  }
                : undefined
            }
          >
            <div id="rgTitleNote">
              {s.town && 'По названию «' + s.town + '» '}
              {(s.town || (s.subset && !atlas)) && (
                <button id="allArea" onClick={() => change({ town: '' })}>
                  ← Все результаты
                </button>
              )}
              {!atlas && s.subset && (n === 1 ? 'Выбранное место' : 'Места в выбранной группе')}
              {atlas &&
                n > 0 &&
                !filtered.some((o) => o.pos) &&
                'Координаты не указаны. Адреса и источники есть в карточках.'}
              {m === 'local' && 'В списке есть упразднённые и одноимённые поселения.'}
              {m === 'renames' && 'Прежняя нумерация домов может отличаться от современной.'}
            </div>
            {m === 'catalog' && streetQuery(lite(s.q)) && (!s.a || s.a === city) && <StreetLink />}
            {s.oldCity && (
              <p className="historicalNote">
                Границы улиц и номера домов на карте современные. Бордовым выделены старые названия.
              </p>
            )}
            {contents}
            {atlas && n > 0 && (paged || shown >= n) && <SupportFooter />}
          </div>
          {atlas && (
            <div className="atlasOnly" id="atlasPages" hidden={n <= 40}>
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
            data-choosing={choosing}
            tabIndex={0}
            aria-label="Карта Воронежа и области. Стрелки перемещают карту, плюс и минус меняют масштаб. Home возвращает к объекту или обзору. Esc возвращает к списку."
          />
          {atlas && choosing && (
            <div className="choosePoint" role="status">
              <span>Укажите точку на карте</span>
              <button onClick={() => engine.current?.pickCentre()}>В центре</button>
              <button aria-label="Отменить выбор точки" onClick={() => choosePoint(false)}>
                <Icon name="x" />
              </button>
            </div>
          )}
          {wide && groupList}
          <div className="atlasOnly atlasBar">
            <div className="atlasScope">
              {atlas && onEmpire && (
                <button onClick={onEmpire} title="Общая карта регионов">
                  Россия
                </button>
              )}
              <button
                id="cityOnly"
                title="Показать места Воронежа"
                aria-pressed={target === city}
                onClick={() => {
                  change({ a: city, town: '', overview: false });
                  engine.current?.centre();
                }}
              >
                {s.oldCity ? 'До 1917 г.' : 'Воронеж'}
              </button>
              <button
                id="whole"
                title="Показать весь регион, включая Воронеж"
                aria-pressed={!s.a}
                onClick={() => {
                  change({ a: '', town: '', overview: true, oldCity: false });
                  engine.current?.fit(true);
                }}
              >
                Область
              </button>
            </div>
            {atlas && (
              <LayerMenu
                streetNames={!s.oldCity && streetNames}
                openMap={openMap}
                show={show}
                engine={engine}
                choosePoint={() => choosePoint(true)}
              />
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
          <div id="rgLegend" className={atlas && n && mapped && !clear ? 'quietLegend' : undefined} />
          {atlas && wide && (
            <div className="pilotMapActions">
              <button id="listReturn" onClick={toggleMap}>
                <Icon name="list-ordered" />К списку · {fmt(n)}
              </button>
              {!choosing && !groupList && <CompareButton focus={s.focus} items={listItems} />}
            </div>
          )}
          {atlas && (clear || s.focus) && (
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
