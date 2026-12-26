import { commonsThumbs } from './src/commonsThumbs.mjs';
import { municipalPhotos } from './municipal-photos.mjs';
import { originalFor } from './towiki-review.mjs';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { additionalMedia } from './empire-import.mjs';
import { empireMedia } from './empire-media.mjs';
import holds from './data/empire/photo-holds.json' with { type: 'json' };
import reviewed from './data/empire/rights-review.json' with { type: 'json' };
import exceptions from './data/empire/exception-review.json' with { type: 'json' };
import expansion from './data/empire/photo-expansion.json' with { type: 'json' };
import subjects from './data/empire/subject-review.json' with { type: 'json' };
import replacements from './data/empire/pair-replacements.json' with { type: 'json' };
import pairs from './data/city-pairs.json' with { type: 'json' };
import legacy from './data/empire/links.json' with { type: 'json' };

const prefix = 'https://commons.wikimedia.org/wiki/File:';
const decoded = (url) => {
  if (!url?.startsWith(prefix)) return '';
  try {
    return decodeURIComponent(url.slice(prefix.length)).replaceAll(' ', '_');
  } catch {
    return '';
  }
};
const sourceFor = (file) => prefix + encodeURIComponent(file);
const dated = (r) =>
  /^https:\/\/commons\.wikimedia\.org\/w\/index\.php\?oldid=\d+$/.test(r?.revision) &&
  /^[0-9a-f]{40}$/.test(r.originalSha1) &&
  /^\d{4}-\d\d-\d\d/.test(r.checked) &&
  Number.isFinite(Date.parse(r.checked));

// A reviewer may correct the public credit, but the decision must still match
// the exact source fields they reviewed. Missing or stale evidence leaves a link.
export function approvedCredit(r, [file, author, license, terms, sha1]) {
  if (
    r?.status !== 'verified' ||
    !Array.isArray(r.reasons) ||
    r.reasons.length ||
    !/^[0-9a-f]{64}$/.test(r.responseSha256) ||
    !dated(r) ||
    !file ||
    file !== r.file ||
    decoded(r.source) !== file ||
    (sha1 && sha1 !== r.originalSha1) ||
    r.author !== author ||
    r.license !== license ||
    r.terms?.replace(/\/$/, '') !== terms?.replace(/\/$/, '')
  )
    return null;
  const credit = r.credit ?? author;
  if (typeof credit !== 'string' || !credit.trim() || /[<>\x00-\x1f]/.test(credit)) return null;
  return credit;
}

