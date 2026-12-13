import { useLayoutEffect, useRef, useState } from 'react';
import {
  periods,
  cat,
  city,
  catalogueSource,
  catalogueImages,
  areaLabel,
  allFrames,
  extraFrames,
  places,
  credits,
  outside,
  archiveUrl,
  yearKey,
  material,
  lite,
  uniq,
  supplement,
  dataIndex,
} from './data';
import { useApp, Icon, Button, Select, Link, Picture, Save, SearchBox } from './ui';
export function Timeline({ children }) {
  const { period, setPeriod } = useApp();
  const ref = useRef(),
    [scroll, setScroll] = useState({});
  useLayoutEffect(() => {
    const r = ref.current;
    if (!r) return;
    function update() {
      setScroll({
        compact: r.scrollWidth > r.clientWidth + 1 || innerWidth < 1240,
        start: r.scrollLeft < 2,
        end: r.scrollLeft + r.clientWidth >= r.scrollWidth - 2,
      });
    }
    function wheel(e) {
      if (r.scrollWidth > r.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        r.scrollLeft += e.deltaY;
      }
    }
    const observer = new ResizeObserver(update);
    observer.observe(r);
    r.addEventListener('scroll', update);
    r.addEventListener('wheel', wheel, { passive: false });
    const el = r.children[period - 1];
    r.scrollLeft = el ? el.offsetLeft - r.offsetLeft - (r.clientWidth - el.offsetWidth) / 2 : 0;
    update();
    return () => {
      observer.disconnect();
      r.removeEventListener('scroll', update);
      r.removeEventListener('wheel', wheel);
    };
  }, [period, !!children]);
  function move(d) {
    ref.current.scrollBy({ left: d * ref.current.clientWidth * 0.77 });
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
            {periods.slice(1).map((text, i) => (
              <button
                key={text}
                data-period={i + 1}
                aria-pressed={i + 1 === period}
                onClick={() => setPeriod(i + 1)}
              >
                {text}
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
          {title} · {url.startsWith('https:') ? 'PastVu' : 'Фотохронограф'}
        </Link>
      ))}
    </div>
  ) : null;
}
const wiki = cat.filter((o) => o.image);
function Wiki({ items, area, kind, set }) {
  const { show } = useApp(),
    [offset, page] = useState(0);
  const move = (i) => {
    page(i);
    document.getElementById('gallery').scrollTop = 0;
  };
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
            ...uniq(wiki, 'district').map((n) => [n, areaLabel(n)]),
          ]}
          value={area}
          change={(a) => set({ area: a })}
        />
        <Select
          id="wikiKind"
          label="Вид объекта"
          placeholder="Все виды"
          value={kind}
          options={uniq(wiki, 'kind')}
          change={(k) => set({ kind: k })}
        />
      </div>
      <p>
        Снимки доступны без интернета. Датировка относится к объекту. Оригиналы открываются на Викискладе
        или в Викигиде.
      </p>
      <div id="wikiRows">
        {items.slice(offset, offset + 30).map((o) => (
          <div key={o.id}>
            <button
              className="withImage"
              data-openobj={o.id}
              onClick={() => show('record', { id: o.id })}
            >
              <img loading="lazy" src={catalogueImages[o.image]} alt="" />
              <strong>{o.title}</strong>
              <span>
                {[o.town ?? city, areaLabel(o.district), o.address].filter(Boolean).join(' · ')}
              </span>
              <small>
                {o.kind} · {o.year}
              </small>
              <small>{supplement.meta[o.image]?.slice(0, 2).join(' · ')}</small>
            </button>
            <Link url={catalogueSource(o)}>Фото</Link>
          </div>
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
export function Gallery({ favorites }) {
  const { period, setPeriod, saved, show, go, gallery, setGallery } = useApp();
  const { tab = 'frames', sort = 'asc', area = '', kind = '' } = gallery;
  const qkey = favorites ? 'savedQuery' : 'query',
    q = gallery[qkey] || '';
  const isWiki = !favorites && tab === 'wiki',
    frames = !favorites && tab === 'frames';
  function set(patch) {
    setGallery((old) => ({ ...old, ...patch }));
    document.getElementById('gallery').scrollTop = 0;
  }
  const words = lite(q).split(' '),
    match = (t) => words.every((w) => t.includes(w));
  const seen = new Set();
  let rows = isWiki
    ? wiki.filter(
        (o) =>
          (!kind || o.kind === kind) &&
          (!area ||
            (area === 'city'
              ? o.area === city
              : area === 'region'
                ? o.area !== city
                : o.district === area)) &&
          match(dataIndex.get(o) + ' ' + lite(o.image))
      )
    : (frames ? allFrames.concat(extraFrames) : allFrames).filter(({ p, f }) => {
        if (
          (period && f[1] !== period) ||
          (favorites && !saved.has(p.id)) ||
          (!frames && seen.has(p.id))
        )
          return false;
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
                credits[f[0]]?.[0],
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
  const total = isWiki
    ? wiki.length
    : frames
      ? allFrames.length + extraFrames.length
      : favorites
        ? saved.size
        : places.length;
  function reset() {
    set({ [qkey]: '', area: '', kind: '' });
    setPeriod(0);
    if (favorites && !saved.size) go('photos');
  }
  return (
    <>
      <section id="gallery" className={isWiki ? 'wikiMode' : ''}>
        <div className="wrap">
          <div className="heading">
            <h2 id="heading">{favorites ? 'Избранное' : 'Галерея'}</h2>
            <SearchBox
              id="query"
              label={isWiki ? 'Место, адрес или номер' : 'Место, год или автор'}
              value={q}
              change={(v) => set({ [qkey]: v })}
            />
          </div>
          <div className="galleryTools">
            <div id="catalogSwitch" hidden={favorites}>
              {[
                ['frames', 'По годам'],
                ['places', 'По местам'],
                ['wiki', 'Викисклад'],
              ].map(([id, t]) => (
                <button
                  key={id}
                  id={id === 'wiki' ? 'wikiTab' : undefined}
                  data-catalog={id}
                  aria-pressed={tab === id}
                  onClick={() => set({ tab: id })}
                >
                  {t}
                  {id === 'wiki' && <span>{wiki.length}</span>}
                </button>
              ))}
            </div>
            <span id="matchCount" hidden={rows.length === total}>
              Найдено {rows.length} из {total}
            </span>
            {isWiki && (q || area || kind) && (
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
            <Wiki key={JSON.stringify([q, area, kind])} items={rows} area={area} kind={kind} set={set} />
          ) : (
            <div id="grid">
              {rows.map(({ p, f, i, extra }) => (
                <article
                  key={f[0]}
                  className={'tile ' + (extra || [75, 77, 78].includes(f[0]) ? 'art' : '')}
                >
                  <button
                    data-read={p.id}
                    data-extra={extra ? f[0] : undefined}
                    onClick={() => (extra ? show('extra', { f }) : show('story', { p, i }))}
                  >
                    <Picture f={f} />
                    <span className="tag">{f[2]}</span>
                    <h3>{p.title}</h3>
                    <span className="caption">{frames ? (extra ? f[4] : f[3]) : p.address}</span>
                  </button>
                  {!extra && <Save p={p} />}
                </article>
              ))}
            </div>
          )}
          {!rows.length && (
            <div className="empty">
              <h2>{favorites && !saved.size ? 'В избранном пока пусто' : 'Совпадений нет'}</h2>
              <button className="primary" data-action="reset" onClick={reset}>
                {favorites && !saved.size ? 'Открыть галерею' : 'Сбросить фильтры'}
              </button>
            </div>
          )}
          {!favorites && !isWiki && !q && (
            <div id="external">
              <Reading items={outside.filter((r) => !period || r[1] === period)} />
            </div>
          )}
        </div>
      </section>
      {!isWiki && <Timeline />}
    </>
  );
}
