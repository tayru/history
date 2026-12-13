import { eras } from './eras';
export function EraSymbol({ value }) {
  const item = eras[value];
  return item ? (
    <svg
      width="16"
      height="16"
      viewBox="-12 -12 24 24"
      fill={item.color}
      className="eraSymbol"
      aria-hidden="true"
    >
      <path d={item.shape} />
      {item.shield && <path d={item.shield} fill="#f3c657" />}
    </svg>
  ) : null;
}
export function EraBadge({ value }) {
  const item = eras[value];
  if (!item) return null;
  return (
    <span
      className="eraBadge"
      data-era={value}
      style={{ '--tint': item.soft, '--period': item.color }}
      title={value + ' период по датировке объекта'}
    >
      <EraSymbol value={value} />
      {item.name}
    </span>
  );
}
export function EraSwitch({ value, change }) {
  return (
    <div className="eraSwitch" role="group" aria-label="Эпоха объекта">
      {['', ...Object.keys(eras)].map((k) => (
        <button
          type="button"
          key={k}
          data-period-filter={k}
          style={k ? { '--period': eras[k].color } : undefined}
          aria-pressed={value === k}
          onClick={() => change(value === k ? '' : k)}
        >
          <EraSymbol value={k} />
          <span>{eras[k]?.name || 'Все эпохи'}</span>
        </button>
      ))}
    </div>
  );
}
