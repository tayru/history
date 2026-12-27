import assert from 'node:assert/strict';
import { readFileSync as read, writeFileSync as write, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';

const file = (name) => new URL('./data/empire/' + name, import.meta.url);
const exceptions = process.argv.includes('--exceptions');
const out = file(exceptions ? 'exception-review.json' : 'rights-review.json');
const archive = JSON.parse(gunzipSync(read(file('commons.json.gz'))));
const legacy = JSON.parse(read(file('links.json')));
const records = {};
// An independent check of the original can override the upload's license template.
const localHolds = new Set(
  Object.values(JSON.parse(read(file('../links-only.json'))))
    .map((item) => item.originalSha1 || item.audit?.originalSha1)
    .filter(Boolean)
);
const sha = (s) => createHash('sha256').update(s).digest('hex');
const clean = (s = '') =>
  s
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/\s+/gu, ' ')
    .trim();
const authorName = (s) => clean(s).replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').normalize();
const licenseUrl = (s) =>
  s
    ?.replace(/^http:/, 'https:')
    .replace(/\/deed\.en$/, '')
    .replace(/\/$/, '');
const tombs = new Set([
  '161610462100006',
  '161610462120005',
  '161610462130006',
  '162611471760005',
  '161610462000006',
  '161610462360005',
  '161610462060006',
]);
const groups = [];
const targets = exceptions
  ? Object.entries(archive).filter(([, row]) => row[2] !== 'FAL' && /https?:|@/.test(row[1]))
  : [...Object.entries(archive).filter(([, row]) => row[2] === 'FAL'), ...Object.entries(legacy)];
for (const [id, [url, author, license, terms, original]] of targets) {
  const file = (legacy[id] ? decodeURIComponent(url.split('/wiki/File:')[1]) : url).replaceAll(' ', '_');
  const title = 'File:' + file.replaceAll('_', ' ').normalize();
  if (
    !groups.length ||
    groups.at(-1).length >= 30 ||
    encodeURIComponent([...groups.at(-1).map((x) => x.title), title].join('|')).length > 6000
  )
    groups.push([]);
  groups.at(-1).push({
    id,
    title,
    file,
    author,
    license,
    terms,
    original,
    source: legacy[id] ? url : 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(file),
  });
}

async function request(items) {
  const query = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: 2,
    curtimestamp: 1,
    maxlag: 5,
    redirects: 1,
    prop: 'imageinfo|revisions',
    rvslots: 'main',
    rvprop: 'ids|timestamp|content',
    iiprop: 'url|timestamp|sha1|extmetadata|size',
    titles: items.map((x) => x.title).join('|'),
  });
  for (let retry = 0; retry < 3; retry++) {
    await wait(retry ? 6000 : 520);
    const r = await fetch('https://commons.wikimedia.org/w/api.php?' + query, {
      headers: { 'User-Agent': 'HistoryAtlas/1.5 (https://github.com/tayru/history)' },
      signal: AbortSignal.timeout(24000),
    });
    if (!r.ok) throw Error('HTTP ' + r.status);
    const v = await r.json();
    if (v.error?.code === 'maxlag') continue;
    if (!v.query || v.continue) throw Error('Неполный ответ Викисклада');
    return v;
  }
  throw Error('Превышено время ожидания API');
}

