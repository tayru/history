import { useState, createContext, useContext, useLayoutEffect, useRef, useCallback } from 'react';
import { icons, places, photos, credits, cardNotes, smallPhotos } from './data';
import { archiveCredit, displayAuthor, editionNote, licenseName } from './photoCredits.mjs';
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
// Native lazy loading fetches many screens ahead in a long, image-heavy list.
let nearScreen;
const pendingPreviews = new WeakMap();
function cancelPreview(img) {
  clearTimeout(pendingPreviews.get(img));
  pendingPreviews.delete(img);
}
function watchPreview(img) {
  if (!img) return;
  if (!window.IntersectionObserver) {
    img.src = img.dataset.preview;
    return;
  }
  nearScreen ??= new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      cancelPreview(target);
      if (!isIntersecting || !target.isConnected) continue;
      const load = () => {
        pendingPreviews.delete(target);
        nearScreen.unobserve(target);
        if (target.isConnected) target.src = target.dataset.preview;
      };
      // Skip transient tiles while flinging the archive. Load the first screen immediately.
      const gallery = target.closest('#gallery');
      if (!gallery?.scrollTop) {
        load();
        continue;
      }
      let previous = gallery.scrollTop;
      function settle() {
        const y = gallery.scrollTop;
        if (Math.abs(y - previous) < 120) return load();
        previous = y;
        pendingPreviews.set(target, setTimeout(settle, 70));
      }
      pendingPreviews.set(target, setTimeout(settle, 70));
    }
  }, { rootMargin: '200px 0px', scrollMargin: '160px 0px' });
  nearScreen.observe(img);
  return () => {
    nearScreen.unobserve(img);
    cancelPreview(img);
  };
}

export function ListPhoto({ src, alt = '', compact = false }) {
  const preview = compact && smallPhotos.has(src) ? 'previews/' + src : src;
  return (
    <img key={preview} ref={watchPreview} data-preview={preview} decoding="async" alt={alt} draggable={false}
      onError={preview === src ? undefined : e => {
        const img = e.currentTarget;
        if (img.getAttribute('src') === preview) img.src = src;
      }} />
  );
}

