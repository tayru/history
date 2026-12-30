import { FormerDetails } from './FormerLocality';
import { totalPlaces, regionCount } from './mapRoute.mjs';
import { voronezhOnly } from './edition.mjs';
import { PhotoComparison } from './ComparisonSlider';
import { mapArchive, planNote } from './mapArchive';
import { PlanDownload } from './PlanDownload';
import { satellite1964 } from './satellite';
import { completeGeometry } from './geometry';
import { ProjectAuthor, SupportFooter } from './SupportFooter';
import { useState, useRef, useMemo, useLayoutEffect } from 'react';
import { eras, arms } from './eras';
import { EraBadge, RecordDates } from './Era';
import { storyView } from './storyAlbum';
import { search, labels } from './search';
import { StreetLink } from './StreetLink';
import { streetPlaces, streetQuery, streetName } from './street.mjs';
import { Discover } from './Discover';
import { ShareLink } from './ShareLink';
import { placesNear } from './nearby.mjs';
import { oldViews } from './oldViews.mjs';
import {
  idMap,
  avenue,
  historicStreets,
  collection,
  past,
  allFrames,
  extraFrames,
  oldVoronezh,
  avenueRename,
  cat,
  areaLabel,
  city,
  photoObjects,
  places,
  photos,
  details,
  archiveData,
  loadPilot,
  pilotInfo,
  licenses,
  events,
  sortedFrames,
  pairs,
  periods,
  planSheets,
  outside,
  routeStops,
  fmt,
  lite,
  credits,
  material,
} from './data';
import {
  useApp,
  Icon,
  Button,
  Picture,
  Credit,
  PhotoCredit,
  Dialog,
  Link,
  ObjectLink,
  Refs,
  Select,
  usePhotoSwipe,
} from './ui';
import { Row, Record } from './Records';
import { Reading } from './Gallery';

function StreetPhoto({ id }) {
  const frame = past.frames[id];
  if (!frame) return null;
  const [, start, end] = frame;
  return (
    <Link url={'https://pastvu.com/p/' + id}>
      Фото {end && end !== start ? start + '–' + end : start} · PastVu
    </Link>
  );
}

