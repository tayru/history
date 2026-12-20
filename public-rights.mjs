import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import pdReview from './data/pd-review.json' with { type: 'json' };
import linked from './data/links-only.json' with { type: 'json' };

const custom = '1 и 2 блоки НВАЭС.JPG';

export function ccTerms(label) {
  if (label === 'CC0') return 'https://creativecommons.org/publicdomain/zero/1.0';
  const match = /^CC (BY(?:-SA)?) ((?:[234]\.0|2\.5))$/.exec(label);
  return match && 'https://creativecommons.org/licenses/' + match[1].toLowerCase() + '/' + match[2];
}

// Validate the credit rendered by the atlas, independently of private audit notes.
export function checkCredit({ file, author, license, terms = '', url }) {
  const stop = (reason) => {
    throw Error('Права · ' + file + ' · ' + reason);
  };
  if (
    typeof author !== 'string' ||
    !author.trim() ||
    /[<>]/.test(author) ||
    (license !== 'Public domain' && /unknown author|автор неизвестен|не установлен/i.test(author))
  )
    stop('нет подписи автора');
  if (
    typeof url !== 'string' ||
    !/^https:\/\/(commons\.wikimedia\.org\/wiki\/File:|ru\.wikivoyage\.org\/wiki\/Файл:)[^#?\s]+$/.test(
      url
    )
  )
    stop('нужна страница файла');
  const name = decodeURIComponent(url.split('/wiki/')[1].replace(/^[^:]+:/, '')).replaceAll('_', ' ');
  if (!name.trim() || /[\\/\x00-\x1f]/.test(name)) stop('неверное имя источника');
  if (url.startsWith('https://ru.wikivoyage.org/'))
    stop('проверить лицензию и права на изображённый объект');
  if (Object.hasOwn(linked, file) || linkedNames.has(name)) stop('разрешена только ссылка на источник');
  if (
    name === 'Lochstab Kostenki.jpg' &&
    (author !== 'Thilo Parg / Wikimedia Commons' || license !== 'CC BY-SA 4.0')
  )
    stop('проверить требуемую автором подпись');
  if (license === 'Attribution' || name === custom) {
    if (name !== custom || license !== 'Attribution' || author !== 'Лаппи' || terms !== url)
      stop('проверить индивидуальные условия');
    return;
  }
  if (license === 'Public domain') {
    if (
      terms &&
      terms !== url &&
      !/^https:\/\/creativecommons\.org\/publicdomain\/mark\/1\.0\/?$/.test(terms)
    )
      stop('неверная ссылка на статус общественного достояния');
    return;
  }
  const expected = ccTerms(license);
  if (!expected || typeof terms !== 'string' || terms.replace(/\/$/, '') !== expected)
    stop('лицензия или ссылка на условия не прошла проверку');
}

const linkedNames = new Set(
  Object.values(linked).map(({ url }) =>
    decodeURIComponent(url.split('/wiki/')[1].replace(/^[^:]+:/, '')).replaceAll('_', ' ')
  )
);

// Keep the full set of references for personal builds. Public albums expose only
// external links for unresolved items, including in comparisons and search.
export function useExternalLinks(data, catalog, index) {
  const album = data.photos;
  for (const p of album.places) {
    const original = p.frames;
    p.frames = original.filter(([id, period, date, title]) => {
      const ref = linked[id + '.jpg'];
      if (!ref) return true;
      album.outside.push([p.id, period, date + ' · ' + title, ref.url]);
      return false;
    });
    if (!p.frames.length) throw Error('Нет публичных кадров для ' + p.title);
    if (p.frames[0] !== original[0]) p.lead = p.frames[0][3];
    const pair = album.pairs[p.id];
    if (pair) {
      const [a, b] = pair.slice(0, 2).map((i) => p.frames.indexOf(original[i]));
      if (a < 0 || b < 0) delete album.pairs[p.id];
      else album.pairs[p.id] = [a, b, pair[2]];
    }
  }
  if (data.supplement)
    data.supplement.extra = data.supplement.extra.filter(([id, period, date, title]) => {
      const ref = linked[id + '.jpg'];
      if (!ref) return true;
      album.outside.push([null, period, date + ' · ' + title, ref.url]);
      return false;
    });
  for (const o of catalog) {
    const ref = linked['images/' + index[o.image] + '.jpg'];
    const links = [];
    if (ref) {
      links.push([o.title, ref.url]);
      delete o.image;
    }
    if (data.collection[o.id])
      data.collection[o.id] = data.collection[o.id].filter((v) => {
        if (!linked['collection/' + v.file + '.jpg']) return true;
        links.push([v.title, v.url]);
        return false;
      });
    if (links.length) o.externalPhotos = links;
  }
  for (const [name, id] of Object.entries(index))
    if (linked['images/' + id + '.jpg']) delete index[name];
}

// Inspect the whole publication directory, including old files left by earlier builds.
export function checkWebTree(root, expected, prefix = '') {
  for (const entry of readdirSync(join(root, prefix), { withFileTypes: true })) {
    const path = prefix + entry.name;
    if (entry.isDirectory() && [...expected].some((file) => file.startsWith(path + '/')))
      checkWebTree(root, expected, path + '/');
    else if (!entry.isFile() || !expected.has(path))
      throw Error('Посторонний файл в публичной сборке · ' + path);
  }
}

// A public-domain label by itself is insufficient evidence for a new local copy.
export function checkPublicDomain(photos, evidence) {
  const entries = new Map(evidence.map((x) => [x.file, x]));
  for (const [key, item] of photos) {
    if (item.mode !== 'В атласе' || item.license !== 'Public domain') continue;
    const r = pdReview[key],
      source = entries.get(key);
    if (
      !r ||
      !['card', 'self', 'map', 'scherer', 'mey', 'de-bruyn'].includes(r.basis) ||
      r.source !== item.url ||
      r.copySha256 !== item.hash ||
      !source ||
      source.license !== item.license ||
      source.originalSha1 !== r.originalSha1 ||
      source.revision !== r.revision ||
      !source.pd?.includes(r.template)
    )
      throw Error('Нужно проверить основание общественного достояния · ' + key);
  }
}
