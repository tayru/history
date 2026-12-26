import { dateLabel } from './dateMeaning.mjs';
import { epochOptions } from './period.mjs';
import { eras, arms } from './eras';
import { symbols } from './eraSymbols';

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
        <g transform="translate(32 32) scale(1.58) translate(-16 -16)">
          {item.d ? (
            <path fill={item.fill} fillRule="evenodd" d={item.d} />
          ) : (
            <image href={arms} x="-1" y="-1" width="34" height="34" />
          )}
        </g>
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
  const items = [];
  if (new Set(o.dates.map((x) => x.era)).size > 1) {
    for (const { date, era } of o.dates) {
      const last = items[items.length - 1];
      if (last && last.era === era) last.date += ', ' + date;
      else items.push({ date, era });
    }
  } else items.push({ date: o.year, era: o.era });
  const info = items.length === 1 && dateLabel(o);
  return items.map(({ date, era }, i) => (
    <span className="datedEra" key={i}>
      <EraBadge value={era} />
      <span>
        {info?.label && info.label + ' · '}
        {date?.replace(/(\d)-(\d)/g, '$1–$2') || 'Без датировки'}
      </span>
    </span>
  ));
}
export function EraSwitch({ value, change, counts }) {
  const choices = epochOptions(eras, counts, value);
  const hint =
    value === 'uncertain'
      ? 'Датировка слишком общая или охватывает несколько эпох.'
      : value === 'undated'
        ? 'В каталоге нет датировки объекта.'
        : 'Место с несколькими датами может входить в разные эпохи. В общем списке оно учитывается один раз.';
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
          {choices.find(([key]) => key === value)?.[1]} · {(counts[value] || 0).toLocaleString('ru-RU')}
          {value === 'uncertain' && <small>{hint}</small>}
        </strong>
        <select
          aria-label="Эпоха объекта"
          aria-description={hint}
          title={hint}
          value={value}
          onChange={(e) => change(e.target.value)}
        >
          {choices.map(([k, label]) => (
            <option key={k} value={k}>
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
