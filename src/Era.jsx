import { eras, arms } from './eras';
import { shield, symbols } from './eraSymbols';
import { useId } from 'react';
function ImperialFlag() {
  return (
    <svg viewBox="0 0 120 60" aria-hidden="true" className="imperialFlag">
      <path fill="#f9f8f2" d="M0 0H120V20H0Z" />
      <path fill="#279ed0" d="M0 20H120V40H0Z" />
      <path fill="#c62f2b" d="M0 40H120V60H0Z" />
      <path fill="#f8c332" d="M0 0H42V40H0Z" />
      <image href={arms} x="2" y="1" width="38" height="38" />
    </svg>
  );
}
export function EraSymbol({ value }) {
  if (value === 'Имперский')
    return (
      <svg className="eraSymbol" viewBox="0 0 25 30" aria-hidden="true">
        <image href={arms} width="25" height="30" />
      </svg>
    );
  const item = eras[value];
  if (item?.stripes) return <Tricolor stripes={item.stripes} />;
  return item ? (
    <svg
      width="16"
      height="16"
      viewBox="0 0 32 32"
      fillRule="evenodd"
      className="eraSymbol"
      aria-hidden="true"
    >
      {symbols[value].map(([fill, d], i) => (
        <path key={i} d={d} fill={fill} />
      ))}
    </svg>
  ) : null;
}
function Tricolor({ stripes }) {
  const clip = useId();
  return (
    <svg className="eraSymbol rfFlag" viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <clipPath id={clip}>
          <path d={shield} />
        </clipPath>
      </defs>
      <g clipPath={'url(#' + clip + ')'}>
        {stripes.map((fill, i) => (
          <rect key={fill} x="3" y={3 + i * 8} width="26" height={27 - i * 8} fill={fill} />
        ))}
      </g>
      <path d={shield} fill="none" stroke="#1b3961" strokeWidth="2" />
    </svg>
  );
}
export function EraBadge({ value, large = false }) {
  const item = eras[value];
  if (!item) return null;
  return (
    <span
      className="eraBadge"
      data-era={value}
      style={{ '--tint': item.soft, '--period': item.color }}
      title={item.name + ' · ' + item.range}
    >
      {large && value === 'Имперский' ? <ImperialFlag /> : <EraSymbol value={value} />}
      {item.name}
    </span>
  );
}
export function RecordDates({ o, large = false, activeEra }) {
  const items = new Set(o.dates.map((x) => x.era)).size > 1 ? o.dates : [{ date: o.year, era: o.era }];
  return items.map(({ date, era }, i) => (
    <span className="datedEra" key={i}>
      <EraBadge value={era} large={large && activeEra === era} />
      <span>{date?.replace(/(\d)-(\d)/g, '$1–$2') || 'Без датировки'}</span>
    </span>
  ));
}
export function EraSwitch({ value, change, counts }) {
  const choices = {
    '': 'Все эпохи',
    ...Object.fromEntries(Object.entries(eras).map(([k, v]) => [k, v.name])),
    uncertain: 'Эпоха не определена',
    undated: 'Без датировки',
  };
  return (
    <div className="epochPicker">
      <label>
        <span aria-hidden="true">
          {eras[value] ? (
            <EraSymbol value={value} />
          ) : (
            <svg
              width="18"
              height="18"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
            >
              <circle cx="10" cy="10" r="8" />
              <path d="M10 5v5l4 2" />
            </svg>
          )}
        </span>
        <strong aria-hidden="true">
          {choices[value]} · {(counts[value] || 0).toLocaleString('ru-RU')}
        </strong>
        <select aria-label="Эпоха объекта" value={value} onChange={(e) => change(e.target.value)}>
          {Object.entries(choices).map(([k, label]) => (
            <option key={k} value={k} disabled={!!k && !counts[k]}>
              {label} · {(counts[k] || 0).toLocaleString('ru-RU')}
            </option>
          ))}
        </select>
      </label>
      {value && (
        <button aria-label="Сбросить эпоху" title="Все эпохи" onClick={() => change('')}>
          ×
        </button>
      )}
    </div>
  );
}
