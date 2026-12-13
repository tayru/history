import { createContext, useContext, useLayoutEffect, useRef } from 'react';
import { icons, places, photos, credits } from './data';
export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);
export function Icon({ name }) {
  // Only the bundled icon sprite is trusted markup.
  return (
    <span
      aria-hidden="true"
      style={{ display: 'contents' }}
      dangerouslySetInnerHTML={{ __html: icons[name] }}
    />
  );
}
export function Button({ name, label, ...props }) {
  return (
    <button title={label} aria-label={label} {...props}>
      <Icon name={name} />
    </button>
  );
}
export function Select({ id, label, options, value, change, placeholder, hidden = false }) {
  return (
    <select
      id={id}
      aria-label={label}
      hidden={hidden}
      value={value}
      onChange={(e) => change(e.target.value)}
    >
      {placeholder && <option value="">{placeholder}</option>}
      {options.map((o) => {
        const [key, text] = Array.isArray(o) ? o : [o, o];
        return (
          <option value={key} key={key}>
            {text}
          </option>
        );
      })}
    </select>
  );
}
export function Link({ url, children }) {
  return /^https?:\/\//i.test(url) ? (
    <a href={url} target="_blank" rel="noopener noreferrer">
      {children} ↗
    </a>
  ) : null;
}
export function Refs({ items = [] }) {
  return (
    <div className="hsource">
      {items.map(([name, url], i) => (
        <span key={i}>
          {i ? ' · ' : ''}
          <Link url={url}>{name}</Link>
        </span>
      ))}
    </div>
  );
}
export function Save({ p }) {
  const { saved, toggle } = useApp();
  return (
    <Button
      className="save"
      data-save={p.id}
      name="bookmark"
      label={(saved.has(p.id) ? 'Убрать из избранного — ' : 'Сохранить — ') + p.title}
      aria-pressed={saved.has(p.id)}
      onClick={() => toggle(p.id)}
    />
  );
}
export function Picture({ f }) {
  return <img src={photos[f[0]].url} alt={f[3]} draggable={false} />;
}
export function Credit({ f }) {
  const [a, l] = credits[f[0]] || ['Автор неизвестен'];
  return (
    <span className="src">
      {f[3]} · {f[2]}
      <br />
      {a} · <Link url={photos[f[0]].source}>Wikimedia Commons</Link> ·{' '}
      {l ? (
        <Link
          url={
            'https://creativecommons.org/' +
            (l.startsWith('zero') ? 'publicdomain/' : 'licenses/') +
            l +
            '/'
          }
        >
          {l.startsWith('zero') ? 'CC0' : 'CC ' + l.replace('/', ' ').toUpperCase()}
        </Link>
      ) : (
        'Общественное достояние'
      )}
    </span>
  );
}
export function Dialog({ id = 'dialog', label, css = '', close, children }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const el = ref.current;
    const viewport = window.visualViewport;
    function resize() {
      if (id !== 'finder') return;
      const h = viewport?.height || innerHeight;
      el.style.setProperty('--available', h + 'px');
      el.classList.toggle('short', h < 460);
    }
    resize();
    el.showModal();
    viewport?.addEventListener('resize', resize);
    return () => {
      viewport?.removeEventListener('resize', resize);
      el.close();
    };
  }, [id]);
  return (
    <dialog
      id={id}
      className={css}
      ref={ref}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) {
          let r = ref.current.getBoundingClientRect();
          if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
            close();
        }
      }}
    >
      {id === 'dialog' && (
        <Button name="x" className="round close" data-action="close" label="Закрыть" onClick={close} />
      )}
      {children}
    </dialog>
  );
}
export function StoryLink({ id }) {
  const { show } = useApp();
  return (
    <button data-read={id} onClick={() => show('story', { p: places[id], i: 0 })}>
      <Icon name="images" />
      {places[id].title}
    </button>
  );
}
export function ObjectLink({ id, children }) {
  const { show } = useApp();
  return (
    <button data-openobj={id} onClick={() => show('record', { id })}>
      {children}
    </button>
  );
}
export function SearchBox({ id, label, value, change, placeholder = label }) {
  return (
    <label>
      <Icon name="search" />
      <input
        type="search"
        autoComplete="off"
        id={id}
        aria-label={label}
        placeholder={placeholder}
        value={value}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
}
