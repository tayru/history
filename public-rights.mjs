import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import pdReview from './data/pd-review.json' with { type: 'json' };
import pdCredits from './data/pd-credits.json' with { type: 'json' };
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

// The CSV covers generated copies. The register separately pins each original.
export function checkedSources(photos, evidence) {
  const remaining = new Set([...photos].filter(([, p]) => p.mode === 'В атласе').map(([key]) => key));
  const sources = new Map();
  for (const e of evidence) {
    const item = photos.get(e.file);
    if (e.conversion && (typeof e.conversion.resized !== 'boolean' ||
        !item?.hash || item.hash !== e.conversion.copySha256))
      throw Error('Проверить обработку снимка · ' + e.file);
    if (!remaining.delete(e.file) || item.license !== e.license || e.objectWarning !== false ||
        !/^https:\/\/commons\.wikimedia\.org\/w\/index\.php\?oldid=[1-9]\d*$/.test(e.revision) ||
        !/^[a-f0-9]{40}$/.test(e.originalSha1) || !/^[a-f0-9]{64}$/.test(e.responseSha256) ||
        !/^\d{4}-\d{2}-\d{2}T\d\d:\d\d:\d\dZ$/.test(e.checked) ||
        !Number.isFinite(Date.parse(e.checked)) || !e.artist?.trim())
      throw Error('Проверить сведения об источнике · ' + e.file);
    const prior = sources.get(item.url);
    if (prior && (prior.originalSha1 !== e.originalSha1 || prior.revision !== e.revision))
      throw Error('Разные версии одного источника · ' + e.file);
    sources.set(item.url, e);
  }
  if (remaining.size) throw Error('Не проверен источник · ' + remaining.values().next().value);
  return sources;
}

// The book is evidence only for prints matched to a specific page.
const nikitinPlates = {
  'collection/39289649.jpg': 47,
  'collection/39289650.jpg': 46,
  'collection/39289648.jpg': 47,
  'collection/39289651.jpg': 41,
  'collection/39289652.jpg': 46,
};
const nikitinFolios = {
  41: '6c6d941b7b8c5222f344498dd4b6ac2912e54f3b4e0a9b1826a507959c58d983',
  46: '821baa8b05fd7990ebb2190bbd106225e6f62c67dd9a9e9adfe1dd702a6ac3f1',
  47: '6e5f428427479b3311e54db9dcdef7473372da1ebbb0b286a3c6f8660ebcd665',
};
function reviewedBasis(key, r) {
  if (r.basis === 'nikitin-1913' || Object.hasOwn(nikitinPlates, key))
    return r.basis === 'nikitin-1913' && r.template === 'PD-RusEmpire' &&
      Object.hasOwn(nikitinPlates, key) && r.folio === nikitinPlates[key] &&
      r.book === 'https://viewer.rsl.ru/rsl01003806767?page=' + r.folio &&
      r.folioSha256 === nikitinFolios[r.folio];
  return ['card', 'self', 'map', 'scherer', 'mey', 'de-bruyn'].includes(r.basis);
}
// A public-domain label by itself is insufficient evidence for a new local copy.
export function checkPublicDomain(photos, evidence) {
  const entries = new Map(evidence.map((x) => [x.file, x]));
  for (const [key, item] of photos) {
    if (item.mode !== 'В атласе' || item.license !== 'Public domain') continue;
    const r = pdReview[key],
      credit = pdCredits[key],
      source = entries.get(key);
    if (
      !r ||
      !credit ||
      credit.basis !== r.basis ||
      credit.author !== item.author ||
      credit.artist !== source?.artist ||
      !reviewedBasis(key, r) ||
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
