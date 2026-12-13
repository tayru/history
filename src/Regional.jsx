import { useEffect, useState } from 'react';
import { Link } from './ui';

const origin = 'https://vrn-heritage.ru';
const cache = new Map();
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
  root.querySelectorAll('table,figure,figcaption').forEach((el) => el.remove());
  root.querySelectorAll('br').forEach((el) => el.replaceWith('\n'));
  const paragraphs = [...root.querySelectorAll('p,li,h2,h3,h4')]
    .flatMap((el) => el.textContent.split(/\n\s*\n/))
    .map(clean)
    .filter((s) => s && s !== source.title);
  if (paragraphs[0]?.length < 60 && /^(?:[гсдхп]\.\s*|ул\.|пос\.|р\.п\.)/i.test(paragraphs[0]))
    paragraphs.shift();
  if (!pictures.length && !paragraphs.length) throw Error('empty');
  return { pictures, paragraphs: [...new Set(paragraphs)] };
}

export function useArticle(source) {
  const [state, set] = useState(() => cache.get(source?.id));
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!source || cache.has(source.id)) return;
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
        const next = readArticle(payload, source);
        if (cache.size >= 30) cache.delete(cache.keys().next().value);
        cache.set(source.id, next);
        set(next);
      })
      .catch(() => {
        if (active) set({ failed: true });
      })
      .finally(() => clearTimeout(timeout));
    return () => {
      active = false;
      ctrl.abort();
      clearTimeout(timeout);
    };
  }, [source, attempt]);
  return [
    state,
    () => {
      set(undefined);
      retry((n) => n + 1);
    },
  ];
}

export function RegionalText({ article, source }) {
  if (!article?.paragraphs?.length) return null;
  return (
    <details className="regionText">
      <summary>Описание из областного каталога</summary>
      <p className="hsource">
        <Link url={source.url}>
          Государственная инспекция историко-культурного наследия Воронежской области
        </Link>
      </p>
      {article.paragraphs.map((text, i) => (
        <p key={i}>{text}</p>
      ))}
    </details>
  );
}

export function RegionalGallery({ article, source, retry, open }) {
  const [failed, setFailed] = useState(new Set());
  if (!article) return <p role="status">Загружаем областной каталог…</p>;
  if (article.failed || !article.pictures.length)
    return (
      <p className="regionalLink" role="status">
        {article.failed && (
          <>
            Областной каталог не загрузился. <button onClick={retry}>Повторить</button>{' '}
          </>
        )}
        <Link url={source.url}>Открыть источник</Link>
      </p>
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
            <figcaption>{v.title}</figcaption>
          </figure>
        ))}
      </div>
      <Link url={source.url}>Источник · Воронежская область</Link>
    </section>
  );
}
