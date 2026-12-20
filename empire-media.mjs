import { reviewedArchivePhoto } from './archive-photo-rights.mjs';
import { createHash } from 'node:crypto';
import { commonsThumbs } from './src/commonsThumbs.mjs';
import holds from './data/empire/photo-holds.json' with { type: 'json' };
import expansion from './data/empire/photo-expansion.json' with { type: 'json' };
const prefix = 'https://commons.wikimedia.org/wiki/File:';
const filename = (url) => decodeURIComponent(url.slice(prefix.length)).replaceAll(' ', '_');
export function heldPhoto(file, sha1) {
  return holds.some((item) => item.file === file || item.originalSha1 === sha1);
}
// Anonymous plates in volume 1 of the Moscow municipal album, printed in the 1910s.
const moscowAlbum = new Map(Object.entries({
  "772011332330005": [
    177,
    "Municipal_Album_1.177_Bronnaya_lombard.jpg",
    "628eddff8a2dcb8c8e0c3eb18283851173c82388",
    "https://commons.wikimedia.org/w/index.php?oldid=586073250"
  ],
  "771420416670006": [
    194,
    "Municipal_Album_1.194_Krutitsy.jpg",
    "14278357065921ec297dad3b829576c6c3e4f36b",
    "https://commons.wikimedia.org/w/index.php?oldid=1305472372"
  ],
  "771420285040005": [
    76,
    "Municipal_Album_1.076_Morozov_Hospital.jpg",
    "3aa0d4d477b442403721a5a4f2166cd99b989e1d",
    "https://commons.wikimedia.org/w/index.php?oldid=1137063734"
  ]
}));
function verifiedPlate(id, r) {
  const plate = moscowAlbum.get(id);
  return !!plate && r.basis === 'PD-RusEmpire' && r.terms === r.source &&
    r.publication === 'https://search.rsl.ru/ru/record/01008380438' &&
    r.author === 'Фототипия П. П. Павлова, Москва. Фотограф не указан' &&
    r.plate === plate[0] && r.file === plate[1] && r.originalSha1 === plate[2] && r.revision === plate[3];
}
// A public-domain label or a TIFF extension alone never opts a new file in.
// Check the source, upload and original digest of the individually reviewed item.
export function exceptionalPhoto(id, [url, author, license, terms], sha1) {
  const r = expansion[id];
  if (
    !r?.visual ||
    r.source !== url ||
    r.file !== filename(url) ||
    r.author !== author ||
    r.license !== license ||
    r.terms !== terms ||
    !sha1 ||
    r.originalSha1 !== sha1
  )
    return false;
  if (
    /\.tiff?$/i.test(r.file) &&
    !(r.jpegPreview && r.preview.endsWith('.jpg') && r.preview.includes('/lossy-page1-960px-')) &&
    !(r.pngPreview && r.pngBytes > 0 && r.preview.endsWith('.png') && r.preview.includes('/lossless-page1-960px-'))
  )
    return false;
  if (license !== 'Public domain') return true;
  if (verifiedPlate(id, r) || reviewedArchivePhoto(id, r)) return true;
  return (
    r.basis === 'PD-self' &&
    r.terms === r.source &&
    /^https:\/\/commons\.wikimedia\.org\/w\/index\.php\?oldid=\d+$/.test(r.declaration) &&
    r.declaration === r.revision &&
    Number.isFinite(Date.parse(r.uploaded)) &&
    !!r.account &&
    !!r.uploader &&
    (r.account.toLowerCase() === r.uploader.toLowerCase() ||
      (r.account.toLowerCase() === 'sk' &&
        r.uploader === 'Sasha Krotov' &&
        r.redirect === 'https://commons.wikimedia.org/w/index.php?oldid=46670611'))
  );
}
export function empireMedia(links, index, blocked, originals = {}) {
  // A file can be listed under a localised namespace on Wikivoyage.
  const excluded = new Set(
    Object.values(blocked).map((x) =>
      decodeURIComponent(x.url.split('/wiki/')[1].replace(/^[^:]+:/, '')).replaceAll(' ', '_')
    )
  );
  const names = new Map(Object.keys(index).map((name) => [name.replaceAll(' ', '_'), name]));
  const media = {};
  for (const [id, [url, author, license, terms]] of Object.entries(links)) {
    if (
      !url.startsWith(prefix) ||
      !author?.trim() ||
      !license ||
      !terms ||
      excluded.has(filename(url)) ||
      heldPhoto(filename(url))
    )
      continue;
    const file = filename(url);
    if (
      (license === 'Public domain' || (!names.has(file) && /\.tiff?$/i.test(file))) &&
      !exceptionalPhoto(id, links[id], originals[id]?.[4])
    )
      continue;
    const expected =
      license === 'Public domain'
        ? url
        : license === 'FAL'
          ? 'https://artlibre.org/licence/lal/en'
          : license === 'CC0'
            ? 'https://creativecommons.org/publicdomain/zero/1.0'
            : /^CC BY(-SA)? (?:[234]\.0|2\.5)$/.test(license)
              ? 'https://creativecommons.org/licenses/' +
                license.split(' ')[1].toLowerCase() +
                '/' +
                license.split(' ')[2]
              : null;
    if (terms.replace(/\/$/, '') !== expected) continue;
    if (names.has(file)) {
      media[id] = { image: names.get(file) };
      continue;
    }
    if (!/^[^/]+\.(jpg|jpeg|png|tiff?)$/i.test(file)) continue;
    const hash = createHash('md5').update(file).digest('hex');
    media[id] = commonsThumbs(file, hash);
  }
  return media;
}
