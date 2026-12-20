import { useEffect, useLayoutEffect, useRef, useState, useMemo } from 'react';
import { calibrated, planYear, planPath } from './planRegistry.mjs';
import { cityScans, toPoint } from './data';

import { planLink } from './PlanReader';
import './plan-overlay.css';

export function PlanOverlay({ route, engine, change }) {
  const { id, sheet, amount, hideMarks } = route;
  const [loaded, setLoaded] = useState(null);
  const [value, setValue] = useState(amount);
  const n = useRef(amount);
  const [attempt, retry] = useState(0);
  const config = useMemo(() => calibrated(id, toPoint), [id]);
  useEffect(() => {
    const img = new Image();
    setLoaded(null);
    img.onload = () =>
      setLoaded(
        img.naturalWidth === config.width * config.density &&
          img.naturalHeight === config.height * config.density
          ? img
          : false
      );
    img.onerror = () => setLoaded(false);
    img.src = cityScans?.[id] || planPath(id);
    return () => {
      img.onload = img.onerror = null;
    };
  }, [id, attempt, config]);
  useEffect(() => () => engine.current?.setHistoricPlan(null), [engine]);
  useLayoutEffect(() => {
    setValue(amount);
    n.current = amount;
  }, [amount, sheet]);
  useEffect(() => {
    engine.current?.setHistoricPlan({ ...config, mode: sheet, amount: value, image: loaded, hideMarks });
  }, [engine, config, loaded, sheet, value, hideMarks]);
  const update = (patch) => change({ ...route, amount: n.current, ...patch }, true);
  function preview(v) {
    n.current = Math.min(100, Math.max(0, Math.round(v)));
    setValue(n.current);
  }
  function commit() {
    if (n.current !== amount) update({});
  }
  return (
    <>
      {sheet === 'split' && loaded && (
        <div className="planRule" style={{ left: value + '%' }}>
          <button
            aria-label="Передвинуть границу сравнения"
            className="ruleGrip"
            onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
            onPointerMove={(e) => {
              if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
              const rect = e.currentTarget.closest('#rgScene').getBoundingClientRect();
              preview((100 * (e.clientX - rect.left)) / rect.width);
            }}
            onLostPointerCapture={commit}
            onKeyDown={(e) => {
              if (['ArrowLeft', 'ArrowRight'].includes(e.key)) {
                e.preventDefault();
                preview(value + (e.key === 'ArrowRight' ? 2 : -2));
                commit();
              }
            }}
            onDoubleClick={() => {
              preview(50);
              commit();
            }}
          >
            ↔
          </button>
        </div>
      )}
      <div
        className="overlayTools"
        role="group"
        aria-label={'Сравнение с планом ' + planYear(id) + ' года'}
      >
        <div className="overlayRow">
          <a href={planLink(id)} title="Весь лист, автор и источник">
            {planYear(id)}
          </a>
          <button
            aria-pressed={sheet === 'split'}
            onClick={() => update({ sheet: 'split', amount: 50 })}
          >
            Шторка
          </button>
          <button aria-pressed={sheet === 'fade'} onClick={() => update({ sheet: 'fade', amount: 65 })}>
            Прозрачность
          </button>
          <button aria-pressed={!hideMarks} onClick={() => update({ hideMarks: !hideMarks })}>
            Метки
          </button>
          <button
            aria-label="Снять исторический план"
            onClick={() => update({ sheet: '', hideMarks: false })}
          >
            ×
          </button>
        </div>
        {loaded ? (
          <label>
            <input
              type="range"
              min="0"
              max="100"
              aria-label={sheet === 'split' ? 'Положение шторки' : 'Видимость плана'}
              value={value}
              onChange={(e) => {
                preview(Number(e.target.value));
                if (!e.currentTarget.matches(':active')) commit();
              }}
              onPointerUp={commit}
              onPointerCancel={commit}
              onBlur={commit}
              onKeyUp={commit}
            />
            <output>{value}%</output>
          </label>
        ) : loaded === false ? (
          <button onClick={() => retry((x) => x + 1)}>Не удалось открыть план. Повторить</button>
        ) : (
          <span role="status">Загружаем план…</span>
        )}
      </div>
    </>
  );
}
