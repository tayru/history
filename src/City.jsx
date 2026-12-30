import { eras } from './eras';
import { EraSymbol } from './Era';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { stories, counts, storyView } from './storyAlbum';
import { photos, photoObjects, routeHints, routeStops, pairs, details, material } from './data';
import { mountCity } from './cityMap';
import { useApp, Icon, Picture, ListPhoto, Button, MapCredit, usePhotoSwipe } from './ui';
import { EraBadge } from './Era';
import { Compass } from './Brand';
import { Timeline } from './Gallery';
import { ShareLink } from './ShareLink';
import { ComparisonSlider } from './ComparisonSlider';
import './city-plans.css';
import { BattleBar, battleDays } from './Battle';

import { overlayPlans, planChoices, yearLabel, planNote } from './mapArchive';
import { PlanDownload } from './PlanDownload';
const defaultAlpha = 72;
const defaultEdge = 50;

function planSettings(year) {
  const search = new URLSearchParams(year ? window.location.search : '');
  const mode = search.get('blend');
  const comparison = mode === 'ink' || mode === 'split' ? mode : 'fade';
  const raw = search.get('amount');
  const tram = search.get('tram');
  const other = Number(search.get('right'));
  const amount = /^\d{1,3}$/.test(raw) && Number(raw) <= 100 ? Number(raw) : null;
  return {
    comparison,
    tram: year === 1989 && ['tram', 'trolley', 'scan'].includes(tram) ? tram : 'both',
    right: comparison === 'split' && other !== year && other !== 1989 && planChoices.includes(other) ? other : 0,
    alpha: comparison !== 'split' && amount !== null ? amount : defaultAlpha,
    edge: comparison === 'split' && amount !== null ? amount : defaultEdge,
  };
}

