import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import regions from '../data/empire/index.json';
import { fmt, lite } from './data';
import { mapLink, regionName, totalPlaces } from './mapRoute.mjs';
import { forRegion, pairs, routes } from './journeys.mjs';
import { Dialog, Button, Icon } from './ui';
import './region-picker.css';

const aliases = {
  '07': 'кбр',
  '09': 'кчр',
  47: 'ло',
  50: 'мо подмосковье',
  77: 'мск',
  78: 'спб питер ленинград петроград',
  79: 'еао',
  83: 'нао',
  86: 'хмао',
  89: 'янао',
};
const entries = regions
  .map(([code, , count]) => {
    const name = regionName(code);
    const cities = forRegion([...routes, ...pairs], code).map((item) => item.city);
    const text = lite([name, ...new Set(cities)].join(' '));
    return { code, name, count, text, aliases: aliases[code]?.split(' ') || [] };
  })
  .sort((a, b) => a.name.localeCompare(b.name, 'ru'));

function RegionDirectory({ id, onSelect, close }) {
  const [query, setQuery] = useState('');
  const field = useRef();
  const results = useRef();
  const searchText = lite(query).replace(/^г /, '');
  const words = searchText.split(' ');
  const country = ['вся россия', 'россия', 'рф'].includes(searchText);
  const matches = entries.filter(({ code, text, aliases }) =>
    words.every((word) => text.includes(word) || aliases.includes(word) || code.startsWith(word))
  );
  useLayoutEffect(() => {
    const dialog = field.current.closest('dialog');
    const viewport = window.visualViewport;
    const resize = () => {
      const height = viewport?.height || innerHeight;
      dialog.style.setProperty('--visible-height', height + 'px');
      dialog.classList.toggle('compactPicker', height < 460);
    };
    resize();
    viewport?.addEventListener('resize', resize);
    window.addEventListener('popstate', close);
    if (window.matchMedia('(pointer: fine)').matches) field.current.focus();
    return () => {
      viewport?.removeEventListener('resize', resize);
      window.removeEventListener('popstate', close);
    };
  }, [close]);

  function link(code) {
    return {
      href: mapLink({ id: code }),
      'aria-current': code === id ? 'page' : undefined,
      onClick(e) {
        if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        close();
        onSelect(code);
      },
    };
  }
  function onKey(e) {
    if (e.isComposing || e.nativeEvent.isComposing) return;
    const search = field.current;
    if (e.key === 'Escape' && e.target === search) {
      e.preventDefault();
      close();
      return;
    }
    if ((e.key === '/' && e.target !== search) || ((e.ctrlKey || e.metaKey) && e.code === 'KeyK')) {
      e.preventDefault();
      search.select();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if (!['Enter', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
    const links = Array.from(results.current.querySelectorAll('a'));
    if (e.target === search && e.key === 'Enter' && query.trim() && links.length) {
      e.preventDefault();
      links[0].click();
      return;
    }
    if (e.key === 'Enter') return;
    const index = links.indexOf(e.target);
    if (index < 0 && e.target !== search) return;
    e.preventDefault();
    const next = index + (e.key === 'ArrowDown' ? 1 : -1);
    if (next < 0) search.focus();
    else links[next]?.focus();
  }
  const pilot = (
    <a id="openVoronezh" {...link('voronezh')}>
      <Icon name="layers" />
      <span>Воронеж и область</span>
      <small>Все эпохи</small>
    </a>
  );
  return (
    <Dialog id="regionDirectory" label="Карты регионов" close={close}>
      <div className="regionPickerBody" onKeyDown={onKey}>
        <div className="regionPickerTitle">
          <h2>Карты регионов</h2>
          <Button name="x" label="Закрыть" onClick={close} />
        </div>
        <label className="regionPickerSearch">
          <Icon name="search" />
          <input
            ref={field}
            type="search"
            autoComplete="off"
            aria-label="Название или код региона"
            placeholder="Название или код региона"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              results.current.scrollTop = 0;
            }}
          />
        </label>
        <div className="regionPickerResults" ref={results}>
          {(!searchText || country) && (
            <div className="regionPickerShortcuts">
              <a {...link('all')}>
                <Icon name="map" />
                <span>Вся Россия</span>
                <small>{fmt(totalPlaces)}</small>
              </a>
              {!country && pilot}
            </div>
          )}
          <p className="regionPickerCaption">
            <strong role="status">
              {country
                ? 'Общая карта'
                : searchText
                  ? 'Найдено регионов · ' + matches.length
                  : 'Регионы · ' + matches.length}
            </strong>
            <span>Указано число мест в каталоге региона.</span>
          </p>
          {matches.length ? (
            <ul>
              {matches.map(({ code, name, count }) => (
                <li key={code}>
                  <a {...link(code)}>
                    <span>{name}</span>
                    <small>{fmt(count)}</small>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            !country && (
              <div className="regionPickerEmpty">
                <p>Регион не найден</p>
                <button
                  onClick={() => {
                    setQuery('');
                    field.current.focus();
                  }}
                >
                  Сбросить поиск
                </button>
              </div>
            )
          )}
          {matches.length === 1 && matches[0].code === '36' && (
            <div className="regionPickerShortcuts">{pilot}</div>
          )}
        </div>
      </div>
    </Dialog>
  );
}

export function RegionPicker({ id, onSelect }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button
        id="regionPicker"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        Регионы <span>{entries.length}</span>
      </button>
      {open &&
        createPortal(<RegionDirectory id={id} onSelect={onSelect} close={close} />, document.body)}
    </>
  );
}
