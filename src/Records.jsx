import { hasPhotoSource } from './photoSources.mjs';
import { FormerLocality, FormerSymbol, FormerMedia, FormerSources } from './FormerLocality';
import { formerKey } from './voronezhView.mjs';
import { PhotoComparison } from './ComparisonSlider';
import { tryNextImage } from './commonsThumbs.mjs';
import { dateLabel } from './dateMeaning.mjs';
import { selectedEpoch } from './period.mjs';
import { isOverview } from './sharedHouses.mjs';
import { streetNumber } from './street.mjs';
import { useArticle, RegionalGallery } from './Regional';
import { ProjectAuthor, SupportFooter } from './SupportFooter';
import { Fragment, useState, useLayoutEffect, useRef } from 'react';
import {
  archiveData,
  avenue,
  personal,
  past,
  regionData,
  areaLabel,
  city,
  settle,
  locKey,
  placesByName,
  clarify,
  idMap,
  photos,
  credits,
  places,
  descriptions,
  catalogueImages,
  catalogueSource,
  supplement,
  events,
  cat,
  lite,
} from './data';
import {
  useApp,
  Credit,
  Dialog,
  Button,
  Icon,
  Refs,
  Link,
  StoryLink,
  ObjectLink,
  PhotoCredit,
  usePhotoSwipe,
  ListPhoto,
} from './ui';
import { archiveCredit } from './photoCredits.mjs';
import { RecordDates, recordPeriods } from './Era';
import sovietArms from './soviet-1956.png';
import { arms, featured, eras } from './eras';
export function Event({ x }) {
  return (
    <article className="evt">
      <div className="eyear">{x.date}</div>
      <div>
        <div className="etop">{[x.place, x.topic].filter(Boolean).join(' · ')}</div>
        <h3>{x.title}</h3>
        <p>{x.text}</p>
        {x.flag && <div className="hFlag">{x.flag}</div>}
        <div className="hphotos">
          {idMap.has(x.objectId) && <ObjectLink id={x.objectId}>Место в каталоге</ObjectLink>}
          {x.places?.map((id) => (
            <StoryLink key={id} id={id} />
          ))}
        </div>
        <Refs items={x.sources} />
      </div>
    </article>
  );
}
// Отделяем только совпавшее с полями каталога начало. Авторский текст оставляем целиком.
function recordLocation(o, intro, national) {
  if (national) {
    return { address: !o.governmentAddress && !intro.includes(o.address) && o.address, text: intro };
  }
  const area = areaLabel(o.district);
  const city = o.town || 'Воронеж';
  const street = o.address || '';
  const join = (...parts) => parts.filter(Boolean).join(', ');
  const address = join(city, street);
  const location = o.town ? join(area !== city && area, city) : join(city, area);
  // Район уже указан над заголовком. Сохраняем уточнения вроде «Акатово».
  const prefix = location + ', ';
  if (street && intro.startsWith(prefix)) {
    const suffix = ', ' + street + '.';
    const end = intro.indexOf(suffix, location.length);
    const extra = intro.slice(prefix.length, end);
    if (end > prefix.length && !/[.!?]/.test(extra)) {
      return { address: join(city, extra, street), text: intro.slice(end + suffix.length).trimStart() };
    }
  }
  const variants = [
    join(location, street),
    address,
    join(city, area),
    join(location, street.split(', ')[0]),
    location,
  ];
  for (const label of variants) {
    if (intro.startsWith(label + '.')) {
      return { address, text: intro.slice(label.length + 1).trimStart() };
    }
  }
  // Встречаются и краткие ориентиры без улицы, например «Давыдовка, центр».
  if (o.town && intro.startsWith(area + ', ')) {
    const end = intro.indexOf('.');
    const place = intro.slice(area.length + 2, end);
    if (end > 0 && (place === 'хутор ' + city || place === city + ', центр')) {
      return { address: join(place, street), text: intro.slice(end + 1).trimStart() };
    }
  }
  return { address, text: intro };
}

function formerLabel(row, multiple, locality) {
  if (row.documentVariant) return 'Название в документе';
  if (row.kind === 'Исторический адрес' || row.kind === 'Местное название') return row.kind;
  if (row.kind === 'Местность') return 'Историческая местность';
  if (locality) return 'Прежнее название населённого пункта';
  if (row.kind === 'Участок улицы') return 'Прежнее название участка · ' + row.after;
  if (multiple || row.scope === 'section') return 'Прежнее название · ' + row.after;
  if (/площадь/i.test(row.after)) return 'Прежнее название площади';
  if (/переулок/i.test(row.after)) return 'Прежнее название переулка';
  if (/проспект/i.test(row.after)) return 'Прежнее название проспекта';
  if (/съезд/i.test(row.after)) return 'Прежнее название съезда';
  return 'Прежнее название улицы';
}

function FormerNames({ rows, onStreet, locality = false }) {
  return rows?.map((row) => (
    <details className="formerNames" key={row.before + row.after}>
      <summary>
        <span>{formerLabel(row, rows.length > 1, locality)}</span>
        <strong>{row.before}</strong>
        <Icon name="chevron-right" />
      </summary>
      <p>
        {row.date && <>{row.date}<br /></>}
        {row.aliases?.length > 0 && <>Другие названия · {row.aliases.join(' · ')}<br /></>}
        {row.note} <Link url={row.sources?.[0]?.[1] || row.url}>Источник</Link>
        {row.kind === 'Исторический адрес' && <><br />Современный адрес · {row.after}</>}
        {!locality && (!row.scope || row.scope === 'street') && (
          <small>Номера домов указаны по современной нумерации.</small>
        )}
        {!row.scope && onStreet && (
          <button className="historicFilter" onClick={() => onStreet(row)}>
            {row.before} · об улице <Icon name="chevron-right" />
          </button>
        )}
      </p>
    </details>
  ));
}

