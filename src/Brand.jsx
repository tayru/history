import { useLayoutEffect, useRef } from 'react';

export function Brand({ scope }) {
  const brand = useRef(null);
  useLayoutEffect(() => {
    const el = brand.current;
    const root = el.closest('#root');
    if (!root) return;
    // Text zoom can wrap the title independently of the viewport width.
    const observer = new ResizeObserver(([entry]) => {
      root.style.setProperty('--brand-height', Math.ceil(entry.contentRect.height) + 'px');
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      root.style.removeProperty('--brand-height');
    };
  }, []);
  return (
    <div className="brand" ref={brand}>
      <h1>
        Исторический атлас
        <span className="brandPoint" aria-hidden="true">
          .
        </span>
      </h1>
      <span className="brandScope" title={scope}>
        {scope}
      </span>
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