function oldWords(query) {
  const words = lite(query).split(' ');
  const names = words.filter((w) => !['ул', 'улица', 'пер', 'переулок', 'пл', 'площадь'].includes(w));
  return names.length ? names : words;
}
function Finder() {
  const { show, close, searchState, setSearchState } = useApp();
  const { q, group, limit } = searchState;
  const field = useRef(),
    body = useRef(),
    list = useRef();
  const found = useMemo(() => search(q), [q]);
  const rows = found.filter((r) => !group || r.e.m === group);
  const avenueMatch = !group && streetQuery(lite(q));
  const streetMatch =
    !group &&
    !avenueMatch &&
    lite(q).length >= 4 &&
    historicStreets.some((row) => oldWords(q).every((word) => row.lookup.includes(word)));
  const oldMatch =
    streetMatch ||
    (!group &&
      /^(?:старый воронеж|воронеж до 1917(?: года)?|дореволюционный воронеж|старые улицы|исторические улицы|дореволюционные названия)$/.test(
        lite(q)
      ));
  const total = rows.length + Number(oldMatch) + Number(avenueMatch);
  const groups = Object.keys(labels)
    .map((k) => [k, found.filter((r) => r.e.m === k).length])
    .filter((a) => a[1]);
  const input = (q) => {
    setSearchState({ q, group: '', limit: 20 });
    body.current.scrollTop = 0;
  };
  function pick({ m, x, title }) {
    if (m === 'catalog')
      return show('record', {
        id: x.id,
        sequence: rows.filter((r) => r.e.m === 'catalog').map((r) => r.e.x),
      });
    if (m === 'photos') {
      if (Array.isArray(x)) return show('extra', { f: x });
      const terms = lite(q).split(' ');
      const score = (f) =>
        terms.filter((t) =>
          lite([f[2], f[3], x.record ? f[4].author : credits[f[0]]?.[0], periods[f[1]], material(f)].join(' ')).includes(t)
        ).length;
      const best = x.frames.slice().sort((a, b) => score(b) - score(a))[0];
      const i = x.frames.indexOf(best);
      if (x.record) return show('full', {
        title: x.title,
        start: i,
        views: x.frames.map((_, index) => storyView(x, index)),
      });
      return show('story', { p: x, i });
    }
    show('found', { m, x, title });
  }
  useLayoutEffect(() => {
    field.current.focus();
    field.current.select();
  }, []);
  function keys(e) {
    if (!['ArrowDown', 'ArrowUp', 'Enter'].includes(e.key)) return;
    if (e.key === 'Enter') {
      if (e.target === field.current && lite(q)) list.current.firstChild?.click();
      return;
    }
    if (e.target.tagName === 'SELECT') return;
    e.preventDefault();
    const a = [field.current, ...list.current.children],
      index = a.indexOf(e.target);
    a[index + (e.key === 'ArrowDown' ? 1 : -1)]?.focus();
  }
  return (
    <Dialog id="finder" label="Поиск по атласу" close={close}>
      <div className="fdTop" onKeyDown={keys}>
        <div className="fdLine">
          <h2 id="finderTitle">Поиск по атласу</h2>
          <Button id="fdClose" name="x" label="Закрыть поиск" onClick={close} />
        </div>
        <label className="fdBox">
          <Icon name="search" />
          <input
            ref={field}
            id="fdQuery"
            type="search"
            autoComplete="off"
            aria-label="Запрос по всем разделам"
            placeholder="Адрес, место, год, фамилия"
            value={q}
            onChange={(e) => input(e.target.value)}
          />
        </label>
        <div className="fdMeta">
          <div id="fdCount" role="status">
            {lite(q) ? (total ? 'Найдено ' + fmt(total) : 'Совпадений нет') : ''}
          </div>
          <Select
            id="fdFilters"
            label="Раздел поиска"
            hidden={groups.length < 2}
            placeholder="Все разделы"
            options={groups.map(([k, n]) => [k, labels[k] + ' (' + fmt(n) + ')'])}
            value={group}
            change={(g) => {
              setSearchState({ q, group: g, limit: 20 });
              body.current.scrollTop = 0;
            }}
          />
        </div>
      </div>
      <div id="fdBody" ref={body} onKeyDown={keys}>
        <div id="fdItems" ref={list}>
          {oldMatch && (
            <button
              className="streetLink"
              onClick={() => show('oldCity', { query: streetMatch ? q : '' })}
            >
              {streetMatch ? 'Старые названия улиц' : 'Воронеж до 1917 года'}{' '}
              <Icon name="chevron-right" />
            </button>
          )}
          {avenueMatch && <StreetLink />}
          {!lite(q)
            ? [
                ['Старый адрес', 'Большая Дворянская'],
                ['Место', 'Каменный мост'],
                ['Область', 'Дивногорье'],
                ['Год', '1943'],
                ['Издания', 'Перепись'],
              ].map(([n, s]) => (
                <button
                  className="fdRow"
                  data-example={s}
                  key={s}
                  onClick={() => {
                    input(s);
                    field.current.focus();
                  }}
                >
                  <span className="fdLabel">{n}</span>
                  <strong>{s}</strong>
                  <Icon name="chevron-right" />
                </button>
              ))
            : rows.slice(0, limit).map(({ e, indirect }) => (
                <button className="fdRow" data-result={e.id} key={e.id} onClick={() => pick(e)}>
                  <span className="fdLabel">{labels[e.m]}</span>
                  <span className="fdCopy">
                    <strong>{e.title}</strong>
                    {e.x.exhibitLabel && <small>{e.x.exhibitLabel}</small>}
                    <small>
                      {e.m === 'catalog' && e.x.epochs.length > 1 ? (
                        <>
                          {[e.x.town || areaLabel(e.x.area), e.x.address].filter(Boolean).join(' · ')}{' '}
                          <RecordDates o={e.x} />
                        </>
                      ) : (
                        <>
                          {e.m === 'catalog' && <EraBadge value={e.x.era} />} {e.sub}
                        </>
                      )}
                    </small>
                    {indirect && (
                      <small className="fdOld">Старое название улицы. Номер дома мог измениться.</small>
                    )}
                  </span>
                  <Icon name="chevron-right" />
                </button>
              ))}
        </div>
        <button
          id="fdMore"
          hidden={rows.length <= limit}
          onClick={() => {
            setSearchState({ q, group, limit: limit + 20 });
            requestAnimationFrame(() => list.current?.children[limit + Number(oldMatch) + Number(avenueMatch)]?.focus());
          }}
        >
          Показать ещё
        </button>
      </div>
    </Dialog>
  );
}
function frameLabel(p, f) {
  const group = p.frames.filter((g) => g[2] === f[2]);
  if (group.length < 2) return f[2];
  const cue = { 10: 'к театру', 11: 'фасады', 45: 'панорама', 46: 'фасад', 92: 'улица', 93: 'дом' };
  return f[2] + ' · ' + (cue[f[0]] || material(f) + ' ' + (group.indexOf(f) + 1));
}
function Story({ p, i }) {
  const { show, replace, go, openMap } = useApp(),
    f = p.frames[i];
  const n = archiveData.events.filter((x) => x.places.includes(p.id)).length;
  const ref = useRef();
  useLayoutEffect(() => {
    ref.current?.scrollIntoView({ block: 'nearest', inline: 'center' });
  }, [i]);
  return (
    <article className="storyPage">
      <div className="storyMedia">
        <button className="viewer" data-action="expand" onClick={() => show('full', { f })}>
          <Picture f={f} />
        </button>
        {p.frames.length > 1 && (
          <div className="versions ribbon">
            {sortedFrames(p).map(({ f, i: j }) => (
              <button
                key={j}
                ref={i === j ? ref : null}
                data-version={j}
                aria-pressed={i === j}
                onClick={() => replace('story', { p, i: j })}
              >
                <Picture f={f} />
                <span>{frameLabel(p, f)}</span>
              </button>
            ))}
          </div>
        )}
        <div className="creditLine">
          <Credit f={f} />
          {details[f[0]] && <div className="sourcesNote">{details[f[0]]}</div>}
        </div>
      </div>
      <div className="article storyText">
        <h2>{p.title}</h2>
        <EraBadge value={photoObjects.get(p.id)?.era} />
        <span className="loc">{p.address}</span>
        <div className="photoTools">
          {pairs[p.id] && (
            <button
              className="pairLink"
              data-compare={p.id}
              onClick={() => replace('compare', { p, i })}
            >
              <Icon name="columns-2" />
              Сравнить
            </button>
          )}
          <button data-action="locate" onClick={() => openMap('', p, i)}>
            <Icon name="map-pin" />
            На карте
          </button>
        </div>
        <p>{p.p1}</p>
        <p>{p.p2}</p>
        <div className="storyLinks">
          <Link url={p.source}>Источник</Link>
          {n > 0 && (
            <button
              className="hlinks"
              data-chron={p.id}
              onClick={() => go('history', { section: 'events', related: p.id })}
            >
              В хронике ({n})
            </button>
          )}
        </div>
        <Reading items={outside.filter((r) => r[0] === p.id)} />
        <SupportFooter />
      </div>
    </article>
  );
}
function Comparison({ p, i, selection }) {
  const { replace, show } = useApp(),
    [a, b, hint] = pairs[p.id];
  const indices =
    selection ||
    ([a, b].includes(i) || i == null ? [a, b] : p.frames[i][1] < p.frames[b][1] ? [i, b] : [a, i]);
  const ids = Object.keys(pairs).map(Number);
  return (
    <section className="pair">
      <div className="pairTitle">
        <h2>{p.title}</h2>
      </div>
      <PhotoComparison
        items={indices.map((j) => {
          const [pic, , date, title] = p.frames[j];
          return { pic, date, title, src: photos[pic].url };
        })}
      />
      <div className="pairGrid">
        {indices.map((j, k) => (
          <figure key={k}>
            {p.frames.length > 2 && (
              <select
                className="pickFrame"
                aria-label={'Выбрать материал ' + (k + 1)}
                data-pick={k}
                value={j}
                onChange={(e) =>
                  replace('compare', {
                    p,
                    selection: indices.map((n, l) => (l === k ? +e.target.value : n)),
                  })
                }
              >
                {sortedFrames(p).map(({ i, f }) => (
                  <option key={i} value={i} disabled={i === indices[1 - k]}>
                    {frameLabel(p, f)}
                  </option>
                ))}
              </select>
            )}
            <button data-zoom={k} onClick={() => show('full', { f: p.frames[j] })}>
              <Picture f={p.frames[j]} />
            </button>
            <Credit f={p.frames[j]} />
          </figure>
        ))}
      </div>
      {indices[0] === a && indices[1] === b && <p>{hint}</p>}
      <div className="pairFoot">
        <button id="pairRead" onClick={() => replace('story', { p, i: indices[0] })}>
          История места
        </button>
        <button
          id="pairNext"
          onClick={() => replace('compare', { p: places[ids[(ids.indexOf(p.id) + 1) % ids.length]] })}
        >
          Следующая пара →
        </button>
      </div>
    </section>
  );
}
function Walk({ done }) {
  const { walk, location, select } = useApp();
  let last = 0;
  try {
    last = Number(localStorage.getItem('vrn-walk')) || 0;
    if (!routeStops[last]) last = 0;
  } catch {}
  return (
    <div className="article tour">
      <div className="rubric">8 остановок</div>
      <h2>{done ? 'Прогулка завершена' : 'От Петровского сквера до Каменного моста'}</h2>
      <p>
        {done
          ? 'Последняя остановка — Каменный мост.'
          : 'Линия соединяет остановки без учёта переходов и перекрытий.'}
      </p>
      <div className="tourList">
        {routeStops.map((p, i) => (
          <button
            data-stop={i}
            key={p.id}
            className={i === last && !done ? 'here' : ''}
            onClick={() => walk(i)}
          >
            <b>{i + 1}</b>
            {p.title}
            <Icon name="chevron-right" />
          </button>
        ))}
      </div>
      <div className="actions">
        {!done && (
          <button className="primary" data-stop={last} onClick={() => walk(last)}>
            {last ? 'Продолжить с остановки ' + (last + 1) : 'Начать прогулку'}
          </button>
        )}
        {(done || location.walking) && (
          <button
            data-action="endwalk"
            className={done ? 'primary' : 'exit'}
            onClick={() => {
              if (done)
                try {
                  localStorage.removeItem('vrn-walk');
                } catch {}
              select(location.p, 0);
            }}
          >
            {done ? 'Вернуться на карту' : 'Выйти'}
          </button>
        )}
      </div>
    </div>
  );
}
function ArchiveViewer({ year, onCompare, center }) {
  const [useCenter, setUseCenter] = useState(false);
  const position = useCenter && center ? center : null;
  const { close } = useApp();
  const [index, setIndex] = useState(() => mapArchive.findIndex((m) => m.year === year));
  const current = mapArchive[index];
  const sketchPlaces = current.year === 1694
    ? [
        ['3631313000', 'Городище крепости'],
        ['3610010000', 'Успенский храм'],
      ].filter(([id]) => idMap?.has(id))
    : [];
  return (
    <div className="archiveViewer">
      <div className="archiveNav">
        <button aria-label="Предыдущая карта" disabled={!index} onClick={() => setIndex(index - 1)}>
          ‹
        </button>
        <select
          aria-label="Карта или снимок"
          value={index}
          onChange={(e) => setIndex(Number(e.target.value))}
        >
          {mapArchive.map(({ year, title }, i) => (
            <option key={year} value={i}>
              {title}
            </option>
          ))}
        </select>
        <button
          aria-label="Следующая карта"
          disabled={index === mapArchive.length - 1}
          onClick={() => setIndex(index + 1)}
        >
          ›
        </button>
      </div>
      <div className="sheetMode">
        {current.overlay && onCompare ? (
          <>
            <span>{planNote(current.year)}</span>
            <button
              onClick={() => {
                onCompare(current.year);
                close();
              }}
            >
              Наложить на карту
            </button>
          </>
        ) : current.code ? (
          <label className="retroPosition">
            RetroMap · открыть в точке
            <select
              aria-label="Начальная точка RetroMap"
              value={position ? 'atlas' : 'city'}
              onChange={(e) => setUseCenter(e.target.value === 'atlas')}
            >
              <option value="city">Центр Воронежа</option>
              {center && <option value="atlas">Центр карты атласа</option>}
            </select>
          </label>
        ) : current.year === 1694 ? (
          <div className="sketchLinks">
            <span>Рисунок без масштаба{sketchPlaces.length > 0 && ' · места в атласе'}</span>
            {sketchPlaces.map(([id, title]) => (
              <a key={id} target="_blank" rel="noopener noreferrer" href={'#place=' + id}>
                {title} ↗
              </a>
            ))}
          </div>
        ) : (
          'Отдельный лист без наложения'
        )}
      </div>
      {current.code ? (
        <RetroViewer key={current.code + useCenter} {...current} position={position} />
      ) : (
        <div key={current.year} className="localSheet">
          <Sheet year={current.year} />
        </div>
      )}
    </div>
  );
}
function RetroViewer({ code, title, year, position }) {
  const [loaded, setLoaded] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  useLayoutEffect(() => {
    function update() {
      setOnline(navigator.onLine);
      setLoaded(false);
    }
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);

  // Single-pane embed from RetroMap's Share menu. w=sm would reserve space for its sidebar.
  const coords = position
    ? position.lat.toFixed(5) + ',' + position.lon.toFixed(5)
    : '51.657968,39.197845';
  const url = `https://retromap.ru/${code}_${coords}`;
  return (
    <div className="retroViewer">
      {online ? (
        <iframe
          key={code}
          title={title}
          src={url + '&p=50&h=0'}
          sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox"
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
        />
      ) : (
        <p style={{ margin: 'auto', padding: 18 }}>Для просмотра RetroMap нужен интернет.</p>
      )}
      <footer>
        <span role="status">{online && !loaded ? 'Загрузка…' : ''}</span>
        {year === 1964 && satellite1964(position || undefined) && (
          <Link url={satellite1964(position || undefined)}>ЭтоМесто</Link>
        )}
        <Link url={url + '&w=sm'}>Открыть на RetroMap</Link>
      </footer>
    </div>
  );
}

function Sheet({ year }) {
  const [scale, setScale] = useState(1);
  const viewport = useRef(null),
    drag = useRef(null),
    center = useRef([0.5, 0.5]);
  const scheme = year === 1989;
  const title = scheme ? 'Электротранспорт Воронежа, 1989' : planSheets[year].name;
  function zoom(next, event) {
    const v = viewport.current;
    const rect = v.getBoundingClientRect();
    const image = v.querySelector('img').getBoundingClientRect();
    if (!image.width || !image.height) return;
    const x = event ? event.clientX : rect.left + v.clientWidth / 2;
    const y = event ? event.clientY : rect.top + v.clientHeight / 2;
    const clamp = (n) => Math.min(1, Math.max(0, n));
    center.current = [
      clamp((x - image.left) / image.width),
      clamp((y - image.top) / image.height),
      x - rect.left,
      y - rect.top,
    ];
    setScale(Math.max(1, Math.min(8, next)));
  }
  useLayoutEffect(() => {
    const v = viewport.current;
    const image = v.querySelector('img');
    function size() {
      if (!image.naturalWidth || !v.offsetWidth) return;
      const fit = Math.min(v.offsetWidth / image.naturalWidth, v.offsetHeight / image.naturalHeight);
      image.style.width = Math.floor(image.naturalWidth * fit * scale) + 'px';
      const [x, y, px, py] = center.current;
      v.scrollLeft = x * image.offsetWidth - (px ?? v.clientWidth / 2);
      v.scrollTop = y * image.offsetHeight - (py ?? v.clientHeight / 2);
    }
    function wheel(event) {
      if (event.ctrlKey || !event.deltaY) return;
      event.preventDefault();
      const delta =
        event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? v.clientHeight : 1);
      zoom(scale * Math.exp(-Math.max(-0.45, Math.min(0.45, delta * 0.002))), event);
    }
    v.addEventListener('wheel', wheel, { passive: false });
    const observer = new ResizeObserver(size);
    observer.observe(v, { box: 'border-box' });
    image.addEventListener('load', size);
    size();
    return () => {
      observer.disconnect();
      v.removeEventListener('wheel', wheel);
      image.removeEventListener('load', size);
    };
  }, [scale]);
  return (
    <>
      {scheme && (
        <div className="schemeInfo">
          <h3>Электротранспорт Воронежа</h3>
          <span>Маршруты на 1989 год · Схема 2006 года</span>
        </div>
      )}
      <div
        className="sheetFull"
        ref={viewport}
        tabIndex={0}
        aria-label={title}
        onKeyDown={(e) => {
          if (['+', '=', '-', '0'].includes(e.key)) {
            e.preventDefault();
            zoom(e.key === '0' ? 1 : e.key === '-' ? Math.max(1, scale / 2) : Math.min(8, scale * 2));
          }
        }}
        onPointerDown={(e) => {
          if (e.pointerType !== 'mouse' || e.button !== 0) return;
          const v = e.currentTarget;
          drag.current = [e.clientX + v.scrollLeft, e.clientY + v.scrollTop];
          v.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drag.current || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
          e.currentTarget.scrollLeft = drag.current[0] - e.clientX;
          e.currentTarget.scrollTop = drag.current[1] - e.clientY;
        }}
        onLostPointerCapture={() => {
          drag.current = null;
        }}
        onDoubleClick={(e) => zoom(scale === 1 ? 2 : 1, e)}
      >
        <img src={photos[year].url} draggable={false} alt={title} />
      </div>
      <div className="sheetBottom">
        <div className="sheetTools">
          {planSheets[year].m && <PlanDownload year={year} />}
          <button disabled={scale === 1} onClick={() => zoom(scale / 2)} aria-label="Уменьшить план">
            <Icon name="minus" />
          </button>
          <button disabled={scale === 1} onClick={() => zoom(1)}>
            Весь лист
          </button>
          <button
            id={scheme ? 'schemeZoom' : 'enlargePlan'}
            disabled={scale >= 8}
            onClick={() => zoom(scale * 2)}
            aria-label="Увеличить план"
          >
            <Icon name="plus" />
          </button>
        </div>
        <span>
          {scheme ? (
            <PhotoCredit
              url={photos[year].source}
              date="2006"
              credit={[
                'Антон Буслов',
                'CC BY-SA 3.0',
                'https://creativecommons.org/licenses/by-sa/3.0/',
              ]}
            />
          ) : (
            <>
              <Link url={photos[year].source}>{planSheets[year].name}</Link> · Общественное достояние
            </>
          )}
        </span>
      </div>
    </>
  );
}
function MapKey() {
  return (
    <>
      <p>
        Число в круге показывает, сколько мест рядом. Нажмите на него, чтобы рассмотреть группу.
        Цвета ободка соответствуют эпохам.
      </p>
      <div className="keyLine">
        {Object.entries(eras).filter(([value]) => pilotInfo.epochs.includes(value)).map(([value, item]) => (
          <div key={value}>
            <EraBadge value={value} />
            <small>{item.range}</small>
          </div>
        ))}
      </div>
      <p>
        В фильтре «До 1917 года» собраны места от палеолита до конца 1916 года.
        Если с местом связаны даты по обе стороны этой границы, оно есть в обоих списках.
        В общем списке каждое место учитывается один раз.
      </p>
      <details>
        <summary>Как определяем эпоху</summary>
        <p>
          Дата может относиться к постройке, перестройке или памятному событию.
          Год под фотографией относится к съёмке.
        </p>
        <p>
          Место может входить в оба периода. В общем списке оно учитывается один раз.
          Перенос памятника или недавняя реставрация не меняют его эпоху.
        </p>
        <p>
          Захоронения времён Гражданской войны входят в советскую эпоху.
          У зданий, которые начали строить до революции, учитываем время постройки,
          даже если учреждение открылось позже.
        </p>
      </details>
    </>
  );
}