export function regionalMedia(index, blocked) {
  const archive = JSON.parse(
    gunzipSync(readFileSync(new URL('./data/empire/commons.json.gz', import.meta.url)))
  );
  const withheld = new Map(holds.map((row) => [row.record, row.source]));
  const links = {},
    accepted = {};
  const excluded = new Set(Object.values(blocked).map((x) => decoded(x.url)));
  // The larger review ledger stays in the build environment. A new archive row
  // with no exact decision always falls back to the source page.
  const commons = JSON.parse(
    gunzipSync(readFileSync(new URL('./data/empire/commons-review.json.gz', import.meta.url)))
  );
  const records = { ...reviewed.records, ...exceptions.records };
  for (const [id, r] of Object.entries(commons.records)) {
    if (records[id]) throw Error('Двойное решение по фотографии ' + id);
    const check = subjects.records[id];
    if (
      check &&
      (!r.subjectReview ||
        check.file !== r.file ||
        check.revision !== r.revision ||
        check.originalSha1 !== r.originalSha1 ||
        !['confirmed', 'pending', 'link-only'].includes(check.status))
    )
      throw Error('Проверить изображённое произведение ' + id);
    const stale = r.basis === 'towiki' && !originalFor(id, r);
    records[id] = stale || check?.status === 'link-only' ? { ...r, status: 'link-only' } : r;
  }
  const rejected = new Set(
    Object.values(records)
      .filter((r) => r.status !== 'verified')
      .map((r) => r.originalSha1)
  );
  for (const item of Object.values(blocked)) if (item.originalSha1) rejected.add(item.originalSha1);
  for (const r of Object.values(records)) if (r.status !== 'verified') excluded.add(r.file);
  for (const [id, [url, author, license, terms]] of Object.entries(legacy)) {
    const file = decoded(url);
    if (!file) throw Error('Адрес источника ' + id);
    const credit = approvedCredit(records[id], [file, author, license, terms]);
    if (credit && !excluded.has(file) && !rejected.has(records[id].originalSha1))
      links[id] = [url, credit, license, terms];
    else withheld.set(id, url);
  }
  const main = empireMedia(links, index, blocked);
  for (const [id, details] of Object.entries(links)) {
    if (!main[id]) throw Error('Проверить привязку ' + id);
    main[id].credit = details;
    main[id].checked = records[id].checked.slice(0, 10);
  }
  for (const [id, meta] of Object.entries(archive)) {
    if (excluded.has(meta[0]) || rejected.has(meta[4])) {
      withheld.set(id, sourceFor(meta[0]));
      continue;
    }
    const credit = approvedCredit(records[id], meta);
    if (!credit) {
      withheld.set(id, sourceFor(meta[0]));
      continue;
    }
    const row = meta.slice();
    row[1] = credit;
    row[5] = records[id].checked.slice(0, 10);
    accepted[id] = row;
  }
  const oldNames = new Set(Object.values(legacy).map((row) => decoded(row[0])));
  for (const [id, r] of Object.entries(expansion)) {
    if (
      excluded.has(r.file) ||
      rejected.has(r.originalSha1) ||
      legacy[id] ||
      archive[id] ||
      withheld.has(id) ||
      !dated(r) ||
      decoded(r.source) !== r.file ||
      !r.linkedBy ||
      oldNames.has(r.file) ||
      r.license === 'FAL'
    )
      throw Error('Проверить новое фото ' + id);
    accepted[id] = [
      r.file,
      r.author,
      r.license,
      r.terms,
      r.originalSha1,
      r.checked.slice(0, 10),
      r.linkedBy,
    ];
  }
  // A separately verified modern frame can illustrate the same object. Keep
  // the excluded original accessible only through references.
  for (const [id, r] of Object.entries(replacements)) {
    const frame = pairs.find((p) => p.reg === id)?.after;
    if (
      !frame ||
      !r.linkedBy ||
      !withheld.has(id) ||
      accepted[id] ||
      legacy[id] ||
      archive[id]?.[0] === frame.file ||
      archive[id]?.[4] === r.originalSha1 ||
      excluded.has(frame.file) ||
      rejected.has(r.originalSha1) ||
      r.revision !== frame.revision ||
      r.source !== frame.url ||
      !approvedCredit(r, [frame.file, frame.author, frame.license, frame.terms])
    )
      throw Error('Проверить замену снимка ' + id);
    accepted[id] = [
      r.file,
      r.credit,
      r.license,
      r.terms,
      r.originalSha1,
      r.checked.slice(0, 10),
      r.linkedBy,
    ];
  }
  const extra = additionalMedia(accepted, blocked, legacy);
  for (const [id, row] of extra) {
    if (records[id]?.basis !== 'towiki') continue;
    const proof = originalFor(id, records[id]);
    if (!proof) throw Error('Нет подтверждения первоисточника ' + id);
    if (proof.width < 960) row[7] = proof.width;
    row[8] = [proof.originRevision, proof.title, proof.checkedAt.slice(0, 10)];
  }
  for (const [id, r] of Object.entries(expansion)) {
    if (r.linkedBy === id && (
      !r.visual || !r.registryMatch?.trim() || !r.note?.includes(id) ||
      !r.evidence?.startsWith('https://upload.wikimedia.org/wikipedia/commons/') ||
      decodeURIComponent(new URL(r.evidence).pathname.split('/').pop()) !== r.file
    )) throw Error('Проверить привязку к реестру ' + id);
    if (r.pngPreview) {
      const row = extra.get(id);
      if (!row || !r.visual || !/\.tiff?$/i.test(r.file) || r.smallOriginal || r.jpegPreview ||
          decodeURIComponent(r.preview) !== decodeURIComponent(commonsThumbs(r.file, row[4], 'png').remote))
        throw Error('Проверить миниатюру PNG ' + id);
      row.push('png');
    }
    if (!r.smallOriginal) continue;
    const row = extra.get(id);
    if (!r.visual || !row || !/\.jpe?g$/i.test(r.file) ||
        !Number.isInteger(r.previewWidth) || r.previewWidth < 400 || r.previewWidth >= 960 ||
        !Number.isInteger(r.originalBytes) || r.originalBytes < 1 || r.originalBytes > 2000000 ||
        decodeURIComponent(r.preview) !== decodeURIComponent(commonsThumbs(r.file, row[4], r.previewWidth).remote))
      throw Error('Проверить оригинал JPEG ' + id);
    row.push(r.previewWidth);
  }
  const municipal = new Map();
  for (const { id, file, p } of municipalPhotos()) {
    if (main[id] || extra.has(id) || withheld.has(id)) throw Error('Повторное фото ' + id);
    municipal.set(id, file);
    main[id] = {
      image: file,
      credit: [p.source, p.author + ' · ' + p.changes, p.license, p.licenseUrl],
      publisher: new URL(p.source).hostname.replace(/^www\./, ''),
      checked: p.checkedAt,
      ...(id === '361610521020005' && p.source === 'https://domophoto.ru/photo/242868/'
        ? {
            caption: 'Проспект Революции, 13 в 2022 году, после разрушения исторического дома',
            siteNote: 'Снимок сделан после разрушения дома. В 2019 году от исторического здания оставалась часть стен.',
            siteSource: 'https://prokuratura-vrn.ru/print.php?id=10551',
          }
        : {}),
    };
  }
  return { main, extra, links, withheld, municipal };
}
