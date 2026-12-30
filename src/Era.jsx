import { dateLabel, phaseLabel } from './dateMeaning.mjs';
import { atlasDates, atlasYear, epochOptions, preRevolution, since1917 } from './period.mjs';
import { eras, arms } from './eras';
import { symbols } from './eraSymbols';

const filterEras = {
  [preRevolution]: { name: 'До 1917 года', persistent: true },
  [since1917]: { name: since1917, persistent: true },
};

export function EraSymbol({ value }) {
  const item = symbols[value === preRevolution ? 'Имперский' : value];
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
  const item = value === preRevolution
    ? { ...eras.Имперский, name: 'Дореволюционная Россия', range: '1547–1917' }
    : eras[value] || filterEras[value];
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
export function recordPeriods(o) {
  const items = [];
  const dates = atlasDates(o);
  const year = atlasYear(o);
  const different = new Set(dates.map((x) => x.era)).size > 1;
  if (different && dates.every((x) => x.era === 'Царство' || x.era === 'Имперский')) {
    items.push({ date: year, era: preRevolution });
  } else if (different) {
    for (const { date, era } of dates) {
      const last = items[items.length - 1];
      if (last && last.era === era) last.date += ', ' + date;
      else items.push({ date, era });
    }
  } else items.push({ date: year, era: o.era });
  return items;
}

export function RecordDates({ o, large = false, periods = recordPeriods(o) }) {
  const separate = large && o.dates.length > 1 && !o.transition?.label && !o.laterDate;
  const items = separate
    ? atlasDates(o).map(({ date, era }) => ({ date, era: periods.length === 1 ? periods[0].era : era }))
    : large && o.laterDate ? [...periods, o.laterDate] : periods;
  const info = periods.length === 1 && dateLabel(o);
  return items.map(({ date, era, label }, i) => {
    const event = (separate || (large && o.laterDate && !label)) && phaseLabel(o, date);
    const prefix = label || (i === 0 && info?.label);
    return (
      <span className="datedEra" key={i}>
        {era && (!i || items[i - 1].era !== era) && <EraBadge value={era} />}
        <span className="periodDate">
          {prefix && prefix + ' · '}
          {date?.replace(/(\d(?:-е)?)\s*-\s*(?=\d)/g, '$1–') || 'Без датировки'}
          {event && <small>{event}</small>}
        </span>
      </span>
    );
  });
}
function EpochMark({ period }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 32 32" width="28" height="28" fill="none"
      stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round">
      {period === preRevolution ? (
        <g>
          <path d="M2 22h21l7-3-6 8H8zM14 22V3l7 2-7 2M22 21V9" />
          <path fill="currentColor" stroke="none" d="M12 7Q3 14 4 20l8-1zM16 8q6 5 4 11h-4zM24 12l5 5-5 2z" />
          <path d="M4 29q3-2 6 0t6 0 6 0 6 0" />
        </g>
      ) : period === since1917 ? (
        <g>
          <path d="M2 29h28M4 29V17h7v12m10 0V17h7v12M10 17v-3h12v3M12 14V9h8v5M14 9V6h4v3M16 6V2" />
          <path d="M7.5 20v1m0 3v1m17-5v1m0 3v1M14 17v8m4-8v8" strokeWidth="2" />
        </g>
      ) : (
        <g>
          <circle cx="16" cy="16" r="11.5" />
          <path d="M16 1l3 12 12 3-12 3-3 12-3-12-12-3 12-3z" />
          <path fill="currentColor" stroke="none" d="M16 1v15l3-3zM31 16H16l3 3zM16 31V16l-3 3zM1 16h15l-3-3z" />
        </g>
      )}
    </svg>
  );
}

export function EraSwitch({ value, change, counts }) {
  const choices = epochOptions(filterEras, counts, value);
  const hint =
    value === 'uncertain'
      ? 'Датировка слишком общая или охватывает несколько эпох.'
      : value === 'undated'
        ? 'В каталоге нет датировки объекта.'
        : 'Место с несколькими датами может входить в разные эпохи. В общем списке оно учитывается один раз.';
  return (
    <div className="epochPicker" role="group" aria-label="Эпоха объекта" aria-description={hint} title={hint}>
      {choices.map(([key, label]) => (
        <button
          key={key}
          type="button"
          value={key}
          aria-pressed={value === key}
          disabled={!!key && value !== key && !counts[key]}
          onClick={() => change(key)}
        >
          <EpochMark period={key} />
          <strong>{label}</strong> <span>{(counts[key] || 0).toLocaleString('ru-RU')}</span>
        </button>
      ))}
    </div>
  );
}
