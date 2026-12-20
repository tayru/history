import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Icon, Link, PhotoCredit } from './ui';
import { TimeLens } from './TimeLens';
import { cityPairs, walkPreview, lite } from './data';
import { mapLink, readRoute, regionName } from './mapRoute.mjs';
import { routes, pairs, forRegion, lengths } from './journeys.mjs';
import { Preview, picturesFor, registerPictures } from './EmpireGallery';
import './discovery.css';

const comparisons = location.protocol === 'file:' ? [...cityPairs, ...pairs] : [...pairs, ...cityPairs];
const link = (id, view, extra = {}) => mapLink({ id, view, ...extra });
export function pairFor(o) {
  return comparisons.find((p) => (p.reg && p.reg === o.reg) || (p.pilot && p.pilot === o.id));
}
function visit(e, change) {
  if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || e.button !== 0) return;
  e.preventDefault();
  change(readRoute(e.currentTarget.hash));
}
export function PairLink({ id, change }) {
  const local = forRegion(comparisons, id);
  if (!local.length) return null;
  return (
    <a className="pairJump" href={link(id, 'compare')} onClick={(e) => visit(e, change)}>
      <Icon name="columns-2" />
      Тогда и сейчас
    </a>
  );
}
export function Comparisons({ route, change }) {
  const selected = forRegion(comparisons, route.id);
  const pair = route.pair ? selected.find((p) => p.id === route.pair) : selected[0];
  const panel = useRef();
  useEffect(() => {
    panel.current?.scrollTo(0, 0);
  }, [pair]);
  const choose = (p) => change(readRoute(link(p.region, 'compare', { pair: p.id })));
  const localWalks = pair ? routes.filter((w) => w.city === pair.city && w.region === pair.region) : [];
  const cityWalk = localWalks.find((w) => w.stops.some((s) => s.reg === pair.reg)) || localWalks[0];
  const step = cityWalk ? cityWalk.stops.findIndex((s) => s.reg === pair.reg) + 1 : 0;
  const available =
    route.id === 'all'
      ? comparisons
      : [...selected, ...comparisons.filter((p) => p.region !== route.id)];
  return (
    <div className="comparePage">
      <aside className="pairList">
        <h2>Тогда и сейчас</h2>
        <select
          value={pair?.id || ''}
          aria-label="Город и место съёмки"
          onChange={(e) => choose(comparisons.find((p) => p.id === e.target.value))}
        >
          {!pair && <option value="">Выберите место</option>}
          {available.map((p) => (
            <option key={p.id} value={p.id}>
              {p.city} · {p.title}
            </option>
          ))}
        </select>
        <div className="pairItems">
          {available.map((p) => (
            <a
              key={p.id}
              aria-current={p === pair ? 'true' : undefined}
              href={link(p.region, 'compare', { pair: p.id })}
              onClick={(e) => visit(e, change)}
            >
              <small>{p.city}</small>
              <strong>{p.title}</strong>
              <span>
                {p.before.year} — {p.after.year}
              </span>
            </a>
          ))}
        </div>
      </aside>
      <div className="pairContent" ref={panel}>
        {pair ? (
          <>
            <div className="pairTop">
              <strong>{pair.city}</strong>
              {cityWalk && (
                <a
                  href={link(cityWalk.region, 'walks', { tour: cityWalk.id, step })}
                  onClick={(e) => visit(e, change)}
                >
                  <Icon name="footprints" />
                  Прогулка
                </a>
              )}
              {pair.reg ? (
                <a href={link(pair.region, 'map', { pin: pair.reg })} onClick={(e) => visit(e, change)}>
                  <Icon name="map-pin" />
                  На карте
                </a>
              ) : (
                <a href={pair.pilot ? '#place=' + pair.pilot : link(pair.region, 'map')}>
                  {pair.pilot ? 'Карточка места' : 'К карте региона'}
                </a>
              )}
            </div>
            <TimeLens pair={pair} />
          </>
        ) : (
          <p>Для этого места пока нет проверенной пары снимков. Выберите другую съёмку.</p>
        )}
      </div>
    </div>
  );
}

