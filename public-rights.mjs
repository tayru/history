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
      // A neighbouring monument must not be offered as a photo of this site.
      if (!ref.mismatch) links.push([o.title, ref.url]);
      delete o.image;
    }
    if (data.collection[o.id])
      data.collection[o.id] = data.collection[o.id].filter((v) => {
        const entry = linked['collection/' + v.file + '.jpg'];
        if (!entry) return true;
        if (!entry.mismatch) links.push([v.title, v.url]);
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
// Printed page, scan page and original file hash were matched against the 1899 edition.
const secondIssue = {
  'collection/197513288.jpg': [119, 147, '5bc370078c65072b89e2eea7cd52ba02737c02a6'],
  'collection/197513293.jpg': [131, 159, 'e44cf962ee97dd0ce3807a6d59d1d423424bdbfb'],
  'collection/197513307.jpg': [167, 195, '7b9e2767092d82720d54130c2525bf4940a61e90'],
};
const guidePlates = {
  'collection/197522844.jpg': [225, 243, '2c3ab3747a52b5df68e285a2713ef2e603eda607'],
  'collection/197522846.jpg': [null, 245, '271fd6d72b590d73be73d798dd603ac7351b833f'],
  'collection/197522836.jpg': [231, 251, '0b759da2b76b8c0f4cac2c06d472b4d016f771c3'],
  'collection/197522837.jpg': [235, 255, '570e89a71ac17c4ad998b2d55234d11c56733c1c'],
  'collection/197522841.jpg': [217, 235, '55aaf94220d5a452a86d30f958a49ba59f72f968'],
};
function reviewedBasis(key, r) {
  const second = Object.hasOwn(secondIssue, key);
  const plate = second ? secondIssue[key] : guidePlates[key];
  if (plate || r.basis?.startsWith('railway-guide-')) {
    const year = second ? '1900' : '1899';
    return !!plate && r.basis === 'railway-guide-' + year &&
      r.template === 'PD-RusEmpire' && r.dateText === year &&
      r.book === 'https://rusneb.ru/catalog/000199_000009_00396316' + (second ? '1/' : '0/') &&
      r.scan === 'https://commons.wikimedia.org/?curid=' + (second ? '197393309' : '138413203') &&
      r.scanSha1 === (second ? 'f477ca301f4658f6c4218354823958df8a06c722' : '2a2f8c5a9bd7d4654f52955e92ca0700981a18a4') &&
      r.printedPage === plate[0] && r.folio === plate[1] && r.originalSha1 === plate[2];
  }
  if (key === 'collection/138918078.jpg')
    return r.basis === 'scherer' && r.plate === 11 && r.template === 'PD-RusEmpire' &&
      r.originalSha1 === 'c53685771f693a02b193c05c4a5501a77154247e' &&
      r.book === 'https://and110.ucoz.ru/DR/19/sam01.html';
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