function examine(item, page, checked) {
  const { id, file, author, license, terms, source, original } = item;
  const revision = page?.revisions?.[0],
    info = page?.imageinfo?.[0];
  const body = revision?.slots.main.content || '';
  const meta = (k) => clean(info?.extmetadata?.[k]?.value);
  const artist = meta('Artist'),
    attribution = meta('Attribution'),
    permission = meta('Permission');
  const currentLicense = meta('LicenseShortName'),
    url = meta('LicenseUrl');
  const reasons = [];
  let credit = attribution || artist;
  const template = license === 'CC0' ? 'cc-zero' : license.toLowerCase().replaceAll(' ', '-');
  if (!revision?.revid || !info?.sha1 || !body || page.title !== item.title)
    reasons.push('missing-or-changed-page');
  if (original && original !== info?.sha1) reasons.push('changed-original');
  if (!artist || authorName(author) !== authorName(artist)) reasons.push('author-mismatch');
  if (license !== currentLicense || licenseUrl(terms) !== licenseUrl(url))
    reasons.push('license-mismatch');
  if (
    meta('Restrictions') ||
    /\{\{\s*(?:delete|copyvio|no permission|disputed|non.free|permission pending|speedy delete|no source|no license)\b/i.test(
      body
    ) ||
    /needing review|copyright violations|possibly unfree|deletion requests|review needed|missing permission/i.test(
      meta('Categories')
    )
  )
    reasons.push('source-warning');
  let basis = 'self';
  if (!['Own work', 'Self-photographed', 'Сосбственное фото', 'Author'].includes(meta('Credit'))) {
    if (
      /\{\{panoramioreview\|[^|}]+\|\d{4}-\d\d-\d\d\}\}/i.test(body) &&
      meta('Categories').includes('Panoramio images reviewed by trusted users')
    )
      basis = 'panoramio-review';
    else if (
      body.includes('User:Flickr upload bot/upload') &&
      body.includes('reviewer=Pauk') &&
      permission.includes('Flickr')
    )
      basis = 'flickr-review';
    else if (
      author === 'Илга Гондарева' &&
      body.includes('{{IlgaGondareva}}') &&
      body.includes('sobory.ru/') &&
      meta('Categories').includes('Items with VRTS permission confirmed')
    )
      basis = 'VRT-2013080510002539';
    else {
      basis = 'unconfirmed';
      reasons.push('third-party-source');
    }
  }
  const declared =
    license === 'FAL' ? /\{\{(?:self\|)?fal\b/i.test(body) : body.toLowerCase().includes(template);
  if (!declared && !basis.startsWith('VRT-')) reasons.push('check-license-template');
  if (artist === 'A.Savin') {
    // The station page uses Savin's alternate architecture template (L=1).
    if (
      !permission.includes('A.Savin, Wikipedia') &&
      !(id === '571410013840005' && revision?.revid === 1248275310)
    )
      reasons.push('check-attribution');
    credit = 'A.Savin, Wikipedia';
  }
  if (body.includes('{{attribution|User:Godot13|Andrew Shiva}}')) credit = 'Andrew Shiva';
  if (exceptions) {
    // Keep an explicitly requested handle, including one made only of @ signs.
    // A contact address in parentheses is separate from the author's name.
    if (!attribution && basis === 'self')
      credit = credit.replace(/\s*\(\s*[^()\s@]+@[^()\s@]+\s*\)$/u, '');
    if (/wikimapia\.org/i.test(author)) reasons.push('verify-original-contributor');
    if (/\w@\w/.test(credit)) reasons.push('check-contact-credit');
  }
  if (id === '361811364160006') reasons.push('sculpture-rights');
  if (tombs.has(id)) reasons.push('grave-artwork-unconfirmed');
  if (!reasons.length && localHolds.has(info?.sha1)) reasons.push('local-original-on-hold');
  return {
    file,
    source,
    author,
    license,
    terms,
    credit,
    status: reasons.length ? 'link-only' : 'verified',
    reasons,
    basis,
    revision: revision ? 'https://commons.wikimedia.org/w/index.php?oldid=' + revision.revid : null,
    originalSha1: info?.sha1 ?? null,
    checked,
    responseSha256: sha(JSON.stringify(page ?? null)),
  };
}

const refresh = process.argv.includes('--refresh'),
  replay = process.argv.includes('--replay');
if (refresh || replay) {
  const folder = process.argv.find((s) => s.startsWith('--cache='))?.slice(8);
  if (!folder || refresh === replay)
    throw Error('Укажите --refresh или --replay и --cache=путь_к_рабочей_папке');
  const cache = resolve(folder);
  if (refresh) mkdirSync(cache, { recursive: true });
  for (const [index, items] of groups.entries()) {
    const name = join(cache, 'data-' + index + '.json');
    const data = refresh ? await request(items) : JSON.parse(read(name));
    if (refresh) write(name, JSON.stringify(data));
    const pages = new Map(data.query.pages.map((p) => [p.title, p]));
    for (const item of items) {
      if (!pages.has(item.title) && !refresh) throw Error('Кэш устарел для ' + item.title);
      records[item.id] = examine(item, pages.get(item.title), data.curtimestamp);
    }
  }
} else Object.assign(records, JSON.parse(read(out)).records);

assert.equal(Object.keys(records).length, targets.length);
for (const { id, file, license, author, terms, source, original } of groups.flat()) {
  const r = records[id];
  assert.ok(r, id);
  assert.match(r.source, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
  assert.deepEqual(
    [r.file, r.license, r.author, r.terms, r.source],
    [file, license, author, terms, source],
    id
  );
  assert.equal(r.status, r.reasons.length ? 'link-only' : 'verified', id);
  assert.match(r.responseSha256, /^[a-f0-9]{64}$/);
  assert.ok(Number.isFinite(Date.parse(r.checked)));
  if (r.status === 'verified') {
    assert.match(r.revision, /^https:\/\/commons\.wikimedia\.org\/w\/index\.php\?oldid=\d+$/);
    assert.match(r.originalSha1, /^[a-f0-9]{40}$/);
    if (original) assert.equal(r.originalSha1, original);
    assert.ok(r.credit.trim());
    if (r.author === 'A.Savin') assert.equal(r.credit, 'A.Savin, Wikipedia');
    if (r.file === 'The_Bronze_Horseman_(St._Petersburg,_Russia).jpg')
      assert.equal(r.credit, 'Andrew Shiva');
    assert.notEqual(r.basis, 'unconfirmed');
    assert.ok(!tombs.has(id) && id !== '361811364160006');
  }
}
const values = Object.values(records);
// Local thumbnails have their own digest. Compare the Commons original to the
// corresponding original recorded during the local thumbnail audit.
const verified = new Map(
  JSON.parse(read(file('../source-audit.json'))).evidence.map((r) => [r.file, r])
);
const local = new Map();
for (const line of read(file('../CREDITS.csv'), 'utf8').trim().split(/\r?\n/).slice(1)) {
  const [key, , , url] = line.slice(1, -1).split('","');
  if (!url.startsWith('https://commons.wikimedia.org/wiki/File:')) continue;
  const filename = decodeURIComponent(url.split('/wiki/File:')[1]).replaceAll(' ', '_');
  if (verified.has(key)) local.set(filename, verified.get(key).originalSha1);
}
let localMatches = 0;
for (const r of values) {
  if (localHolds.has(r.originalSha1)) assert.equal(r.status, 'link-only', r.file);
  if (!local.has(r.file) || !r.originalSha1) continue;
  if (local.get(r.file) !== r.originalSha1) {
    if (refresh || replay) {
      if (!r.reasons.includes('changed-local-original')) r.reasons.push('changed-local-original');
      r.status = 'link-only';
    } else assert.equal(r.status, 'link-only', r.file);
  } else localMatches++;
}
console.log('Совпадений с журналом локальных оригиналов', localMatches);
const summary = {
  count: values.length,
  files: new Set(values.map((x) => x.file)).size,
  legacy: exceptions ? 0 : Object.keys(legacy).length,
  fal: values.filter((x) => x.license === 'FAL').length,
  creditChanged: values.filter((x) => x.author !== x.credit).length,
  verified: values.filter((x) => x.status === 'verified').length,
  withheld: values.filter((x) => x.status === 'link-only').length,
};
if (refresh || replay) write(out, JSON.stringify({ summary, records }, null, 2) + '\n');
else assert.deepEqual(summary, JSON.parse(read(out)).summary);
console.log(summary);
for (const [id, r] of Object.entries(records))
  if (r.reasons.length) console.log(id, r.reasons.join(', '));
