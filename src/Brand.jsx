import additions from './additions.json';

export function Brand() {
  const etching = additions['3631313000'][0];
  return (
    <>
      <div className="brand">
        <svg
          className="vessel"
          viewBox="0 0 74 66"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.45"
          strokeLinejoin="round"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <path d="M5 42 21 49 64 48 59 56H24Q15 54 12 48ZM15 49q11 6 46 3M5 59q5 3 12 0t12 0 12 0 12 0 12 0M19 63q4 2 9 0t9 0 9 0 9 0" />
          <path d="M37 3V49M20 13v36M53 16v31M2 41l18-20m0 1L37 9l16 16 15 20M26 30l-6-10m23-2L55 44" />
          <path
            d="M37 3q5 4 11 0-3 7-11 5M20 12q-4 3-10 1l10 4M53 16q5 3 10 0l-10 5"
            fill="currentColor"
          />
          <g fill="#203f41">
            <path d="M31 13h11q-3 4 0 8H29q-1-3 2-8ZM29 24h15q-3 5 .5 9H26q-1-5 3-9ZM27 36h18q-3 6 1 10H24q-1-5 3-10Z" />
            <path d="M16 21h9q-3 4-1 9H13q-1-4 3-9Zm-3 12h10q-2 5-1 11l-13-3q0-5 4-8ZM49 25h10q-2 4 2 8H48l1-8Zm1 11h11l5 8-17 1q-2-5 1-9Z" />
          </g>
          <path d="M29 12h15m-17 11h19M25 35h22M14 20h12M11 32h13m23-8h14M48 35h14M33 15l-1 4m-1 7-2 5m1 7-2 6" />
        </svg>
        <h1>
          Воронеж и область<span>Исторический атлас</span>
        </h1>
      </div>
      <div className="engraving" aria-hidden="true">
        <img src={etching.src} alt="" />
      </div>
    </>
  );
}

export function Compass() {
  return (
    <div className="compass" aria-hidden="true">
      <span>С</span>
      <svg viewBox="0 0 64 64" fill="none">
        <circle cx="32" cy="32" r="23" stroke="currentColor" strokeWidth="1" />
        <circle cx="32" cy="32" r="20" stroke="currentColor" strokeDasharray="1 4.24" strokeWidth="3" />
        <path d="M3 32l29-5 29 5-29 5Z" fill="#655c4b" />
        <path d="M32 1l7 31-7 31-7-31Z" fill="#fffdf3" stroke="#584f42" />
        <path d="M32 1v31h-7zM32 32h7l-7 31z" fill="#433e36" />
        <path d="M32 1v31h7z" fill="#ac3c2b" />
        <circle cx="32" cy="32" r="3" fill="#493f32" />
      </svg>
    </div>
  );
}