function ContactEmail() {
  const email = 'denis.brudanin@mail.ru';
  return <a href={`mailto:${email}`}>{email}</a>;
}

function About() {
  const [downloadState, setDownloadState] = useState('');
  async function download() {
    setDownloadState('loading');
    try {
      await loadPilot();
      const geo = await completeGeometry();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(geo)], { type: 'application/json' }));
      a.download = 'voronezh-osm-odbl.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      setDownloadState('');
    } catch {
      setDownloadState('error');
    }
  }
  return (
    <div className="article about">
      <h2>О проекте</h2>
      <ProjectAuthor />
      <p>Для вопросов и жалоб — <ContactEmail /></p>
      {!voronezhOnly && (
        <p>
          На общей карте {totalPlaces.toLocaleString('ru-RU')} объектов в {regionCount} региональных
          каталогах. В основном это наследие имперского периода. Состав и названия разделов отражают
          структуру источников, а не определяют статус территорий или исторические границы. Количество мест
          на карте зависит от наличия координат. Даты и привязки могут быть приблизительными.
        </p>
      )}
      <p>
        В атласе Воронежа и области опубликовано {pilotInfo.count.toLocaleString('ru-RU')}{' '}
        {({ one: 'место', few: 'места' })[new Intl.PluralRules('ru').select(pilotInfo.count)] || 'мест'}.
        У каждого есть фотография, историческая справка с источником и датировка с указанием эпохи.
        На карту попадают только места, координаты которых источник отмечает как точные.
      </p>
      <p className="aboutLinks">
        <a href="#rights" target="_blank" rel="noopener noreferrer">
          Источники и права ↗
        </a>
        <a href="https://github.com/tayru/history" target="_blank" rel="noopener noreferrer">
          Исходный код на GitHub ↗
        </a>
      </p>
      <details className="rightsNotice">
        <summary>Правообладателям</summary>
        <p>
          Если нужно уточнить подпись, изменить указание авторства или убрать материал,{' '}
          напишите на <ContactEmail />. Укажите
          ссылку на карточку, конкретный снимок или текст и источник, по которому можно проверить
          сведения.
        </p>
        <p>
          Автор, источник и условия использования указаны под снимком или в его увеличенном виде.
          Фотографии уменьшены, миниатюры могут быть обрезаны. Для обработанных версий снимков CC BY-SA
          сохраняется та же лицензия и её версия.{' '}
          {__PUBLISHED__ ? (
            <>
              <a href="CREDITS.csv" download>
                Реестр местных копий и планов · CSV
              </a>
              {' · '}
              <a href="sources.json" download>
                Сверка с редакциями источников · JSON
              </a>
            </>
          ) : (
            <>
              Сведения о правах указаны в карточках. В исходниках проекта есть таблица{' '}
              <code>data/CREDITS.csv</code> и файл сверки <code>data/source-audit.json</code>.
            </>
          )}
        </p>
        <p>
          Лицензия на фотографию относится к самому снимку. У скульптуры в кадре могут быть свои
          правообладатели. В атласе уличные памятники показаны как достопримечательности в справочном
          материале.{' '}
          <Link url="https://www.consultant.ru/document/cons_doc_LAW_479435/">
            Постановление КС РФ от 25 июня 2024 года № 33-П
          </Link>
        </p>
      </details>
      <details>
        <summary>Как читать карту</summary>
        <MapKey />
      </details>
      <details>
        <summary>Планы и фотографии Воронежа</summary>
        <p>
          Шкала отбирает снимки по датировке. Ракурсы парных видов могут отличаться. Планы XVIII и XIX
          веков и план 1910 года совмещены приблизительно по улицам центра. Схему электротранспорта на
          1989 год составил в 2006 году Антон Буслов. Линии трамвая и троллейбуса перерисованы вручную по
          схеме и современным улицам. Кружками отмечены конечные, при приближении видны номера маршрутов.
          Пунктиром показано примерное продолжение линии № 20 по врезке. Служебные пути не показаны. Для
          проверки откройте оригинал. Положение путей и конечных приблизительное.
        </p>
      </details>
      <details>
        <summary>Материалы Воронежа и геоданные</summary>
        <p>
          Для имперской эпохи использован{' '}
          <Link url="https://commons.wikimedia.org/wiki/File:Lesser_coat_of_arms_of_the_Russian_Empire.svg">
            малый герб Российской империи
          </Link>
          , для советской —{' '}
          <Link url="https://commons.wikimedia.org/wiki/File:Coat_of_arms_of_the_Soviet_Union_(1956%E2%80%931991).svg">
            герб СССР образца 1956–1991 годов
          </Link>{' '}
          (C records). На Викискладе оба изображения отмечены как общественное достояние.
        </p>
        <p>
          Дополнительные фотографии и сведения о зданиях —{' '}
          <Link url="https://vrn-heritage.ru/">региональный каталог наследия</Link> и{' '}
          <Link url="https://pastvu.com/">PastVu</Link>. Координаты места съёмки могут отличаться от
          расположения объекта.
        </p>
        <p>
          В воронежском каталоге {pilotInfo.count} записей, включая части ансамблей и утраченные объекты.
          Дата может относиться к постройке, перестройке или событию. Сохранность и статус стоит сверить
          с действующим реестром.
        </p>
        <p>
          {pilotInfo.city} {pilotInfo.area} <Link url={pilotInfo.terms}>CC BY-SA 4.0</Link>
        </p>
        <p>
          Границы современные. В списке поселений есть упразднённые и одноимённые места.{' '}
          <Link url={pilotInfo.locations}>Указатель</Link>
        </p>
        <p>
          © <Link url="https://www.openstreetmap.org/copyright">OpenStreetMap</Link> ·{' '}
          <Link url="https://openfreemap.org/">OpenFreeMap</Link> · ©{' '}
          <Link url="https://openmaptiles.org/">OpenMapTiles</Link>. Геоданные отобраны и упрощены для
          атласа. Выгрузка доступна по лицензии{' '}
          <Link url="https://opendatacommons.org/licenses/odbl/1-0/">ODbL 1.0</Link>.
        </p>
        <button data-action="data" disabled={downloadState === 'loading'} onClick={download}>
          {downloadState === 'loading'
            ? 'Подготовка карты…'
            : downloadState === 'error'
              ? 'Не удалось загрузить карту. Повторить'
              : 'Геоданные Воронежа (JSON)'}
        </button>
        <Refs items={pilotInfo.references} />
      </details>
      <details>
        <summary>Лицензии, шрифты и значки</summary>
        <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12 }}>{licenses}</pre>
      </details>
      <SupportFooter />
    </div>
  );
}
function PlaceList({ item }) {
  const { go, show } = useApp();
  const street = item.type === 'street';
  const [radius, setRadius] = useState(Number(item.radius) || 200);
  const [pairsOnly, setPairsOnly] = useState(!!item.comparisons);
  const pairs = avenue.filter((o) => o.comparison);
  const nearby = useMemo(() => (street ? [] : placesNear(cat, item.point)), [street, item.point]);
  const results = street
    ? pairsOnly
      ? pairs
      : avenue
    : nearby.filter((x) => x.distance <= radius).map((x) => x.o);
  const history = street && events.filter((x) => avenue.includes(idMap.get(x.objectId)));
  const ref = useRef();
  useLayoutEffect(() => {
    const root = ref.current;
    const el = root.closest('dialog');
    const details = root.querySelector('.streetHistory');
    if (details) details.open = !!item.timeline;
    const f = requestAnimationFrame(() => {
      el.scrollTop = item.scroll || 0;
      if (item.focusId)
        root.querySelector('[data-rid="' + item.focusId + '"]')?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(f);
  }, [item]);
  return (
    <section className="placeList" ref={ref}>
      {street ? (
        <>
          <div className="etop">Воронеж · Улица сквозь время</div>
          <h2>Проспект Революции</h2>
          <p>
            В {avenueRename.date} году Большую Дворянскую переименовали в проспект Революции. Дома
            расположены по современным номерам.
          </p>
          <details className="streetHistory">
            <summary>Хроника проспекта · {history.length} событий</summary>
            <Refs items={avenueRename.sources} />
            {history.map((x) => (
              <div key={x.title} className="recordEvent">
                <strong>{x.date}</strong>
                <h3>{x.title}</h3>
                <p>{x.text}</p>
                <button onClick={() => show('record', { id: x.objectId })}>
                  {idMap.get(x.objectId).address}
                </button>
                <Refs items={x.sources} />
              </div>
            ))}
          </details>
          <div className="streetTools">
            <label>
              <input
                id="onlyPairs"
                type="checkbox"
                checked={pairsOnly}
                onChange={(e) => setPairsOnly(e.target.checked)}
              />
              В разные годы · {pairs.length}
            </label>
            <button onClick={() => go('atlas', { section: 'catalog', a: city, q: streetName })}>
              <Icon name="map-pin" />
              На карте
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="etop">Выбранная точка на карте</div>
          <h2>Что здесь было?</h2>
          <div className="streetTools">
            <label htmlFor="nearRadius">Радиус поиска</label>
            <select id="nearRadius" value={radius} onChange={(e) => setRadius(+e.target.value)}>
              {[100, 200, 300].map((r) => (
                <option key={r} value={r}>
                  {r} м
                </option>
              ))}
            </select>
          </div>
          <p>
            Расстояния до меток приблизительные. Учитываются все места с координатами, включая
            утраченные.
          </p>
        </>
      )}
      <strong className="resultsCount" role="status">
        {results.length ? 'Мест · ' + results.length : 'Мест с координатами в этом радиусе нет'}
      </strong>
      {results.map((o, i) => (
        <div className="streetRow" key={o.id}>
          {!street && <small>≈ {Math.round(nearby[i].distance)} м</small>}
          <Row x={o} section="catalog" atlas sequence={results} />
        </div>
      ))}
    </section>
  );
}
function ViewCaption({ view }) {
  if (view.f) return <Credit f={view.f} />;
  const { date, url, author, license, terms } = view.photo;
  return (
    <span className="src">
      {view.title} · {date}<br />
      <PhotoCredit credit={[author, license, terms]} url={url} />
    </span>
  );
}

function ArchiveImage({ src, title, swipe }) {
  const [status, setStatus] = useState('loading');
  useLayoutEffect(() => {
    if (status !== 'loading') return;
    const timeout = setTimeout(() => setStatus('failed'), 30000);
    return () => clearTimeout(timeout);
  }, [status]);
  if (status === 'failed') return (
    <div className="viewerMessage" role="status">
      Не удалось загрузить снимок
      <button onClick={() => setStatus('loading')}>Повторить</button>
    </div>
  );
  return (
    <img {...swipe} src={src} alt={title} draggable={false} aria-busy={status === 'loading'}
      onLoad={() => setStatus('ready')} onError={() => setStatus('failed')} />
  );
}

function OldViewReader({ views, start, onFrame }) {
  const [index, setIndex] = useState(start);
  const view = views[index];
  const previous = useRef(start);
  useLayoutEffect(() => {
    if (previous.current !== index) onFrame?.(index);
    previous.current = index;
  }, [index, onFrame]);
  const move = (step) => setIndex((i) => (i + step + views.length) % views.length);
  const swipe = usePhotoSwipe(move, views.length > 1);
  useLayoutEffect(() => {
    function onKey(e) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      move(e.key === 'ArrowLeft' ? -1 : 1);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [views]);
  return (
    <section className="oldReader">
      <div className="oldReaderNav" hidden={views.length < 2}>
        <Button name="chevron-left" label="Предыдущий вид" onClick={() => move(-1)} />
        <span aria-live="polite">{index + 1} из {views.length}</span>
        <Button name="chevron-right" label="Следующий вид" onClick={() => move(1)} />
      </div>
      <ArchiveImage key={view.key} src={view.src} title={view.title} swipe={swipe} />
      <ViewCaption key={'credit-' + view.key} view={view} />
    </section>
  );
}

function openHistoricMap(go, street, count) {
  go('atlas', {
    section: 'catalog',
    oldCity: true,
    a: city,
    street,
    q: count ? street.before : '',
  });
}

function OldStreet({ row, scroll, focusId }) {
  const { go, show, close, parentType } = useApp();
  const results = useMemo(() => streetPlaces(row, oldVoronezh), [row]);
  const views = new Map(results.flatMap((o) => o.imperialPhotos || []).map((p) => [p.url, p.title]));
  if (row.archiveId) views.delete('https://pastvu.com/p/' + row.archiveId);
  const mapped = results.filter((o) => o.pos).length;
  const body = useRef();
  useLayoutEffect(() => {
    const root = body.current;
    const frame = requestAnimationFrame(() => {
      root.closest('dialog').scrollTop = scroll || 0;
      if (focusId) root.querySelector('[data-rid="' + focusId + '"]')?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [scroll, focusId]);
  return (
    <section className="placeList historicStreet" ref={body}>
      <button className="historicFilter" onClick={() => parentType === 'oldCity' ? close() : show('oldCity')}>
        <Icon name="chevron-left" /> {parentType === 'oldCity' ? 'К списку улиц' : 'Все улицы'}
      </button>
      <h2>{row.before}</h2>
      <p className="modernStreet">{row.after}</p>
      {!!row.aliases?.length && <small className="streetAliases">Другие названия · {row.aliases.join(', ')}</small>}
      <p>{row.note} <Link url={row.url}>Источник</Link>
        {row.archiveId && <> · <StreetPhoto id={row.archiveId} /></>}
      </p>
      <div className="streetTools">
        {row.paths.length > 0 ? (
          <button onClick={() => openHistoricMap(go, row, mapped)}>
            <Icon name="map-pin" /> На карте{mapped > 0 && ' · ' + mapped}
          </button>
        ) : <small>Границы на карте не уточнены</small>}
        <ShareLink compact label="Ссылка на улицу" />
      </div>
      {row.after === streetName && <StreetLink />}
      {views.size > 0 && (
        <details className="streetViews">
          <summary>Архивные виды домов на улице · {views.size}</summary>
          {Array.from(views, ([url, title]) => <p key={url}><Link url={url}>{title}</Link></p>)}
        </details>
      )}
      {results.length > 0 && (
        <>
          <h3>Места до 1917 года · {results.length}</h3>
          <p>Номера домов современные. Границы исторических участков приблизительны.</p>
          {results.map((o) => (
            <div className="streetRow" key={o.id}>
              <Row x={o} section="catalog" atlas sequence={results} />
            </div>
          ))}
        </>
      )}
    </section>
  );
}

function OldCity({ query = '', tab = 'streets', scroll = 0 }) {
  const earlyViews = useMemo(() => oldViews([...allFrames, ...extraFrames], photos, collection), []);
  const imperialHistory = archiveData.events
    .filter((x) => x.year > 1721 && x.year < 1917)
    .sort((a, b) => a.year - b.year);

  const { go, openMap, show } = useApp();
  const [active, setActive] = useState(tab);
  useLayoutEffect(() => {
    if (!scroll) return;
    const frame = requestAnimationFrame(() => {
      const node = document.getElementById('dialog');
      if (node) node.scrollTop = scroll;
    });
    return () => cancelAnimationFrame(frame);
  }, [scroll]);
  const [filter, setFilter] = useState(query);
  const mapped = useMemo(() => [...oldVoronezh].filter((o) => o.pos), []);
  const counts = useMemo(() => {
    const result = new Map();
    for (const o of mapped)
      for (const row of o.former || []) result.set(row, (result.get(row) || 0) + 1);
    return result;
  }, [mapped]);
  const words = oldWords(filter);
  const streets = historicStreets
    .filter((row) => words.every((word) => row.lookup.includes(word)))
    .sort((a, b) => a.before.localeCompare(b.before, 'ru', { numeric: true }));
  const onMap = (street) => openHistoricMap(go, street, counts.get(street));
  return (
    <section className="placeList historicDirectory">
      <div className="oldMast">
        <img src={arms} width="52" height="62" alt="" />
        <div>
          <div className="etop">Губернский город · Воронежъ</div>
          <h2>Воронеж до 1917 года</h2>
        </div>
      </div>
      <div className="historicActions">
        <button onClick={() => onMap()} id="showOldCity">
          <Icon name="map-pin" />
          На карту · {mapped.length}
        </button>
        <button onClick={() => openMap('plans')}>Старые планы</button>
      </div>
      <div className="oldTabs" role="group" aria-label="Разделы дореволюционного Воронежа">
        {[
          ['streets', 'Улицы', historicStreets.length],
          ['views', 'Виды', earlyViews.length],
          ['events', 'Хроника', imperialHistory.length],
        ].map(([key, title, count]) => (
          <button
            key={key}
            data-old-tab={key}
            aria-pressed={active === key}
            onClick={() => setActive(key)}
          >
            {title} <small>{count}</small>
          </button>
        ))}
      </div>
      {active === 'events' ? (
        <>
          <h3>Российская Империя</h3>
          {imperialHistory.map((x) => (
            <details key={x.date + x.title} className="imperialEvent">
              <summary>
                <b>{x.date}</b> {x.title}
              </summary>
              <p>{x.text}</p>
              <Refs items={x.sources.map((k) => archiveData.sources[k])} />
            </details>
          ))}
        </>
      ) : active === 'views' ? (
        <div className="oldViews">
          {earlyViews.map((view, start) => (
            <figure key={view.key}>
              <button onClick={() => show('full', { views: earlyViews, start, title: 'Воронеж до 1917 года' })}>
                <img loading="lazy" src={view.src} alt={view.title} />
              </button>
              <figcaption>
                <ViewCaption view={view} />
              </figcaption>
            </figure>
          ))}
        </div>
      ) : (
        <>
          <p>
            Названия разных лет. Границы участков приблизительны, номера домов современные. На карте{' '}
            {mapped.length} из {oldVoronezh.size} мест.
          </p>
          <div className="oldLookup">
            <input
              id="oldQuery"
              aria-label="Старое или современное название"
              type="search"
              value={filter}
              placeholder="Улица или переулок"
              onChange={(e) => setFilter(e.target.value)}
            />
            <small role="status">
              {streets.length} из {historicStreets.length}
            </small>
          </div>
          {!streets.length && <p>Совпадений нет. Попробуйте часть названия.</p>}
          {streets.map((row) => (
            <article key={row.after + row.before}>
              <button className="openHistoricStreet" onClick={() => show('oldStreet', { row })}>
                <strong>{row.before}</strong>
                <Icon name="chevron-right" />
              </button>
              <span>{row.after}</span>
              {!!row.aliases?.length && (
                <small className="streetAliases">Другие названия · {row.aliases.join(', ')}</small>
              )}
              <p>
                {row.note} <Link url={row.url}>Источник</Link>
                {row.archiveId && <> · <StreetPhoto id={row.archiveId} /></>}
              </p>
              {row.paths.length > 0 ? (
                <button className="historicFilter" onClick={() => onMap(row)}>
                  Показать на карте{counts.has(row) && ' · ' + counts.get(row)}
                  <Icon name="chevron-right" />
                </button>
              ) : (
                <small className="streetAliases">Без привязки к карте</small>
              )}
              {row.after === streetName && (
                <button className="historicFilter" onClick={() => show('street')}>
                  Улица сквозь время
                  <Icon name="chevron-right" />
                </button>
              )}
            </article>
          ))}
        </>
      )}
    </section>
  );
}
export function Overlay({ item }) {
  const { close } = useApp();
  const { type, f, p, id } = item;
  if (type === 'search') return <Finder />;
  const atlasTitle = voronezhOnly
    ? 'Исторический атлас Воронежа и области'
    : 'Исторический атлас России';
  const css = {
    oldCity: 'placeListDialog',
    oldStreet: 'placeListDialog',
    discover: 'placeListDialog',
    street: 'placeListDialog',
    nearby: 'placeListDialog',
    empire: 'recordDialog',
    record: 'recordDialog',
    story: 'storyDialog',
    compare: 'comparison',

    full: 'full',
    sheet: 'sheetDialog',
  };
  return (
    <Dialog
      label={
        type === 'sheet'
          ? 'Исторические карты'
          : type === 'oldCity'
            ? 'Воронеж до 1917 года'
            : type === 'street'
              ? 'Проспект Революции'
              : type === 'nearby'
                ? 'Что здесь было?'
                : p?.title ||
                  f?.[3] ||
                  item.title ||
                  idMap?.get(id)?.title ||
                  (type === 'rights' ? 'Источники и права' : atlasTitle)
      }
      css={css[type]}
      close={close}
    >
      {type === 'empire' && item.content}
      {type === 'oldCity' && <OldCity {...item} />}
      {type === 'discover' && <Discover {...item} />}
      {type === 'oldStreet' && <OldStreet {...item} />}
      {type === 'record' && (
        <Record
          key={id}
          id={id}
          snapshot={item.snapshot}
          startPhotos={item.startPhotos}
          sequence={item.sequence}
          activeEra={item.activeEra}
        />
      )}
      {['street', 'nearby'].includes(type) && <PlaceList key={type} item={item} />}
      {type === 'found' && (
        <section className="hdetail lookup">
          <small>{labels[item.m]}</small>
          <Row x={item.x} section={item.m} />
          <SupportFooter />
          <button className="fdBack" onClick={close}>
            ← К результатам
          </button>
        </section>
      )}
      {type === 'story' && <Story {...item} />}
      {type === 'compare' && <Comparison {...item} />}
      {type === 'full' && item.views && <OldViewReader views={item.views} start={item.start} onFrame={item.onFrame} />}
      {type === 'full' && !item.views && (
        <>
          <ArchiveImage key={f[0]} src={photos[f[0]].url} title={f[3]} />
          <Credit f={f} />
        </>
      )}
      {type === 'extra' && (
        <section className="addition">
          <Picture f={f} />
          <div className="hdetail">
            <h2>{f[3]}</h2>
            <p>
              {f[2]} · {f[4]}
            </p>
            <p className="hsource">
              <PhotoCredit credit={f.slice(6, 9)} url={photos[f[0]].source} />
            </p>
            <SupportFooter />
            {idMap.has(f[5]) && (
              <div className="hphotos">
                <ObjectLink id={f[5]}>Место в каталоге</ObjectLink>
              </div>
            )}
          </div>
        </section>
      )}
      {type === 'walk' && <Walk done={item.done} />}
      {type === 'sheet' && (
        <ArchiveViewer
          center={item.center}
          year={item.year}
          onCompare={item.onCompare}
        />
      )}

      {type === 'former' && <FormerDetails {...item} />}
      {type === 'rights' && <Rights />}
      {type === 'legend' && (
        <div className="article about">
          <h2>Как читать карту</h2>
          <MapKey />
        </div>
      )}
      {type === 'info' && <About />}
    </Dialog>
  );
}

function Rights() {
  return (
    <div className="article about">
      <h2>Источники и права</h2>
      <p>
        Откройте подпись под фотографией, чтобы увидеть автора, источник и условия использования. Для
        публикации возьмите оригинал со страницы источника и сохраните сведения об авторстве.
      </p>
      <p>
        <Link url="https://github.com/tayru/history/blob/main/data/CREDITS.csv">
          Реестр фотографий и планов
        </Link>
        {' · '}
        <Link url="https://github.com/tayru/history/blob/main/data/source-audit.json">
          Сверка с редакциями источников
        </Link>
      </p>
      <p>
        У фотографий с <Link url="https://domophoto.ru/rules/">ДомоФото</Link> условия зависят
        от конкретного снимка. В атласе используются кадры с пометкой{' '}
        <Link url="https://creativecommons.org/licenses/by/4.0/deed.ru">CC BY 4.0</Link> или{' '}
        <Link url="https://creativecommons.org/licenses/by-sa/4.0/deed.ru">CC BY-SA 4.0</Link>.
        В подписи указаны автор, ссылка на оригинал и сведения об изменениях.
      </p>
      <h3>{voronezhOnly ? 'Каталог Воронежа и области' : 'Региональные каталоги'}</h3>
      <p>
        Данные ЕГРОКН,{' '}
        <Link url="https://www.wikidata.org/wiki/Wikidata:Licensing">Викиданные · CC0</Link> и списки
        участников Викигида. Выборки из Викигида отредактированы и доступны по{' '}
        <Link url="https://creativecommons.org/licenses/by-sa/4.0/deed.ru">CC BY-SA 4.0</Link>. Ссылки на
        записи, редакции и сведения об авторстве находятся в карточках.
      </p>
      <p>
        Удалённые фотографии загружаются с Викисклада при наличии сети. Лицензия на снимок и права на
        изображённое произведение проверяются отдельно. Подпись отражает данные источника на момент
        сверки.
      </p>
      <h3>Фотографии и тексты</h3>
      <p>
        Миниатюры могут быть обрезаны, фотографии уменьшены. Для переработок CC BY-SA сохраняется
        лицензия исходника. Для снимков под{' '}
        <Link url="https://artlibre.org/licence/lal/en/">FAL 1.3</Link> в подписи есть автор и ссылка на
        оригинал. При переработке укажите изменения и их автора, сохраните FAL или совместимую лицензию.
        Права на изображённые произведения и логотипы проверяются отдельно.
      </p>
      <p>
        {pilotInfo.city} {pilotInfo.area} <Link url={pilotInfo.terms}>CC BY-SA 4.0</Link>. Сведения
        отобраны и отредактированы. Материалы PastVu доступны по ссылкам на источник.{' '}
        {pilotInfo.regionalPhotos
          ? <>Фотографии <Link url="https://vrn-heritage.ru/">областного каталога наследия</Link> показаны
              со ссылками на карточки источника. Права на публикацию этих снимков не подтверждены.</>
          : 'Материалы областного каталога доступны по ссылкам на источник.'}
      </p>
      <h3>Воронеж · электротранспорт 1989 года</h3>
      <p>
        Антон Буслов · 2006 ·{' '}
        <Link url={pilotInfo.transport}>
          Схема движения трамваев и троллейбусов в городе Воронеже в 1989 году
        </Link>
        . В атласе удалён фон скана, скорректирована привязка. Линии и конечные перерисованы, продолжение
        к ВПИ показано приблизительно.
      </p>
      <p>
        Схема и её векторная адаптация распространяются по{' '}
        <Link url="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</Link>.{' '}
        <Link url="https://github.com/tayru/history/blob/main/transport-1989.geojson">
          Геометрия и конечные в GeoJSON
        </Link>
      </p>
      <h3>Картография и оформление</h3>
      <p>
        Контуры регионов, крупные дороги, водоёмы и часть названий городов взяты из{' '}
        <Link url="https://www.naturalearthdata.com/about/terms-of-use/">
          Natural Earth · общественное достояние
        </Link>
        .
        {!voronezhOnly && (
          <>
            {' '}
            Часть городов подписана по адресам из каталога. Показано современное административное
            деление по российским источникам. В отношении Крыма, Севастополя и четырёх регионов на
            юго-востоке Украины эта схема отличается от международно признанных границ. Линии упрощены,
            не отражают фактический контроль и не предназначены для определения точного положения границ.
          </>
        )}
      </p>
      <p>
        © <Link url="https://www.openstreetmap.org/copyright">Участники OpenStreetMap</Link> ·
        OpenFreeMap · OpenMapTiles · ODbL 1.0. Геоданные отобраны и упрощены. Внешние карты открываются в
        просмотрщике <Link url="https://retromap.ru/forum/viewtopic.php?t=359">RetroMap</Link>.
      </p>
      <p>
        Manrope и PT Serif · SIL OFL 1.1. Значки Lucide · ISC и MIT.{' '}
        <Link url="https://commons.wikimedia.org/wiki/File:Lesser_coat_of_arms_of_the_Russian_Empire.svg">
          Малый герб Российской империи
        </Link>
        . Партнёрский логотип не входит в лицензию фотографий.
      </p>
      <details>
        <summary>Тексты лицензий</summary>
        <pre style={{ whiteSpace: 'pre-wrap', fontSize: 12 }}>{licenses}</pre>
      </details>
      <h3>Правообладателям</h3>
      <p>
        Вопросы и жалобы по поводу авторства или публикации материалов отправляйте на{' '}
        <ContactEmail />. Укажите
        ссылку на карточку, материал и источник сведений.
      </p>
    </div>
  );
}
