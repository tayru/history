import additions from './additions.json';

export function Brand({ national }) {
  const etching = additions['3631313000'][0];
  return (
    <>
      <div className="brand">
        <svg
          className="pitcher"
          viewBox="0 0 64 68"
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path
            d="M5 5Q32 0 59 5V34Q59 54 32 65Q5 54 5 34Z"
            fill="var(--claret)"
            stroke="currentColor"
          />
          <path d="M8 8Q32 4 56 8" stroke="currentColor" strokeWidth="2" />
          <g fill="currentColor">
            <path d="M9 29q4-1 7 3l2 5-9 2zM10 41l9-2 6 6-1 6-8-1zM20 36l-1-3q8 5 12 4l2 7-6 0zM27 46l7 1 4 7-6 7-6-4zM18 52l6 1 1 5zM35 39q6 4 5 12l-4-6z" />
          </g>
          <g transform="translate(27 24) rotate(34)">
            <path d="M0-9C3-21 17-17 16-6" stroke="#fffaf0" style={{ strokeWidth: 3 }} />
            <path
              d="M-14-6Q-15-9-10-9C-2-15 6-11 10-7Q13-4 19-5L19 5Q13 4 10 7C6 11-2 15-10 9Q-15 9-14 6Z"
              fill="#fffaf0"
            />
            <path d="M-10-6v12M-6 7Q1 12 7 6M13-3v6" stroke="var(--claret)" />
            <path d="M21-6v12" stroke="#fffaf0" style={{ strokeWidth: 3 }} />
          </g>
          <path
            d="M47 36C56 44 43 49 40 56M44 38C51 44 42 48 42 51M50 34Q56 38 53 43"
            stroke="#fffaf0"
            style={{ strokeWidth: 2.4 }}
          />
        </svg>
        <h1>
          {national ? 'Россия' : 'Воронеж и область'}<span>Исторический атлас</span>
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
