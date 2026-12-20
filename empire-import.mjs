import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { empireMedia, heldPhoto, exceptionalPhoto } from './empire-media.mjs';
import { pathToFileURL } from 'node:url';

export function additionalMedia(records, blocked, skip) {
  const hashes = new Set(),
    files = new Set(),
    extras = new Map();
  const entries = {};
  for (const [reg, meta] of Object.entries(records)) {
    const [file, author, license, terms, sha1, verified] = meta;
    if (
      !(/^\d{15}$/.test(reg) || (/^Q[1-9]\d*$/.test(reg) && meta[6] === reg)) ||
      skip[reg] ||
      !/^[a-f0-9]{40}$/.test(sha1) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(verified) ||
      !/^[^/\\#?<>|\[\]{}]+\.(?:jpg|jpeg|png|tiff?)$/i.test(file) ||
      /[<>]|unknown|неизвест/i.test(author) ||
      !author.trim() ||
      (author.length > 100 && !(license === 'Public domain' && exceptionalPhoto(reg,
        ['https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(file), author, license, terms], sha1))) ||
      files.has(file) ||
      hashes.has(sha1) ||
      heldPhoto(file, sha1)
    )
      throw Error('Проверить метаданные ' + reg);
    files.add(file);
    hashes.add(sha1);
    entries[reg] = [
      'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(file),
      author,
      license,
      terms,
    ];
  }
  const allowed = empireMedia(entries, {}, blocked, records);
  for (const [reg, meta] of Object.entries(records)) {
    if (!allowed[reg]?.remote) throw Error('Не прошла проверка лицензии ' + reg);
    const [file, author, license, terms, , verified, source] = meta;
    const hash = createHash('md5').update(file).digest('hex').slice(0, 2);
    if (source && source !== reg && !/^(?:Культурное наследие России\/[^<>]+|Q\d+)$/.test(source))
      throw Error('Источник привязки ' + reg);
    extras.set(reg, [file, author, license, terms, hash, verified, source]);
  }
  return extras;
}

// Keep reviewed assignments ahead of automatic candidates, including on a full refresh.
export function importPictures(lines, sources, ids, links, audit) {
  const used = new Set(
    Object.values(links).map((v) =>
      decodeURIComponent(v[0].split('/wiki/File:')[1]).replaceAll(' ', '_')
    )
  );
  const approved = {},
    hashes = new Set();
  for (const [reg, item] of Object.entries(audit)) {
    const { file, author, license, terms, originalSha1, checked, linkedBy } = item;
    if (!ids.has(reg) || used.has(file) || hashes.has(originalSha1) || heldPhoto(file, originalSha1))
      throw Error('Проверить ручную привязку ' + reg);
    approved[reg] = [file, author, license, terms, originalSha1, checked.slice(0, 10), linkedBy];
    used.add(file);
    hashes.add(originalSha1);
  }
  for (const line of lines) {
    if (!line.trim()) continue;
    const [name, reg, credit, hash, verified] = JSON.parse(line);
    if (!credit || !ids.has(reg) || audit[reg] || !hash || hashes.has(hash)) continue;
    const [url, author, license, terms] = credit;
    if (!url.startsWith('https://commons.wikimedia.org/wiki/File:')) continue;
    const file = decodeURIComponent(url.split('/wiki/File:')[1]);
    if (
      file !== name.replaceAll(' ', '_') ||
      used.has(file) ||
      heldPhoto(file, hash) ||
      /[\\]/.test(file)
    )
      continue;
    used.add(file);
    hashes.add(hash);
    approved[reg] = [file, author, license, terms, hash, verified, sources[reg]];
  }
  return approved;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const load = (name) => JSON.parse(readFileSync('data/' + name + '.json'));
  const ids = new Set(
    load('empire/index').flatMap(([k]) =>
      JSON.parse(gunzipSync(readFileSync('data/empire/' + k + '.gz'))).map((row) => row[0])
    )
  );
  const sources = process.argv[3] ? JSON.parse(readFileSync(process.argv[3])) : {};
  const links = load('empire/links');
  const approved = importPictures(
    readFileSync(process.argv[2], 'utf8').split(/\r?\n/),
    sources,
    ids,
    links,
    load('empire/photo-audit')
  );
  const media = additionalMedia(approved, load('links-only'), links);
  writeFileSync('data/empire/commons.json.gz', gzipSync(JSON.stringify(approved)));
  console.log('Commons', media.size);
}
