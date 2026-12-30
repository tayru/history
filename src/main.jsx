import { voronezhOnly, normalizeRegionalRoute } from './edition.mjs';
import { overlayYears } from './mapArchive';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Fragment, useEffect, useState, useRef } from 'react';
import { exhibitHosts, idMap, places, routeStops, loadPilot, pilotReady, historicStreets } from './data';
import { AppContext, Icon } from './ui';
import { Brand } from './Brand';
import { Directory } from './Directory';
import { Gallery } from './Gallery';
import { Empire } from './Empire';
import { RegionPicker } from './RegionPicker';
import { ShareLink } from './ShareLink';
import { mapLink, readRoute, regionName } from './mapRoute.mjs';
import { City } from './City';
import { Overlay } from './Overlay';
import { oldStreetId, streetHash } from './street.mjs';
import './fonts.css';
import './style.css';
import './chronicle.css';
import './regional.css';
import './finder.css';
import './atlas.css';
import './gallery-links.css';
import './heritage.css';
import './adaptive.css';
import './street.css';
import './edition.css';
import './atlas-ui.css';
import './voronezh-mobile.css';

// Offline and local previews keep both catalogues in a single document.
const separateVoronezh =
  !voronezhOnly && __PUBLISHED__ && window.location.href.split(/[?#]/)[0] === __ATLAS_ROOT__;

const tabs = {
  atlas: 'Карта',
  region: 'Каталог',
  photos: 'Фото',
};
const tabIcons = {
  atlas: 'map',
  region: 'book-open',
  photos: 'images',
};
function normalizePlaceLink() {
  const { pathname, search, hash } = window.location;
  if (!pilotReady || !hash.startsWith('#place=')) return;
  const id = new URLSearchParams(hash.slice(1)).get('place');
  const hostId = exhibitHosts.get(id);
  if (hostId && idMap.has(hostId)) {
    history.replaceState(null, '', pathname + search + '#place=' + encodeURIComponent(hostId));
    return;
  }
  // An old bookmark may refer to a record no longer in the public catalogue.
  if (!idMap.has(id))
    history.replaceState(null, '', pathname + search + (voronezhOnly ? '' : '#voronezh'));
}
function linkedOverlay() {
  if (history.state?.atlasFinder) return [{ type: 'search' }];
  const params = new URLSearchParams(window.location.hash.slice(1));
  if (params.has('old-street')) {
    const id = params.get('old-street');
    const row = historicStreets?.find((r) => oldStreetId(r) === id);
    return row ? [{ type: 'oldStreet', id, row, title: row.before }] : [{ type: 'oldCity' }];
  }
  if (window.location.hash === '#old-voronezh') return [{ type: 'oldCity' }];
  if (window.location.hash === streetHash) return [{ type: 'street' }];
  if (window.location.hash === '#rights') return [{ type: 'rights', title: 'Источники и права' }];
  if (window.location.hash === '#about') return [{ type: 'info' }];
  const place = params.get('place');
  const id = exhibitHosts.get(place) || place;
  if (!idMap?.has(id)) return [];
  const result = [{ type: 'record', id }];
  const story = idMap.get(id).photo;
  if (story != null && history.state?.atlasStory === id)
    result.push({ type: 'story', p: places[story], i: 0 });
  return result;
}
function pilotAddress() {
  if (voronezhOnly) return true;
  const hash = window.location.hash;
  if (!hash) return new URLSearchParams(location.search).has('plans');
  if (hash.startsWith('#old-street=') || hash.startsWith('#vrn=')) return true;
  return (
    ['#voronezh', '#old-voronezh', streetHash].includes(hash) ||
    new URLSearchParams(hash.slice(1)).has('place')
  );
}
function redirectLocalBookmark() {
  if (!separateVoronezh || !pilotAddress()) return false;
  const { search, hash } = window.location;
  window.location.replace('voronezh/' + search + (hash === '#voronezh' ? '' : hash));
  return true;
}
function Booking({ failed, retry, cancel }) {
  const [offline, setOffline] = useState(() => !navigator.onLine);
  useEffect(() => {
    const disconnected = () => setOffline(true);
    const connected = () => {
      setOffline(false);
      if (failed) retry();
    };
    window.addEventListener('offline', disconnected);
    window.addEventListener('online', connected);
    return () => {
      window.removeEventListener('offline', disconnected);
      window.removeEventListener('online', connected);
    };
  }, [failed, retry]);
  return (
    <div className="pilotLoading" role="status">
      {failed ? (
        <>
          {offline ? 'Нет сети. Повторим загрузку, когда связь восстановится.' : 'Не удалось загрузить каталог Воронежа.'}
          <button onClick={retry}>Повторить</button>
        </>
      ) : (
        <>
          <span aria-hidden="true" /> Загружаем Воронеж и область…
        </>
      )}
      {!voronezhOnly && <button onClick={cancel}>К карте России</button>}
    </div>
  );
}
function clearPlanParams() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('plans')) return;
  for (const key of ['plans', 'blend', 'amount', 'right', 'tram', 'episode']) url.searchParams.delete(key);
  history.replaceState(history.state, '', url);
}
function App() {
  const [pilotLoad, setPilotLoad] = useState(null);
  const requestId = useRef(0);
  function openPilot(action) {
    if (pilotReady) return action();
    const id = ++requestId.current;
    setPilotLoad({ action });
    loadPilot().then(
      () => {
        if (id !== requestId.current) return;
        setPilotLoad(null);
        setLocation((prev) => ({ ...prev, p: prev.p || places[0] }));
        action();
      },
      () => {
        if (id === requestId.current) setPilotLoad({ failed: true, action });
      }
    );
  }
  function cancelPilot() {
    requestId.current++;
    setPilotLoad(null);
  }

  const [requestedPlan] = useState(
    () => !window.location.hash && new URLSearchParams(window.location.search).get('plans')
  );
  const initialYear = overlayYears.find((year) => String(year) === requestedPlan);
  const startPlans = requestedPlan === 'all' || requestedPlan === 'front' || !!initialYear;
  const shareMap = useRef(null);
  const [sharedMap, setSharedMap] = useState(() =>
    window.location.hash.startsWith('#vrn=') ? window.location.hash : ''
  );
  const activeSharedMap = useRef(sharedMap);
  activeSharedMap.current = sharedMap;
  const [mode, setMode] = useState(startPlans ? 'map' : 'atlas'),
    [directory, setDirectory] = useState('atlas'),
    [request, send] = useState(null);
  const [route, setRoute] = useState(() =>
    readRoute(window.location.hash === '#about' ? history.state?.returnHash || '' : window.location.hash)
  );
  const [stack, renderStack] = useState(linkedOverlay);
  // Canvas callbacks can outlive a render. Keep their navigation state current.
  const overlays = useRef(stack);
  // Photo dialogs may carry large objects. History only stores an opaque key.
  // Retain at most the current result and its expanded image for Forward.
  const transient = useRef(new Map());
  const nextDialog = useRef(0);
  function setStack(next) {
    const value = typeof next === 'function' ? next(overlays.current) : next;
    overlays.current = value;
    renderStack(value);
  }
  function clearOverlays() {
    if (
      ['#about', '#rights'].includes(window.location.hash) ||
      overlays.current.some((x) => ['record', 'street', 'oldCity', 'oldStreet'].includes(x.type))
    )
      history.replaceState(null, '', locationWithoutHash());
    if (history.state?.atlasFinder || history.state?.atlasResult)
      history.replaceState(null, '', window.location.href);
    transient.current.clear();
    setStack([]);
  }
  function locationWithoutHash() {
    const base = window.location.href.split('#')[0];
    if (voronezhOnly) return base;
    return base + (wasNational.current ? mapLink(route) : '#voronezh');
  }
  useEffect(() => {
    normalizePlaceLink();
    function navigate() {
      if (redirectLocalBookmark()) return;
      if (voronezhOnly) normalizeRegionalRoute(window.location, history);
      cancelPilot();
      if (!pilotReady && pilotAddress()) return openPilot(navigate);
      normalizePlaceLink();
      const saved = transient.current.get(history.state?.atlasResult);
      if (saved) return setStack(saved);
      const linked = linkedOverlay();
      const current = overlays.current;
      if (
        current.at(-1)?.type === 'empire' &&
        (history.state?.empireReturn === current.at(-1).id ||
          history.state?.atlasPhoto?.id === current.at(-1).id)
      )
        return;
      const hash = window.location.hash;
      if (hash.startsWith('#vrn=')) {
        // Closing a dialog on the same shared view must not eject the user from the gallery.
        if (hash !== activeSharedMap.current || wasNational.current) {
          preferredMap.current = false;
          setEmpire(false);
          setMode('atlas');
          setDirectory('atlas');
          setSharedMap(hash);
          send(null);
        }
      } else if (!hash || hash === '#voronezh' || hash.startsWith('#region=') || linked[0]?.type === 'record') {
        // Back from an episode's place or settlement restores the plan URL without a hash.
        const returningToPlan = !hash && startPlans && new URLSearchParams(window.location.search).has('plans');
        const national = !voronezhOnly && !returningToPlan && (!hash || hash.startsWith('#region='));
        preferredMap.current = national;
        setEmpire(national);
        if (national) setRoute(readRoute(hash));
        if (national || wasNational.current || (activeSharedMap.current && !linked.length)) {
          setSharedMap('');
          setMode('atlas');
          setDirectory('atlas');
          send(null);
        }
      }
      const index = current.findLastIndex((x) => x.type === linked[0]?.type && x.id === linked[0]?.id);
      if (index >= 0) setStack([...current.slice(0, index + 1), ...linked.slice(1)]);
      else if (linked.length) setStack(linked);
      else setStack(current.filter((x) => ['nearby', 'discover'].includes(x.type)));
    }
    window.addEventListener('popstate', navigate);
    return () => window.removeEventListener('popstate', navigate);
  }, []);
  const [period, setPeriod] = useState(0),
    [gallery, setGallery] = useState({});
  const galleryPosition = useRef(null);
  const [location, setLocation] = useState({
    p: places?.[0],
    i: 0,
    action: startPlans ? 'plans' : '',
    initialYear,
    battle: requestedPlan === 'front',
  });
  const [searchState, setSearchState] = useState({ q: '', group: '', limit: 20 });
  const [empire, setEmpire] = useState(
    () =>
      !voronezhOnly &&
      !startPlans &&
      !sharedMap &&
      window.location.hash !== '#voronezh' &&
      !window.location.hash.startsWith('#place=') &&
      (!stack.length ||
        stack[0].type === 'rights' ||
        (stack[0].type === 'info' && (!pilotReady || history.state?.national !== false)))
  );
  const wasNational = useRef(empire);
  wasNational.current = empire;
  const preferredMap = useRef(empire);
  useEffect(() => {
    const title =
      stack.at(-1)?.title ||
      (empire
        ? (route.view === 'walks'
            ? 'Прогулки · '
            : route.view === 'compare'
              ? 'Тогда и сейчас · '
              : route.view === 'plans'
                ? 'Планы городов · '
                : '') + regionName(route.id)
        : 'Воронеж и область');
    document.title = title + (voronezhOnly ? ' · Исторический атлас' : ' · Исторический атлас России');
  }, [stack, empire, route.id, route.view]);
  function changeRoute(next, replace = false) {
    cancelPilot();
    const hash = mapLink(next);
    if (window.location.hash !== hash)
      history[replace ? 'replaceState' : 'pushState'](
        next.object ? { atlasEmpire: true } : null,
        '',
        hash
      );
    setRoute(next);
  }
  function chooseRegion(code, view = 'map') {
    if (voronezhOnly) return;
    if (code === 'voronezh' && separateVoronezh) {
      window.location.assign('voronezh/');
      return;
    }
    if (code === 'voronezh' && !pilotReady) return openPilot(() => chooseRegion(code));
    const national = code !== 'voronezh';
    setSharedMap('');
    preferredMap.current = national;
    setEmpire(national);
    setStack([]);
    setMode('atlas');
    setDirectory('atlas');
    send(null);
    clearPlanParams();
    if (national) changeRoute(readRoute(mapLink({ id: code, view })));
    else if (window.location.hash !== '#voronezh') history.pushState(null, '', '#voronezh');
  }
  function find() {
    if (!empire) {
      // Keep the search text in memory, never in the shared URL.
      if (!overlays.current.length && !history.state?.atlasFinder)
        history.pushState({ atlasFinder: true }, '', window.location.href);
      return show('search');
    }
    // Focus inside the original user gesture, including on mobile keyboards.
    if (route.view === 'walks' || route.view === 'compare') {
      flushSync(() => changeRoute(readRoute(mapLink({ id: route.id }))));
    } else if (document.querySelector('.mapWide')) {
      flushSync(() => document.getElementById('toggleMap')?.click());
    }
    const input = document.getElementById('rgQuery');
    input?.focus();
    input?.select();
    input?.scrollIntoView({ block: 'nearest' });
  }
  function go(mode, params) {
    if (mode === 'atlas' && params) preferredMap.current = false;
    setEmpire(mode === 'atlas' && preferredMap.current);
    if (startPlans) clearPlanParams();
    clearOverlays();
    setMode(mode);
    if (['atlas', 'region', 'history'].includes(mode)) {
      setDirectory(mode);
      send(params ? { ...params, mode } : null);
    }
  }
  function show(type, options = {}) {
    if (type === 'record' && !idMap?.has(options.id)) return;
    const s = overlays.current;
    const parent = s.at(-1);
    const keep =
      type === 'full' || ['search', 'record', 'street', 'nearby', 'oldCity', 'oldStreet', 'discover'].includes(parent?.type);
    const base = keep ? [...s] : s.filter((x) => x.type === 'search');
    if (['street', 'nearby', 'oldCity', 'oldStreet'].includes(parent?.type)) {
      const el = document.getElementById('dialog');
      if (el)
        base[base.length - 1] = {
          ...parent,
          scroll: el.scrollTop,
          ...(parent.type === 'oldCity'
            ? {
                tab: el.querySelector('[data-old-tab][aria-pressed=true]')?.dataset.oldTab,
                query: el.querySelector('#oldQuery')?.value ?? parent.query,
              }
            : {}),
          focusId: options.id,
          comparisons: el.querySelector('#onlyPairs')?.checked,
          timeline: el.querySelector('.streetHistory')?.open,
          radius: el.querySelector('#nearRadius')?.value,
        };
    }
    if (parent?.type === 'record') {
      const el = document.querySelector('.recordScroll');
      if (el)
        base[base.length - 1] = {
          ...parent,
          snapshot: {
            section: el.dataset.section,
            slide: Number(el.dataset.slide),
            scroll: el.scrollTop,
            details: Array.from(el.querySelectorAll('details'), (d) => d.open),
            limit: el.querySelectorAll('.morePictures figure').length,
            focus: Array.from(el.querySelectorAll('button')).indexOf(document.activeElement),
          },
        };
    }
    const result = parent?.type === 'search' && history.state?.atlasFinder;
    const photo = ['story', 'compare', 'extra', 'full'].includes(type);
    const child = type === 'full' && transient.current.has(history.state?.atlasResult);
    if ((result && (photo || type === 'found')) || (!parent && photo && !empire) || child) {
      const key = ++nextDialog.current;
      const previous = history.state?.atlasResult;
      for (const id of transient.current.keys()) {
        if (!child || id !== previous) transient.current.delete(id);
      }
      transient.current.set(key, [...base, { type, ...options }]);
      history.pushState({ ...history.state, atlasResult: key }, '', window.location.href);
    }
    if (type === 'story' && parent?.type === 'record')
      history.pushState({ atlasStory: parent.id }, '', window.location.href);
    if (type === 'info' && !parent && window.location.hash !== '#about')
      history.pushState(
        { atlasAbout: true, national: wasNational.current, returnHash: window.location.hash },
        '',
        '#about'
      );
    if (type === 'oldStreet') {
      const { row } = options;
      const id = oldStreetId(row);
      options = { ...options, id, title: row.before };
      history.pushState({ atlasOldStreet: true }, '', '#old-street=' + encodeURIComponent(id));
    }
    if (type === 'oldCity' && window.location.hash !== '#old-voronezh')
      history.pushState({ atlasOld: true }, '', '#old-voronezh');
    if (type === 'street' && window.location.hash !== streetHash)
      history.pushState({ atlasStreet: true }, '', streetHash);
    if (type === 'record') {
      const hash = '#place=' + encodeURIComponent(options.id);
      // A linked place replaces a standalone photo. Closing it should return
      // to the gallery or search, without reopening the discarded photo.
      if (!keep && transient.current.has(history.state?.atlasResult)) {
        transient.current.delete(history.state.atlasResult);
        history.replaceState({ atlasRecord: true }, '', hash);
      } else if (window.location.hash !== hash) history.pushState({ atlasRecord: true }, '', hash);
    }
    setStack([...base, { type, ...options }]);
  }
  function close() {
    const saved = transient.current.get(history.state?.atlasResult);
    if (saved?.length === overlays.current.length ||
        (overlays.current.at(-1)?.type === 'search' && history.state?.atlasFinder)) return history.back();
    if (overlays.current.at(-1)?.type === 'empire') {
      if (history.state?.atlasEmpire) return history.back();
      changeRoute({ ...readRoute(window.location.hash), object: '' }, true);
    }
    if (overlays.current.at(-1)?.type === 'rights' && window.location.hash === '#rights')
      history.replaceState(null, '', locationWithoutHash());
    if (overlays.current.at(-1)?.type === 'oldStreet') {
      if (history.state?.atlasOldStreet) return history.back();
      history.replaceState(null, '', locationWithoutHash());
    }
    if (overlays.current.at(-1)?.type === 'oldCity') {
      if (history.state?.atlasOld) return history.back();
      history.replaceState(null, '', locationWithoutHash());
    }
    if (overlays.current.at(-1)?.type === 'street') {
      if (history.state?.atlasStreet) return history.back();
      history.replaceState(null, '', locationWithoutHash());
    }
    if (overlays.current.at(-1)?.type === 'info' && window.location.hash === '#about') {
      if (history.state?.atlasAbout) return history.back();
      history.replaceState(null, '', locationWithoutHash());
    }
    if (history.state?.atlasStory && ['story', 'compare'].includes(overlays.current.at(-1)?.type)) {
      history.back();
      return;
    }
    if (overlays.current.at(-1)?.type === 'record') {
      if (history.state?.atlasRecord) {
        history.back();
        return;
      }
      history.replaceState(null, '', locationWithoutHash());
    }
    setStack((s) => s.slice(0, -1));
  }
  function replace(type, options = {}) {
    if (type === 'record') {
      if (!idMap?.has(options.id)) return;
      history.replaceState(
        history.state?.atlasRecord ? { atlasRecord: true } : null,
        '',
        '#place=' + encodeURIComponent(options.id)
      );
    }
    const next = [...overlays.current.slice(0, -1), { type, ...options }];
    const key = history.state?.atlasResult;
    if (transient.current.has(key)) transient.current.set(key, next);
    setStack(next);
  }
  function locate(point, togglePin = false) {
    go('atlas', { point, togglePin });
  }
  function select(p, i, keepViewer = false) {
    setLocation({ p, i });
    if (!keepViewer) clearOverlays();
  }
  function openMap(action = '', story, index = 0) {
    const p = story || location.p || places[0];
    const i = story ? index : location.i;
    // A selected image takes precedence. Opening the gallery map keeps its decade.
    if (story && period && p.frames[i]?.[1] !== period) setPeriod(0);
    setLocation({ action, p, i });
    go('map');
    if (action === 'walk') show('walk');
  }
  function walk(i) {
    try {
      localStorage.setItem('vrn-walk', String(i));
    } catch {}
    setPeriod(0);
    setLocation({ p: routeStops[i], i: 0, walking: true });
    go('map');
  }
  useEffect(() => {
    function keys(e) {
      if (
        !stack.length &&
        !e.defaultPrevented &&
        !e.target.matches('input,textarea,select,[contenteditable=true]') &&
        (e.key === '/' || ((e.ctrlKey || e.metaKey) && e.code === 'KeyK'))
      ) {
        e.preventDefault();
        find();
      }
    }
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [stack.length, empire, route]);
  const top = stack.at(-1);
  return (
    <AppContext.Provider
      value={{
        go,
        show,
        close,
        replace,
        parentType: stack.at(-2)?.type,
        locate,
        select,
        openMap,
        walk,

        location,
        period,
        setPeriod,
        gallery,
        setGallery,

        stack,
        searchState,
        setSearchState,
      }}
    >
      <a className="skip" href="#content" onClick={(event) => {
        event.preventDefault();
        document.getElementById('content').focus();
      }}>
        Перейти к содержанию
      </a>
      <header className={empire ? 'nationHead' : 'pilotHead'}>
        <Brand
          scope={empire ? (route.id === 'all' ? 'Россия' : regionName(route.id)) : 'Воронеж и область'}
        />
        <nav aria-label="Разделы атласа">
          {empire ? (
            <>
              <button
                data-nav="atlas"
                aria-pressed={route.view === 'map'}
                onClick={() => changeRoute({ ...route, view: 'map' })}
              >
                <Icon name="map" />
                Карта
              </button>
              <RegionPicker id={route.id} onSelect={chooseRegion} />
              <button
                data-nav="timeline"
                aria-pressed={route.view === 'timeline'}
                onClick={() => changeRoute({ ...route, view: 'timeline' })}
              >
                <Icon name="calendar-days" />
                История
              </button>
              <button
                data-nav="photos"
                aria-pressed={route.view === 'photos' || route.view === 'compare'}
                onClick={() => changeRoute({ ...route, view: 'photos' })}
              >
                <Icon name="images" />
                Фото
              </button>
            </>
          ) : (
            <>
              {Object.entries(tabs).map(([m, title]) => (
                <Fragment key={m}>
                  <button
                    data-nav={m}
                    aria-pressed={(mode === 'map' ? 'atlas' : mode === 'history' ? 'region' : mode) === m}
                    onClick={() => go(m)}
                  >
                    <Icon name={tabIcons[m]} />
                    {title}
                  </button>
                  {!voronezhOnly && m === 'atlas' && <RegionPicker id="voronezh" onSelect={chooseRegion} />}
                </Fragment>
              ))}
            </>
          )}
        </nav>
        <button
          id="findAll"
          aria-label={empire ? 'Поиск по карте' : 'Поиск по атласу'}
          title="Поиск (/)"
          aria-keyshortcuts="/ Control+k Meta+k"
          onClick={find}
        >
          <Icon name="search" />
          <span>Поиск</span>
        </button>
        {(empire || mode === 'atlas') && <ShareLink mapRef={empire ? null : shareMap} />}
        <button id="info" title="О проекте" aria-label="О проекте" onClick={() => show('info')}>
          <Icon name="info" />
          <span>О проекте</span>
        </button>
      </header>
      <main id="content" tabIndex={-1}>
        <div hidden={mode !== directory}>
          {empire ? (
            <Empire
              route={route}
              change={changeRoute}
              select={chooseRegion}
              back={() => chooseRegion('voronezh')}
            />
          ) : (
            <Directory
              key={sharedMap}
              sharedMap={sharedMap}
              shareMap={shareMap}
              mode={directory}
              request={request}
              onEmpire={voronezhOnly ? undefined : () => chooseRegion('all')}
            />
          )}
        </div>
        {mode === 'map' && <City />}
        {mode === 'photos' && <Gallery position={galleryPosition} />}
      </main>
      {pilotLoad && (
        <Booking
          failed={pilotLoad.failed}
          retry={() => openPilot(pilotLoad.action)}
          cancel={() => {
            cancelPilot();
            chooseRegion('all');
          }}
        />
      )}
      {top && (
        <Overlay key={stack.length + '-' + top.type + '-' + (top.id || top.p?.id || '')} item={top} />
      )}
    </AppContext.Provider>
  );
}
function Start() {
  const [boot, setBoot] = useState(() => (pilotReady || !pilotAddress() ? 'ready' : 'loading'));
  useEffect(() => {
    if (boot !== 'loading') return;
    let current = true;
    const update = () => {
      if (current && !pilotAddress()) setBoot('ready');
    };
    window.addEventListener('popstate', update);
    loadPilot().then(
      () => {
        if (current) setBoot('ready');
      },
      () => {
        if (current) setBoot('failed');
      }
    );
    return () => {
      current = false;
      window.removeEventListener('popstate', update);
    };
  }, [boot]);
  return boot === 'ready' ? (
    <App />
  ) : (
    <Booking
      failed={boot === 'failed'}
      retry={() => setBoot('loading')}
      cancel={() => {
        history.replaceState(null, '', window.location.pathname + '#region=all');
        setBoot('ready');
      }}
    />
  );
}
if (voronezhOnly) normalizeRegionalRoute(window.location, history);
if (!redirectLocalBookmark()) {
  createRoot(document.getElementById('root')).render(<Start />);
}
