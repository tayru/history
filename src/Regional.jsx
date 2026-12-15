import { useEffect, useState } from 'react';
import { Link } from './ui';

const origin = 'https://vrn-heritage.ru';

const clean = (s) => s.replace(/\s+/g, ' ').trim();

// Parse in an inert template. Never insert remote markup into the page.
export function readArticle(payload, source) {
  const html = payload?.content?.rendered;
  if (payload?.id !== source.id || typeof html !== 'string' || html.length > 2000000)
    throw Error('article');
  const template = document.createElement('template');
  template.innerHTML = html;
  const root = template.content;
  root.querySelectorAll('script,style,iframe,object,embed,noscript,svg').forEach((el) => el.remove());
  const pictures = [],
    seen = new Set();
  for (const img of root.querySelectorAll('img')) {
    const input = img.getAttribute('src') || '';
    const src = input.replace(/^http:/, 'https:').replace('/html/wp/wp-content/', '/wp-content/');
    if (!src.startsWith(origin + '/wp-content/uploads/') || !/[.](?:jpe?g|png)$/i.test(src)) continue;
    if (typeof URL.canParse === 'function' && !URL.canParse(src)) continue;
    const url = new URL(src);
    if (url.origin !== origin || !url.pathname.startsWith('/wp-content/uploads/') || seen.has(url.href))
      continue;
    seen.add(url.href);
    const caption = clean(
      img.closest('figure')?.querySelector('figcaption')?.textContent || img.alt || ''
    );
    pictures.push({ src: url.href, title: caption || source.title, url: source.url, remote: true });
  }
  if (!pictures.length) throw Error('empty');
  return { pictures };
}

// Check the exact file list even when the approved article later changes.
export function approvedPhotos(payload, source) {
  const credits = new Map(source.permissions.map((v) => [v.src, v.author]));
  const pictures = readArticle(payload, source)
    .pictures.filter((v) => credits.has(v.src))
    .map((v) => ({ ...v, credit: [credits.get(v.src), 'С разрешения правообладателя', source.url] }));
  if (!pictures.length) throw Error('empty');
  return { pictures };
}

export function useArticle(source) {
  const [request, setRequest] = useState(null);
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!source?.permissions?.length) return;
    const ctrl = new AbortController();
    let active = true;
    const timeout = setTimeout(() => ctrl.abort(), 12000);
    fetch(origin + '/wp-json/wp/v2/posts/' + source.id + '?_fields=id,content', {
      signal: ctrl.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
    })
      .then((r) => {
        if (!r.ok) throw Error('http');
        return r.json();
      })
      .then((payload) => {
        if (!active) return;
        const next = approvedPhotos(payload, source);
        setResult({ source, request, ...next });
      })
      .catch(() => {
        if (active) setResult({ source, request, failed: true });
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      active = false;
      ctrl.abort();
      clearTimeout(timeout);
    };
  }, [source, request]);
  const article = !source
    ? null
    : result?.source === source && result.request === request
      ? result
      : { loading: true };
  return [article, () => setRequest({ source })];
}

export function RegionalGallery({ article, source, retry, open }) {
  const [failed, setFailed] = useState(new Set());
  if (!article || article.loading || article.failed)
    return (
      <div className="regionalRequest">
        {article?.failed && <p role="status">Сайт источника не ответил или фото недоступны.</p>}
        {!article || article.loading ? (
          <span role="status">Загружаем фото…</span>
        ) : (
          <button type="button" onClick={retry}>
            Попробовать ещё раз
          </button>
        )}
        <Link url={source.url}>Статья в областном каталоге</Link>
      </div>
    );
  return (
    <section className="regionalGallery">
      <strong>Областной каталог · {article.pictures.length}</strong>
      <div>
        {article.pictures.map((v, i) => (
          <figure key={v.src}>
            {failed.has(v.src) ? (
              <button
                className="retryPicture"
                onClick={() =>
                  setFailed((prev) => {
                    const next = new Set(prev);
                    next.delete(v.src);
                    return next;
                  })
                }
              >
                Не загрузился снимок {i + 1}. Повторить
              </button>
            ) : (
              <button aria-label={'Увеличить снимок ' + (i + 1)} onClick={() => open(v.src)}>
                <img
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  src={v.src}
                  alt={v.title}
                  onError={() => setFailed((prev) => new Set(prev).add(v.src))}
                />
              </button>
            )}
            <figcaption>
              {v.title} · {v.credit[0]}
            </figcaption>
          </figure>
        ))}
      </div>
      <Link url={source.url}>Источник · Областной каталог наследия</Link>
    </section>
  );
}
