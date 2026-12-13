import { createRoot } from 'react-dom/client';
import { useEffect, useState } from 'react';
import { places, routeStops } from './data';
import { AppContext, Button, Icon } from './ui';
import { Brand } from './Brand';
import { Directory } from './Directory';
import { Gallery } from './Gallery';
import { City } from './City';
import { Overlay } from './Overlay';
import './fonts.css';
import './style.css';
import './chronicle.css';
import './regional.css';
import './finder.css';
import './atlas.css';
import './gallery-links.css';
import './heritage.css';

const tabs = {
  atlas: 'Карта',
  region: 'Область',
  history: 'История',
  photos: 'Фотоархив',
};
function App() {
  const [mode, setMode] = useState('atlas'),
    [directory, setDirectory] = useState('atlas'),
    [request, send] = useState(null);
  const [stack, setStack] = useState([]);
  const [period, setPeriod] = useState(0),
    [gallery, setGallery] = useState({});
  const [location, setLocation] = useState({ p: places[0], i: 0 });
  const [searchState, setSearchState] = useState({ q: '', group: '', limit: 20 });
  function go(mode, params) {
    setStack([]);
    setMode(mode);
    if (['atlas', 'region', 'history'].includes(mode)) {
      setDirectory(mode);
      send(params ? { ...params, mode } : null);
    }
  }
  function show(type, options = {}) {
    setStack((s) => {
      const keep = type === 'full' || s.at(-1)?.type === 'search';
      return [...(keep ? s : s.filter((x) => x.type === 'search')), { type, ...options }];
    });
  }
  function close() {
    setStack((s) => s.slice(0, -1));
  }
  function replace(type, options = {}) {
    setStack((s) => [...s.slice(0, -1), { type, ...options }]);
  }
  function locate(point, togglePin = false) {
    go('atlas', { point, togglePin });
  }
  function select(p, i) {
    setLocation({ p, i });
    setStack([]);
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
        <Brand />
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
        <Button id="info" name="info" label="О проекте" onClick={() => show('info')} />
      </header>
      <main id="content" tabIndex={-1}>
        <div hidden={mode !== directory}>
          <Directory mode={directory} request={request} />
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