function LibrarySheet({ entry }) {
  const [open, setOpen] = useState(false);
  const { sheet, title, url } = entry;
  const credit = [sheet.author, sheet.license, sheet.terms || ''];
  return (
    <>
      <button type="button" className="librarySheet" onClick={() => setOpen(true)}
        aria-haspopup="dialog" aria-label={'Увеличить · ' + title}>
        <img src={sheet.src} alt={title} loading="lazy" decoding="async" />
        <span><Icon name="maximize-2" /> Увеличить</span>
      </button>
      {open && (
        <PhotoViewer items={[{ ...sheet, title, url, credit }]} index={0}
          close={() => setOpen(false)} closeLabel="К библиотеке" />
      )}
    </>
  );
}
export function Row({
  x,
  section,
  sequence,
  activeEra,
  oldCity,
  atlas = false,
  history = false,
  onDetail,
  onFormer,
  onPin,
  preview,
  rightsFlag,
  metres,
  showEpisode,
  selected = false,
}) {
  const { go, show, locate } = useApp();
  if (section === 'events') return <Event x={x} />;
  if (section === 'catalog') {
    const place =
      x.area === city
        ? 'Воронеж · ' + x.district + ' район'
        : [areaLabel(x.area), x.town !== x.area && x.town].filter(Boolean).join(' · ');
    const detail = onDetail || (() => show('record', { id: x.id, sequence, activeEra }));
    const lead = featured.get(x.id);
    const img = photos?.[lead?.photo]?.url || x.preview?.src || x.views[0]?.src;
    const date = (
      <>
        <RecordDates o={x} />
        {x.lost && <span>{x.story?.unconfirmedLoss ? 'Утрата по Викигиду' : 'Утрачен'}</span>}
      </>
    );
    if (atlas)
      return (
        <div
          className="placeRow"
          data-selected={selected}
          data-era={selectedEpoch(x, activeEra)}
        >
          <button className="placeDetails" data-rid={x.id} onClick={detail}>
            {preview || (img && <ListPhoto compact src={img} />)}
            <span>
              <strong>
                {lead?.title || (x.facts ? x.title.replace(/"([^"]+)"/g, '«$1»') : x.title)}
              </strong>

              {showEpisode && x.episode && <span className="pastLine">{x.episode.text}</span>}
              {x.exhibitLabel && <span className="rowAddress">{x.exhibitLabel}</span>}
              {(oldCity || x.facts || x.town) && x.former?.length > 0 && (
                <span className="oldAddress">{x.former.map((v) => v.before).join(' · ')}</span>
              )}
              {x.historicalCity && (
                <span className="oldAddress">
                  {x.historicalCity.former}{!x.historicalCity.names && ' · ' + x.historicalCity.city}
                </span>
              )}
              <span className="rowAddress">
                {isOverview(x.id) && 'Общая карточка · '}
                {x.showCatalogId && '№ ' + x.id + ' · '}
                {x.reg && onDetail
                  ? x.address || x.area
                  : x.area === city
                    ? x.address || place
                    : [x.town || x.area, x.address || x.placeType || x.kind].join(' · ')}
              </span>
              <small className="placeDate">
                {metres != null && <b>{metres} м · </b>}
                {date}
              </small>
              {x.facts?.lostYear && <small className="noPin">Утрачен в {x.facts.lostYear} году</small>}
              {x.facts?.approx && <small className="noPin">Примерное положение</small>}
              {rightsFlag}
            </span>
          </button>
          {x.pos ? (
            <button
              className="placePin"
              data-showpoint={x.id}
              aria-pressed={selected}
              aria-label={(selected ? 'Снять выделение — ' : 'На карте — ') + x.title}
              onClick={onPin || (() => locate(x, true))}
            >
              <Icon name="map-pin" />
            </button>
          ) : (
            <small className="noPin">Без метки</small>
          )}
        </div>
      );
    return (
      <button
        className="hrecord"
        data-rid={history ? undefined : x.id}
        data-item={history ? x.id : undefined}
        onClick={detail}
      >
        <span>
          <small>{place}</small>
          <strong>{x.title}</strong>
          {x.exhibitLabel && <span>{x.exhibitLabel}</span>}
          <span>{x.address || x.placeType || x.kind}</span>
        </span>
        <span className="hdate">{date}</span>
        <Icon name="chevron-right" />
      </button>
    );
  }
  const jump = (section, a, extra = {}) => go('region', { section, a, ...extra });
  if (section === 'districts')
    return (
      <article className="rgEntry districtEntry">
        <div className="rgByline">
          <button className="rgHd" data-pickarea={x.name} onClick={() => jump('districts', x.name)}>
            {x.center}
          </button>
          <small>{areaLabel(x.name)}</small>
        </div>
        <h3>{x.title}</h3>
        <p>{x.text}</p>
        {x.flag && <div className="hFlag">{x.flag}</div>}
        <div className="rgActions">
          {x.count > 0 && (
            <button data-go="catalog" onClick={() => jump('catalog', x.name)}>
              Объекты · {x.count}
            </button>
          )}
          <button data-go="events" onClick={() => jump('events', x.name)}>
            Хроника · {x.nd}
          </button>
          {x.name === city ? (
            <button onClick={() => go('map')}>Фотоистории</button>
          ) : (
            <button onClick={() => jump('local', x.name)}>Города и сёла · {x.ns}</button>
          )}
        </div>
        <Refs items={x.sources} />
      </article>
    );
  if (section === 'local') {
    const [a, n, t, slug] = x,
      info = regionData.localNotes[slug],
      count = settle.get(locKey(a, n));
    return (
      <article className="rgEntry rglocal">
        <h3>
          {n} <span>{t}</span>
        </h3>
        <small>{[areaLabel(a), clarify(slug)].filter(Boolean).join(' · ')}</small>
        <FormerNames locality rows={x.names} />
        {info && (
          <div className="hFlag">
            {info[0]} <Link url={info[1]}>Закон</Link>
          </div>
        )}
        <div className="rgActions">
          <Link
            url={
              slug.startsWith('https:')
                ? slug
                : 'https://ru.wikipedia.org/wiki/' + encodeURIComponent(slug)
            }
          >
            Справка
          </Link>
          {count && (
            <button data-place={n} onClick={() => jump('catalog', a, { town: n, namesake: x.namesake })}>
              {x.namesake ? 'По названию в районе' : 'Объекты'} · {count}
            </button>
          )}
          <button onClick={() => jump('districts', a)}>О территории</button>
        </div>
      </article>
    );
  }
  if (section === 'library')
    return (
      <article className="rgEntry libEntry">
        <small>{[x.category, x.period, x.place].filter(Boolean).join(' · ')}</small>
        <h3>{x.title}</h3>
        {x.sheet?.src && <LibrarySheet entry={x} />}
        <p>{x.description}</p>
        <div className="rgActions">
          {x.sheet?.src
            ? <PhotoCredit credit={[x.sheet.author, x.sheet.license, x.sheet.terms || '']} url={x.url} />
            : <Link url={x.url}>{x.org}</Link>}
        </div>
        <small>{x.access}</small>
      </article>
    );
  // Only link verified associations. A text search also picks up namesakes.
  const linked = placesByName.get(x);
  return (
    <article className="rgEntry renameEntry">
      <small>
        {x.locationHint && <FormerSymbol kind={x.kind} />}
        {[x.date, x.localType || x.kind, areaLabel(x.area), x.scope !== 'locality' && x.place !== x.area && x.place].filter(Boolean).join(' · ')}
      </small>
      <h3>{x.documentVariant ? x.after + ' · ' + x.before : [x.before, x.after].filter(Boolean).join(' → ')}</h3>
      {x.aliases?.length > 0 && <p>Другие названия · {x.aliases.join(' · ')}</p>}
      {x.note && <p>{x.note}</p>}
      {x.story && <p>{x.story}</p>}
      <FormerMedia row={x} compact />
      {x.locationHint && <FormerLocality key={formerKey(x)} row={x} onMap={onFormer && (() => onFormer(x))} />}
      {linked?.size > 0 && (
        <div className="rgActions">
          <button
            data-former={x.before}
            onClick={() => jump('catalog', x.area, { nameGroup: { title: x.before, places: linked } })}
          >
            Объекты в каталоге · {linked.size} →
          </button>
        </div>
      )}
      {!x.scope && x.place === city &&
        x.after &&
        cat.some((o) => o.area === city && lite(o.address).includes(lite(x.after))) && (
          <div className="rgActions">
            <button
              data-oldaddr={x.after}
              onClick={() => go('atlas', { section: 'catalog', a: city, q: x.after })}
            >
              Объекты на улице →
            </button>
          </div>
        )}
      <FormerSources row={x} />
    </article>
  );
}
function PhotoNote({ item }) {
  return (
    <>
      {item.warning && <span className="rightsFlag">⚠ {item.warning}</span>}
      {item.provenance}
    </>
  );
}
function fallbackPreview(event, item, fail) {
  if (!tryNextImage(event.currentTarget, item.src, item.thumb)) fail?.();
}
// A drag on a fitted photo changes frames. Only a magnified photo can be panned.
function usePhotoDrag(move, multiple, pan) {
  const drag = useRef(null);
  return {
    onPointerDown(e) {
      drag.current = null;
      if (e.pointerType !== 'mouse' || e.button !== 0 || (!multiple && !pan)) return;
      const el = pan?.current;
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY, left: el?.scrollLeft, top: el?.scrollTop };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove(e) {
      const d = drag.current;
      if (d?.id !== e.pointerId || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (Math.hypot(dx, dy) > 5) d.moved = true;
      if (d.moved && pan) pan.current.scrollTo(d.left - dx, d.top - dy);
    },
    onPointerUp(e) {
      const d = drag.current;
      if (d?.id !== e.pointerId || pan) return;
      const dx = e.clientX - d.x, dy = e.clientY - d.y;
      if (Math.hypot(dx, dy) > 5) d.moved = true;
      if (Math.abs(dx) >= 32 && Math.abs(dx) > Math.abs(dy) * 1.5) move(dx < 0 ? 1 : -1);
    },
    onPointerCancel() { drag.current = null; },
    onClickCapture(e) {
      if (e.detail && drag.current?.moved) {
        e.preventDefault();
        e.stopPropagation();
      }
      drag.current = null;
    },
  };
}

function markAvailable(failed, key) {
  if (!failed.has(key)) return failed;
  const next = new Set(failed);
  next.delete(key);
  return next;
}

function PhotoViewer({ items, index, select, close, onReady, closeLabel = 'К карточке' }) {
  const [zoom, setZoom] = useState(false);
  const [attempt, retry] = useState(0);
  const [failedThumbs, setFailedThumbs] = useState(() => new Set());
  const [status, setStatus] = useState('loading');
  const swipe = usePhotoSwipe(move, !zoom && items.length > 1);
  const viewport = useRef(null);
  const followThumb = useRef(false);
  const photo = items[index];
  const multiple = items.length > 1;
  // Keep the number of simultaneous previews bounded, even for long albums.
  const firstThumb = Math.max(0, Math.min(index - 2, items.length - 5));
  const drag = usePhotoDrag(move, multiple, zoom ? viewport : null);
  function move(delta) {
    if (!multiple) return;
    setZoom(false);
    setStatus('loading');
    followThumb.current = !!document.activeElement?.closest('.viewerThumbs');
    select((index + delta + items.length) % items.length);
  }
  useLayoutEffect(() => {
    if (followThumb.current) {
      followThumb.current = false;
      viewport.current.closest('dialog').querySelector('.viewerThumbs [aria-current]')?.focus({ preventScroll: true });
    }
  }, [index]);
  useLayoutEffect(() => {
    if (status !== 'loading') return;
    const timeout = setTimeout(() => setStatus('failed'), 30000);
    return () => clearTimeout(timeout);
  }, [status, photo.src, attempt]);
  useLayoutEffect(() => {
    function keys(e) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented) return;
      if (['+', '=', '-', '0'].includes(e.key) && status === 'ready') {
        e.preventDefault();
        if (e.target.closest('.viewerThumbs') && (e.key === '+' || e.key === '=')) {
          e.target.closest('dialog').querySelector('.viewerZoom').focus({ preventScroll: true });
        }
        setZoom(e.key === '+' || e.key === '=');
        return;
      }
      const dx = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      const dy = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
      if (zoom && (dx || dy) && !e.target.closest('.viewerFoot')) {
        e.preventDefault();
        viewport.current.scrollBy(dx * 80, dy * 80);
      } else if (!zoom && dx && multiple) {
        e.preventDefault();
        move(dx);
      }
    }
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  }, [zoom, index, items.length, status]);
  useLayoutEffect(() => {
    const el = viewport.current;
    const image = el.querySelector('.viewerImage');
    if (!image) return;
    if (!zoom) {
      image.style.width = image.style.height = '';
      el.scrollTo(0, 0);
      return;
    }
    // Retain the inspected area even when rotation temporarily removes one scroll axis.
    let x = 0.5, y = 0.5, lastW, lastH;
    function remember() {
      if (el.clientWidth !== lastW || el.clientHeight !== lastH) return;
      if (el.scrollWidth > lastW) x = el.scrollLeft / (el.scrollWidth - lastW);
      if (el.scrollHeight > lastH) y = el.scrollTop / (el.scrollHeight - lastH);
    }
    function fit() {
      const img = image.firstElementChild;
      const w = el.clientWidth, h = el.clientHeight;
      if (!img.naturalWidth || !w || !h) return;
      const scale = 2 * Math.min(w / img.naturalWidth, h / img.naturalHeight);
      const width = img.naturalWidth * scale, height = img.naturalHeight * scale;
      image.style.width = Math.max(w, width) + 'px';
      image.style.height = Math.max(h, height) + 'px';
      lastW = w;
      lastH = h;
      el.scrollTo(Math.max(0, width - w) * x, Math.max(0, height - h) * y);
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(el);
    el.addEventListener('scroll', remember, { passive: true });
    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', remember);
    };
  }, [zoom]);
  return (
    <Dialog id="photoViewer" label="Просмотр снимков" css="photoViewer" close={close}>
      <div className="viewerBar">
        <span className="viewerPosition" aria-live="polite" aria-atomic="true">
          {multiple ? <><b>{index + 1}</b> из {items.length}</> : 'Фотография'}
        </span>
        <button type="button" className="viewerZoom" aria-pressed={zoom}
          aria-label={zoom ? 'Уместить снимок' : 'Увеличить вдвое'}
          title={zoom ? 'Уместить снимок (−)' : 'Увеличить вдвое (+)'}
          disabled={status !== 'ready'} onClick={() => setZoom(!zoom)}>
          <Icon name={zoom ? 'minus' : 'plus'} />
          {zoom ? 'Уместить' : 'Увеличить'}
        </button>
        <Button name="x" label={closeLabel} onClick={close} />
      </div>
      {multiple && (
        <Button className="viewerPrev" name="chevron-left" label="Предыдущий снимок" onClick={() => move(-1)} />
      )}
      <div className="viewerStage" data-zoom={zoom} ref={viewport}>
        {status === 'failed' ? (
          <div className="viewerMessage" role="status">
            Не удалось загрузить снимок
            <button
              onClick={() => {
                setStatus('loading');
                retry((v) => v + 1);
              }}
            >
              Повторить
            </button>
          </div>
        ) : (
          <>
            {status === 'loading' && (
              <span className="viewerMessage" role="status">
                Загружаем снимок…
              </span>
            )}
            <div className="viewerImage" {...swipe} {...drag}>
              <img
                key={index + ':' + attempt}
                draggable={false}
                referrerPolicy="no-referrer"
                src={photo.src}
                alt={photo.title}
                onLoad={() => {
                  setStatus('ready');
                  setFailedThumbs(prev => markAvailable(prev, index));
                  onReady?.(photo);
                }}
                onError={(e) => fallbackPreview(e, photo, () => setStatus('failed'))}
              />
            </div>
          </>
        )}
      </div>
      {multiple && (
        <Button className="viewerNext" name="chevron-right" label="Следующий снимок" onClick={() => move(1)} />
      )}
      {multiple && !zoom && (
        <div className="viewerThumbs" role="group" aria-label="Выбор снимка">
          {items.slice(firstThumb, firstThumb + 5).map((item, offset) => {
            const number = firstThumb + offset;
            return (
              <button
                type="button"
                key={number}
                aria-label={['Снимок ' + (number + 1), item.date || item.frame?.[2], item.title].filter(Boolean).join(' · ')}
                aria-current={number === index ? 'true' : undefined}
                onClick={() => number !== index && move(number - index)}
              >
                {failedThumbs.has(number) ? <span aria-hidden="true">{number + 1}</span> : (
                  <img src={item.thumb || item.src} alt="" draggable={false} loading="lazy"
                    decoding="async" fetchPriority="low" referrerPolicy="no-referrer"
                    onError={e => {
                      const el = e.currentTarget;
                      if (el.getAttribute('src') !== item.src) el.src = item.src;
                      else setFailedThumbs(prev => new Set(prev).add(number));
                    }} />
                )}
              </button>
            );
          })}
        </div>
      )}
      <div className="viewerFoot" key={index}>
        <div>
          {photo.frame ? (
            <Credit f={photo.frame} />
          ) : (
            <>
              {photo.date && <><b>{photo.date}</b> · </>}{photo.title}
              <small>
                <PhotoCredit credit={photo.credit} url={photo.url} />
                <PhotoNote item={photo} />
              </small>
            </>
          )}
        </div>
      </div>
    </Dialog>
  );
}
function Collection({ items, open, initialLimit, heading = 'Снимки' }) {
  const [limit, setLimit] = useState(initialLimit || 6);

  return (
    <section className="morePictures">
      <strong>
        {heading} · {items.length}
      </strong>
      <div className="timeViews">
        {items.slice(0, limit).map((v) => (
          <figure key={v.regional ? v.src : v.url}>
            <button
              type="button"

              aria-label={'Увеличить ' + v.title}
              onClick={() => open(v.src)}
            >
              <img
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                src={v.thumb || v.src}
                alt={v.title}
                onError={(e) => tryNextImage(e.currentTarget, v.thumb || v.src, v.src)}
              />
            </button>
            <Link url={v.url}>
              {v.date || 'Дата неизвестна'} · {v.regional ? (v.interior ? v.title + ' · Областной каталог' : 'Областной каталог') : v.title}
            </Link>
            {v.regional && <figcaption>Права на публикацию не подтверждены</figcaption>}
            {!v.regional && (
              <figcaption>
                <PhotoCredit credit={[v.author, v.license, v.terms]} url={v.url} />
                <PhotoNote item={v} />
              </figcaption>
            )}
          </figure>
        ))}
      </div>
      {limit < items.length && (
        <div className="hphotos">
          <button onClick={() => setLimit((n) => n + 12)}>Ещё снимки · {items.length - limit}</button>
        </div>
      )}
    </section>
  );
}
function Comparison({ record, items, open }) {
  return (
    <section className="thenNow" aria-label="Снимки разных лет">
      <h3>В разные годы</h3>
      <PhotoComparison record={record} items={items} />
      <div>
        {items.map((v, i) => (
          <figure key={v.src}>
            <button
              type="button"
              onClick={() => open(v.src)}

              aria-label={'Увеличить ' + v.date}
            >
              <img src={v.src} alt={v.title} />
            </button>
            <figcaption>
              <Link url={v.url}>{v.date}</Link>
              <span>{v.title}</span>
              {v.credit && (
                <small>
                  <PhotoCredit credit={v.credit} url={v.url} />
                </small>
              )}
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

function PastLink({ cid, meters }) {
  const [title, from, to] = past.frames[cid];
  return (
    <p>
      <Link url={'https://pastvu.com/p/' + cid}>
        {from}
        {to && to !== from ? '–' + to : ''} · {title}
      </Link>
      {meters != null && ' · ' + meters + ' м'}
    </p>
  );
}
const contextNotes = {
  3600379000: 'На снимках новый храм 2016 года. Историческая церковь утрачена.',
  3600037000:
    'На снимке Викисклада показан вход на завод. Исторические мастерские находятся на его территории.',
  3600106000: 'Купеческий дом утрачен. На снимках 2014 года видно современное здание по тому же адресу.',
  3610083001: 'Музейная иллюстрация к истории стоянок Костёнок.',
};

export function RecordNav({ hasMedia, hasHistory, count, section, jump }) {
  const tabs = [
    ['intro', 'Об объекте'],
    ...(hasMedia ? [['photos', 'Фото']] : []),
    ...(hasHistory ? [['history', 'История']] : []),
  ];
  return (
    <nav className="recordNav" aria-label="Разделы карточки">
      {tabs.map(([key, label]) => (
        <button key={key} data-section={key} aria-pressed={section === key} onClick={() => jump(key)}>
          {label}
          {key === 'photos' && count > 0 ? ' · ' + count : ''}
        </button>
      ))}
    </nav>
  );
}
export function RecordArms({ soviet = false }) {
  const title = soviet ? 'Герб СССР образца 1956–1991 годов' : 'Малый герб Российской империи 1883 года';
  return (
    <a
      className="recordArms"
      href={soviet
        ? 'https://commons.wikimedia.org/wiki/File:Coat_of_arms_of_the_Soviet_Union_(1956%E2%80%931991).svg'
        : 'https://commons.wikimedia.org/wiki/File:Lesser_coat_of_arms_of_the_Russian_Empire.svg'}
      target="_blank"
      rel="noopener noreferrer"
    >
      <img src={soviet ? sovietArms : arms} alt={title + ' на Викискладе'} />
    </a>
  );
}
export function Record({ id, snapshot, sequence, activeEra, national, onLocate, startPhotos }) {
  const { locate, replace, show, parentType } = useApp(),
    o = national || idMap.get(id);
  const streetIndex = national ? -1 : avenue.indexOf(o);
  const periods = recordPeriods(o);
  const badge = periods.length > 1 ? 'Несколько эпох' : selectedEpoch(o, activeEra);
  const order = sequence || (national ? [] : avenue);
  const position = order.indexOf(o);
  const next = position >= 0 ? order[position + 1] : null;
  const previous = position > 0 ? order[position - 1] : null;
  const step = (record) => replace('record', { id: record.id, sequence: order, activeEra });
  const [name, url] = national ? [] : archiveData.editions[o.src] || regionData.editions[o.src] || [];
  const inPair = (src) => o.comparison?.some((v) => v.src === src);
  const [article, retryArticle] = useArticle(o.article);
  const own = o.views.filter((v) => !inPair(v.src));
  const exhibitImages = (o.exhibits || []).map((item) => item.image);
  const burialImages = (o.burials || []).map((item) => item.image);
  const remaining = [...own, ...o.contextPhotos, ...exhibitImages, ...burialImages];
  const otherPast = o.pastIds.filter((cid) => {
    if (personal[cid]) return !inPair(personal[cid]);
    return !o.imperialPhotos?.some(({ url }) => url === 'https://pastvu.com/p/' + cid);
  });
  const m = !national && supplement.meta[o.image],
    img = catalogueImages[o.image],
    extra = !national && supplement.extra.find((f) => f[5] === id);

  const [view, setView] = useState(() => history.state?.atlasPhoto);
  useLayoutEffect(() => {
    const sync = () => setView(history.state?.atlasPhoto);
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  const frames = [...(places?.[o.photo]?.frames || [])].sort(
    (a, b) => a[1] - b[1] || a[2].localeCompare(b[2])
  );
  const storyFrames = frames.filter((f) => !inPair(photos[f[0]].url));
  const frameBySrc = new Map(frames.map((f) => [photos[f[0]].url, f]));
  const pictures = [
    ...(o.comparison || []).map((v) => ({ ...v, frame: frameBySrc.get(v.src) })),
    ...storyFrames.map((frame) => ({
      frame,
      src: photos[frame[0]].url,
      title: frame[3],
      credit: archiveCredit(frame, credits),
      url: photos[frame[0]].source,
    })),
    ...otherPast
      .filter((cid) => personal[cid])
      .map((cid) => {
        const [title, from, to] = past.frames[cid];
        return {
          title,
          src: personal[cid],
          date: to && to !== from ? from + '–' + to : from,
          url: 'https://pastvu.com/p/' + cid,
        };
      }),
    ...(article?.pictures || []),
    ...remaining.map((v) => ({
      ...v,
      credit: v.author && !v.regional ? [v.author, v.license, v.terms] : null,
    })),
    ...(extra && !inPair(photos[extra[0]].url)
      ? [
          {
            src: photos[extra[0]].url,
            title: extra[3],
            date: extra[2],
            url: photos[extra[0]].source,
            credit: archiveCredit(extra, credits),
          },
        ]
      : []),
    ...(img && !inPair(img)
      ? [{ src: img, date: o.shot, title: o.imageCaption || o.title, url: catalogueSource(o), credit: m }]
      : []),
  ];
  // Local photos can be embedded data URLs. Store a short reference in history.
  const localPhotos = pictures.filter((p) => !p.remote);
  const selected =
    view?.id === id
      ? view.remote
        ? pictures.find((p) => p.remote && p.src === view.remote)
        : localPhotos[view.local]
      : null;
  function select(index, opening = false) {
    const item = pictures[index];
    if (!item) return;
    const next = item.remote ? { id, remote: item.src } : { id, local: localPhotos.indexOf(item) };
    const state = { ...history.state, atlasPhoto: next };
    if (opening && national)
      history.replaceState({ ...history.state, empireReturn: id }, '', window.location.href);
    if (opening) history.pushState(state, '', window.location.href);
    else history.replaceState(state, '', window.location.href);
    setView(next);
  }
  function open(src) {
    select(
      pictures.findIndex((p) => p.src === src),
      true
    );
  }
  const hasMedia = pictures.length > 0 || !!o.article;
  const galleryUrl = o.gallery && 'https://sobory.ru/article/?object=' + o.gallery;
  const storyGallery = galleryUrl && o.story?.url === galleryUrl;
  const buildingUrl = Number.isSafeInteger(o.domophotoBuilding) && o.domophotoBuilding > 0
    ? 'https://domophoto.ru/building/' + o.domophotoBuilding + '/'
    : null;
  const hasReferences = hasPhotoSource(o);
  const references = (
    <>
      {otherPast.length > 0 && (
        <section>
          <strong>PastVu · по названию и месту</strong>
          {otherPast.map((cid) => (
            <div key={cid}>
              {personal[cid] && (
                <button className="openSingle" onClick={() => open(personal[cid])}>
                  <img
                    className="catalogPhoto"
                    loading="lazy"
                    src={personal[cid]}
                    alt={past.frames[cid][0]}
                  />
                </button>
              )}
              <PastLink cid={cid} />
            </div>
          ))}
        </section>
      )}
      {o.story?.photoLink && (
        <p className="regionalLink">
          <Link url={o.story.photoLink}>Открыть фотографию на Викискладе</Link>
        </p>
      )}
      {buildingUrl && buildingUrl !== o.story?.url && (
        <p className="regionalLink">
          <Link url={buildingUrl}>
            Фотографии по адресу на ДомоФото
          </Link>
        </p>
      )}
      {o.externalPhotos?.map(([title, url]) => (
        <p className="regionalLink" key={url}>
          <Link url={url}>
            {url.startsWith('https://ru.wikivoyage.org/')
              ? 'Открыть в Викигиде'
              : 'Открыть на Викискладе'}{' '}
            · {title}
          </Link>
        </p>
      ))}
      {galleryUrl && !storyGallery && (
        <p className="regionalLink">
          <Link url={galleryUrl}>Смотреть фотографии на Соборы.ру</Link>
        </p>
      )}
      {o.regionUrl &&
        !o.regionArchive &&
        !o.article &&
        !o.inspection.length &&
        !(o.regionUrl === o.story?.url && !hasMedia) && (
          <p className="regionalLink">
            <Link url={o.regionUrl}>Открыть фотографии в областном каталоге</Link>
          </p>
        )}
    </>
  );
  const dateInfo = dateLabel(o);
  const description = national
    ? national.summary
    : descriptions[id]
        .slice(o.title.length + 3)
        .replace(/В каталоге относится к комплексу «Комплекс ([^«»]+)»\./, 'Входит в комплекс $1.')
        .replace(/Прежнее название улицы по списку 1918 года — «[^»]+»\./, (m) =>
          o.former || o.address?.includes('Карла Маркса') ? '' : m
        );
  const summary = description
    .replace(
      'Стиль — конструктивизм. Построено в стиле конструктивизма',
      'Построено в стиле конструктивизма'
    )
    .trim();
  const [intro, ...details] = national ? summary.split('\n') : [summary];
  const { address, text } = recordLocation(o, intro, national);
  const timeline = national ? [] : events.filter((x) => x.objectId === id);
  const hasHistory = !!(timeline.length || o.note || o.registryHistory);
  const [section, setSection] = useState(snapshot?.section || (startPhotos && hasMedia ? 'photos' : 'intro'));
  const [coverSrc, setCoverSrc] = useState(null);
  const [failed, setFailed] = useState(() => new Set());
  const slides = pictures.filter((v) => !v.context && !failed.has(v.src));
  const cover = slides.find((v) => v.src === coverSrc) ||
    slides[snapshot?.slide] || slides.find((v) => !v.remote) || slides[0];
  const slide = slides.indexOf(cover);
  const preview = !!cover;
  const swipe = usePhotoSwipe(stepPhoto, slides.length > 1);
  const slideDrag = usePhotoDrag(stepPhoto, slides.length > 1);
  function stepPhoto(by) {
    if (slides.length > 1) setCoverSrc(slides[(slide + by + slides.length) % slides.length].src);
  }
  const scroll = useRef(null);
  useLayoutEffect(() => {
    if (!snapshot) return;
    const el = scroll.current;
    el.querySelectorAll('details').forEach((d, i) => {
      d.open = !!snapshot.details[i];
    });
    const frame = requestAnimationFrame(() => {
      el.scrollTop = snapshot.scroll;
      el.querySelectorAll('button')[snapshot.focus]?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [snapshot]);
  const [mediaOpened, setMediaOpened] = useState(section === 'photos' || !!snapshot?.limit);
  function jump(next) {
    if (next === 'photos') setMediaOpened(true);
    setSection(next);
    scroll.current.scrollTop = 0;
  }
  return (
    <section className="hdetail recordSheet" data-period={badge} data-has-media={hasMedia}>
      <RecordNav {...{ hasMedia, hasHistory, section, jump }} count={pictures.length} />
      <div className="recordScroll" ref={scroll} data-section={section} data-slide={slide}>
        <div className="recordGrid" data-media={!!preview && section === 'intro'}>
          {section === 'intro' && preview && (
            <figure className="coverFigure">
              <div
                className="coverStage"
                data-multiple={slides.length > 1}
                role="group"
                aria-label="Фотографии объекта"
                {...swipe}
                onKeyDown={(e) => {
                  if (slides.length < 2 || e.altKey || e.ctrlKey || e.metaKey) return;
                  if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
                    e.preventDefault();
                    stepPhoto(e.key === 'ArrowLeft' ? -1 : 1);
                  }
                }}
              >
                <button
                  className="recordCover"
                  {...slideDrag}
                  aria-haspopup="dialog"
                  onClick={() => open(cover.src)}
                  aria-label="Открыть фотографию на весь экран"
                >
                  <img
                    key={cover.src}
                    draggable={false}
                    src={cover.src}
                    fetchPriority="high"
                    decoding="async"
                    data-loading="true"
                    onLoad={(e) => e.currentTarget.removeAttribute('data-loading')}
                    alt={cover.title || o.title}
                    referrerPolicy="no-referrer"
                    onError={(e) => fallbackPreview(e, cover, () => setFailed((prev) => new Set(prev).add(cover.src)))}
                  />
                  <span>
                    <Icon name="maximize-2" />
                    Во весь экран
                  </span>
                </button>
                {slides.length > 1 && (
                  <>
                    <button type="button" className="coverPrev" aria-label="Предыдущее фото" onClick={() => stepPhoto(-1)}>
                      <Icon name="chevron-left" />
                    </button>
                    <button type="button" className="coverNext" aria-label="Следующее фото" onClick={() => stepPhoto(1)}>
                      <Icon name="chevron-right" />
                    </button>
                    <span className="coverCount" aria-live="polite" aria-atomic="true">
                      {slide + 1} из {slides.length}
                    </span>
                  </>
                )}
              </div>
              <figcaption className="hsource" key={slide}>
                <PhotoCredit
                  credit={cover.credit}
                  date={cover.date || cover.frame?.[2]}
                  url={cover.url}
                />
                {(cover.showCaption || (cover.src === img && o.imageCaption) || cover.part || (cover.url?.startsWith('https://vrn-heritage.ru/') && cover.title !== o.title)) && cover.title && (
                  <p className="hsource">{cover.title}</p>
                )}
                <PhotoNote item={cover} />
              </figcaption>
            </figure>
          )}
          <div tabIndex={-1} id="recordIntro" hidden={section !== 'intro'}>
            {(badge === 'Имперский' || badge === 'Советский') && <RecordArms soviet={badge === 'Советский'} />}
            <div className="etop">
              {o.kind && (!national || !intro.startsWith(o.kind)) && (o.placeType || o.kind) + ' · '}
              {national ? o.area : areaLabel(o.district)}
            </div>
            <h2 data-length={o.title.length > 80 ? 'long' : o.title.length > 32 ? 'medium' : 'short'}>{o.title}</h2>
            {(o.year || dateInfo) && (
              <div className={o.dates.length > 1 && !o.transition?.label && !o.laterDate ? 'recordEra multiEra' : 'recordEra'}>
                <RecordDates o={o} large periods={periods} />
                {dateInfo && o.dates.length <= 1 ? (
                  <small>
                    {dateInfo.note} {dateInfo.url && <Link url={dateInfo.url}>Источник датировки</Link>}
                  </small>
                ) : national ? (
                  <small>
                    {o.reg.startsWith('Q')
                      ? 'Датировка по Викиданным.'
                      : 'Дата в ЕГРОКН может относиться к событию или перестройке.'}
                  </small>
                ) : o.dating ? (
                  <small>
                    {o.dating.note}{' '}
                    {o.dating.url !== o.story?.url && <Link url={o.dating.url}>Источник датировки</Link>}
                  </small>
                ) : o.yearUrl ? (
                  (o.yearUrl === o.story?.url && !o.story.citationOnly) || o.yearUrl === o.registerEntry?.url ? (
                    <small>{o.yearNote}</small>
                  ) : (
                    <Link url={o.yearUrl}>{o.yearNote}</Link>
                  )
                ) : (
                  o.era &&
                  !o.laterDate &&
                  o.kind !== 'Архитектура' && (
                    <small>У памятников дата может относиться к событию.</small>
                  )
                )}
              </div>
            )}
            {(address || o.former?.length > 0 || o.historicalCity) && (
              <div className="recordLocation">
                {address && (
                  <div className={text ? 'recordAddress' : 'recordAddress description'}>
                    <Icon name="map-pin" />
                    <span>{address}</span>
                  </div>
                )}
                <FormerNames
                  rows={o.former}
                  onStreet={!national && parentType !== 'oldStreet' ? (row) => show('oldStreet', { row }) : null}
                />
                <FormerNames locality rows={o.historicalCity?.names} />
                {o.historicalCity && !o.historicalCity.names && (
                  <div className="cityHistory">
                    Прежнее название · {o.historicalCity.city}<br />
                    <strong>{o.historicalCity.former}</strong>
                    <br />
                    <small>{o.historicalCity.period} · <Link url={o.historicalCity.url}>Источник</Link></small>
                  </div>
                )}
              </div>
            )}
            {o.episode && (
              <section className="pastStory">
                <h3>К 1913 году</h3>
                <p>{o.episode.text}</p>
                <Link url={o.episode.url}>{o.episode.source}</Link>
              </section>
            )}
            {text && <p className="description">{text}</p>}
            {(o.tourLink || o.pairLink) && (
              <div className="storyCrosslinks">
                {o.pairLink && (
                  <a href={o.pairLink}>
                    <Icon name="columns-2" />
                    Тогда и сейчас
                  </a>
                )}
                {o.tourLink && (
                  <a href={o.tourLink.href}>
                    <Icon name="footprints" />
                    {o.tourLink.title}
                  </a>
                )}
              </div>
            )}
            {o.pilot && idMap?.has(o.pilot) && (
              <p>
                <a className="pilotReference" href={'#place=' + encodeURIComponent(o.pilot)}>
                  Карточка в региональном архиве →
                </a>
              </p>
            )}
            {o.story && (
              <div className="recordStory">
                {o.story.contextOnly && <strong>Об адресе</strong>}
                <p>{o.story.text}</p>
                <p className="hsource">
                  {o.story.citationOnly ? o.story.source : <Link url={o.story.url}>
                    {storyGallery
                      ? 'Источник и фотографии на Соборы.ру'
                      : o.regionArchive && o.story.url === o.regionUrl
                        ? 'Источник и архивные фото в областном каталоге'
                        : o.story.url === o.regionUrl && !hasMedia
                          ? 'Источник и фотографии в областном каталоге'
                          : o.story.source}
                  </Link>}
                  {o.story.additionalSource && (
                    <> · <Link url={o.story.additionalSource.url}>{o.story.additionalSource.label}</Link></>
                  )}
                  {o.story.secondSource && (
                    <> · <Link url={o.story.secondSource.url}>{o.story.secondSource.label}</Link></>
                  )}
                  {o.story.sources?.map(({ url, label }) => (
                    <Fragment key={url}> · <Link url={url}>{label}</Link></Fragment>
                  ))}
                  {o.story.photoReport && o.story.photoReport.url !== o.story.url && (
                    <> · <Link url={o.story.photoReport.url}>{o.story.photoReport.label}</Link></>
                  )}
                </p>
              </div>
            )}
            {o.burials?.map(({ id, name, title, year, dating, story, image }) => (
              <details key={id} className="burialNote">
                <summary>{name}</summary>
                <div className="exhibitBody">
                  <button type="button" onClick={() => open(image.src)} aria-label={'Увеличить фото · ' + title}>
                    <img loading="lazy" decoding="async" src={image.src} alt={title} />
                  </button>
                  <div>
                    <strong>{dating?.note || 'Год захоронения · ' + year}</strong>
                    <p>{story.text}</p>
                  </div>
                </div>
                <p className="hsource">
                  <PhotoCredit credit={[image.author, image.license, image.terms]} url={image.url} date={image.date} />
                  {' · '}<Link url={story.url}>{story.source}</Link>
                  {dating?.url && dating.url !== story.url && <> · <Link url={dating.url}>Датировка</Link></>}
                </p>
              </details>
            ))}
            {o.exhibits?.map((e) => (
              <section key={e.id} className="museumExhibit">
                <h3>{e.title}</h3>
                <div className="exhibitBody">
                  <button type="button" onClick={() => open(e.image.src)} aria-label={'Увеличить фото · ' + e.title}>
                    <img loading="lazy" decoding="async" src={e.image.src} alt={e.title} />
                  </button>
                  <div>
                    <strong>{e.year} · {eras[e.era].name}</strong>
                    <p>{e.story.text}</p>
                  </div>
                </div>
                <p className="hsource">
                  <PhotoCredit credit={[e.image.author, e.image.license, e.image.terms]} url={e.image.url} date={e.image.date} />
                </p>
                <p className="hsource">
                  <Link url={e.story.url}>{e.story.source}</Link>{' · '}
                  <Link url={e.museumUrl}>Адрес музея</Link>
                </p>
              </section>
            ))}
            <div className="hphotos">
              {o.pos && (
                <button data-showpoint={id} onClick={onLocate || (() => locate(o))}>
                  <Icon name="map-pin" />
                  На карте
                </button>
              )}
            </div>
            {(next || previous) && (
              <div className="streetSteps">
                <button
                  className="previousHouse nextHouse"
                  disabled={!previous}
                  title={previous?.title}
                  onClick={() => step(previous)}
                >
                  <Icon name="chevron-left" />
                  Назад
                </button>
                <small>
                  {position + 1} из {order.length}
                </small>
                <button
                  className="nextHouse"
                  disabled={!next}
                  title={next?.title}
                  onClick={() => step(next)}
                >
                  {next && streetIndex >= 0 && avenue.includes(next)
                    ? 'Дальше · № ' + streetNumber(next)
                    : 'Дальше'}
                  <Icon name="chevron-right" />
                </button>
              </div>
            )}
            <ProjectAuthor />
            <SupportFooter />
          </div>
          {hasMedia && mediaOpened && (
            <div id="recordMedia" tabIndex={-1} hidden={section !== 'photos'}>
              <h2>{o.title}</h2>
              {o.comparison && <Comparison record={o.id} open={open} items={o.comparison} />}
              {storyFrames.length > 0 && (
                <div className="timeViews">
                  {storyFrames.map((f, i) => (
                    <figure key={i}>
                      <button onClick={() => open(photos[f[0]].url)}>
                        <PictureInline f={f} />
                        <strong>{f[2]}</strong> {f[3]}
                      </button>
                      <figcaption>
                        <PhotoCredit credit={archiveCredit(f, credits)} url={photos[f[0]].source} />
                      </figcaption>
                    </figure>
                  ))}
                </div>
              )}
              {o.article && (
                <RegionalGallery
                  key={id}
                  source={o.article}
                  article={article}
                  retry={retryArticle}
                  open={open}
                />
              )}
              {own.length > 0 && (
                <Collection initialLimit={snapshot?.limit} open={open} key={id} items={own} />
              )}
              {extra && !inPair(photos[extra[0]].url) && (
                <>
                  <button
                    className="extraPhoto"
                    data-extra={extra[0]}
                    onClick={() => open(photos[extra[0]].url)}
                  >
                    <PictureInline f={extra} />
                    {extra[3]} · {extra[2]}
                  </button>
                  <p className="hsource">
                    <PhotoCredit credit={archiveCredit(extra, credits)} url={photos[extra[0]].source} />
                  </p>
                </>
              )}
              {img && !inPair(img) && (
                <>
                  <strong>{o.shot || 'Дата снимка неизвестна'}</strong>
                  <button className="openSingle" onClick={() => open(img)}>
                    <img className="catalogPhoto" src={img} alt={o.title} />
                  </button>
                  {m?.[3] && <p>{m[3]}</p>}
                  <p className="hsource">
                    <PhotoCredit credit={m} url={catalogueSource(o)} />
                  </p>
                </>
              )}
              {burialImages.length > 0 && (
                <Collection open={open} items={burialImages} heading="Захоронения" />
              )}
              {exhibitImages.length > 0 && (
                <Collection open={open} items={exhibitImages} heading="Экспонаты музея" />
              )}
              {o.contextPhotos.length > 0 && (
                <section className="contextImages">
                  <p className="hFlag">
                    {(o.contextPhotos.every(v => v.ensemble) && 'Общие виды комплекса. Отдельное здание может быть за пределами кадра.') ||
                      contextNotes[o.id] ||
                      'Иллюстрация к истории места. Сам объект может отсутствовать в кадре.'}
                  </p>
                  <Collection open={open} items={o.contextPhotos} heading="Окрестности и иллюстрации" />
                </section>
              )}
              {references}
            </div>
          )}
          {hasHistory && (
            <div id="recordHistory" hidden={section !== 'history'}>
              <h2>{o.title}</h2>
              {o.note && <p>{o.note}</p>}
              {o.registryHistory && (
                <>
                  <p>{o.registryHistory}</p>
                  <Link url="https://opendata.mkrf.ru/opendata/7705851331-egrkn/">
                    ЕГРОКН № {o.reg} · Предмет охраны
                  </Link>
                </>
              )}
              {id === '3630023000' && (
                <p className="hFlag">
                  В каталоге указан период 1930–1950 гг. В хронике отдельно приведены даты строительства
                  и послевоенного восстановления.{' '}
                  <Link url="https://visit-voronezh.ru/guide/chto-posetit/monuments/upravlenie-yuvzhd.html">
                    Сведения городского туристского центра
                  </Link>
                </p>
              )}
              {timeline.map((x, i) => (
                <div key={i} className="recordEvent">
                  <strong>{x.date}</strong>
                  <h3>{x.title}</h3>
                  <p>{x.text}</p>
                  <Refs items={x.sources} />
                </div>
              ))}
            </div>
          )}
          <div className="recordMore" hidden={section !== 'intro'}>
            {!hasMedia && !hasReferences && (
              <p className="hFlag">
                {national && o.hasPhoto
                  ? 'Фотография доступна по ссылке на источник при подключении к сети.'
                  : 'В атласе пока нет изображений этого объекта.'}
              </p>
            )}
            {o.regionArchive && o.regionUrl !== o.story?.url && (
              <p className="regionalLink">
                <Link url={o.regionUrl}>Архивные фото в областном каталоге</Link>
              </p>
            )}
            {!hasMedia && references}
            {!!o.imperialPhotos?.length && (
              <div className="templeLinks imperialLinks">
                <strong>Архивные фотографии</strong>
                {o.imperialPhotos.slice(0, 3).map(({ title, url }) => (
                  <Link key={url} url={url}>
                    {title}
                  </Link>
                ))}
                {o.imperialPhotos.length > 3 && (
                  <details key={id} className="archiveMore">
                    <summary>Ещё в архиве · {o.imperialPhotos.length - 3}</summary>
                    {o.imperialPhotos.slice(3).map(({ title, url }) => (
                      <Link key={url} url={url}>{title}</Link>
                    ))}
                  </details>
                )}
              </div>
            )}
            {o.templeLinks?.length > 0 && (
              <div className="templeLinks">
                {o.templeLinks.map(({ title, url }) => (
                  <Link key={url} url={url}>
                    {title}
                  </Link>
                ))}
              </div>
            )}

            {o.addressSource && !o.addressSource.formatOnly && (
              <p className="hsource"><Link url={o.addressSource.url}>Источник адреса</Link> · {o.addressSource.note}</p>
            )}
            {o.registryAddress && <p className="hsource">Адрес по ЕГРОКН</p>}
            {o.governmentAddress && (
              <p className="hsource">
                Источник адреса ·{' '}
                <Link url={o.governmentAddress.url}>
                  Областной перечень, № {o.governmentAddress.position}, стр. {o.governmentAddress.page}
                </Link>
              </p>
            )}
            {!o.pos && (o.landmark ? (
              <p>
                {o.landmark.note}{' '}
                <Link
                  url={
                    'https://www.openstreetmap.org/?mlat=' + o.landmark.lat + '&mlon=' + o.landmark.lon
                  }
                >
                  Ориентир на карте
                </Link>{' '}
                · <Link url={o.landmark.url}>Источник</Link>
              </p>
            ) : (
              <p>
                Координаты неизвестны или требуют проверки.{' '}
                {national && o.address && !o.facts.locality && (
                  <Link
                    url={
                      'https://www.openstreetmap.org/search?query=' +
                      encodeURIComponent(national.raw[3] + ', ' + o.area)
                    }
                  >
                    Поиск по адресу
                  </Link>
                )}
              </p>
            ))}
          </div>
          <details id="recordRefs">
            <summary>{details.length ? 'Подробности и источники' : 'Источники'}</summary>
            {details.map((text) => (
              <p key={text}>{text}</p>
            ))}
            {o.pos && o.locationSource && (
              <p className="hsource">
                {o.locationSource.note} <Link url={o.locationSource.url}>Источник координат</Link>
              </p>
            )}
            {o.references}
            {o.registerEntry && !o.governmentAddress && (
              <p>
                Правительство Воронежской области. «Список объектов культурного наследия»,
                2024 · стр. {o.registerEntry.page}, № {o.registerEntry.position}
              </p>
            )}
            {o.registry && (
              <p>
                {o.registry.join(' ')} ·{' '}
                <Link url="https://opendata.mkrf.ru/opendata/7705851331-egrkn/">ЕГРОКН № {o.reg}</Link>
              </p>
            )}{' '}
            <div className="extraRefs">
              {o.regionUrl && <Link url={o.regionUrl}>Областной каталог наследия</Link>}
              {o.category && (
                <Link
                  url={'https://commons.wikimedia.org/wiki/Category:' + encodeURIComponent(o.category)}
                >
                  Галерея Викисклада
                </Link>
              )}
              {o.wiki && (
                <Link url={'https://ru.wikipedia.org/wiki/' + encodeURIComponent(o.wiki)}>Статья</Link>
              )}
              {o.wd && (
                <Link url={'https://www.wikidata.org/wiki/' + encodeURIComponent(o.wd)}>Викиданные</Link>
              )}
            </div>
            {o.sources?.length > 0 && <Refs items={o.sources} />}
            {url && (
              <p className="hsource">
                № {id} {!o.registry && o.reg && ' · ЕГРОКН по Викигиду ' + o.reg}
                <br />
                <Link url={url + '#' + id}>Викигид · {name}</Link> ·{' '}
                <Link url={archiveData.terms}>CC BY-SA 4.0</Link>
              </p>
            )}
          </details>
        </div>
      </div>
      {selected && (
        <PhotoViewer
          items={pictures}
          index={pictures.indexOf(selected)}
          onReady={item => setFailed(prev => markAvailable(prev, item.src))}
          select={(index) => {
            if (!pictures[index].context) setCoverSrc(pictures[index].src);
            select(index);
          }}
          close={() => history.back()}
        />
      )}
    </section>
  );
}
function PictureInline({ f }) {
  return <img src={photos[f[0]].url} alt={f[3]} />;
}
