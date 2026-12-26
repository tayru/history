import {
  readFileSync as read,
  writeFileSync as write,
  mkdirSync,
  existsSync,
  renameSync,
} from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { confirmOrigin, originalFor } from './towiki-review.mjs';
const file = (k) => new URL('./data/empire/' + k, import.meta.url);
const json = (k) => JSON.parse(read(file(k + '.json')));
const archive = JSON.parse(gunzipSync(read(file('commons.json.gz'))));
const ignore = {
  ...json('rights-review').records,
  ...json('exception-review').records,
  ...json('photo-expansion'),
};
const additions = json('photo-audit');
const cli = process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url;
const sha = (x) => createHash('sha256').update(x).digest('hex');
const targets = Object.entries(archive)
  .filter(([id]) => !ignore[id])
  .map(([id, m]) => ({
    id,
    m,
    title: 'File:' + m[0].replaceAll('_', ' ').normalize(),
    score:
      (additions[id] ? 100 : 0) +
      (/(?:@|https?:|attrib|[<>]|architec|©|панора|flickr|wikimapia|\||\(|\)|,|\/|\d{7}|руками)/i.test(
        m[1]
      )
        ? 50
        : 0) +
      (!['CC BY-SA 4.0', 'CC BY-SA 3.0'].includes(m[2]) ? 40 : 0) +
      (/(?:скульп|памятник|монумент|могил|стел[аы]|памятн[ыи]й|стату|бюст|барельеф|monument|sculpture|statue|memorial|мемориал)/i.test(
        m[0]
      )
        ? 20
        : 0) +
      (/^(?:77|78|50|52|44|36)/.test(id) ? 10 : 0),
  }))
  .sort((a, b) => b.score - a.score);
const groups = [];
function query(items) {
  return new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: 2,
    curtimestamp: 1,
    maxlag: 5,
    prop: 'imageinfo|revisions',
    rvslots: 'main',
    rvprop: 'ids|content',
    iiprop: 'sha1|extmetadata',
    iiextmetadatafilter:
      'Artist|Attribution|LicenseShortName|LicenseUrl|Permission|Credit|Categories|Restrictions',
    titles: items.map((x) => x.title).join('|'),
  }).toString();
}
// Limit the encoded URL as well as the number of records. A long Cyrillic name can
// otherwise put a legal batch over the HTTP request line limit.
if (cli)
  for (const item of targets) {
    let g = groups.at(-1);
    if (!g || g.length >= 50 || query([...g, item]).length > 7580) {
      g = [];
      groups.push(g);
    }
    g.push(item);
  }
const cache = process.argv.find((s) => s.startsWith('--cache='))?.slice(8);
function filename(items) {
  if (!cache) throw Error('Нужен --cache=путь');
  return join(resolve(cache), sha(query(items)) + '.json.gz');
}
function saveCompressed(path, data, level) {
  const temporary = path + '.' + process.pid + '.part';
  write(temporary, gzipSync(JSON.stringify(data), { level }));
  renameSync(temporary, path);
}
async function collect() {
  if (!cache) throw Error('Нужен --cache=путь');
  mkdirSync(cache, { recursive: true });
  let done = 0,
    start = Date.now();
  for (const [index, items] of groups.entries()) {
    const name = filename(items);
    if (!existsSync(name)) {
      for (let retry = 0; retry < 4; retry++) {
        await wait(retry ? 5000 * 2 ** retry : 300);
        let response;
        try {
          response = await fetch('https://commons.wikimedia.org/w/api.php?' + query(items), {
            headers: { 'User-Agent': 'HistoryAtlas/1.5 (https://github.com/tayru/history)' },
            signal: AbortSignal.timeout(45000),
          });
        } catch (e) {
          if (retry === 3) throw e;
          continue;
        }
        if (response.status === 429 || response.status === 403)
          throw Error('HTTP ' + response.status + ' Retry-After ' + response.headers.get('retry-after'));
        if (response.status >= 500 && retry < 3) {
          await wait((Number(response.headers.get('retry-after')) || 0) * 1000);
          continue;
        }
        if (!response.ok) throw Error('HTTP ' + response.status);
        const v = await response.json();
        if (v.error?.code === 'maxlag') {
          if (retry === 3) throw Error('maxlag');
          await wait(5000);
          continue;
        }
        if (!v.query?.pages || v.continue || v.warnings)
          throw Error('Неполный ответ: ' + JSON.stringify(v.error || v.continue || v.warnings));
        saveCompressed(name, v, 3);
        break;
      }
    }
    done += items.length;
    if (index % 5 === 0 || index + 1 === groups.length)
      console.log(
        new Date().toISOString(),
        index + 1,
        groups.length,
        done,
        targets.length,
        Math.round((Date.now() - start) / 1000)
      );
  }
}