export function Picture({ f }) {
  return <img src={photos[f[0]].url} alt={f[3]} draggable={false} />;
}
export function MapCredit() {
  return (
    <>
      <a href="https://openfreemap.org/" target="_blank" rel="noopener noreferrer">
        OpenFreeMap
      </a>{' '}
      ©{' '}
      <a href="https://openmaptiles.org/" target="_blank" rel="noopener noreferrer">
        OpenMapTiles
      </a>{' '}
      ©{' '}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
        OpenStreetMap
      </a>
    </>
  );
}
export function PhotoCredit({ credit, url, date }) {
  const [opened, setOpened] = useState(null);
  const expanded = opened === (url || credit);
  const card = cardNotes[url];
  if (!credit?.[0] && url?.startsWith('https://vrn-heritage.ru/'))
    return <span className="regionalAttribution">{date && <>{date} · </>}<Link url={url}>Областной каталог наследия</Link> · Права на публикацию не подтверждены</span>;
  if (!credit?.[0]) return url ? <Link url={url}>Источник</Link> : null;
  const [name, label, terms] = credit;
  const author = displayAuthor(name);
  const reuse =
    label === 'FAL'
      ? 'Укажите автора, дайте ссылки на оригинал и FAL 1.3. Для переработки укажите изменения и их автора, сохраните FAL или совместимую лицензию.'
      : label === 'Public domain'
        ? 'Источник обозначил материал как общественное достояние. Проверьте статус для своей страны.'
        : label === 'CC0'
          ? 'Условия CC0 допускают повторное использование без обязательного указания автора.'
          : label === 'Attribution'
            ? 'При использовании укажите правообладателя.'
            : label?.startsWith('CC BY')
              ? 'Укажите автора, источник, лицензию и изменения.' +
                (label.includes('-SA')
                  ? ' При публикации переработки сохраните лицензию или выберите совместимую по её условиям.'
                  : '')
              : 'Для повторной публикации уточните условия у правообладателя.';
  return (
    <span className="photoTerms">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setOpened(expanded ? null : url || credit)}
      >
        {card?.attributed ? 'Атрибуция Викисклада · ' : ''}{author}
        {date ? ' · ' + date : ''} · {licenseName(label)} {expanded ? '▴' : '▾'}
      </button>
      {expanded && (
        <span className="photoDisclosure">
          {card?.sourceTitle && <span>Название на Викискладе · {card.sourceTitle}</span>}
          <span>{card?.attributed ? 'По данным Викисклада' : 'Автор'} · {author}</span>
          <span>
            {url && <Link url={url}>Первоисточник</Link>}{' '}
            {terms && terms !== url ? <Link url={terms}>{licenseName(label)}</Link> : licenseName(label)}
          </span>
          {card?.revision && (
            <span>
              <Link url={card.revision}>Редакция описания</Link>{card.checked && ' · Сверено ' + card.checked}
            </span>
          )}
          <span>
            {card?.originalSize
              ? 'JPEG Викисклада без изменений. В списке может быть видна часть кадра.'
              : card?.reencoded
              ? (card.reencoded === 'scaled' ? 'Размер уменьшен. ' : 'Размер сохранён. ') +
                'JPEG перекодирован. В списке может быть видна часть кадра.'
              : label === 'FAL'
              ? 'Уменьшенная копия Викисклада. В списке видна часть кадра.'
              : card?.note
                ? 'В списке может быть видна только часть кадра.'
                : 'Копия для атласа. Размер может быть уменьшен. В списке может быть видна часть кадра.'}
          </span>
          {editionNote(card) && <span>{editionNote(card)}</span>}
          {card?.note && (
            <span>
              {card.note}
              {card.url && (
                <>
                  {' '}
                  <Link url={card.url}>{card.label}</Link>
                </>
              )}
            </span>
          )}
          <span>{reuse}</span>
          <a href="#rights" target="_blank" rel="noopener noreferrer">
            Источники и права ↗
          </a>
        </span>
      )}
    </span>
  );
}
export function Credit({ f }) {
  return (
    <span className="src">
      {f[3]} · {f[2]}
      <br />
      <PhotoCredit credit={archiveCredit(f, credits)} url={photos[f[0]].source} />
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
        e.stopPropagation();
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
export function StoryLink({ id, label }) {
  const { show } = useApp();
  return (
    <button data-read={id} onClick={() => show('story', { p: places[id], i: 0 })}>
      <Icon name="images" />
      {label || places[id].title}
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
// Only claim horizontal swipes. Leave vertical scrolling and pinch zoom to the browser.
export function usePhotoSwipe(move, enabled) {
  const start = useRef(null);
  // Chrome can consume the next tap to stop an inertial scroll. React's touch
  // listeners are passive, so cancel only the horizontal drag on the photo.
  const bind = useCallback((el) => {
    if (!el) return;
    function drag(e) {
      const first = start.current;
      if (!first || e.touches.length !== 1 || !e.cancelable) return;
      const dx = Math.abs(e.touches[0].clientX - first.clientX);
      const dy = Math.abs(e.touches[0].clientY - first.clientY);
      if (dx > 8 && dx > dy * 1.5) e.preventDefault();
    }
    el.addEventListener('touchmove', drag, { passive: false });
    return () => el.removeEventListener('touchmove', drag);
  }, []);
  return {
    ref: enabled ? bind : null,
    onTouchStart(e) {
      start.current = enabled && e.touches.length === 1 ? e.touches[0] : null;
    },
    onTouchCancel() {
      start.current = null;
    },
    onTouchEnd(e) {
      const first = start.current;
      start.current = null;
      if (!first || e.touches.length || !enabled) return;
      const dx = e.changedTouches[0].clientX - first.clientX;
      const dy = e.changedTouches[0].clientY - first.clientY;
      if (Math.abs(dx) >= 32 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        move(dx < 0 ? 1 : -1);
      }
    },
  };
}

export function SearchBox({ id, label, value, change, placeholder = label, onFocus, onSubmit }) {
  return (
    <label>
      <Icon name="search" />
      <input
        type="search"
        enterKeyHint="search"
        onFocus={onFocus}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing || !matchMedia('(pointer: coarse)').matches) return;
          event.currentTarget.blur();
          onSubmit?.();
        }}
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
