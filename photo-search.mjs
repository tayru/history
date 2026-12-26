import {
  readFileSync as read,
  writeFileSync as write,
  mkdirSync,
  existsSync,
  renameSync,
  unlinkSync,
} from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { inventory } from './media-inventory.mjs';
process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const data = (k) => JSON.parse(read('data/' + k + '.json', 'utf8'));
const city = process.argv.includes('--city');
const replacements = process.argv.includes('--replace');
const base = replacements ? 'dist/replacements/' : 'dist/photo-search/';
const out = city ? base + 'city/' : base;
mkdirSync(out, { recursive: true });
const objects = (city ? ['history'] : ['history', 'region']).flatMap((k) => data(k).catalog);
const covered = city
  ? inventory((k) => JSON.parse(read(k + '.json', 'utf8'))).local
  : new Set(JSON.parse(read('dist/rights/covered.json', 'utf8')));
const regional = data('heritage');
const targets = objects.filter((o) => !covered.has(o.id) && (!replacements || regional[o.id]));
const candidates = new Map(),
  errors = [];
function add(o, title, source) {
  if (!title || typeof title !== 'string') return;
  title = title
    .replace(/^File:/, '')
    .replaceAll('_', ' ')
    .normalize();
  const key = o.id + '|' + title;
  if (!candidates.has(key)) candidates.set(key, { id: o.id, title, sources: [] });
  candidates.get(key).sources.push(source);
}
async function api(host, params) {
  const url =
    'https://' + host + '/w/api.php?' + new URLSearchParams({ format: 'json', maxlag: 5, ...params });
  for (let i = 0; i < 3; i++) {
    await wait(450);
    try {
      const r = await fetch(url, {
        headers: { 'User-Agent': 'VoronezhAtlas/1.4 (https://github.com/tayru/history)' },
        signal: AbortSignal.timeout(25000),
      });
      if (r.status === 429) throw Error('429');
      if (!r.ok) throw Error('HTTP ' + r.status);
      const result = await r.json();
      if (result.error) throw Error(result.error.code);
      return result;
    } catch (e) {
      if (e.message === '429') throw Error('API rate limit, stop');
      if (i === 2) {
        errors.push({ params, error: e.message });
        return null;
      }
      await wait(3000 * (i + 1));
    }
  }
}
const commons = (p) => api('commons.wikimedia.org', { action: 'query', ...p });
async function batches(items, n, fn) {
  for (let i = 0; i < items.length; i += n) await fn(items.slice(i, i + n));
}
const catId = (o) => 'Category:Russian heritage ID ' + o.id;
const wd = targets.filter((o) => /^Q\d+$/.test(o.wd));
console.log('targets', targets.length, 'wikidata', wd.length);
if (process.argv.includes('--resume')) {
  const prior = JSON.parse(read(out + 'found.json', 'utf8'));
  if (prior.errors.length) throw Error('Incomplete search');
  for (const v of prior.files)
    if (targets.some((o) => o.id === v.id)) candidates.set(v.id + '|' + v.title, v);
} else {
  await batches(wd, 45, async (group) => {
    const res = await api('www.wikidata.org', {
      action: 'wbgetentities',
      ids: [...new Set(group.map((o) => o.wd))].join('|'),
      props: 'claims',
    });
    if (!res) return;
    for (const o of group)
      for (const claim of res.entities[o.wd]?.claims?.P18 || [])
        if (claim.rank !== 'deprecated') add(o, claim.mainsnak.datavalue?.value, 'P18');
  });
  console.log('P18', candidates.size);
  await batches(targets, 48, async (group) => {
    const res = await commons({ prop: 'categoryinfo', titles: group.map(catId).join('|') });
    if (!res) return;
    for (const p of Object.values(res.query.pages)) {
      if (!p.categoryinfo?.files) continue;
      const o = group.find((x) => catId(x) === p.title);
      if (!o) continue;
      const list = await commons({
        list: 'categorymembers',
        cmtitle: p.title,
        cmtype: 'file',
        cmlimit: 500,
      });
      for (const f of list?.query.categorymembers || []) add(o, f.title, 'Commons ID');
      if (list?.continue) errors.push({ category: p.title, error: 'more than 500 files' });
    }
  });
}
const cursor = out + 'geo-offset.txt';
const geo = targets.filter(
  (o) => o.kind === 'Архитектура' && !o.lost && o.lat && o.lon && (city || (o.address && o.reg))
);
const start = geo.length && existsSync(cursor) ? Number(read(cursor, 'utf8')) % geo.length : 0;
let checked = 0;
for (const o of replacements || city ? geo : geo.slice(start, start + 15)) {
  const res = await commons({
    list: 'geosearch',
    gscoord: o.lat + '|' + o.lon,
    gsradius: city ? 240 : 120,
    gsnamespace: 6,
    gslimit: city ? 100 : 50,
  });
  if (!res) break;
  for (const file of res.query.geosearch) add(o, file.title, 'geo');
  checked++;
}
console.log('geo', checked, 'of', geo.length);
write(
  out + 'found.json',
  JSON.stringify(
    { targets: targets.length, wd: wd.length, errors, files: [...candidates.values()] },
    null,
    2
  )
);
console.log('files', candidates.size, 'errors', errors.length);
import { inspectPhoto } from './photo-policy.mjs';
const existingNames = new Set(
  [...Object.keys(data('image-index')), ...Object.values(data('names')).map((x) => x.slice(5))].map(
    (x) => x.replaceAll('_', ' ').normalize()
  )
);
const known = new Set(
  Object.values(data('collection'))
    .flat()
    .map((x) => x.file)
);
const report = [],
  approved = [];
