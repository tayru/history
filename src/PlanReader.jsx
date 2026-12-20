import { cityNames } from './cityEpochs.mjs';
import { planSet, planYear, planPath } from './planRegistry.mjs';
import { useState, useRef, useLayoutEffect } from 'react';
import archive from '../data/city-plans.json';
import { photos, cityScans } from './data';
import { mapLink } from './mapRoute.mjs';
import { Link } from './ui';
import './plan-reader.css';
const offline = location.protocol === 'file:';
const plans = [
  ...archive,
  {
    region: '36',
    city: 'Воронеж',
    year: 1910,
    title: 'План города',
    author: 'Автор неизвестен',
    license: 'Public domain',
    url: 'https://commons.wikimedia.org/wiki/File:Voronezh_plan_1910_2.jpg',
    note: 'В подробной карте можно совместить план с современными улицами.',
  },
].sort((a, b) => a.city.localeCompare(b.city, 'ru'));
export function planFor(id) {
  return plans.find((p) => p.region === id);
}
export const planLink = (id) => mapLink({ id, view: 'plans' });
function Sheet({ plan }) {
  const panel = useRef(),
    drag = useRef(),
    anchor = useRef();
  const [zoom, setZoom] = useState(1),
    [status, mark] = useState('loading');
  const src =
    plan.region === '36'
      ? offline
        ? photos?.[1910]?.url
        : '1910.jpg'
      : offline
        ? cityScans[plan.region]
        : planPath(plan.region);
  function scale(next, e) {
    const pane = panel.current,
      rect = pane.getBoundingClientRect();
    const x = e ? e.clientX - rect.left : pane.clientWidth / 2,
      y = e ? e.clientY - rect.top : pane.clientHeight / 2;
    anchor.current = { x, y, left: (pane.scrollLeft + x) / zoom, top: (pane.scrollTop + y) / zoom };
    setZoom(Math.max(1, Math.min(16, next)));
  }
  useLayoutEffect(() => {
    const a = anchor.current;
    if (a) panel.current.scrollTo(a.left * zoom - a.x, a.top * zoom - a.y);
  }, [zoom]);
  return (
    <div className="scanBox">
      <div
        className="scanSheet"
        ref={panel}
        tabIndex={0}
        role="region"
        aria-label="Исторический план. Для перемещения используйте стрелки"
        onDoubleClick={(e) => scale(zoom === 1 ? 3 : 1, e)}
        onKeyDown={(e) => {
          if (e.ctrlKey || e.metaKey) return;
          if (e.key === '+' || e.key === '=') scale(zoom * 2);
          if (e.key === '-') scale(zoom / 2);
          if (e.key === '0') scale(1);
        }}
        onPointerDown={(e) => {
          if (e.pointerType === 'touch' || e.button !== 0) return;
          const n = panel.current;
          n.setPointerCapture(e.pointerId);
          drag.current = [n.scrollLeft + e.clientX, n.scrollTop + e.clientY];
        }}
        onPointerMove={(e) => {
          if (drag.current && e.buttons === 1)
            panel.current.scrollTo(drag.current[0] - e.clientX, drag.current[1] - e.clientY);
        }}
        onLostPointerCapture={() => (drag.current = null)}
      >
        {status !== 'error' && (
          <img
            src={src}
            alt={plan.title + ' · ' + plan.year}
            draggable={false}
            style={{ width: zoom * 100 + '%', height: zoom * 100 + '%' }}
            onLoad={() => mark('ready')}
            onError={() => mark('error')}
          />
        )}
      </div>
      {status === 'ready' ? (
        <div className="scanZoom">
          <button disabled={zoom <= 1} onClick={() => scale(zoom / 2)} aria-label="Уменьшить план">
            −
          </button>
          <button onClick={() => scale(1)}>Весь план</button>
          <button disabled={zoom >= 16} onClick={() => scale(zoom * 2)} aria-label="Увеличить план">
            +
          </button>
        </div>
      ) : (
        <div role="status">
          {status === 'loading' ? (
            'Загрузка плана…'
          ) : (
            <>
              Не удалось загрузить план. <Link url={plan.url}>Открыть источник</Link>
            </>
          )}
        </div>
      )}
    </div>
  );
}
export function PlanReader({ route, change }) {
  const current = planFor(route.id) || planFor('77');
  const pick = (id) => change({ id, view: 'plans' });
  return (
    <div className="comparePage planReader">
      <aside className="pairList">
        <h2>Планы городов</h2>
        <select
          value={current.region}
          aria-label="Выберите план города"
          onChange={(e) => pick(e.target.value)}
        >
          {plans.map((p) => (
            <option key={p.region} value={p.region}>
              {p.city} · {p.year}
            </option>
          ))}
        </select>
        <div className="pairItems">
          {plans.map((p) => (
            <a
              href={planLink(p.region)}
              key={p.region}
              aria-current={current === p ? 'true' : undefined}
            >
              <strong>{p.city}</strong>
              <span>{p.year}</span>
            </a>
          ))}
        </div>
      </aside>
      <div className="scanMain">
        <div className="scanNav">
          <strong>
            {current.city} · {current.year}
          </strong>
          {cityNames[current.region] && (
            <a href={mapLink({ id: current.region, collection: 'city1900' })}>Как менялся город</a>
          )}
          <a href={mapLink({ id: current.region, collection: '1913' })}>Места к 1913 году</a>
          {planYear(current.region) && (
            <a
              href={mapLink({
                id: current.region,
                collection: planSet(current.region),
                sheet: 'split',
                amount: 50,
              })}
            >
              Наложить на карту
            </a>
          )}
          {current.region === '36' && <a href="?plans=1910&blend=split&amount=50">Наложить на карту</a>}
        </div>
        {current.image || current.region === '36' ? (
          <Sheet key={current.region} plan={current} />
        ) : (
          <div className="scanBox scanMissing">
            <div role="status">
              <h3>
                {current.title} · {current.year}
              </h3>
              <Link url={current.url}>Посмотреть план на Викискладе</Link>
            </div>
          </div>
        )}
        <footer>
          {current.note} {current.image && <Link url={current.image}>Оригинал</Link>}
          <br />
          <small>
            {current.author} · <Link url={current.url}>Викисклад</Link> ·{' '}
            {current.terms ? <Link url={current.terms}>{current.license}</Link> : current.license}
          </small>
        </footer>
      </div>
    </div>
  );
}