const out = fileURLToPath(file('commons-review.json.gz'));
const pagePrefix = 'https://commons.wikimedia.org/wiki/File:';
const clean = (s = '') =>
  String(s)
    .replace(/<[^>]*>/g, '')
    .replaceAll('&amp;', '&')
    .replace(/\s+/gu, ' ')
    .trim();
const termsUrl = (s) =>
  s
    .replace(/^http:/, 'https:')
    .replace(/\/deed\.en$/, '')
    .replace(/\/$/, '');
const flags =
  /\{\{\s*(?:no[ _-]?(?:fop|permission|licen[cs]e|source)|non[ _-]?free|fair[ _-]?use|deletion|delete|copyvio|disputed|personality[ _-]?rights|(?:remove[ _-]?)?watermark(?![ _-]removed|\s*\|\s*timestamp\s*\}\})|speedy|permission[ _-]?pending|possible[ _-]?copyvio|wrong[ _-]?licen[sc]e|unfree|nsd|nld|npd)\b/i;
const dangerousCategory =
  /(?:possible|suspected|potential|probable) copyright|copyright violations?|no freedom of panorama|possibly unfree|deletion requests?|missing permission|cross-wiki upload needing review|missing a source|requiring review|unreviewed|personality rights|license review needed|no permission|without a licen[cs]e|review failed|review needed|missing licen[cs]e|images with watermarks/i;
// Editorial holds are independent of whether the photographer has licensed the file.
// See docs/COMMONS-REVIEW.md for the primary and secondary sources.
const objectHolds = new Map([
  ['141710844570005', 'recent-sculpture'],
  ['031410170380005', 'sculpture-rights-unconfirmed'],
  ['741711243050005', 'recent-sculpture'],
  ['571411311280004', 'recent-sculpture'],
  ['161710820080005', 'different-monument'],
  ['231610563430006', 'recent-sculpture'],
  ['781720375710036', 'sculpture-rights-unconfirmed'],
]);
const subjectPattern =
  /^(?:памятник(?!.*(?:зодчеств|жилой дом|здание|архитектур|храм|церков|беседк))|памятный знак|могил|стел[аы]|стату[яи]|бюст|фонтан|барельеф|монумент|мемориал(?!ьн)|надгроб|некрополь|обелиск|захорон|кенотаф|скульптур|пилон|памятная доска)/i;
function subjects() {
  const ids = new Set();
  for (const [code] of json('index')) {
    const rows = JSON.parse(gunzipSync(read(file(code + '.gz'))));
    for (const [id, title] of rows) if (subjectPattern.test(title)) ids.add(id);
  }
  return ids;
}