function Plans({ enterBattle, engine, open, close, plan, setPlan, hidden, setHidden, walking }) {
  const { show } = useApp();
  const menu = useRef(null);
  useLayoutEffect(() => {
    if (open) {
      menu.current.scrollTop = 0;
      const active = menu.current.querySelector('[data-plan][aria-pressed="true"]') ??
        menu.current.querySelector('.battleEntry, [data-plan]');
      active?.focus({ preventScroll: true });
      active?.scrollIntoView({ block: 'nearest' });
    }
  }, [open]);
  useLayoutEffect(() => {
    if (!open) return;
    const panel = menu.current;
    const bar = document.getElementById('timebar');
    const fit = () => {
      const room = bar.getBoundingClientRect().top - panel.getBoundingClientRect().top - 10;
      panel.style.maxHeight = Math.max(100, room) + 'px';
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(bar);
    observer.observe(panel.closest('#mapView'));
    return () => observer.disconnect();
  }, [open, hidden]);
  return (
    <div id="plans" ref={menu} hidden={!open}>
      <div className="row">
        <h3>Исторические карты</h3>
        <Button id="planClose" name="x" label="Закрыть панель" onClick={close} />
      </div>
      {!walking && (
        <button className="battleEntry" onClick={enterBattle}>
          Битва за Воронеж <span>1942–1943 →</span>
        </button>
      )}
      <div className="planList">
        {overlayPlans.map(({ year, title }) => (
          <div className="planRow" key={year}>
            <button
              type="button"
              data-plan={year}
              aria-pressed={plan === year}
              onClick={() => setPlan(year)}
            >
              <b>{yearLabel(year)}</b>
              <span>{title}</span>
            </button>
            <PlanDownload year={year} />
          </div>
        ))}
      </div>
      <label id="pinSwitch">
        <input
          type="checkbox"
          id="hidePins"
          checked={hidden}
          onChange={(e) => setHidden(e.target.checked)}
        />
        {walking ? 'Скрыть маршрут и фото' : 'Скрыть фото и метки'}
      </label>
      <p id="sheetNote">Планы совмещены по улицам центра. У реки и на окраинах возможны смещения.</p>
      {!!plan && !hidden && (
        <button
          id="sheetFull"
          onClick={() =>
            show('sheet', { year: plan, center: engine.current?.center(), onCompare: setPlan })
          }
        >
          <Icon name="maximize-2" /> Весь план {yearLabel(plan)}
        </button>
      )}
    </div>
  );
}
function PlanBar({
  engine,
  plan,
  setPlan,
  alpha,
  setAlpha,
  exit,
  walking,
  comparison,
  setComparison,
  lastPlan,
  edge,
  setEdge,
  right,
  setRight,
}) {
  const { show } = useApp();
  const wipe = comparison === 'split';
  const reset = wipe ? 'Вернуть шторку в центр' : 'Вернуть видимость старого плана к 72%';
  const amount = wipe ? edge : alpha;
  return (
    <div id="timebar" className="planBar" role="group" aria-label="Сравнение планов">
      <div className="planChoices">
        <button
          aria-label="Предыдущий слой"
          disabled={plan === planChoices[0]}
          onClick={() => setPlan(planChoices[planChoices.indexOf(plan) - 1])}
        >
          ‹
        </button>
        <select
          aria-label="Год наложения"
          value={plan}
          onChange={(e) => setPlan(Number(e.target.value))}
        >
          {planChoices.map((y) => (
            <option key={y} value={y}>
              {yearLabel(y)}
            </option>
          ))}
        </select>
        <button
          aria-label="Следующий слой"
          disabled={!plan}
          onClick={() => setPlan(planChoices[planChoices.indexOf(plan) + 1])}
        >
          ›
        </button>
      </div>
      {!!plan && plan !== 1989 && wipe ? (
        <select
          className="todaySwitch secondPlan"
          aria-label="План справа"
          value={right}
          onChange={(e) => setRight(Number(e.target.value))}
        >
          <option value="0">Сегодня</option>
          {planChoices.filter((y) => y && y !== plan && y !== 1989).map((y) => (
            <option key={y} value={y}>{yearLabel(y)}</option>
          ))}
        </select>
      ) : !!plan && (
        <button className="todaySwitch" onClick={() => setPlan(0)}>
          Сегодня
        </button>
      )}
      <div className="fadePlan">
        {plan ? (
          <>
            <select
              className="planCompare"
              aria-label="Способ сравнения"
              value={comparison}
              onChange={(e) => setComparison(e.target.value)}
            >
              <option value="fade">Видимость</option>
              <option value="ink">Контуры</option>
              <option value="split">Шторка</option>
            </select>
            <input
              id="opacity"
              aria-label={wipe ? 'Граница сравнения' : 'Видимость старого плана'}
              aria-valuetext={wipe ? 'План слева, ' + amount + '% карты' : amount + '%'}
              type="range"
              min="0"
              max="100"
              value={amount}
              onChange={(e) => (wipe ? setEdge : setAlpha)(+e.target.value)}
            />
            <button
              type="button"
              className="planReset"
              aria-label={reset}
              title={reset}
              onClick={() => (wipe ? setEdge(defaultEdge) : setAlpha(defaultAlpha))}
            >
              <output htmlFor="opacity">{amount}%</output>
              <span aria-hidden="true">↺</span>
            </button>
          </>
        ) : (
          <button className="todaySwitch restorePlan" onClick={() => setPlan(lastPlan)}>
            Вернуть {yearLabel(lastPlan)} {lastPlan === 1989 ? '· Электротранспорт' : ''}
          </button>
        )}
      </div>
      <button
        className="viewSheet"
        hidden={!plan}
        onClick={() =>
          show('sheet', { year: plan, center: engine.current?.center(), onCompare: setPlan })
        }
        aria-label="Открыть весь план"
      >
        <Icon name="maximize-2" />
        <span>Оригинал</span>
      </button>
      {exit && (
        <button className="leavePlan" onClick={exit}>
          {walking ? 'К прогулке' : 'К фото'}
        </button>
      )}
    </div>
  );
}
function StoryImage({ frame, pin }) {
  if (pin) return <ListPhoto compact src={typeof frame[0] === 'string' ? frame[0] : photos[frame[0]].url} alt={frame[3]} />;
  return typeof frame[0] === 'string'
    ? <img src={frame[0]} alt={frame[3]} draggable={false} />
    : <Picture f={frame} />;
}
export function City() {
  const { go, period, setPeriod, show, location, select, walk, stack } = useApp();
  const engine = useRef();
  const photoView = useRef(null);
  const root = useRef(),
    view = useRef(location.initialYear === 1989 ? { X: 1000, Y: 500, S: 0.039 } : undefined),
    prev = useRef(period);
  const startPlans = location.action === 'plans';
  const [settings] = useState(() => planSettings(location.initialYear));
  const [day, setDay] = useState(() => {
    if (!location.battle) return null;
    const episode = new URLSearchParams(window.location.search).get('episode');
    return Math.max(0, battleDays.findIndex(item => item.key === episode));
  });
  const battle = battleDays[day];
  const inBattle = Boolean(battle);
  const [water, setWater] = useState(true);
  const [compare, setCompare] = useState(false);
  const [diagram, setDiagram] = useState(true);
  const savedPlan = useRef(null);
  function enterBattle() {
    savedPlan.current = { plan, view: engine.current?.snapshot(), hidden };
    changePlan(0);
    setHidden(true);
    setPanel(false);
    setDay(0);
    root.current.querySelector('#layers')?.focus({ preventScroll: true });
  }
  function leaveBattle() {
    changePlan(savedPlan.current?.plan ?? 1871);
    setHidden(savedPlan.current?.hidden ?? true);
    setDay(null);
    setPanel(true);
  }
  const [panel, setPanel] = useState(startPlans && !location.initialYear && !location.battle),
    [plan, changePlan] = useState(location.initialYear || (startPlans && !location.battle ? 1871 : 0)),
    [alpha, setAlpha] = useState(settings.alpha),
    [tram, setTram] = useState(settings.tram),
    [comparison, setComparison] = useState(settings.comparison),
    [otherPlan, setRight] = useState(settings.right),
    [lastPlan, setLastPlan] = useState(location.initialYear || 1871),
    [edge, setEdge] = useState(settings.edge),
    [hidden, setHidden] = useState(startPlans),
    [folded, setFolded] = useState(false);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (!/^https?:$/.test(url.protocol) || url.searchParams.get('plans') !== 'front' || url.hash) return;
    if (battle) url.searchParams.set('episode', battle.key);
    else {
      url.searchParams.delete('episode');
      url.searchParams.set('plans', plan || 'all');
    }
    window.history.replaceState(window.history.state, '', url);
  }, [battle, plan]);
  const walking = location.walking;
  const ink = comparison === 'ink';
  const split = hidden && plan && comparison === 'split' ? edge / 100 : null;
  const right = split != null && plan !== 1989 && otherPlan !== plan ? otherPlan : 0;
  const filtered = walking
    ? routeStops
    : stories.filter((p) => !period || p.frames.some((f) => f[1] === period));
  // Some periods in the gallery have links only and no map previews.
  const list = filtered.length ? filtered : stories;
  useLayoutEffect(() => {
    if (!filtered.length && period) setPeriod(0);
  }, [filtered.length, period, setPeriod]);
  const first = (p) =>
    Math.max(
      0,
      p.frames.findIndex((f) => f[1] === period)
    );
  const p = list.includes(location.p) ? location.p : list[0],
    pos = list.indexOf(p);
  const i =
    location.p === p && p.frames[location.i] && (!period || p.frames[location.i][1] === period)
      ? location.i
      : first(p);
  const f = p.frames[i];
  const record = p.record || photoObjects.get(p.id);
  const frames = p.frames.map((_, index) => index)
    .filter(index => walking || !period || p.frames[index][1] === period);
  const framePos = frames.indexOf(i);
  const paged = !walking && list.length > 1;
  const frameDate = (
    <span className="tag">
      {f[2]}
      {[72, 75, 77, 78].includes(f[0]) ? ', ' + material(f) : ''}
    </span>
  );
  function shiftPhoto(delta) {
    select(p, frames[(framePos + delta + frames.length) % frames.length]);
  }
  const swipe = usePhotoSwipe(shiftPhoto, !walking && frames.length > 1);
  function setPlan(year) {
    setDay(null);
    if (year && year === right) setRight(plan === 1989 ? 0 : plan);
    if (year && !alpha) setAlpha(defaultAlpha);
    if (year && (edge === 0 || edge === 100)) setEdge(defaultEdge);
    if (year) setLastPlan(year);
    changePlan(year);
    setHidden(true);
  }
  function closePanel() {
    setPanel(false);
    root.current.querySelector('#layers')?.focus({ preventScroll: true });
  }
  function exitPlan() {
    setDay(null);
    changePlan(0);
    setHidden(false);
    setPanel(false);
  }
  function choose(x) {
    setHidden(false);
    setFolded(false);
    walking ? walk(routeStops.indexOf(x)) : select(x, first(x));
  }
  useLayoutEffect(() => {
    const card = root.current.querySelector('#card');
    card.scrollTop = 0;
    card.querySelector('.copy').scrollTop = 0;
  }, [p, i, period]);
  const step = (d) =>
    choose(
      list[
        walking ? Math.max(0, Math.min(list.length - 1, pos + d)) : (pos + d + list.length) % list.length
      ]
    );
  useLayoutEffect(() => {
    const changed = prev.current !== period;
    prev.current = period;
    if (hidden && photoView.current === null) photoView.current = view.current || false;
    const returning = !hidden && !plan && photoView.current !== null;
    const camera = savedPlan.current && !battle ? savedPlan.current.view : returning ? photoView.current : view.current;
    if (!battle) savedPlan.current = null;
    if (returning) photoView.current = null;
    const dispose = mountCity(root.current, {
      current: p,
      battle,
      list,
      walking,
      hidden,
      plan,
      alpha: alpha / 100,
      split,
      right,
      ink,
      tram,
      view: changed ? null : camera,
      fitAll: changed && !!period,
    });
    engine.current = dispose;
    return () => {
      engine.current = null;
      view.current = dispose();
    };
  }, [period, walking, plan, folded, hidden, tram, right, inBattle]);
  useLayoutEffect(() => {
    if (battle) engine.current?.setBattle(battle, diagram, water, compare);
  }, [battle, diagram, water, compare]);
  useLayoutEffect(() => {
    engine.current?.setCurrent(p);
  }, [p]);
  useLayoutEffect(() => {
    engine.current?.setAlpha(alpha / 100, split, ink);
  }, [alpha, split, ink]);
  useEffect(() => {
    setFolded(false);
  }, [location, period]);
  useEffect(() => {
    if (walking) exitPlan();
  }, [walking]);
  useEffect(() => {
    function keys(e) {
      if (stack.length || e.ctrlKey || e.altKey) return;
      if (e.key === 'Escape') {
        if (battle) leaveBattle();
        else if (panel) closePanel();
        else if (hidden) exitPlan();
        return;
      }
      if (hidden || panel || e.target.matches('input,select,textarea,canvas')) return;
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    }
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  });
  return (
    <>
      <section id="mapView" className={walking ? 'touring' : ''} ref={root}>
        <div className="tileStatus cityStatus" role="status">
          <span id="cityBusy" hidden>
            Загружаем карту…
          </span>
          <button type="button" id="cityRetry" hidden>
            Повторить
          </button>
        </div>
        <canvas
          id="canvas"
          tabIndex={0}
          aria-label="Карта Воронежа. Стрелки перемещают карту, плюс и минус меняют масштаб."
        />
        {split != null && (
          <ComparisonSlider map value={edge} onChange={setEdge} left={yearLabel(plan)} right={yearLabel(right)} />
        )}
        <div id="pins" hidden={hidden}>
          {!hidden && list.map((x, j) => (
            <button
              className="pin"
              data-era={(x.record || photoObjects.get(x.id))?.era}
              key={x.id}
              aria-label={[x.title, (x.record || photoObjects.get(x.id))?.era && eras[(x.record || photoObjects.get(x.id)).era].name]
                .filter(Boolean)
                .join(' · ')}
              aria-pressed={x === p}
              onClick={() => choose(x)}
            >
              <StoryImage pin frame={x === p ? f : x.frames[first(x)]} />
              <EraSymbol value={(x.record || photoObjects.get(x.id))?.era} />
              <span>
                {x.title}
                {(x.record || photoObjects.get(x.id))?.era && ' · ' + eras[(x.record || photoObjects.get(x.id)).era].name}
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
              onClick={battle ? leaveBattle : () => setPanel(!panel)}
            >
              <Icon name="layers" />
              <span id="planLabel">{battle ? 'К планам' : hidden ? 'Все карты' : plan ? 'План ' + plan : 'Старые планы'}</span>
            </button>
            {battle && <ShareLink compact label="Ссылка на эпизод" href={'?plans=front&episode=' + battle.key} />}
            {hidden && !!plan && (
              <ShareLink
                compact
                href={`?plans=${plan}&blend=${comparison}&amount=${split == null ? alpha : edge}${right ? '&right=' + right : ''}${plan === 1989 && tram !== 'both' ? '&tram=' + tram : ''}`}
              />
            )}
            <button
              id="walk"
              aria-label={walking ? 'Остановки' : 'Прогулка'}
              hidden={hidden}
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
            enterBattle={enterBattle}
            open={panel}
            close={closePanel}
            {...{ engine, plan, setPlan, hidden, setHidden, walking }}
          />
        </div>
        <div className="tools">
          <Compass />
          <div className="zoom">
            <Button name="plus" id="plus" label="Приблизить" />
            <Button name="minus" id="minus" label="Отдалить" />
          </div>
          <Button
            id="home"
            name="scan"
            label={battle ? 'Показать ориентиры боя' : hidden && plan ? 'Вписать план в карту' : 'Показать все места'}
          />
        </div>
        <aside id="card" className={paged ? 'paged' : undefined} hidden={hidden || folded} aria-label="Выбранная история">
          <div className={'hero ' + ([75, 77, 78].includes(f[0]) ? 'art' : '')}>
            <button {...swipe} aria-label="Увеличить фотографию" data-action="expand" onClick={() => show('full', {
              start: framePos,
              title: p.title,
              onFrame: walking ? undefined : (next) => select(p, frames[next], true),
              views: frames.map(index => storyView(p, index)),
            })}>
              {!hidden && <StoryImage frame={f} />}
            </button>
            {!walking && frames.length > 1 && (
              <div className="storyFrames" {...swipe}>
                <Button name="chevron-left" label="Предыдущий снимок" onClick={() => shiftPhoto(-1)} />
                <span aria-live="polite">{framePos + 1}/{frames.length}</span>
                <Button name="chevron-right" label="Следующий снимок" onClick={() => shiftPhoto(1)} />
              </div>
            )}
            <Button
              className="round close"
              name="x"
              label="Свернуть карточку"
              data-action="hide"
              onClick={() => setFolded(true)}
            />
          </div>
          {paged && frameDate}
          <div className="copy">
            {!paged && frameDate}
            <h2>{p.title}</h2>
            {p.record && f[4].regional && (
              <small className="storySource">
                <a href={f[4].url} target="_blank" rel="noopener noreferrer">Областной каталог ↗</a>
                {' · '}Права на публикацию не подтверждены
              </small>
            )}
            {record?.era && <EraBadge value={record.era} />}
            {p.title !== p.address && <span className="loc">{p.address}</span>}
            <p>
              {walking && innerWidth <= 900 ? routeHints[pos] : i === 0 ? p.lead : details[f[0]] || f[3]}
            </p>
            <div className="actions">
              {!p.record && <button className="openStory" data-action="read" onClick={() => show('story', { p, i })}>
                История <Icon name="arrow-right" />
              </button>}
              {record && !walking && (
                <button className="openStory" onClick={() => show('record', { id: record.id })}>
                  Об объекте
                </button>
              )}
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
          {paged && (
            <div className="foot">
              <span aria-live="polite" aria-atomic="true">
                <span className="stepLabel">Место </span>{pos + 1} из {list.length}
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
        {(plan > 0 && plan <= 1774 || right > 0 && right <= 1774) && (
          <span className="transportBy earlyPlan">
            {plan > 0 && plan <= 1774 ? planNote(plan) : 'Справа · ' + planNote(right)}
          </span>
        )}
        {plan === 1989 && (
          <span className="transportBy tramBy">
            <span className="tramSwitch" role="group" aria-label="Сеть 1989 года">
              {['tram', 'trolley'].map((mode) => (
                <button
                  key={mode}
                  className={mode}
                  aria-pressed={tram === mode || tram === 'both'}
                  onClick={() =>
                    setTram(
                      tram === 'both'
                        ? mode === 'tram'
                          ? 'trolley'
                          : 'tram'
                        : tram === mode || tram === 'scan'
                          ? mode
                          : 'both'
                    )
                  }
                >
                  {mode === 'tram' ? 'Трамвай' : 'Троллейбус'}
                </button>
              ))}
              <button
                aria-pressed={tram === 'scan'}
                onClick={() => setTram(tram === 'scan' ? 'both' : 'scan')}
              >
                Скан
              </button>
            </span>
            {tram !== 'scan' && (
              <span className="tramNote">
                ○ Конечная{tram !== 'trolley' ? ' · Пунктир — к ВПИ (примерно)' : ''}
              </span>
            )}
            1989 ·{' '}
            <a
              href="https://commons.wikimedia.org/wiki/File:Voronezh-old.jpg"
              target="_blank"
              rel="noopener noreferrer"
            >
              А. Буслов
            </a>{' '}
            · адаптация ·{' '}
            <a
              href="https://creativecommons.org/licenses/by-sa/3.0/"
              target="_blank"
              rel="noopener noreferrer"
            >
              CC BY-SA 3.0
            </a>
          </span>
        )}
        <small className="credit">
          <MapCredit />
        </small>
      </section>
      {battle ? <BattleBar compare={compare} setCompare={setCompare} water={water} setWater={setWater} index={day} choose={setDay} diagram={diagram} toggleDiagram={() => setDiagram(value => !value)} /> : hidden ? (
        <PlanBar
          {...{
            engine,
            plan,
            setPlan,
            alpha,
            setAlpha,
            walking,
            comparison,
            setComparison,
            lastPlan,
            edge,
            setEdge,
            right,
            setRight,
          }}
          exit={startPlans && !walking ? null : exitPlan}
        />
      ) : (
        <Timeline counts={counts}>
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
      )}
    </>
  );
}
