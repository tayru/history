import { eras, arms } from './eras';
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
    </svg>
  ) : null;
}
export function EraBadge({ value, large = false }) {
  const item = eras[value];
  if (!item) return null;
  return (
    <span
      className="eraBadge"
      data-era={value}
      style={{ '--tint': item.soft, '--period': item.color }}
      title={value + ' период по датировке объекта'}
    >
      {large && value === 'Имперский' ? <ImperialFlag /> : <EraSymbol value={value} />}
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
          {k === 'Имперский' ? <ImperialFlag /> : <EraSymbol value={k} />}
          <span>{eras[k]?.name || 'Все эпохи'}</span>
        </button>
      ))}
    </div>
  );
}
