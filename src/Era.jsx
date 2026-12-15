import { eras, arms } from './eras';
import { shield, symbols, ink, gold, paper } from './eraSymbols';

export function EraSymbol({ value }) {
  const item = symbols[value];
  if (!item) return null;
  return (
    <svg
      className="eraSymbol"
      aria-hidden="true"
      viewBox="0 0 64 64"
      width="24"
      height="24"
      strokeLinejoin="round"
    >
      {item.stripes ? (
        <g>
          {item.stripes.map((fill, i) => (
            <rect key={fill} x="2" y={12 + 13.333333 * i} width="60" height="13.34" fill={fill} />
          ))}
          <rect
            x="2"
            y="12"
            width="60"
            height="40"
            fill="none"
            stroke="#48382f"
            strokeOpacity=".48"
            strokeWidth="1.5"
          />
        </g>
      ) : (
        <>
          <path d={shield} fill={item.fill} stroke={ink} strokeWidth="1.3" />
          <path d={shield} transform="translate(4 4) scale(.875)" fill="none" stroke={gold} />
          <g transform="translate(32 29) scale(1.13) translate(-16 -16)">
            {item.d ? (
              <path fill={paper} fillRule="evenodd" d={item.d} />
            ) : (
              <image href={arms} x="-1" y="-1" width="34" height="34" />
            )}
          </g>
        </>
      )}
    </svg>
  );
}
export function EraBadge({ value }) {
  const item = eras[value];
  if (!item) return null;
  return (
    <span
      className="eraBadge"
      data-era={value}
      style={{ '--tint': item.soft, '--period': item.color }}
      title={item.name + ' · ' + item.range}
    >
      <EraSymbol value={value} />
      {item.name}
    </span>
  );
}
export function RecordDates({ o }) {
  const items = new Set(o.dates.map((x) => x.era)).size > 1 ? o.dates : [{ date: o.year, era: o.era }];
  return items.map(({ date, era }, i) => (
    <span className="datedEra" key={i}>
      <EraBadge value={era} />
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
