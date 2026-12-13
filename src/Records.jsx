import { useLayoutEffect, useRef } from 'react';
import {
  archiveData,
  regionData,
  areaLabel,
  city,
  settle,
  locKey,
  clarify,
  idMap,
  photos,
  places,
  descriptions,
  catalogueImages,
  catalogueSource,
  supplement,
  related,
  events,
  cat,
  lite,
} from './data';
import { useApp, Icon, Refs, Link, StoryLink, ObjectLink } from './ui';
import { paths } from './geometry';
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
          {x.objectId && <ObjectLink id={x.objectId}>Здание в каталоге</ObjectLink>}
          {x.places?.map((id) => (
            <StoryLink key={id} id={id} />
          ))}
        </div>
        <Refs items={x.sources} />
      </div>
    </article>
  );
}
export function Row({ x, section, atlas = false, history = false }) {
  const { go, show, locate } = useApp();
  if (section === 'events') return <Event x={x} />;
  if (section === 'catalog') {
    const place =
      x.area === city
        ? 'Воронеж · ' + x.district + ' район'
        : [areaLabel(x.area), x.town !== x.area && x.town].filter(Boolean).join(' · ');
    const detail = () => show('record', { id: x.id });
    const img =
      x.photo != null
        ? photos[places[x.photo].frames[0][0]].url
        : catalogueImages[x.image] || x.views[0]?.src;
    const date = [
      x.era && x.era + ' период',
      x.year || 'Без датировки',
      x.pair && 'Тогда и позже',
      x.lost && 'Утрачен',
      x.photo != null ? 'Фотоистория' : img && 'Снимок',
      supplement.notes[x.id] && 'Описание',
    ]
      .filter(Boolean)
      .join(' · ');
    if (atlas)
      return (
        <div className="placeRow">
          <button className="placeDetails" data-rid={x.id} onClick={detail}>
            {img && <img loading="lazy" src={img} alt="" />}
            <span>
              <small>{place}</small>
              <strong>{x.title}</strong>
              <span>{x.address || x.kind}</span>
              <small className="placeDate">{date}</small>
            </span>
          </button>
          {x.pos ? (
            <button
              className="placePin"
              data-showpoint={x.id}
              aria-label={'На карте — ' + x.title}
              onClick={() => locate(x)}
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
          <span>{x.address || x.kind}</span>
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
          <button data-go="catalog" onClick={() => jump('catalog', x.name)}>
            Наследие · {x.count}
          </button>
          <button data-go="events" onClick={() => jump('events', x.name)}>
            Хроника · {x.nd}
          </button>
          {x.name === city ? (
            <button onClick={() => go('map')}>Фотоистории</button>
          ) : (
            <button onClick={() => jump('local', x.name)}>Места · {x.ns}</button>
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
            <button data-place={n} onClick={() => jump('catalog', a, { town: n })}>
              Наследие · {count}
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
        <p>{x.description}</p>
        <div className="rgActions">
          <Link url={x.url}>{x.org}</Link>
        </div>
        <small>{x.access}</small>
      </article>
    );
  return (
    <article className="rgEntry renameEntry">
      <small>
        {[x.date, x.kind, areaLabel(x.area), x.place !== x.area && x.place].filter(Boolean).join(' · ')}
      </small>
      <h3>{[x.before, x.after].filter(Boolean).join(' → ')}</h3>
      <p>{x.note}</p>
      {x.place === city &&
        x.after &&
        cat.some((o) => o.area === city && lite(o.address).includes(lite(x.after))) && (
          <div className="rgActions">
            <button data-oldaddr={x.after} onClick={() => jump('catalog', city, { q: x.after })}>
              Объекты на улице →
            </button>
          </div>
        )}
      <Refs items={x.sources} />
    </article>
  );
}
function MiniMap({ o }) {
  const ref = useRef();
  useLayoutEffect(() => {
    if (!ref.current) return;
    const g = ref.current.getContext('2d'),
      [x, y] = o.pos;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#eee8d8';
    g.fillRect(0, 0, 1200, 460);
    g.translate(600, 230);
    g.save();
    g.scale(0.72, 0.72);
    g.translate(-(x - 3584) * 64, -(y - 7936) * 64);
    for (let i = 1; i <= 3; i++) {
      g.fillStyle = ['', '#c7ceaa', '#adc9cc', '#d7cdb8'][i];
      g.fill(paths[i]);
    }
    for (let i = 4; i < 9; i++) {
      g.lineWidth = [2, 6, 16, 24, 30][i - 4];
      g.strokeStyle = i === 4 ? '#b4a694' : '#fffcf3';
      g.stroke(paths[i]);
    }
    g.restore();
    g.fillStyle = '#a43b29';
    g.lineWidth = 7;
    g.strokeStyle = '#fff';
    g.beginPath();
    g.arc(0, 0, 17, 0, 2 * Math.PI);
    g.fill();
    g.stroke();
  }, [o]);
  const [x, y] = o.pos;
  if (x < 3470 || x > 3762 || y < 7752 || y > 8120) return null;
  return (
    <>
      <canvas id="histMap" width="1200" height="460" ref={ref} aria-label="Расположение объекта" />
      <small>
        © <Link url="https://www.openstreetmap.org/copyright">OpenStreetMap</Link> · OpenFreeMap
      </small>
    </>
  );
}
export function Record({ id }) {
  const { show, locate } = useApp(),
    o = idMap.get(id);
  const [name, url] = archiveData.editions[o.src] || regionData.editions[o.src];
  const m = supplement.meta[o.image],
    img = catalogueImages[o.image],
    extra = supplement.extra.find((f) => f[5] === id);
  return (
    <section className="hdetail">
      <div className="etop">
        {o.kind} · {areaLabel(o.district)}
      </div>
      <h2>{o.title}</h2>
      {o.era && (
        <p className="periodMark" data-era={o.era}>
          {o.era} период · {o.year}
          <small>По первой датировке каталога. Для памятников это может быть дата события.</small>
        </p>
      )}
      <p className="description">{descriptions[id].slice(o.title.length + 3)}</p>
      {o.note && !descriptions[id].includes(o.note) && <p className="hFlag">{o.note}</p>}
      <div className="hphotos">
        {o.pos && (
          <button data-showpoint={id} onClick={() => locate(o)}>
            <Icon name="map-pin" />
            На карте
          </button>
        )}
        {o.photo != null && <StoryLink id={o.photo} />}
      </div>
      {o.photo != null && (
        <div className="timeViews">
          {places[o.photo].frames
            .map((f, i) => ({ f, i }))
            .sort((a, b) => a.f[1] - b.f[1] || a.f[2].localeCompare(b.f[2]))
            .map(({ f, i }) => (
              <button key={i} onClick={() => show('story', { p: places[o.photo], i })}>
                <PictureInline f={f} />
                <strong>{f[2]}</strong> {f[3]}
              </button>
            ))}
        </div>
      )}
      {Boolean(o.views.length) && (
        <div className="timeViews">
          {o.views.map((v) => (
            <figure key={v.url}>
              <a href={v.url} target="_blank" rel="noreferrer">
                <img src={v.src} alt={v.title} />
                {v.date} · {v.title}
              </a>
              <figcaption>
                {v.author} · {v.terms ? <Link url={v.terms}>{v.license}</Link> : v.license}
              </figcaption>
            </figure>
          ))}
        </div>
      )}
      {!o.hasPicture && <p className="hFlag">В атласе пока нет изображений этого объекта.</p>}
      {extra && (
        <button className="extraPhoto" data-extra={extra[0]} onClick={() => show('extra', { f: extra })}>
          <PictureInline f={extra} />
          {extra[3]} · {extra[2]}
        </button>
      )}
      {img && (
        <>
          <strong>{o.shot || 'Дата снимка неизвестна'}</strong>
          <img className="catalogPhoto" src={img} alt={o.title} />
          {m?.[3] && <p>{m[3]}</p>}
          <p className="hsource">
            {m && (
              <>
                {m[0]} · <Link url={m[2]}>{m[1]}</Link> ·{' '}
              </>
            )}
            <Link url={catalogueSource(o)}>Открыть фото</Link>
          </p>
        </>
      )}
      {related[id]?.length > 0 && (
        <details className="linked">
          <summary>Связанные объекты · {related[id].length}</summary>
          <div className="hphotos">
            {related[id].map((k) => (
              <ObjectLink id={k} key={k}>
                {idMap.get(k).title}
              </ObjectLink>
            ))}
          </div>
        </details>
      )}
      {o.pos ? (
        <>
          <MiniMap o={o} />
          <p>
            <Link
              url={
                'https://www.openstreetmap.org/?mlat=' +
                o.lat +
                '&mlon=' +
                o.lon +
                '#map=17/' +
                o.lat +
                '/' +
                o.lon
              }
            >
              Карта OSM · {o.lat}, {o.lon}
            </Link>{' '}
            ·{' '}
            {o.precise === 'no'
              ? 'Приблизительно'
              : o.precise === 'yes'
                ? 'По данным каталога'
                : 'Точность не указана'}
          </p>
        </>
      ) : (
        <p>Координаты неизвестны или требуют проверки.</p>
      )}
      {events
        .filter((x) => x.objectId === id)
        .map((x, i) => (
          <div key={i}>
            <p>
              {x.date} · {x.title}
            </p>
            <p>{x.text}</p>
            <Refs items={x.sources} />
          </div>
        ))}
      <div className="extraRefs">
        {o.category && (
          <Link url={'https://commons.wikimedia.org/wiki/Category:' + encodeURIComponent(o.category)}>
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
      <p className="hsource">
        № {id} {o.reg && ' · ЕГРОКН по Викигиду ' + o.reg}
        <br />
        <Link url={url + '#' + id}>Викигид · {name}</Link> ·{' '}
        <Link url={archiveData.terms}>CC BY-SA 4.0</Link>
      </p>
    </section>
  );
}
function PictureInline({ f }) {
  return <img src={photos[f[0]].url} alt={f[3]} />;
}
