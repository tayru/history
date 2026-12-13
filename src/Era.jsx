import { eras } from './eras';
// Mirrored wings and necks keep the larger emblem legible without external artwork.
function ImperialEagle() {
  return (
    <g fill="#201e1a">
      {[1, -1].map((side) => (
        <g key={side} transform={`scale(${side} 1)`}>
          <path d="M0 -1Q3 -6 6 -8Q11 -12 7 -14L4 -14Q6 -16 8 -16Q12 -16 13 -12L10 -13Q12 -10 8 -7L12 -8Q11 -5 7 -4L10 -4Q8 -1 4 0L3 8L0 10Z" />
          <path d="M2 2Q6 -2 12 -3C16 -5 17 -13 20 -15Q22 -11 18 -5L24 -12Q26 -7 20 -2L27 -7Q27 -2 21 1L28 -2Q27 3 21 4L27 3Q25 7 19 7L24 8Q20 11 15 9L19 12Q14 13 10 9L11 12L4 7Z" />
          <path d="M1 6L5 6L10 13L15 12L17 14L11 16L5 12L10 19L5 18L1 14Z" />
          <path d="M5 -17L4 -20L7 -19L8 -21L9 -19L12 -20L11 -17Z" />
        </g>
      ))}
      <path d="M-4 -16L-6 -21L-2 -20L0 -24L2 -20L6 -21L4 -16ZM-3 -15H3V-13H-3ZM-3 5H3L2 12L5 21L2 20L0 25L-2 20L-5 21L-2 12Z" />
    </g>
  );
}
function ImperialFlag() {
  return (
    <svg viewBox="0 0 120 60" aria-hidden="true" className="imperialFlag">
      <path fill="#f9f8f2" d="M0 0H120V20H0Z" />
      <path fill="#279ed0" d="M0 20H120V40H0Z" />
      <path fill="#c62f2b" d="M0 40H120V60H0Z" />
      <path fill="#f8c332" d="M0 0H42V40H0Z" />
      <g transform="translate(21 20) scale(.68)">
        <ImperialEagle />
      </g>
    </svg>
  );
}
export function EraSymbol({ value }) {
  if (value === 'Имперский')
    return (
      <svg className="eraSymbol" aria-hidden="true" viewBox="-29 -27 58 54">
        <ImperialEagle />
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
