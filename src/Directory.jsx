import { useMemo, useLayoutEffect, useRef, useState } from 'react';
import {
  all,
  cat,
  events,
  districts,
  city,
  cityDistricts,
  areaLabel,
  lite,
  fmt,
  dataIndex,
  uniq,
  archiveData,
  supplement,
} from './data';
import { EraSwitch } from './Era';
import { Compass } from './Brand';
import { featured } from './eras';
import { Row } from './Records';
import { useApp, Select, Button, Icon, SearchBox } from './ui';
import { mountRegion } from './regionMap';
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
  'Имперские объекты': (x) => x.era === 'Имперский',
  'Советские объекты': (x) => x.era === 'Советский',
  'До 1990 и после 1999': (x) => x.pair,
  'Архив до 1990 года': (x) => x.archive,
  'Снимки с 2020 года': (x) => x.recent,
  'Без изображений': (x) => !x.hasPicture,
  'Фото областного каталога': (x) => x.regionUrl,
  'Архивные фото на PastVu': (x) => x.pastId,
  'Снимки в радиусе 100 м': (x) => x.hasNearby,
  'Несколько изображений': (x) => x.pictureCount > 1,
  'Фото в атласе': (x) => x.hasPicture,
  'С описанием Викигида': (x) => supplement.notes[x.id],
  'С фото на Викискладе': (x) => x.image,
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
const initial = {
  epoch: '',
  overview: false,
  a: '',
  k: '',
  t: '',
  q: '',
  coverage: '',
  town: '',
  subset: null,
  page: 0,
  limit: 24,
};
function fits(x, s, m, history) {
  if (s.epoch && x.era !== s.epoch) return false;
  if (s.subset && !s.subset.has(x)) return false;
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
  if (m === 'catalog') return filters[s.t](x);
  if (m === 'library') return x.accessGroup === s.t;
  if (s.t === 'С фотографиями') return x.places?.length;
  if (s.t === 'С пометками') return x.flag;
  if (s.t === 'Сначала новые') return true;
  const [lo, hi] = s.t === 'До 1585' ? [-Infinity, 1584] : s.t.split('–').map(Number);
  return x.year >= lo && x.year <= hi;
}
export function Directory({ mode, request }) {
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
    trail = useRef([]),
    restore = useRef(null);
  function update(patch, reset = false) {
    setStates((prev) => ({
      ...prev,
      [key]: { ...(reset ? initial : s), page: 0, limit: 24, ...patch },
    }));
    if (rows.current) rows.current.scrollTop = 0;
    if (history) root.current.scrollTop = 0;
  }
  const change = (patch) => {
    trail.current = [];
    update({ subset: null, ...patch });
  };
  function select(section, a = '', params = {}) {
    if (history) setHist(section);
    else setDir(section);
    setStates((prev) => ({ ...prev, [mode + section]: { ...initial, a, ...params } }));
    root.current.scrollTop = 0;
  }
  function drill(items) {
    if (s.subset && s.subset.size === items.length) {
      rows.current.querySelector('button')?.focus();
      return;
    }
    trail.current.push({
      ...s,
      view: engine.current?.position(),
      scroll: rows.current.scrollTop,
      outer: root.current.scrollTop,
    });
    update({ subset: new Set(items) });
    root.current.scrollTop = 0;
  }
  function back() {
    const last = trail.current.pop() || initial;
    restore.current = last;
    update(last, true);
  }
  const seen = useRef();
  useLayoutEffect(() => {
    if (!request || request === seen.current || request.mode !== mode) return;
    seen.current = request;
    const { section, a, point, ...params } = request;
    if (point) {
      trail.current.push({
        ...s,
        view: engine.current?.position(),
        scroll: rows.current.scrollTop,
        outer: root.current.scrollTop,
      });
      update({ subset: new Set([point]) }, true);
      root.current.scrollTop = 0;
    } else if (section) select(section, a, params);
  }, [request, mode]);
  const source = history ? (m === 'catalog' ? archiveData.catalog : archiveData.events) : all[m];
  const result = useMemo(() => {
    const words = lite(s.q).split(' ');
    const filtered = source.filter(
      (x) =>
        fits(x, s, m, history) &&
        words.every((w) =>
          (dataIndex.get(x) || lite([x.title, x.date, x.text, x.topic].join(' '))).includes(w)
        )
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
  }, [source, m, atlas, history, s.epoch, s.a, s.q, s.k, s.t, s.town, s.subset, s.related]);
  const filtered = useMemo(
    () => (s.coverage ? result.filter((x) => !!x.pos === (s.coverage === 'mapped')) : result),
    [s.coverage, result]
  );
  const mapped = result.filter((o) => o.pos).length,
    n = filtered.length;
  const reader = ['events', 'library', 'renames'].includes(m);
  useLayoutEffect(() => {
    if (history || reader) return;
    const prev = restore.current;
    restore.current = null;
    const instance = mountRegion(root.current, {
      atlas,
      section: m,
      filtered,
      centre: atlas && !s.overview && !s.a && !s.subset && !s.q && !s.k && !s.t && !s.town,
      subset: s.subset,
      open: select,
      openHeritage: (x) => show('record', { id: x.id }),
      drillInto: drill,
      view: prev?.view,
    });
    engine.current = instance;
    if (prev) {
      rows.current.scrollTop = prev.scroll || 0;
      root.current.scrollTop = prev.outer || 0;
    }
    return () => instance.destroy();
  }, [filtered, key, s.overview]);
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
  const clear = !!(
    s.epoch ||
    s.q ||
    s.k ||
    s.a ||
    s.t ||
    s.town ||
    s.subset ||
    s.coverage ||
    s.related != null
  );
  const prefix = history ? 'h' : 'rg';
  function pageTo(page) {
    update({ page });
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
      {atlas && <EraSwitch value={s.epoch} change={(epoch) => change({ epoch })} />}
      <Select
        id={history ? 'hFirst' : 'rgArea'}
        label="Территория или эпоха"
        hidden={m === 'library'}
        placeholder={history ? (m === 'events' ? 'Все эпохи' : 'Все районы') : 'Вся область'}
        value={s.a}
        options={options}
        change={(a) => change({ a, town: '' })}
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
                onClick={() => update({ coverage: s.coverage === id ? '' : id })}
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
          onClick={() => update({}, true)}
        >
          Сбросить
        </button>
      </div>
    </>
  );
  const contents = (
    <>
      <div id={prefix + 'List'}>
        {filtered.slice(atlas ? s.page : 0, atlas ? s.page + 40 : s.limit).map((x, i) => (
          <Row
            key={x.id || i}
            x={
              history && m === 'events'
                ? { ...x, sources: x.sources.map((k) => archiveData.sources[k]) }
                : x
            }
            section={m}
            atlas={atlas}
            history={history}
          />
        ))}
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
      ref={root}
      className={[atlas && 'atlas', reader && 'reader', expanded && 'moreFilters']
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
              <h2>
                Каталог мест{' '}
                <span id="placeCount" role="status">
                  {fmt(n)}
                </span>
              </h2>
              <button
                id="atlasOptions"
                className="atlasOnly"
                aria-controls="rgTools"
                aria-expanded={expanded}
                onClick={() => setExpanded(!expanded)}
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
                {[s.k, s.a, s.t, s.coverage].some(Boolean)
                  ? ' · ' + [s.k, s.a, s.t, s.coverage].filter(Boolean).length
                  : ''}
              </button>
            </div>
          )}
          <div id="rgTools">
            {tools}
            {atlas &&
              clear &&
              !expanded &&
              (s.a || s.k || s.t || s.town || s.coverage || s.subset || s.q) && (
                <div className="activeFilters">
                  <span>
                    {[
                      s.a,
                      s.k,
                      s.t,
                      s.town,
                      s.coverage === 'mapped' ? 'На карте' : s.coverage ? 'Без координат' : '',
                      s.subset && 'Выбор на карте',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  <button id="clearCompact" onClick={() => update({}, true)}>
                    Сбросить <Icon name="x" />
                  </button>
                </div>
              )}
          </div>
          <div id="rgRows" tabIndex={0} ref={rows}>
            <div id="rgTitleNote">
              {s.town && 'По названию «' + s.town + '» '}
              {(s.town || (s.subset && !atlas)) && (
                <button id="allArea" onClick={() => change({ town: '' })}>
                  ← Все результаты
                </button>
              )}
              {s.subset && (n === 1 ? 'Выбранное место' : 'Места в выбранной группе')}
              {atlas &&
                n > 0 &&
                !filtered.some((o) => o.pos) &&
                'Координаты не указаны. Адреса и источники есть в карточках.'}
              {m === 'local' && 'В списке есть упразднённые и одноимённые поселения.'}
              {m === 'renames' && 'Прежняя нумерация домов может отличаться от современной.'}
            </div>
            {contents}
          </div>
          {atlas && (
            <div className="atlasOnly" id="atlasPages" hidden={n <= 40}>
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
            </div>
          )}
        </div>
        <div id="rgScene" hidden={reader}>
          <canvas
            id="rgCanvas"
            tabIndex={0}
            aria-label="Карта области. Стрелки перемещают карту, плюс и минус меняют масштаб."
          />
          <div className="atlasOnly atlasBar">
            <div className="atlasScope">
              <button
                id="centerView"
                aria-pressed={!s.overview && !s.a && !s.subset && !s.q && !s.k && !s.t && !s.town}
                title="Показать центр Воронежа"
                onClick={() => {
                  update({ epoch: s.epoch }, true);
                  engine.current?.centre();
                }}
              >
                Центр
              </button>
              <button
                id="cityOnly"
                aria-pressed={target === city && !s.subset}
                onClick={() => change({ a: city, town: '', overview: false })}
              >
                Воронеж
              </button>
              <button
                id="whole"
                aria-pressed={s.overview && !s.a && !s.subset}
                onClick={() => {
                  change({ a: '', town: '', overview: true });
                  engine.current?.fit(true);
                }}
              >
                Область
              </button>
            </div>
            <div className="atlasStories">
              <button id="storyMap" data-nav="map" onClick={() => openMap()}>
                <Icon name="images" />
                Фотоистории
              </button>
              <button id="atlasPlans" onClick={() => openMap('plans')}>
                <Icon name="layers" />
                Старые планы
              </button>
              <button id="atlasWalk" onClick={() => openMap('walk')}>
                <Icon name="footprints" />
                Прогулка
              </button>
            </div>
          </div>
          {atlas && <Compass />}
          <div className="rgBtns">
            <Button name="scan" label="Показать все места" id="rgFit" />
            <Button name="plus" label="Приблизить" id="rgZoomIn" />
            <Button name="minus" label="Отдалить" id="rgZoomOut" />
          </div>
          <div id="rgLegend" />
          {atlas && (
            <button id="mapKey" onClick={() => show('info')} aria-label="Обозначения на карте">
              <span aria-hidden="true" className="keySample">
                3
              </span>
              Легенда
            </button>
          )}
          <button id="atlasBack" className="atlasOnly" hidden={!s.subset} onClick={back}>
            <Icon name="chevron-left" />К результатам
          </button>
          <div className="rgAttribution">
            <a href="https://openfreemap.org/" target="_blank" rel="noopener">
              OpenFreeMap
            </a>{' '}
            © OpenMapTiles · ©{' '}
            <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">
              OpenStreetMap
            </a>
          </div>
        </div>
      </div>
    </section>
  );
}
