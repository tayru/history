import { imperialPin, eras } from './eras';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  places,
  photoObjects,
  routeHints,
  routeStops,
  photos,
  planSheets,
  pairs,
  details,
  material,
} from './data';
import { mountCity } from './cityMap';
import { useApp, Icon, Picture, Button, Link } from './ui';
import { EraBadge } from './Era';
import { Compass } from './Brand';
import { Timeline } from './Gallery';

function Plans({ open, close, plan, setPlan, alpha, setAlpha, hidden, setHidden, walking }) {
  const { show } = useApp();
  return (
    <div id="plans" hidden={!open}>
      <div className="row">
        <h3>План города</h3>
        <Button id="planClose" name="x" label="Закрыть панель" onClick={close} />
      </div>
      <div className="planChoices">
        {[0, 1871, 1910].map((y) => (
          <button
            key={y}
            data-plan={y}
            aria-pressed={plan === y}
            onClick={() => {
              setPlan(y);
              if (!y) setHidden(false);
            }}
          >
            {y || 'Сегодня'}
          </button>
        ))}
      </div>
      {!!plan && (
        <div id="planSettings">
          <label htmlFor="opacity">
            Видимость плана <output id="opacityValue">{alpha}%</output>
          </label>
          <input
            id="opacity"
            type="range"
            min="0"
            max="100"
            value={alpha}
            onChange={(e) => setAlpha(+e.target.value)}
          />
          {!walking && (
            <label id="pinSwitch">
              <input
                type="checkbox"
                id="hidePins"
                checked={hidden}
                onChange={(e) => setHidden(e.target.checked)}
              />
              Скрыть фото и метки
            </label>
          )}
          <p id="sheetNote">План совмещён по улицам центра. У реки и на окраинах возможны смещения.</p>
          <button id="sheetFull" onClick={() => show('sheet', { year: plan })}>
            <Icon name="maximize-2" /> Весь план {plan}
          </button>
          <Link url={photos[plan].source}>{planSheets[plan].name}</Link>
        </div>
      )}
      <button id="scheme" onClick={() => show('sheet', { year: 1989 })}>
        <img id="schemeThumb" src={photos[1989].url} alt="" />
        <span>
          <strong>Транспорт · 1989</strong>
          <small>Схема маршрутов</small>
        </span>
        <Icon name="maximize-2" />
      </button>
    </div>
  );
}
export function City() {
  const { go, period, show, location, select, walk, stack } = useApp();
  const root = useRef(),
    view = useRef(),
    prev = useRef(period);
  const [panel, setPanel] = useState(location.action === 'plans'),
    [plan, setPlan] = useState(0),
    [alpha, setAlpha] = useState(72),
    [hidden, setHidden] = useState(false),
    [folded, setFolded] = useState(false);
  const walking = location.walking;
  const list = walking
    ? routeStops
    : places.filter((p) => !period || p.frames.some((f) => f[1] === period));
  const first = (p) =>
    Math.max(
      0,
      p.frames.findIndex((f) => f[1] === period)
    );
  const p = list.includes(location.p) ? location.p : list[0],
    pos = list.indexOf(p);
  const i =
    location.p === p && (!period || p.frames[location.i]?.[1] === period) ? location.i : first(p);
  const f = p.frames[i];
  function choose(x) {
    setHidden(false);
    setFolded(false);
    walking ? walk(routeStops.indexOf(x)) : select(x, first(x));
  }
  const step = (d) =>
    choose(
      list[
        walking ? Math.max(0, Math.min(list.length - 1, pos + d)) : (pos + d + list.length) % list.length
      ]
    );
  useLayoutEffect(() => {
    const changed = prev.current !== period;
    prev.current = period;
    const dispose = mountCity(root.current, {
      current: p,
      list,
      walking,
      plan,
      alpha: alpha / 100,
      view: changed ? null : view.current,
      fitAll: changed && !!period,
    });
    return () => {
      view.current = dispose();
    };
  }, [p, i, period, walking, plan, alpha, folded, hidden, panel]);
  useEffect(() => {
    setHidden(false);
    setFolded(false);
  }, [location, period]);
  useEffect(() => {
    function keys(e) {
      if (stack.length || e.target.matches('input,select,textarea,canvas') || e.ctrlKey || e.altKey)
        return;
      if (e.key === 'Escape') setPanel(false);
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    }
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  });
  return (
    <>
      <section
        id="mapView"
        className={walking ? 'touring' : ''}
        ref={root}
        onPointerDown={(e) => {
          if (!e.target.closest('#mapActions')) setPanel(false);
        }}
      >
        <canvas
          id="canvas"
          tabIndex={0}
          aria-label="Карта Воронежа. Стрелки перемещают карту, плюс и минус меняют масштаб."
        />
        <div id="pins" style={{ '--imperialPin': imperialPin }} hidden={hidden}>
          {list.map((x, j) => (
            <button
              className="pin"
              data-era={photoObjects.get(x.id)?.era}
              key={x.id}
              aria-label={[x.title, photoObjects.get(x.id)?.era && eras[photoObjects.get(x.id).era].name]
                .filter(Boolean)
                .join(' · ')}
              aria-pressed={x === p}
              onClick={() => choose(x)}
            >
              <Picture f={x === p ? f : x.frames[first(x)]} />
              <span>
                {x.title}
                {photoObjects.get(x.id)?.era && ' · ' + eras[photoObjects.get(x.id).era].name}
              </span>
              {walking && <em>{j + 1}</em>}
            </button>
          ))}
        </div>
        <div id="mapActions">
          <div className="actionBar">
            <button className="backAtlas" data-nav="atlas" onClick={() => go('atlas')}>
              <Icon name="chevron-left" />
              Все места
            </button>
            <button
              id="layers"
              aria-expanded={panel}
              aria-controls="plans"
              className={plan ? 'on' : ''}
              onClick={() => setPanel(!panel)}
            >
              <Icon name="layers" />
              <span id="planLabel">{plan ? 'План ' + plan : 'Старые планы'}</span>
            </button>
            <button
              id="walk"
              className={walking ? 'on' : ''}
              onClick={() => {
                setPanel(false);
                show('walk');
              }}
            >
              <Icon name="footprints" />
              {walking ? 'Остановки' : 'Прогулка'}
            </button>
          </div>
          <Plans
            open={panel}
            close={() => setPanel(false)}
            {...{ plan, setPlan, alpha, setAlpha, hidden, setHidden, walking }}
          />
        </div>
        <div className="tools">
          <Compass />
          <div className="zoom">
            <Button name="plus" id="plus" label="Приблизить" />
            <Button name="minus" id="minus" label="Отдалить" />
          </div>
          <Button id="home" name="scan" label="Показать все места" />
        </div>
        <aside id="card" hidden={hidden || folded} aria-label="Выбранная история">
          <div className={'hero ' + ([75, 77, 78].includes(f[0]) ? 'art' : '')}>
            <button data-action="expand" onClick={() => show('full', { f })}>
              <Picture f={f} />
            </button>
            <Button
              className="round close"
              name="x"
              label="Свернуть карточку"
              data-action="hide"
              onClick={() => setFolded(true)}
            />
          </div>
          <div className="copy">
            <span className="tag">
              {f[2]}
              {[72, 75, 77, 78].includes(f[0]) ? ', ' + material(f) : ''}
            </span>
            <h2>{p.title}</h2>
            {photoObjects.get(p.id)?.era && <EraBadge value={photoObjects.get(p.id).era} />}
            {p.title !== p.address && <span className="loc">{p.address}</span>}
            <p>
              {walking && innerWidth <= 900 ? routeHints[pos] : i === 0 ? p.lead : details[f[0]] || f[3]}
            </p>
            <div className="actions">
              <button className="openStory" data-action="read" onClick={() => show('story', { p, i })}>
                История <Icon name="arrow-right" />
              </button>
              {pairs[p.id] && (
                <button
                  className="cardCompare"
                  data-compare={p.id}
                  onClick={() => show('compare', { p, i })}
                >
                  <Icon name="columns-2" />
                  <span>Сравнить</span>
                </button>
              )}
            </div>
          </div>
          {!walking && list.length > 1 && (
            <div className="foot">
              <span>
                {pos + 1} из {list.length}
              </span>
              <div className="steps">
                <Button
                  data-action="prev"
                  name="chevron-left"
                  label="Предыдущее место"
                  onClick={() => step(-1)}
                />
                <Button
                  data-action="next"
                  name="chevron-right"
                  label="Следующее место"
                  onClick={() => step(1)}
                />
              </div>
            </div>
          )}
        </aside>
        <button id="reopen" hidden={hidden || !folded} onClick={() => setFolded(false)}>
          <Icon name="book-open" />О месте
        </button>
        <small className="credit">
          © <Link url="https://www.openstreetmap.org/copyright">OpenStreetMap</Link> · OpenFreeMap
        </small>
      </section>
      <Timeline>
        {walking && (
          <div id="walkBar">
            <button id="walkList" onClick={() => show('walk')}>
              <Icon name="list-ordered" />
              <span>Остановка </span>
              {pos + 1} из {list.length}
            </button>
            <div className="walkText">{routeHints[pos]}</div>
            <div className="walkSteps">
              <Button
                className="previousStop"
                label="Назад"
                name="chevron-left"
                disabled={!pos}
                onClick={() => step(-1)}
              />
              <button
                className="primary"
                onClick={() => (pos === 7 ? show('walk', { done: true }) : step(1))}
              >
                {pos === 7 ? 'Завершить' : 'Дальше'}
                <Icon name="arrow-right" />
              </button>
              <Button
                data-action="endwalk"
                className="exit"
                name="x"
                label="Выйти из прогулки"
                onClick={() => select(p, i)}
              />
            </div>
          </div>
        )}
      </Timeline>
    </>
  );
}
