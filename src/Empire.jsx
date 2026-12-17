import { period } from './period.mjs';
import { streetNamesFor, streetQueryTerms } from './imperialStreets.mjs';
import { cityName } from './cityNames.mjs';
import { describe, coordinateSource } from './empireDetails.mjs';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { gunzipSync, strFromU8 } from 'fflate';
import regions from '../data/empire/index.json';
import { registerPictures, picturesFor, Preview, recordPhotos, riskLabel } from './EmpireGallery';
import { toPoint, lite, empireData, fmt, formerNames, fullCatalog } from './data';
import { useApp, Link, Button } from './ui';
import { mountRegion } from './regionMap';
import { Row, Record } from './Records';

import './empire.css';

const queryTerms = streetQueryTerms(lite);
const stories = new Map(fullCatalog.filter((o) => o.reg && o.story?.text).map((o) => [o.reg, o.story]));
const regionNames = new Map(regions.map(([id, name]) => [id, name]));
async function load(id, signal) {
  if (id === 'all' && empireData) {
    const rows = [];
    let start = performance.now();
    for (const [key] of regions) {
      signal.throwIfAborted();
      rows.push(...(await load(key, signal)));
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
  const illustrated = [];
  let lastYield = performance.now();
  for (let offset = 0; offset < source.length; offset += 600) {
    if (offset && performance.now() - lastYield > 10) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      signal.throwIfAborted();
      lastYield = performance.now();
    }
    const chunk = source.slice(offset, offset + 600);
    registerPictures(chunk);
    const batch = chunk
      .filter(([reg]) => picturesFor(reg)?.length)
      .map((raw) => {
        const [reg, title, year, address, pt, kind, category, key = id, , facts] = raw;
        const era = facts.dateInfo?.year ? period(year) : 'Имперский';
        const historicalCity = cityName(key, address, pt);
        const former = streetNamesFor(key, address, pt, formerNames);
        return {
          historicalCity,
          former,
          facts,
          raw,
          reg,
          title,
          year,
          address,
          kind,
          category,
          id: 'ru-' + reg,
          area: regionNames.get(key),
          era,
          epochs: [era],
          dates: [],
          views: [],
          pt,
          pos: pt.length ? toPoint({ lon: pt[0] < 0 ? 360 + pt[0] : pt[0], lat: pt[1] }) : null,
          search: lite(
            [
              reg,
              title,
              address,
              year,
              facts.dateInfo?.original,
              regionNames.get(key),
              ...former.map((row) => row.before),
              historicalCity?.former,
              historicalCity?.former.replaceAll('-', ''),
              historicalCity?.city,
              facts.alternate,
              facts.author,
              facts.style,
              facts.ref,
            ].join(' ')
          ),
        };
      });
    illustrated.push(...batch);
  }
  return illustrated;
}
function Sheet({ o, pin }) {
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
    coordinateNote: (d.approx ? 'Приблизительно · ' : '') + coordinateSource(d),
    views: recordPhotos(o),
    contextPhotos: [],
    pastIds: [],
    neighbours: [],
    inspection: [],
    references: (
      <>
        <Link url="https://opendata.mkrf.ru/opendata/7705851331-egrkn/">ЕГРКН · № {o.reg}</Link>
        {story?.url && (
          <p>
            <Link url={story.url}>{story.source || 'Историческая справка'}</Link>
          </p>
        )}
        {d.rev && (
          <p>
            <Link url={'https://ru.wikivoyage.org/w/index.php?oldid=' + d.rev}>
              Викигид · список памятников
            </Link>
          </p>
        )}
        {d.qid && (
          <p>
            <Link url={'https://www.wikidata.org/wiki/' + d.qid}>Викиданные · {d.qid}</Link>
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
export function Empire({ back }) {
  const [id, select] = useState('all');
  return <Region key={id} {...{ id, select, back }} />;
}
function Region({ id, select, back }) {
  const { show } = useApp();
  const map = useRef();
  const [[base, message], setBase] = useState(['osm', '']);
  useEffect(() => {
    if (location.pathname.endsWith('/maplibre.html')) map.current?.selectBase('gl');
  }, []);
  useEffect(() => {
    if (!message || base !== 'osm') return;
    const timeout = setTimeout(() => setBase(['osm', '']), 5000);
    return () => clearTimeout(timeout);
  }, [message, base]);
  const root = useRef(),
    list = useRef();
  const [data, set] = useState(null),
    [q, search] = useState(''),
    [focus, pin] = useState(null),
    [group, groupBy] = useState(null),
    [limit, more] = useState(24),
    [wide, expand] = useState(false),
    [retry, reload] = useState(0),
    [only, mapOnly] = useState(false);
  useEffect(() => {
    const c = new AbortController();
    set(null);
    load(id, c.signal)
      .then((rows) => {
        if (!c.signal.aborted) set(rows);
      })
      .catch(() => {
        if (!c.signal.aborted) set(false);
      });
    return () => c.abort();
  }, [id, retry]);
  const [query, applyQuery] = useState('');
  useEffect(() => {
    if (!q) {
      applyQuery('');
      return;
    }
    const timer = setTimeout(() => applyQuery(q), 130);
    return () => clearTimeout(timer);
  }, [q]);
  const filtered = useMemo(() => {
    if (data && !query && !only) return data;
    const words = queryTerms(query);
    return (data || []).filter((o) => (!only || o.pos) && words.every((w) => o.search.includes(w)));
  }, [data, query, only]);
  const rows = group || filtered;
  function detail(o) {
    show('empire', { id: o.id, title: o.title, content: <Sheet key={o.id} o={o} pin={pin} /> });
  }
  useLayoutEffect(() => {
    list.current.scrollTop = 0;
    more(24);
  }, [rows]);
  useLayoutEffect(() => {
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
      onOverview: clear,
      drillInto: (items) => {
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
    return () => {
      map.current = null;
      engine.destroy();
    };
  }, []);
  useLayoutEffect(() => {
    if (data)
      map.current.updateNational({
        unfiltered: id === 'all' && !query && !only && !focus && !group,
        filtered,
        focus,
        subset: group ? new Set(group) : null,
      });
  }, [filtered, focus, group, data]);
  function clear() {
    pin(null);
    groupBy(null);
  }
  return (
    <section id="region" className={'atlas national' + (wide ? ' mapWide' : '')} ref={root}>
      <div className="rgInner">
        <div id="rgPanel">
          <div className="atlasTitle">
            <h2>
              {group ? 'Места в группе' : 'Российская империя'}{' '}
              <span id="placeCount">{fmt(rows.length)}</span>
            </h2>
          </div>
          <div className="nationalTools">
            <select
              id="rgArea"
              aria-label="Регион России"
              value={id}
              onChange={(e) => (e.target.value === '36' ? back() : select(e.target.value))}
            >
              <option value="all">Вся Россия</option>
              {regions.map(([k, name]) => (
                <option key={k} value={k}>
                  {k === '36' ? name + ' · все эпохи' : name}
                </option>
              ))}
            </select>
            <input
              id="rgQuery"
              type="search"
              value={q}
              aria-label="Поиск по региону"
              placeholder="Название, город, старое имя или адрес"
              onChange={(e) => {
                search(e.target.value);
                clear();
              }}
            />
            {/^воронеж(?:ская обл(?:асть)?\.?)?$/i.test(q.trim()) && (
              <button className="empireAction localAtlas" onClick={back}>
                Воронеж и область · все эпохи
              </button>
            )}
            <div className="nationalFilters">
              <label>
                <input
                  type="checkbox"
                  checked={only}
                  onChange={() => {
                    mapOnly(!only);
                    clear();
                  }}
                />{' '}
                С координатами
              </label>
            </div>
            {(group || focus) && <button onClick={clear}>Все места</button>}
          </div>
          <div id="rgRows" ref={list}>
            {!data ? (
              data === false ? (
                <button onClick={() => reload(retry + 1)}>Повторить загрузку региона</button>
              ) : (
                <div className="loadingPlaces" role="status">
                  Загружаем объекты…
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} aria-hidden="true" />
                  ))}
                </div>
              )
            ) : !rows.length ? (
              'Нет совпадений'
            ) : (
              rows
                .slice(0, limit)
                .map((o) => (
                  <Row
                    key={o.id}
                    x={o}
                    section="catalog"
                    atlas
                    selected={focus === o}
                    preview={<Preview p={picturesFor(o.reg)?.[0]} />}
                    rightsFlag={riskLabel(o)}
                    onDetail={() => detail(o)}
                    onPin={() => pin(o === focus ? null : o)}
                  />
                ))
            )}
            {limit < rows.length && (
              <button className="empireAction" onClick={() => more(limit + 40)}>
                Показать ещё
              </button>
            )}
          </div>
        </div>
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
            aria-label="Карта России. Стрелки перемещают карту, плюс и минус меняют масштаб. Home возвращает обзор, Esc снимает выделение."
          />
          <div className="atlasBar">
            <div className="atlasScope">
              <button
                aria-pressed={id === 'all'}
                onClick={() => {
                  select('all');
                  map.current?.fit(true);
                  clear();
                  search('');
                  mapOnly(false);
                }}
              >
                Россия
              </button>
              <button id="openVoronezh" title="Все эпохи, планы и прогулки" onClick={back}>
                Воронеж и область
              </button>
            </div>
          </div>
          <select
            className="baseChoice"
            aria-label="Подложка карты"
            value={base}
            onChange={(e) => map.current?.selectBase(e.target.value)}
          >
            <option value="osm">Основная</option>
            <option value="ya">Яндекс</option>
            <option value="gl">MapLibre + PMTiles</option>
          </select>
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
          <button
            id="rgLegend"
            title="Показать метки"
            onClick={() => {
              clear();
              map.current?.fit(true);
            }}
          />
          <div className="nationalCredit">
            <Link url="https://www.naturalearthdata.com/">Natural Earth</Link> ·{' '}
            <Link url="https://www.openstreetmap.org/copyright">© OpenStreetMap</Link>
          </div>
        </div>
      </div>
    </section>
  );
}
