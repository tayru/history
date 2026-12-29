import { useLayoutEffect, useRef, useState } from 'react';
import {
  periods,
  photos,
  cat,
  city,
  onPilot,
  fmt,
  areaLabel,
  extraFrames,
  credits,
  outside,
  archiveUrl,
  yearKey,
  material,
  lite,
  uniq,
  dataIndex,
  photoObjects,
} from './data';
import { stories, storyFrames, storyView, counts } from './storyAlbum';
import { EraBadge } from './Era';
import { useApp, Button, Select, Link, ListPhoto, SearchBox, PhotoCredit, Icon } from './ui';
export function Timeline({ children, counts }) {
  const { period, setPeriod } = useApp();
  const ref = useRef(),
    [scroll, setScroll] = useState({});
  useLayoutEffect(() => {
    const r = ref.current;
    if (!r) return;
    function update() {
      const compact = r.scrollWidth > r.clientWidth + 1 || innerWidth < 1240;
      const start = r.scrollLeft < 2;
      const end = r.scrollLeft + r.clientWidth >= r.scrollWidth - 2;
      setScroll(old => old.compact === compact && old.start === start && old.end === end
        ? old : { compact, start, end });
    }
    function wheel(e) {
      if (r.scrollWidth > r.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        r.scrollLeft += e.deltaY;
      }
    }
    const el = r.querySelector(`[data-period="${period}"]`);
    function centerPeriod() {
      if (el) r.scrollLeft = el.offsetLeft - r.offsetLeft - (r.clientWidth - el.offsetWidth) / 2;
      update();
    }
    const observer = new ResizeObserver(centerPeriod);
    observer.observe(r);
    r.addEventListener('scroll', update);
    r.addEventListener('wheel', wheel, { passive: false });
    if (!el) r.scrollLeft = 0;
    centerPeriod();
    return () => {
      observer.disconnect();
      r.removeEventListener('scroll', update);
      r.removeEventListener('wheel', wheel);
    };
  }, [period, !!children, counts]);
  function move(d) {
    const rail = ref.current;
    const bounds = rail.getBoundingClientRect();
    const buttons = Array.from(rail.children);
    if (d < 0) buttons.reverse();
    // Start the next group with the first partly visible label.
    for (const button of buttons) {
      const rect = button.getBoundingClientRect();
      if (d > 0 && rect.right > bounds.right + 1 && rect.left > bounds.left + 1) {
        rail.scrollLeft += rect.left - bounds.left;
        return;
      }
      if (d < 0 && rect.left < bounds.left - 1 && rect.right < bounds.right - 1) {
        rail.scrollLeft += rect.right - bounds.right;
        return;
      }
    }
    rail.scrollLeft += d * rail.clientWidth;
  }
  return (
    <div
      id="timebar"
      role="group"
      aria-label={children ? 'Прогулка' : 'Период съёмки'}
      className={children ? 'onWalk' : scroll.compact ? 'compactBar' : ''}
    >
      {children || (
        <>
          <button data-period="0" aria-pressed={!period} id="all" onClick={() => setPeriod(0)}>
            Все годы
          </button>
          <Button
            id="railPrev"
            className="scrollYears"
            name="chevron-left"
            label="Ранние периоды"
            disabled={scroll.start}
            onClick={() => move(-1)}
          />
          <div id="rail" ref={ref}>
            {periods.slice(1).map((text, i) => counts && !counts[i + 1] ? null : (
              <button
                key={text}
                data-period={i + 1}
                title={counts ? text + ' · Снимков ' + counts[i + 1] : undefined}
                aria-pressed={i + 1 === period}
                onClick={() => setPeriod(i + 1)}
              >
                {text}
                {counts && <small className="storyCount">{counts[i + 1]}</small>}
              </button>
            ))}
          </div>
          <Button
            id="railNext"
            className="scrollYears"
            name="chevron-right"
            label="Поздние периоды"
            disabled={scroll.end}
            onClick={() => move(1)}
          />
        </>
      )}
    </div>
  );
}
export function Reading({ items }) {
  return items.length ? (
    <div className="externalList">
      <h3>Фотографии в других архивах</h3>
      {items.map(([id, n, title, url], i) => (
        <Link key={i} url={archiveUrl(url)}>
          {title} ·{' '}
          {url.startsWith('https://commons.wikimedia.org/')
            ? 'Викисклад'
            : url.startsWith('https:')
              ? 'PastVu'
              : 'Фотохронограф'}
        </Link>
      ))}
    </div>
  ) : null;
}
let wiki;
onPilot(() => {
  wiki = cat.filter((o) => o.hasPicture);
});
function Wiki({ items, area, kind, pairsOnly, set, offset }) {
  const { show } = useApp();
  const move = offset => set({ offset });
  return (
    <section id="wikiIndex">
      <div className="wikiFilters">
        <Select
          id="wikiArea"
          label="Территория"
          options={[
            ['', 'Вся область'],
            ['city', 'Воронеж'],
            ['region', 'Вне Воронежа'],
            ...uniq(wiki.filter((o) => o.area === city), 'district').map((n) => [n, 'Воронеж · ' + areaLabel(n)]),
            ...uniq(wiki.filter((o) => o.area !== city), 'district').map((n) => [n, areaLabel(n)]),
          ]}
          value={area}
          change={(a) => set({ area: a })}
        />
        <Select
          id="wikiKind"
          label="Вид объекта"
          placeholder="Все типы мест"
          value={kind}
          options={uniq(wiki, 'placeType')}
          change={(k) => set({ kind: k })}
        />
        <button id="paired" title="Снимки до 1990 года и с 2000 года" aria-pressed={pairsOnly} onClick={() => set({ pairsOnly: !pairsOnly })}>
          Тогда и сейчас
        </button>
      </div>
      {pairsOnly && <p>У каждого места есть снимки до 1990 года и с 2000 года. Ракурсы могут отличаться.</p>}
      <div id="wikiRows">
        {items.slice(offset, offset + 30).map((o) => (
          <article key={o.id}>
            <button
              className="withImage"
              data-openobj={o.id}
              onClick={() => show('record', { id: o.id, startPhotos: pairsOnly })}
            >
              <ListPhoto src={o.preview.src} />
              <strong>{o.title}</strong>
              {o.exhibitLabel && <span>{o.exhibitLabel}</span>}
              <span>
                {[o.town || areaLabel(o.area), o.address || (o.town || o.area === city ? areaLabel(o.district) : null)].filter(Boolean).join(' · ')}
              </span>
            </button>
            <div className="hsource">
              <PhotoCredit {...o.preview} />
            </div>
          </article>
        ))}
      </div>
      {items.length > 30 && (
        <div id="wikiPages">
          <button id="wikiPrev" disabled={!offset} onClick={() => move(offset - 30)}>
            ← Назад
          </button>
          <Select
            id="wikiPage"
            label="Страница"
            value={offset}
            change={(v) => move(+v)}
            options={Array.from({ length: Math.ceil(items.length / 30) }, (_, i) => [
              i * 30,
              i * 30 + 1 + '–' + Math.min(i * 30 + 30, items.length) + ' из ' + items.length,
            ])}
          />
          <button id="wikiNext" disabled={offset + 30 >= items.length} onClick={() => move(offset + 30)}>
            Далее →
          </button>
        </div>
      )}
    </section>
  );
}
function ArchiveTop() {
  const [visible, setVisible] = useState(false);
  const button = useRef(null);
  useLayoutEffect(() => {
    const el = button.current;
    const gallery = el.closest('#gallery');
    const sync = () => {
      setVisible(gallery.scrollTop >= gallery.clientHeight);
    };
    sync();
    gallery.addEventListener('scroll', sync, { passive: true });
    return () => gallery.removeEventListener('scroll', sync);
  }, []);
  return (
    <button className="archiveTop" ref={button} hidden={!visible} aria-label="К началу фотоархива"
      onClick={e => {
        e.currentTarget.closest('#gallery').scrollTop = 0;
        document.getElementById('heading').focus({ preventScroll: true });
      }}>
      <Icon name="chevron-left" />
    </button>
  );
}