const stopsById = new Map(walkPreview.map(([id, pt]) => [id, { pt }]));
registerPictures(walkPreview, 2);
const byCity = [...routes].sort((a, b) => a.city.localeCompare(b.city, 'ru'));
const walkTerms = new Map(
  byCity.map((w) => [
    w.id,
    lite([w.city, w.title, regionName(w.region), ...w.stops.map((s) => s.title)].join(' ')),
  ])
);
export function WalkDirectory({ change }) {
  const [query, setQuery] = useState('');
  const words = lite(query).split(' ').filter(Boolean);
  const visible = words.length
    ? byCity.filter((w) => words.every((word) => walkTerms.get(w.id).includes(word)))
    : byCity;
  return (
    <section className="walkDirectory">
      <div className="walkOverview">
        <div className="walkHeading">
          <h2>Исторические прогулки</h2>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Поиск по прогулкам"
            placeholder="Город, регион или место"
            maxLength={100}
          />
        </div>
        <p role="status">
          {!words.length ? (
            <>
              {routes.length} маршрутов по {new Set(routes.map((o) => o.city)).size} городам. Расстояния
              указаны по прямой между остановками.
            </>
          ) : visible.length ? (
            <>Найдено маршрутов — {visible.length}</>
          ) : (
            'Совпадений нет. Попробуйте название города.'
          )}
        </p>
        <div className="walkIndex">
          {visible.map((w) => {
            const places = w.stops.map((o) => stopsById.get(o.reg));
            const metres = lengths(places).reduce((a, b) => a + b, 0);
            const photo = w.stops.map((o) => picturesFor(o.reg)?.[0]).find(Boolean);
            return (
              <article key={w.id}>
                <a href={link(w.region, 'walks', { tour: w.id })} onClick={(e) => visit(e, change)}>
                  <div className="walkCardInfo">
                    <span>{w.city}</span>
                    <h3>{w.title}</h3>
                    <p>{w.intro}</p>
                    <small>
                      {w.stops.length} {w.stops.length === 5 ? 'остановок' : 'остановки'} · {metres} м{' '}
                      <Icon name="arrow-right" />
                    </small>
                  </div>
                  {photo && <Preview p={photo} />}
                </a>
                {photo && (
                  <div className="routeCredit">
                    <PhotoCredit credit={[photo.author, photo.license, photo.terms]} url={photo.url} />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
export function WalkPanel({ walk, route, change, step, onStep, detail }) {
  const current = walk?.stops[step];
  const item = walk?.points[step];
  const photo = item && picturesFor(item.reg)?.[0];
  const ds = walk ? lengths(walk.points) : [];
  const localPairs = walk
    ? comparisons.filter((p) => p.region === walk.region && p.city === walk.city)
    : [];
  const sibling =
    localPairs.find((p) => p.reg === current?.reg) ||
    localPairs.find((p) => walk.stops.some((s) => s.reg === p.reg)) ||
    localPairs[0];
  const ref = useRef(null);
  const previous = useRef();
  useLayoutEffect(() => {
    const changed = previous.current === walk?.id;
    previous.current = walk?.id;
    if (!ref.current) return;
    if (changed || step > 0) {
      ref.current.querySelector('article')?.scrollIntoView({ block: 'start' });
    } else {
      ref.current.scrollTop = 0;
    }
  }, [step, walk?.id]);
  return (
    <section className="walkingGuide">
      <div className="walkChooser">
        <label className="walkPicker">
          <span>{walk?.city || regionName(route.id)}</span>
          <Icon name="chevron-right" />
          <select
            value={walk?.id || ''}
            aria-label="Выбрать прогулку"
            onChange={(e) => {
              const w = routes.find((w) => w.id === e.target.value);
              if (w) change(readRoute(link(w.region, 'walks', { tour: w.id })));
            }}
          >
            {(!walk || walk.local) && (
              <option value={walk?.id || ''}>{walk?.title || 'Выберите город'}</option>
            )}
            {byCity.map((w) => (
              <option value={w.id} key={w.id}>
                {w.city} · {w.title}
              </option>
            ))}
          </select>
        </label>
        <a href={link('all', 'walks')} onClick={(e) => visit(e, change)}>
          Все прогулки
        </a>
      </div>
      {!walk ? (
        <div className="journeyText">
          <p>Здесь пока нет трёх близких мест с проверенными координатами.</p>
          <h3>Прогулки в других городах</h3>
          {byCity.map((w) => (
            <p key={w.id}>
              <a href={link(w.region, 'walks', { tour: w.id })}>
                {w.city} · {w.title}
              </a>
            </p>
          ))}
        </div>
      ) : (
        <>
          <div className="journeyText" ref={ref}>
            <h2>{walk.title}</h2>
            <p>{walk.intro}</p>
            <div className="walkMeta">
              {walk.stops.length} {walk.stops.length === 5 ? 'остановок' : 'остановки'} ·{' '}
              {ds.reduce((a, b) => a + b, 0)} м по прямым отрезкам
            </div>
            <ol className="walkStops">
              {walk.stops.map((o, i) => (
                <li key={o.reg}>
                  <button
                    className="walkStop"
                    aria-current={i === step ? 'step' : undefined}
                    onClick={() => onStep(i)}
                  >
                    <span>{i + 1}</span>
                    <b>{o.title}</b>
                  </button>
                </li>
              ))}
            </ol>
            <article aria-live="polite">
              {photo && (
                <figure>
                  <button
                    className="stopPhoto"
                    aria-label={'Карточка · ' + current.title}
                    onClick={() => detail(item)}
                  >
                    <Preview p={photo} />
                  </button>
                  <figcaption>
                    <PhotoCredit credit={[photo.author, photo.license, photo.terms]} url={photo.url} />
                  </figcaption>
                </figure>
              )}
              <h3>{current.title}</h3>
              <p>{current.story}</p>
              <div className="walkSource">
                <Link url={current.url}>{current.source}</Link>
              </div>
              <button className="stopOpen" onClick={() => detail(item)}>
                Карточка места <Icon name="arrow-right" />
              </button>
            </article>
            {sibling && (
              <a
                className="walkPair"
                href={link(sibling.region, 'compare', { pair: sibling.id })}
                onClick={(e) => visit(e, change)}
              >
                Тогда и сейчас · {sibling.city}
              </a>
            )}
            <small>Линии соединяют точки на карте. Переходы улиц и входы в здания не проверены.</small>
          </div>
          <div className="walkMove">
            <button aria-label="Предыдущая остановка" disabled={!step} onClick={() => onStep(step - 1)}>
              <Icon name="chevron-left" />
            </button>
            <span>
              {step + 1} из {walk.stops.length}
            </span>
            {step + 1 < walk.stops.length ? (
              <button onClick={() => onStep(step + 1)}>
                Дальше <Icon name="arrow-right" />
              </button>
            ) : (
              <a href={link(walk.region, 'map')} onClick={(e) => visit(e, change)}>
                К карте региона
              </a>
            )}
          </div>
        </>
      )}
    </section>
  );
}
