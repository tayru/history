import { overlayYears } from './mapArchive';
import { createRoot } from 'react-dom/client';
import { useEffect, useState, useRef } from 'react';
import { idMap, places, routeStops } from './data';
import { AppContext, Icon } from './ui';
import { Brand } from './Brand';
import { Directory } from './Directory';
import { Gallery } from './Gallery';
import { Empire } from './Empire';
import { City } from './City';
import { Overlay } from './Overlay';
import { streetHash } from './street.mjs';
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

const tabs = {
  atlas: 'Карта',
  region: 'Область',
  history: 'История',
  photos: 'Фотоархив',
};
function linkedOverlay() {
  if (window.location.hash === '#old-voronezh') return [{ type: 'oldCity' }];
  if (window.location.hash === streetHash) return [{ type: 'street' }];
  if (window.location.hash === '#rights') return [{ type: 'rights', title: 'Источники и права' }];
  if (window.location.hash === '#about') return [{ type: 'info' }];
  const id = new URLSearchParams(window.location.hash.slice(1)).get('place');
  if (!idMap.has(id)) return [];
  const result = [{ type: 'record', id }];
  const story = idMap.get(id).photo;
  if (story != null && history.state?.atlasStory === id)
    result.push({ type: 'story', p: places[story], i: 0 });
  return result;
}
function App() {
  const [requestedPlan] = useState(
    () => !window.location.hash && new URLSearchParams(window.location.search).get('plans')
  );
  const initialYear = overlayYears.find((year) => String(year) === requestedPlan);
  const startPlans = requestedPlan === 'all' || !!initialYear;
  const [mode, setMode] = useState(startPlans ? 'map' : 'atlas'),
    [directory, setDirectory] = useState('atlas'),
    [request, send] = useState(null);
  const [stack, renderStack] = useState(linkedOverlay);
  // Canvas callbacks can outlive a render. Keep their navigation state current.
  const overlays = useRef(stack);
  function setStack(next) {
    const value = typeof next === 'function' ? next(overlays.current) : next;
    overlays.current = value;
    renderStack(value);
  }
  function clearOverlays() {
    if (
      ['#about', '#rights'].includes(window.location.hash) ||
      overlays.current.some((x) => ['record', 'street', 'oldCity'].includes(x.type))
    )
      history.replaceState(null, '', locationWithoutHash());
    setStack([]);
  }
  function locationWithoutHash() {
    return window.location.href.split('#')[0];
  }
  useEffect(() => {
    function navigate() {
      const linked = linkedOverlay();
      const current = overlays.current;
      if (
        current.at(-1)?.type === 'empire' &&
        (history.state?.empireReturn === current.at(-1).id ||
          history.state?.atlasPhoto?.id === current.at(-1).id)
      )
        return;
      const index = current.findLastIndex((x) => x.type === linked[0]?.type && x.id === linked[0]?.id);
      if (index >= 0) setStack([...current.slice(0, index + 1), ...linked.slice(1)]);
      else if (linked.length) setStack(linked);
      else setStack(current.filter((x) => x.type === 'search' || x.type === 'nearby'));
    }
    window.addEventListener('popstate', navigate);
    return () => window.removeEventListener('popstate', navigate);
  }, []);
  const [period, setPeriod] = useState(0),
    [gallery, setGallery] = useState({});
  const [location, setLocation] = useState({
    p: places[0],
    i: 0,
    action: startPlans ? 'plans' : '',
    initialYear,
  });
  const [searchState, setSearchState] = useState({ q: '', group: '', limit: 20 });
  const [empire, setEmpire] = useState(() => !startPlans && stack.length === 0);
  const preferredMap = useRef(empire);
  function chooseMap(national) {
    preferredMap.current = national;
    setEmpire(national);
    send(null);
  }
  function go(mode, params) {
    if (mode === 'atlas' && params) preferredMap.current = false;
    setEmpire(mode === 'atlas' && preferredMap.current);
    if (startPlans) {
      const url = new URL(window.location.href);
      if (url.searchParams.get('plans') === requestedPlan) {
        url.searchParams.delete('plans');
        history.replaceState(history.state, '', url);
      }
    }
    clearOverlays();
    setMode(mode);
    if (['atlas', 'region', 'history'].includes(mode)) {
      setDirectory(mode);
      send(params ? { ...params, mode } : null);
    }
  }
  function show(type, options = {}) {
    const s = overlays.current;
    const parent = s.at(-1);
    const keep =
      type === 'full' || ['search', 'record', 'street', 'nearby', 'oldCity'].includes(parent?.type);
    const base = keep ? [...s] : s.filter((x) => x.type === 'search');
    if (['street', 'nearby', 'oldCity'].includes(parent?.type)) {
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
            scroll: el.scrollTop,
            details: Array.from(el.querySelectorAll('details'), (d) => d.open),
            limit: el.querySelectorAll('.morePictures figure').length,
            focus: Array.from(el.querySelectorAll('button')).indexOf(document.activeElement),
          },
        };
    }
    if (type === 'story' && parent?.type === 'record')
      history.pushState({ atlasStory: parent.id }, '', window.location.href);
    if (type === 'info' && !parent && window.location.hash !== '#about')
      history.pushState({ atlasAbout: true }, '', '#about');
    if (type === 'oldCity' && window.location.hash !== '#old-voronezh')
      history.pushState({ atlasOld: true }, '', '#old-voronezh');
    if (type === 'street' && window.location.hash !== streetHash)
      history.pushState({ atlasStreet: true }, '', streetHash);
    if (type === 'record') {
      const hash = '#place=' + encodeURIComponent(options.id);
      if (window.location.hash !== hash) history.pushState({ atlasRecord: true }, '', hash);
    }
    setStack([...base, { type, ...options }]);
  }
  function close() {
    if (overlays.current.at(-1)?.type === 'rights' && window.location.hash === '#rights')
      history.replaceState(null, '', locationWithoutHash());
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
    if (type === 'record' && idMap.has(options.id))
      history.replaceState(
        history.state?.atlasRecord ? { atlasRecord: true } : null,
        '',
        '#place=' + options.id
      );
    setStack((s) => [...s.slice(0, -1), { type, ...options }]);
  }
  function locate(point, togglePin = false) {
    go('atlas', { point, togglePin });
  }
  function select(p, i) {
    setLocation({ p, i });
    clearOverlays();
  }
  function openMap(action = '', p = location.p, i = location.i) {
    if (period && p.frames[i][1] !== period) setPeriod(0);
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
        show('search');
      }
    }
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [stack.length]);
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
      <a className="skip" href="#content">
        Перейти к содержанию
      </a>
      <header>
        <Brand national={empire} />
        <nav aria-label="Разделы атласа">
          {Object.entries(tabs).map(([m, title]) => (
            <button
              key={m}
              data-nav={m}
              aria-pressed={(mode === 'map' ? 'atlas' : mode) === m}
              onClick={() => go(m)}
            >
              {title}
            </button>
          ))}
        </nav>
        <button
          id="findAll"
          aria-label="Поиск по атласу"
          aria-keyshortcuts="/"
          onClick={() => show('search')}
        >
          <Icon name="search" />
          <span>Поиск</span>
        </button>
        <button id="info" aria-label="О проекте" onClick={() => show('info')}>
          <Icon name="info" />
          <span>О проекте</span>
        </button>
      </header>
      <main id="content" tabIndex={-1}>
        <div hidden={mode !== directory}>
          {empire ? (
            <Empire back={() => chooseMap(false)} />
          ) : (
            <Directory mode={directory} request={request} onEmpire={() => chooseMap(true)} />
          )}
        </div>
        {mode === 'map' && <City />}
        {mode === 'photos' && <Gallery />}
      </main>
      {top && (
        <Overlay key={stack.length + '-' + top.type + '-' + (top.id || top.p?.id || '')} item={top} />
      )}
    </AppContext.Provider>
  );
}
createRoot(document.getElementById('root')).render(<App />);