await batches([...candidates.values()], 30, async (group) => {
  const res = await commons({
    prop: 'imageinfo|revisions',
    rvprop: 'content',
    rvslots: 'main',
    titles: group.map((x) => 'File:' + x.title).join('|'),
    iiprop: 'url|mime|extmetadata',
    iiurlwidth: 960,
  });
  const pages = Object.values(res?.query?.pages || {});
  for (const entry of group) {
    const page = pages.find((x) => x.title === 'File:' + entry.title);
    const o = targets.find((x) => x.id === entry.id);
    const v = inspectPhoto(o, entry, page);
    if (
      v.item &&
      !existingNames.has(entry.title) &&
      !known.has(v.item.file) &&
      ![...candidates.values()].some((x) => x.id !== entry.id && x.title === entry.title)
    ) {
      approved.push({ ...v, id: o.id });
      known.add(v.item.file);
    } else report.push({ ...entry, ids: v.ids, skip: v.skip || 'Повтор или неоднозначный объект' });
  }
});
write(
  out + 'report.json',
  JSON.stringify(
    { targets: targets.length, wikidata: wd.length, errors, approved, skipped: report },
    null,
    2
  )
);
console.log('approved', approved.length, 'skipped', report.length, 'errors', errors.length);
if (errors.length) process.exitCode = 1;
// A broad city scan is a review queue only, even when all metadata checks pass.
else if (approved.length && !replacements && !city) {
  const collection = data('collection');
  for (const { item, id, src } of approved) {
    const path = 'data/collection/' + item.file + '.jpg';
    if (existsSync(path)) throw Error('Existing file ' + path);
    await wait(600);
    const r = await fetch(src, {
      redirect: 'error',
      signal: AbortSignal.timeout(25000),
      headers: { 'User-Agent': 'VoronezhAtlas/1.4 (https://github.com/tayru/history)' },
    });
    if (!r.ok || r.headers.get('content-type') !== 'image/jpeg')
      throw Error('Invalid image ' + item.file);
    const bytes = Buffer.from(await r.arrayBuffer());
    if (
      bytes.length > 8000000 ||
      bytes.readUInt16BE() !== 0xffd8 ||
      bytes.readUInt16BE(bytes.length - 2) !== 0xffd9
    )
      throw Error('Invalid JPEG');
    write(out + item.file + '.jpg', bytes);
    (collection[id] ??= []).push(item);
  }
  const installed = [];
  try {
    for (const { item } of approved) {
      const dest = 'data/collection/' + item.file + '.jpg';
      write(dest, read(out + item.file + '.jpg'), { flag: 'wx' });
      installed.push(dest);
    }
    write('data/collection.json.tmp', JSON.stringify(collection) + '\n', { flag: 'wx' });
    renameSync('data/collection.json.tmp', 'data/collection.json');
  } catch (e) {
    for (const dest of installed) unlinkSync(dest);
    throw e;
  }
}

if (!errors.length && geo.length) write(cursor, String((start + checked) % geo.length));
