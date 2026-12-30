import { useEffect, useRef, useState } from 'react';
import { areaLabel, toPoint, idMap } from './data';
import { formerKey } from './voronezhView.mjs';
import { Icon, Link, Refs, PhotoCredit, useApp } from './ui';
import { formerTypes, formerType } from './formerMarkers.mjs';

export const formerOptions = [{ kind: 'all', label: 'Все поселения' }, ...formerTypes];

export function FormerSymbol({ kind }) {
  const shape = formerType.get(kind);
  if (!shape) return null;
  return (
    <svg aria-hidden="true" className="formerSymbol" viewBox="-1 -1 26 26" width="22" height="22">
      <path d={shape.body} fill={shape.color} />
      <path d={shape.mark} stroke="white" fill="none" strokeLinecap="round" strokeWidth="2.2" />
    </svg>
  );
}

export function FormerFilter({ value, counts, choose }) {
  const root = useRef(null);
  const trigger = useRef(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    function outside(e) {
      if (!root.current?.contains(e.target)) setOpen(false);
    }
    function escape(e) {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setOpen(false);
      trigger.current?.focus({ preventScroll: true });
    }
    document.addEventListener('keydown', escape, true);
    document.addEventListener('pointerdown', outside, true);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('keydown', escape, true);
      document.removeEventListener('pointerdown', outside, true);
      document.removeEventListener('focusin', outside);
    };
  }, [open]);
  const label = formerType.get(value)?.label || 'Бывшие поселения';
  return (
    <div ref={root} className="formerControl">
      <button id="settlementFilter" ref={trigger} aria-label={value ? 'Бывшие поселения, фильтр · ' + label + ' · ' + counts[value] : label} aria-expanded={open} aria-controls="settlementChoices"
        onClick={() => setOpen(!open)} title="Выбрать бывшие поселения на карте">
        {formerType.has(value) ? <FormerSymbol kind={value} /> : <Icon name="map-pin" />}
        <span className="formerLabel">{label}{value ? ' · ' + counts[value] : ''}</span>
        <span className="formerCaret"><Icon name="chevron-right" /></span>
      </button>
      <div id="settlementChoices" hidden={!open} role="group" aria-label="Бывшие поселения на карте">
        {formerOptions.map(({ kind, label, hint }) => (
          <button type="button" key={kind} aria-pressed={kind === value}
            disabled={!counts[kind] && kind !== 'all'} onClick={() => {
              setOpen(false);
              trigger.current?.focus({ preventScroll: true });
              if (value !== kind) choose(kind);
            }}>
            {kind === 'all' ? <Icon name="map-pin" /> : <FormerSymbol kind={kind} />}
            <span>{kind === 'all' ? 'Все бывшие поселения' : label}{hint && <small>{hint}</small>}</span>
            <b>{counts[kind]}</b>
          </button>
        ))}
      </div>
    </div>
  );
}

// Historical localities are approximate anchors, never registered buildings.
export function formerView(row) {
  const [X, Y] = toPoint(row.locationHint);
  return { X, Y, S: 0.85, formerKey: formerKey(row) };
}

export function FormerLocality({ row, onMap }) {
  const { go } = useApp();
  const point = row.locationHint;
  return (
    <div className="formerLocation">
      <button type="button" onClick={onMap || (() =>
        go('atlas', { section: 'catalog', former: true, anchor: row }))}>
        <Icon name="map-pin" /> На карте
      </button>
      <span>Примерное место</span>
      <Link url={point.url}>{point.source.startsWith('GeoNames') ? 'GeoNames' : point.source}</Link>
      {point.source.includes('CC BY 4.0') &&
        <Link url="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</Link>}
    </div>
  );
}

// Resolve the exact source again in the current edition. A missing, withheld or
// replaced photo must not silently become the next available image of the place.
function landmarkPhoto({ id, url }) {
  const place = idMap.get(id);
  if (!place) return;
  if (place.preview?.url === url) return place.preview;
  const shot = place.views?.find(v => v.url === url);
  if (shot) return { src: shot.src, credit: [shot.author, shot.license, shot.terms] };
}

export function FormerMedia({ row, compact = false }) {
  const [opened, setOpened] = useState(!compact);
  const pictures = (row.landmarkPhotos || []).map(item => ({ ...item, photo: landmarkPhoto(item) }))
    .filter(item => item.photo?.src && item.photo.credit?.[0]);
  if (!pictures.length && !row.photoLinks?.length) return null;
  const body = opened && (
    <div className="formerMedia">
      {pictures.map(({ url, photo, caption, date }) => (
        <figure key={url}>
          <img src={photo.src} loading="lazy" decoding="async" alt={caption} />
          <figcaption>{caption}<br />
            <PhotoCredit credit={photo.credit} url={url} date={date} />
          </figcaption>
        </figure>
      ))}
      {row.photoLinks?.map(([title, url]) => (
        <div key={url}><Link url={url}>{title}</Link></div>
      ))}
    </div>
  );
  return compact ? (
    <details className="formerGallery" onToggle={e => setOpened(e.currentTarget.open)}>
      <summary>{pictures.length ? 'Фото ориентиров' : 'Фото у источника'} · {pictures.length || row.photoLinks.length}</summary>
      {body}
    </details>
  ) : (
    <section className="formerGallery"><strong>{pictures.length ? 'Современные снимки' : 'Фотографии у источника'}</strong>{body}</section>
  );
}

export function FormerSources({ row }) {
  return <Refs items={row.sources.filter(([,url]) => !row.photoLinks?.some(([,ref]) => ref === url))} />;
}

export function FormerDetails({ rows, onMap }) {
  const { close } = useApp();
  return (
    <div className="article about">
      <h2>{rows.length === 1 ? rows[0].before : 'Поселения рядом'}</h2>
      <p>Отмечено примерное место. Границы поселения неизвестны.</p>
      {rows.length > 1 ? rows.map(row => (
        <button className="formerChoice" key={formerKey(row)} onClick={() => { close(); onMap(row); }}>
          <FormerSymbol kind={row.kind} /><span><strong>{row.before}</strong><small>{areaLabel(row.area)}</small></span>
          <Icon name="chevron-right" />
        </button>
      )) : rows.map(row => (
        <article className="formerDetails" key={formerKey(row)}>
          <strong><FormerSymbol kind={row.kind} /> {areaLabel(row.area)} · {row.kind === 'Упразднение'
            ? 'Снятие с учёта' : row.kind}{row.date && ' · ' + row.date}</strong>
          {row.kind === 'Присоединение' && <p>Куда присоединили — {row.after}.</p>}
          {!!row.aliases?.length && <p>Другие названия · {row.aliases.join(' · ')}</p>}
          <p>{row.note}</p>
          {row.story && <p>{row.story}</p>}
          <FormerMedia row={row} />
          <FormerSources row={row} />
          {row.kind !== 'Присоединение' && <p>{row.locationHint.note.split('Сверка по границе')[0]}</p>}
          {row.locationHint.precision && <p>{row.locationHint.precision}</p>}
          <FormerLocality row={row} onMap={() => { close(); onMap(row); }} />
        </article>
      ))}
    </div>
  );
}