function sourceBasis(origin, artist, body, categories, permission, license) {
  if (/wikimapia\b/i.test(origin + ' ' + body + ' ' + categories)) return 'unconfirmed';
  if (/Items with VRTS permission confirmed/i.test(categories)) return 'VRT';
  if (/(?:Panoramio images|Flickr images|Files from Picasa Web Albums) reviewed by /i.test(categories))
    return 'review';
  if (
    /\{\{User:Flickr upload bot\/upload\b[^}]*\breviewer=\S+[^}]*\}\}/i.test(body) &&
    /Flickr/.test(permission)
  )
    return 'review';
  if (
    /^https?:\/\/kurgan\.pro\/cc\/?$/.test(origin) &&
    ['Александр Кулинич', 'Андрей Вагин'].includes(artist) &&
    license === 'CC BY 4.0'
  )
    return 'kurgan';
  if (
    artist === 'Дмитрий Ратников' &&
    license === 'CC BY 4.0' &&
    /^https:\/\/kanoner\.com\/(?:2016\/06\/02\/150734|2019\/09\/12\/163848|2022\/06\/15\/171190|2018\/11\/21\/161357)\/$/.test(
      origin
    )
  )
    return 'kanoner';
  if (
    /^Photo(?: by|:) NVO\.?$/i.test(origin) &&
    /^Photo: NVO\.?$/i.test(artist) &&
    /\|Source=Photo(?: by|:) \[\[User:NVO\|NVO\]\]/i.test(body) &&
    /\|Author=Photo: \[\[User:NVO\|NVO\]\]/i.test(body)
  )
    return 'self';
  if (
    /^(?:Own work|Self-photographed|photo: own work|Собственн(?:ая|ое) (?:работа|фото)|Собств\. фото|author's own work)(?:$|[ .(])/i.test(
      origin
    )
  )
    return 'self';
  if (/\|\s*source\s*=\s*\{\{\s*own\b/i.test(body)) return 'self';
  if (
    /^(?:(?:photo|foto)\s*(?:by|of|:)?\s*)?user\s*:/i.test(origin) &&
    artist.toLowerCase().includes(origin.split(':').at(-1).trim().toLowerCase())
  )
    return 'self';
  if (
    origin &&
    /\{\{\s*self2?\s*\|/i.test(body) &&
    !/https?:|archive|panoramio|flickr|500px|copied from|extracted from|originally posted|По книге|old version of File|\.jpe?g$|no machine-readable source/i.test(
      origin
    )
  )
    return 'declaration';
  return 'unconfirmed';
}

export function inspectCommons(item, page, checked, needsSubjectReview = false) {
  const { id, m, title } = item;
  const [name, author, license, terms, original] = m;
  const source = pagePrefix + encodeURIComponent(name);
  const info = page?.imageinfo?.[0],
    rev = page?.revisions?.[0];
  const body = rev?.slots?.main?.content || '';
  const field = (k) => clean(info?.extmetadata?.[k]?.value);
  const artist = field('Artist'),
    attribution = field('Attribution'),
    permission = field('Permission'),
    categories = field('Categories'),
    origin = field('Credit');
  const basis = sourceBasis(origin, artist, body, categories, permission, license);
  const reasons = [];
  if (!rev?.revid || !info?.sha1 || !body || page?.title !== title || page?.missing)
    reasons.push('missing-or-changed-page');
  if (original !== info?.sha1) reasons.push('changed-original');
  if (!artist || artist !== author) reasons.push('author-mismatch');
  if (artist.match(/no machine-readable|unknown|неизвест|assumed \(based on|original uploader/i))
    reasons.push('check-author');
  if (license !== field('LicenseShortName') || termsUrl(terms) !== termsUrl(field('LicenseUrl')))
    reasons.push('license-mismatch');
  if (field('Restrictions') || flags.test(body) || dangerousCategory.test(categories))
    reasons.push('source-warning');
  if (basis === 'unconfirmed') reasons.push('unconfirmed-source');
  const embeddedCredit = permission.match(/\bAttribution:\s*(.*?)\s*(?: You are|$)/i)?.[1];
  if ([attribution, embeddedCredit].some((value) => value && value !== artist))
    reasons.push('check-attribution');
  let credit = artist;
  if (artist === 'A.Savin' && permission.includes('A.Savin, Wikipedia')) credit = 'A.Savin, Wikipedia';
  else if (
    artist === 'Usadboved' &&
    permission.includes('Photo: Wikipedia / Вадим Разумов, «Летопись русской усадьбы»')
  )
    credit = 'Photo: Wikipedia / Вадим Разумов, «Летопись русской усадьбы»';
  else if (
    /^(?:user:)?shakko$/i.test(artist) &&
    permission.includes('Photo: Wikipedia / Shakko (Sofia Bagdasarova)')
  )
    credit = 'Photo: Wikipedia / Shakko (Sofia Bagdasarova)';
  else if (
    basis === 'VRT' &&
    artist === 'Galchenkov family' &&
    permission === 'Сергей Галченков' &&
    body.includes('{{sergeymila}}')
  )
    credit = 'Сергей Галченков / Galchenkov family';
  else if (
    /correct attribution is|please credit|please attribute|please give credit|подписывайте|прошу указывать|^www\.krasivoe\.ru$/i.test(
      permission
    )
  )
    reasons.push('custom-credit');
  if (!credit || credit.length > 100 || /[<>\x00-\x1f]/.test(credit)) reasons.push('invalid-credit');
  if (objectHolds.has(id)) reasons.push(objectHolds.get(id));
  const subjectReview =
    needsSubjectReview ||
    objectHolds.has(id) ||
    /(?:statues? of|sculptures? of|monuments? to|busts? of|sculptures? by)/i.test(categories) ||
    /(?:\b(?:statue|sculpture|bust)s? of |(?:памятник |скульптур[аы] |бюст |надгробие ))/i.test(
      name.replaceAll('_', ' ')
    );
  return confirmOrigin(id, {
    file: name,
    source,
    author,
    license,
    terms,
    credit,
    status: reasons.length ? 'link-only' : 'verified',
    reasons,
    basis,
    revision: rev ? 'https://commons.wikimedia.org/w/index.php?oldid=' + rev.revid : null,
    originalSha1: info?.sha1 ?? null,
    checked,
    responseSha256: sha(JSON.stringify(page ?? null)),
    ...(subjectReview ? { subjectReview: true } : {}),
  });
}

const sum = (values, test) => values.filter(test).length;
function histogram(values) {
  const hist = {};
  for (const value of values) hist[value] = (hist[value] || 0) + 1;
  return Object.fromEntries(Object.entries(hist).sort((a, b) => b[1] - a[1]));
}
function stats(records) {
  const rows = Object.values(records);
  const accepted = rows.filter((r) => r.status === 'verified');
  return {
    total: targets.length,
    checked: rows.length,
    verified: accepted.length,
    withheld: rows.length - accepted.length,
    missing: targets.length - rows.length,
    creditChanged: sum(accepted, (r) => r.author !== r.credit),
    subjectReview: sum(accepted, (r) => r.subjectReview),
    origins: histogram(rows.map((r) => r.basis)),
    reasons: histogram(rows.flatMap((r) => r.reasons)),
  };
}
function fromCache() {
  if (!cache) throw Error('Нужен --cache=путь');
  const records = {},
    subjectIds = subjects();
  for (const g of groups) {
    if (!existsSync(filename(g))) continue;
    const v = JSON.parse(gunzipSync(read(filename(g))));
    if (!v.query?.pages || v.continue || !Number.isFinite(Date.parse(v.curtimestamp)))
      throw Error('Проверить кэш ' + filename(g));
    const pages = new Map(v.query.pages.map((p) => [p.title, p]));
    for (const item of g)
      records[item.id] = inspectCommons(
        item,
        pages.get(item.title),
        v.curtimestamp,
        subjectIds.has(item.id)
      );
  }
  return { summary: stats(records), records };
}
export function verifyJournal(journal) {
  const { summary, records } = journal;
  assert.equal(Object.keys(records).length, targets.length);
  const ids = new Set();
  for (const { id, m } of targets) {
    const [name, author, license, terms, original] = m,
      r = records[id];
    assert.ok(r, id);
    assert.equal(ids.has(name), false, name);
    ids.add(name);
    assert.deepEqual([r.file, r.author, r.license, r.terms], [name, author, license, terms], id);
    assert.equal(r.source, pagePrefix + encodeURIComponent(name), id);
    assert.equal(r.status, r.reasons.length ? 'link-only' : 'verified', id);
    assert.match(r.responseSha256, /^[a-f0-9]{64}$/);
    assert.ok(Number.isFinite(Date.parse(r.checked)), id);
    if (objectHolds.has(id)) assert.ok(r.reasons.includes(objectHolds.get(id)), id);
    if (r.status !== 'verified') continue;
    assert.match(r.revision, /^https:\/\/commons\.wikimedia\.org\/w\/index\.php\?oldid=\d+$/);
    assert.equal(r.originalSha1, original, id);
    assert.match(r.originalSha1, /^[a-f0-9]{40}$/);
    assert.ok(r.credit.trim() && r.credit.length <= 100 && !/[<>\x00-\x1f]/.test(r.credit), id);
    if (r.basis === 'towiki') assert.ok(originalFor(id, r), id);
    else assert.ok(['self', 'review', 'kurgan', 'kanoner', 'VRT', 'declaration'].includes(r.basis), id);
  }
  assert.deepEqual(summary, stats(records));
  return summary;
}
if (cli && process.argv.includes('--collect')) await collect();
if (cli && process.argv.includes('--progress')) {
  const done = groups.filter((g) => existsSync(filename(g)));
  const checked = done.reduce((sum, g) => sum + g.length, 0);
  console.log({
    batches: groups.length,
    completed: done.length,
    checked,
    remaining: targets.length - checked,
  });
}
if (cli && (process.argv.includes('--report') || process.argv.includes('--write'))) {
  const result = fromCache();
  console.log(result.summary);
  const analysis = process.argv.find((s) => s.startsWith('--report-file='))?.slice(14);
  if (analysis) write(resolve(analysis), JSON.stringify(result));
  if (process.argv.includes('--write')) {
    if (result.summary.missing) throw Error('Сначала завершите загрузку всех пакетов');
    verifyJournal(result);
    saveCompressed(out, result, 9);
  }
}
if (cli && (process.argv.length === 2 || process.argv.includes('--check')))
  console.log(verifyJournal(JSON.parse(gunzipSync(read(out)))));
