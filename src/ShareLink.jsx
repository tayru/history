import { voronezhOnly } from './edition.mjs';
import { useState, useRef, useEffect } from 'react';
export function ShareLink({ compact = false, href, label, mapRef }) {
  const [message, show] = useState('');
  const expire = useRef();
  useEffect(() => () => clearTimeout(expire.current), []);
  const action = mapRef ? 'Скопировать ссылку на этот участок карты' : 'Скопировать ссылку';
  async function copy() {
    const url = new URL(href || window.location.href, window.location.href);
    const map = mapRef?.current?.();
    if (map?.hash) {
      if (
        map.atUser &&
        !window.confirm(
          'Центр карты совпадает с вашим местоположением. Передать точные координаты в ссылке?'
        )
      )
        return;
      url.search = '';
      url.hash = map.hash;
    } else if (!voronezhOnly && !url.hash && !url.search)
      url.hash = document.getElementById('cityOnly') ? 'voronezh' : 'region=all';
    try {
      await navigator.clipboard.writeText(url.href);
      show(url.protocol === 'file:' ? 'Локальная ссылка скопирована' : 'Ссылка скопирована');
      clearTimeout(expire.current);
      expire.current = setTimeout(() => show(''), 2200);
    } catch {
      window.prompt('Скопируйте ссылку', url.href);
    }
  }
  return (
    <button
      className={'shareLink' + (compact ? ' compactShare' : '')}
      title={action}
      aria-label={action}
      onClick={copy}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l2-2" />
      </svg>
      <span>{label || (href ? 'Ссылка на план' : compact ? 'Ссылка на место' : 'Поделиться')}</span>
      <span role="status">{message}</span>
    </button>
  );
}