export function Gallery({ position }) {
  const { period, setPeriod, show, gallery, setGallery, openMap } = useApp();
  const { tab = 'frames', pairsOnly = false, sort = 'asc', area = '', kind = '' } = gallery;
  const q = gallery.query || '';
  useLayoutEffect(() => {
    const el = document.getElementById('gallery');
    const saved = position.current;
    // Restore the same item even if the grid changed columns while away.
    if (saved?.gallery === gallery && saved.period === period) {
      const item = el.querySelectorAll('#grid article, #wikiRows article')[saved.index];
      el.scrollTop = item ? item.getBoundingClientRect().top - el.getBoundingClientRect().top - saved.y : saved.top;
    } else el.scrollTop = 0;
    return () => {
      const top = el.scrollTop;
      position.current = null;
      if (!top) return;
      const edge = el.getBoundingClientRect().top;
      const items = el.querySelectorAll('#grid article, #wikiRows article');
      const index = Array.from(items).findIndex(item => item.getBoundingClientRect().bottom > edge);
      const y = index < 0 ? 0 : items[index].getBoundingClientRect().top - edge;
      position.current = { gallery, period, top, index, y };
    };
  }, [position, period, gallery]);
  const isWiki = tab === 'wiki',
    frames = tab === 'frames';
  function set(patch) {
    setGallery((old) => ({ ...old, offset: 0, ...patch }));
    document.getElementById('gallery').scrollTop = 0;
  }
  const words = lite(q).split(' '),
    match = (t) => words.every((w) => t.includes(w));
  const seen = new Set();
  let rows = isWiki
    ? wiki.filter(
        (o) =>
          (!pairsOnly || o.pair) &&
          (!kind || o.placeType === kind) &&
          (!area ||
            (area === 'city'
              ? o.area === city
              : area === 'region'
                ? o.area !== city
                : o.district === area)) &&
          match(dataIndex.get(o) + ' ' + lite([o.image, o.streetAliases].join(' ')))
      )
    : (frames ? storyFrames.concat(extraFrames) : storyFrames).filter(({ p, f }) => {
        if ((period && f[1] !== period) || (!frames && seen.has(p.id))) return false;
        if (
          !match(
            lite(
              [
                p.title,
                p.address,
                p.lead,
                f[2],
                f[3],
                f[6],
                material(f),
                p.record ? f[4].author : credits[f[0]]?.[0],
                periods[f[1]],
              ].join(' ')
            )
          )
        )
          return false;
        seen.add(p.id);
        return true;
      });
  if (frames) rows.sort((a, b) => (yearKey(a.f) - yearKey(b.f)) * (sort === 'asc' ? 1 : -1));
  const total = isWiki ? wiki.length : frames ? storyFrames.length + extraFrames.length : stories.length;
  const firstStory = !isWiki && rows.find(row => !row.extra);
  function openTile(p, f, i, extra) {
    if (extra) return show('extra', { f });
    if (!p.record) return show('story', { p, i });
    if (!frames) return openMap('', p, i);
    const indices = p.frames.map((_, index) => index)
      .filter(index => !period || p.frames[index][1] === period);
    show('full', {
      title: p.title,
      start: indices.indexOf(i),
      views: indices.map(index => storyView(p, index)),
    });
  }
  function reset() {
    set({ pairsOnly: false, query: '', area: '', kind: '' });
    setPeriod(0);
  }
  return (
    <>
      <section id="gallery" className={isWiki ? 'wikiMode' : ''}>
        <div className="wrap">
          <div className="heading">
            <h2 id="heading" tabIndex={-1}>Фотоархив</h2>
            {firstStory && (
              <button id="storyMap" onClick={() => q ? openMap('', firstStory.p, firstStory.i) : openMap()}>
                <Icon name="map" /> Фотоистории на карте
              </button>
            )}
            <SearchBox
              id="query"
              label={isWiki ? 'Место, адрес или номер' : 'Место, год или автор'}
              value={q}
              change={(v) => set({ query: v })}
            />
          </div>
          <div className="galleryTools">
            <div id="catalogSwitch">
              {[
                ['frames', 'По годам'],
                ['places', 'Фотоистории'],
                ['wiki', 'Места с фото'],
              ].map(([id, t]) => (
                <button
                  key={id}
                  id={id === 'wiki' ? 'wikiTab' : undefined}
                  data-catalog={id}
                  aria-pressed={tab === id}
                  onClick={() => {
                    if (id === 'places' && period && !counts[period]) setPeriod(0);
                    set({ tab: id });
                  }}
                >
                  {t}
                  {id === 'wiki' && <span>{fmt(wiki.length)}</span>}
                </button>
              ))}
            </div>
            <span id="matchCount" role="status" hidden={rows.length === total}>
              Найдено {rows.length} из {total}
            </span>
            {(q || (isWiki ? area || kind || pairsOnly : period > 0)) && (
              <button id="wikiReset" onClick={reset}>
                Сбросить
              </button>
            )}
            {frames && (
              <Select
                id="sort"
                label="Сортировка"
                value={sort}
                change={(sort) => set({ sort })}
                options={[
                  ['asc', 'Сначала старые'],
                  ['desc', 'Сначала новые'],
                ]}
              />
            )}
          </div>
          {isWiki ? (
            <Wiki
              offset={gallery.offset || 0}
              pairsOnly={pairsOnly}
              items={rows}
              area={area}
              kind={kind}
              set={set}
            />
          ) : (
            <div id="grid">
              {rows.map(({ p, f, i, extra }) => (
                <article
                  key={extra ? "extra-" + f[0] : p.id + ":" + i}
                  className={'tile ' + (extra || [75, 77, 78].includes(f[0]) ? 'art' : '')}
                >
                  <button
                    data-read={p.id}
                    data-extra={extra ? f[0] : undefined}
                    onClick={() => openTile(p, f, i, extra)}
                  >
                    <ListPhoto src={p.record ? f[0] : photos[f[0]].url} alt={f[3]} />
                    <span className="tag">{f[2]}</span>
                    <h3>{p.title}</h3>
                    {!frames && <EraBadge value={(p.record || photoObjects.get(p.id))?.era} />}
                    <span className="caption">{frames ? (extra ? f[4] : f[3]) : p.address}</span>
                  </button>
                </article>
              ))}
            </div>
          )}
          {!rows.length && (!frames || q || !outside.some((r) => !period || r[1] === period)) && (
            <div className="empty">
              <h2>Совпадений нет</h2>
              <button className="primary" data-action="reset" onClick={reset}>
                Сбросить фильтры
              </button>
            </div>
          )}
          {frames && !q && (
            <div id="external">
              <Reading items={outside.filter((r) => !period || r[1] === period)} />
            </div>
          )}
        </div>
        <ArchiveTop />
      </section>
      {!isWiki && <Timeline counts={frames ? undefined : counts} />}
    </>
  );
}
