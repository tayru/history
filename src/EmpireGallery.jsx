import { useState } from 'react';
import { commonsThumbs, tryNextImage } from './commonsThumbs.mjs';
import { Link } from './ui';
import { empireMedia, catalogueImages, bridge } from './data';
const byReg = new Map();
const normalize = (url) => decodeURIComponent(url).replaceAll(' ', '_');
function add(reg, photo) {
  if (!photo.src || !photo.author || !photo.terms || !photo.license || !photo.url) return;
  const group = byReg.get(reg) || [];
  if (!group.some((x) => normalize(x.url) === normalize(photo.url))) group.push(photo);
  byReg.set(reg, group);
}
for (const [reg, meta] of Object.entries(empireMedia || {})) {
  const [url, author, license, terms] = meta.credit;
  add(reg, {
    url,
    author,
    license,
    terms,
    checked: meta.checked,
    publisher: meta.publisher,
    title: meta.caption,
    siteNote: meta.siteNote,
    siteSource: meta.siteSource,
    src: meta.remote || catalogueImages[meta.image],
    thumb: meta.thumb,
    remote: !!meta.remote,
  });
}
for (const o of bridge) {
  if (!o.reg) continue;
  for (const item of o.items || []) if (!item.context) add(o.reg, item);
}
// Keep compact archive tuples until a thumbnail, attribution or record is visible.
// This also avoids generating 3 URLs for every off-screen place in the country.
const pending = new Map();
export const hasPictures = (reg) => pending.has(reg) || byReg.has(reg);
export const hasLocalPicture = (reg) => byReg.get(reg)?.some((item) => !item.remote);
export function registerPictures(rows, mediaField = 8) {
  for (const row of rows) {
    const reg = row[0],
      meta = row[mediaField];
    if (meta && !byReg.get(reg)?.some((p) => p.verified)) pending.set(reg, meta);
  }
}
export function picturesFor(reg) {
  const meta = pending.get(reg);
  if (meta) {
    pending.delete(reg);
    const [file, author, license, terms, hash, verified, source] = meta;
    const { remote, thumb } = commonsThumbs(file, hash, meta[7]);
    add(reg, {
      author,
      license,
      terms,
      verified,
      source,
      original: meta[8],
      remote: true,
      url: 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(file),
      src: remote,
      thumb,
    });
  }
  return byReg.get(reg);
}
function caution(o, p) {
  if (
    /скульптур|памятник\s|мемориал|барельеф|бюст|монумент|статуя|обелиск|надгроб|медный всадник/i.test(
      o.title + ' ' + (p.title || '')
    )
  )
    return 'Проверьте права на изображённое произведение';
  if (p.license === 'Public domain') return 'Проверьте основание общественного достояния';
  if (p.license === 'FAL') return 'Уменьшенная копия Викисклада · FAL 1.3';
  if (p.remote) return 'Лицензия из метаданных. Дополнительные ограничения не проверены';
  return '';
}
export function riskLabel(o) {
  return picturesFor(o.reg)?.some((p) => caution(o, p)) ? (
    <small className="rightsFlag">⚠ Проверить права</small>
  ) : null;
}
export function Preview({ p }) {
  const [failed, set] = useState(null);
  if (!p) return null;
  if (failed === p.src || (p.remote && (location.protocol === 'file:' || !navigator.onLine)))
    return <span className="thumbFallback">Фото в источнике</span>;
  return (
    <img
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      data-loading="true"
      onLoad={(e) => e.currentTarget.removeAttribute('data-loading')}
      title={p.author + ' · ' + p.license + ' · В списке может быть видна часть кадра'}
      src={p.thumb || p.src}
      alt=""
      onError={(e) => {
        if (!tryNextImage(e.currentTarget, p.thumb || p.src)) set(p.src);
      }}
    />
  );
}
export function recordPhotos(o) {
  return (picturesFor(o.reg) || []).map((p) => ({
    ...p,
    title: p.title || (p.verified && o.facts?.depictedPart) || o.title,
    warning: caution(o, p),
    provenance: (p.verified || p.checked) && (
      <small style={{ display: 'block' }}>
        {p.siteNote && (
          <span style={{ display: 'block' }}>
            {p.siteNote} <Link url={p.siteSource}>Проверка прокуратуры</Link>
          </span>
        )}
        {p.verified && o.facts?.depictedPart && (
          <span style={{ display: 'block' }}>На снимке — {o.facts.depictedPart}</span>
        )}
        <Link url={p.url}>{p.publisher || 'Метаданные Викисклада'}</Link> · {(p.verified || p.checked).split('-').reverse().join('.')}
        {p.original && (
          <span style={{ display: 'block' }}>
            <Link url={p.original[0]}>Товики · {p.original[1]}</Link>
            {p.author === 'Maximaximax' && ' · Максим Вотяков'}
            {' · '}{p.original[2].split('-').reverse().join('.')}
          </span>
        )}
        {p.source && (
          <>
            {' '}
            ·{' '}
            <Link
              url={
                p.source === o.reg
                  ? 'https://ru-monuments.toolforge.org/get_info.php?id=' + o.reg
                  : p.source.startsWith('Q')
                  ? 'https://www.wikidata.org/wiki/' + p.source
                  : 'https://ru.wikivoyage.org/wiki/' + encodeURI(p.source.replaceAll(' ', '_'))
              }
            >
              Привязка к объекту
            </Link>
          </>
        )}
      </small>
    ),
  }));
}
