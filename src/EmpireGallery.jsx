import { useState } from 'react';
import { Link } from './ui';
import { empireMedia, catalogueImages, collection, fullCatalog } from './data';
import links from '../data/empire/links.json';
const byReg = new Map();
const normalize = (url) => decodeURIComponent(url).replaceAll(' ', '_');
function add(reg, photo) {
  if (!photo.src || !photo.author || !photo.terms || !photo.license || !photo.url) return;
  const group = byReg.get(reg) || [];
  if (!group.some((x) => normalize(x.url) === normalize(photo.url))) group.push(photo);
  byReg.set(reg, group);
}
for (const [reg, meta] of Object.entries(empireMedia || {})) {
  const [url, author, license, terms] = links[reg];
  add(reg, {
    url,
    author,
    license,
    terms,
    src: meta.remote || catalogueImages[meta.image],
    thumb: meta.thumb,
    remote: !!meta.remote,
  });
}
for (const o of fullCatalog) {
  if (!o.reg) continue;
  for (const item of collection[o.id] || []) if (!item.context) add(o.reg, item);
}
export function registerPictures(rows) {
  for (const row of rows) {
    const reg = row[0],
      meta = row[8];
    if (!meta || byReg.get(reg)?.some((p) => p.verified)) continue;
    const [file, author, license, terms, hash, verified, source] = meta;
    const key = encodeURIComponent(file);
    const suffix =
      key.length > 160 && new TextEncoder().encode(file).length > 160
        ? /\.png$/i.test(file)
          ? 'thumbnail.png'
          : 'thumbnail.jpg'
        : key;
    const base =
      'https://upload.wikimedia.org/wikipedia/commons/thumb/' + hash[0] + '/' + hash + '/' + key + '/';
    add(reg, {
      author,
      license,
      terms,
      verified,
      source,
      remote: true,
      url: 'https://commons.wikimedia.org/wiki/File:' + key,
      src: base + '960px-' + suffix,
      thumb: base + '250px-' + suffix,
    });
  }
}
export const picturesFor = (reg) => byReg.get(reg);
function caution(o, p) {
  if (
    /скульптур|памятник\s|мемориал|барельеф|бюст|монумент|статуя|обелиск|надгроб|медный всадник/i.test(
      o.title + ' ' + (p.title || '')
    )
  )
    return 'Проверьте права на изображённое произведение';
  if (p.license === 'Public domain') return 'Проверьте основание общественного достояния';
  if (p.license === 'FAL') return 'Особые условия свободной лицензии FAL';
  if (p.remote) return 'Лицензия из метаданных. Дополнительные ограничения не проверены';
  return '';
}
export function riskLabel(o) {
  return picturesFor(o.reg)?.some((p) => caution(o, p)) ? (
    <small className="rightsFlag">⚠ Проверить права</small>
  ) : null;
}
export function Preview({ p }) {
  const [failed, set] = useState(false);
  if (!p || failed) return null;
  return (
    <img
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      data-loading="true"
      onLoad={(e) => e.currentTarget.removeAttribute('data-loading')}
      src={p.thumb || p.src}
      alt=""
      onError={() => set(true)}
    />
  );
}
export function recordPhotos(o) {
  return (picturesFor(o.reg) || []).map((p) => ({
    ...p,
    title: p.title || o.title,
    warning: caution(o, p),
    provenance: p.verified && (
      <small style={{ display: 'block' }}>
        Метаданные Викисклада · {p.verified.split('-').reverse().join('.')}
        {p.source && (
          <>
            {' '}
            ·{' '}
            <Link
              url={
                p.source.startsWith('Q')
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
