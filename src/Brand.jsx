export function Brand() {
  return (
    <div className="brand">
      <svg
        className="tower"
        viewBox="0 0 62 56"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
        strokeLinecap="round"
        aria-hidden="true"
      >
        <path d="M2 52h58M5 49V31h17v18m18 0V31h17v18M4 28h17m20 0h17M6 28l4-6h11m20 0h11l4 6M22 49V26l-2-3h22l-2 3v23M23 23v-9h16v9M21 14h20l-10-6zM31 8V2m0 1h6l-2 1.7L37 6h-6M26 26v23m10-23v23M22 34h18m-18 3h18M4 43h17m20 0h17M4 49h54M29 49v-7a2 2 0 1 1 4 0v7M26 17v3m10-3v3" />
        <circle cx="31" cy="18.5" r="2.1" />
        <path strokeWidth="2.6" d="M10 35v4m4-4v4m4-4v4m26-4v4m4-4v4m4-4v4M30 29v2m3-2v2" />
      </svg>
      <h1>Воронеж и область</h1>
    </div>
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
