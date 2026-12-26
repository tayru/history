import { readDetails } from './catalogue-details.mjs';
import { readFileSync as read, existsSync } from 'node:fs';
import { gunzipSync as unzip } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { inventory, digest, publicCredits } from './media-inventory.mjs';
import { useExternalLinks } from './public-rights.mjs';
import { permissionsFor } from './regional-access.mjs';
import { regionalMedia } from './regional-media.mjs';
import { commonsThumbs } from './src/commonsThumbs.mjs';
import { recordPhotos } from './src/sharedHouses.mjs';

// Network checks are opt-in. Sample one catalogue thumbnail per region, never the originals.
async function inspect(sample) {
  const results = [];
  for (const { region, id, thumb } of sample) {
    await wait(500);
    try {
      const r = await fetch(thumb, {
        redirect: 'manual',
        signal: AbortSignal.timeout(12000),
        headers: { 'User-Agent': 'HistoryAtlas/1.0 (https://github.com/tayru/history)' },
      });
      const bytes = Buffer.from(await r.arrayBuffer());
      const valid =
        r.ok &&
        /^image\/(?:png|jpeg)/i.test(r.headers.get('Content-Type')) &&
        (bytes.subarray(0, 3).toString('hex') === 'ffd8ff' ||
          bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a');
      results.push({ region, id, status: r.status, valid });
      if (r.status === 429) break;
    } catch (e) {
      results.push({ region, id, status: e.name, valid: false });
    }
  }
  return results;
}

process.chdir(fileURLToPath(new URL('.', import.meta.url)));
const json = (k) => JSON.parse(read(k + '.json', 'utf8')),
  data = (k) => json('data/' + k);
const archive = (k) => JSON.parse(unzip(read('data/empire/' + k + '.gz')));
const ids = process.argv.includes('--ids');
const count = (rows, predicate) => rows.filter(predicate).length;
function by(list, get) {
  const counts = new Map();
  for (const row of list) {
    const key = get(row);
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return Object.fromEntries([...counts].sort((a, b) => b[1] - a[1]));
}
const { catalog, photos, local, linked, pilotPhotos } = inventory(json);
const album = { photos: data('photos'), collection: data('collection') };
const index = data('image-index'),
  past = data('past-matches'),
  regional = data('heritage'),
  imperial = data('imperial-photos');
const cityIds = new Set(data('history').catalog.map((x) => x.id));
const parts = data('research').ensembles;
const all = [...catalog.values()],
  errors = [],
  directCounts = new Map([...pilotPhotos].map(([id, items]) => [id, items.length])),
  blockedCounts = new Map();
const contexts = new Set();
for (const o of all)
  for (const v of recordPhotos(album.collection, o.id))
    if (v.context) contexts.add(o.id + '|collection/' + v.file + '.jpg');
for (const [file, row] of photos) {
  const shown = row.mode === 'В атласе';
  if (shown && !file.startsWith('embedded/')) {
    const filename = 'data/' + file;
    if (!existsSync(filename)) {
      errors.push({ file, issue: 'missing' });
      continue;
    }
    const bytes = read(filename);
    row.hash = digest(bytes);
    if (
      bytes.subarray(0, 3).toString('hex') !== 'ffd8ff' &&
      bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a'
    )
      errors.push({ file, issue: 'signature' });
  }
  for (const id of row.ids) {
    if (shown && contexts.has(id + '|' + file)) continue;
    const set = shown ? directCounts : blockedCounts;
    set.set(id, (set.get(id) || 0) + 1);
  }
}
const csv = read('data/CREDITS.csv', 'utf8').replaceAll('\r\n', '\n');
const csvMatches = !errors.length && publicCredits(photos) === csv;
const source = data('source-audit');
const creditEntries = new Set(source.evidence.map((x) => x.file));
const proofsMatch =
  digest(csv) === source.creditsSha256 &&
  source.evidence.length === creditEntries.size &&
  source.evidence.every((x) => !x.objectWarning && x.revision && x.originalSha1 && photos.has(x.file)) &&
  [...photos].every(([file, x]) => creditEntries.has(file) === (x.mode === 'В атласе'));
useExternalLinks(album, all, index);
const records = all.map((o) => {
  const heritage = regional[o.id],
    permitted = heritage ? permissionsFor(heritage.id).length : 0;
  const direct = local.has(o.id),
    context = recordPhotos(album.collection, o.id).some((v) => v.context),
    withheld = blockedCounts.has(o.id);
  const thirdParty = Boolean((heritage && !permitted) || past[o.id] || imperial[o.id]?.length);
  // Keep the flags for overlap analysis, but put a card in exactly one queue.
  let reason = 'noCandidate';
  if (direct) reason = 'illustrated';
  else if (withheld) reason = 'withheld';
  else if (context) reason = 'context';
  else if (thirdParty) reason = 'sourceOnly';
  return {
    id: o.id,
    region: cityIds.has(o.id) ? 'city' : 'oblast',
    reg: o.reg,
    title: o.title,
    kind: o.kind,
    reason,
    direct,
    images: directCounts.get(o.id) || 0,
    context,
    withheld,
    thirdParty,
    heritage: Boolean(heritage),
    permitted,
    past: Boolean(past[o.id]),
    imperial: Boolean(imperial[o.id]?.length),
    part: Boolean(parts[o.id]?.length),
  };
});
function pilotStats(rows) {
  const gaps = rows.filter((x) => !x.direct);
  return {
    total: rows.length,
    direct: rows.length - gaps.length,
    missing: gaps.length,
    reason: by(rows, (x) => x.reason),
    missingByType: by(gaps, (x) => x.kind),
    missingWith: {
      context: count(gaps, (x) => x.context),
      withheld: count(gaps, (x) => x.withheld),
      thirdParty: count(gaps, (x) => x.thirdParty),
      heritage: count(gaps, (x) => x.heritage),
      pastVu: count(gaps, (x) => x.past),
      imperial: count(gaps, (x) => x.imperial),
    },
    context: count(rows, (x) => x.context),
    withheld: count(rows, (x) => x.withheld),
    withParts: count(rows, (x) => x.part),
    permitted: count(rows, (x) => x.permitted),
    manyImages: count(rows, (x) => x.images >= 10),
  };
}
const { main, extra, links, withheld, municipal } = regionalMedia(index, linked);
const details = readDetails(),
  bridge = new Set(
    all
      .filter(
        (o) =>
          o.reg &&
          (album.collection[o.id]?.some((i) => !i.context) ||
            pilotPhotos.get(o.id)?.some(({ p }) => p.national?.reg === o.reg))
      )
      .map((o) => o.reg)
  );
const known = new Set(),
  sample = [],
  national = [],
  regions = [];
const pairs = new Set(data('city-pairs').map((x) => x.reg));
const heldRecords = new Set(withheld.keys());
const warnings = [];
for (const [region, name, expected] of data('empire/index')) {
  const group = archive(region).map(([id, title, , , point, category]) => {
    const media = main[id],
      photo = extra.get(id),
      info = details[id];
    if (known.has(id)) errors.push({ id, issue: 'duplicate' });
    known.add(id);
    let type = 'missing';
    if (photo) type = 'commons';
    else if (media?.remote) type = 'remoteLink';
    else if (media?.image) type = 'localLink';
    else if (bridge.has(id)) type = 'pilot';
    const online = photo ? commonsThumbs(photo[0], photo[4]) : media;
    if (online?.thumb) {
      if (!online.thumb.startsWith('https://thumb.wikimedia.org/')) errors.push({ id, issue: 'url' });
      const author = photo?.[1] || links[id][1];
      if (/https?:|@/.test(author))
        warnings.push({
          id,
          region,
          source: /wikimapia/i.test(author)
            ? 'WikiMapia'
            : /^https?:/.test(author)
              ? 'otherUrl'
              : /\w@\w/.test(author)
                ? 'email'
                : '@',
        });
    }
    if (
      municipal.has(id)
        ? media?.image !== municipal.get(id)
        : media?.image && !Object.hasOwn(index, media.image)
    )
      errors.push({ id, issue: 'local reference' });
    return {
      id,
      region,
      title,
      category,
      type,
      onMap: point?.length === 2 || info?.pt?.length === 2,
      offline: !!media?.image || bridge.has(id),
      withheld: heldRecords.has(id),
      pair: pairs.has(id),
      qid: !!info?.qid,
      thumb: online?.thumb,
    };
  });
  if (group.length !== expected) errors.push({ region, issue: 'count' });
  const missing = group.filter((x) => x.type === 'missing'),
    remote = group.filter((x) => x.thumb);
  if (remote.length) sample.push(remote[Math.floor(remote.length / 2)]);
  national.push(...group);
  regions.push({
    region,
    name,
    total: group.length,
    photos: group.length - missing.length,
    missing: missing.length,
    percent: Math.round((1000 * (group.length - missing.length)) / group.length) / 10,
    onMapMissing: count(missing, (x) => x.onMap),
    withheldOnly: count(missing, (x) => x.withheld),
    withQid: count(missing, (x) => x.qid),
    pairs: count(group, (x) => x.pair),
  });
}
for (const id of Object.keys(links))
  if (!main[id] || !known.has(id))
    errors.push({ id, issue: main[id] ? 'orphan link' : 'rejected link' });
for (const id of municipal.keys()) if (!known.has(id)) errors.push({ id, issue: 'orphan municipal' });
for (const id of extra.keys()) if (!known.has(id)) errors.push({ id, issue: 'orphan Commons' });
for (const id of heldRecords) if (!known.has(id)) errors.push({ id, issue: 'orphan hold' });
const empty = national.filter((x) => x.type === 'missing');
const seen = new Set(national.filter((x) => x.type !== 'missing').map((x) => x.id));
const type = by(national, (x) => x.type);
const report = {
  pilot: {
    all: pilotStats(records),
    city: pilotStats(records.filter((x) => x.region === 'city')),
    oblast: pilotStats(records.filter((x) => x.region === 'oblast')),
    top: records
      .filter((x) => x.images >= 10)
      .sort((a, b) => b.images - a.images)
      .slice(0, 10)
      .map(({ id, images, title }) => ({ id, images, title })),
    countMismatch: records.filter((x) => x.direct !== !!x.images).map((x) => x.id),
    alreadyInNational: count(records, (x) => !x.direct && seen.has(x.reg)),
  },
  national: {
    total: national.length,
    illustrated: national.length - empty.length,
    type,
    offline: count(national, (x) => x.offline),
    onMapMissing: count(empty, (x) => x.onMap),
    withheldOnly: count(empty, (x) => x.withheld),
    pairWithoutPhoto: empty.filter((x) => x.pair).map((x) => x.id),
    withQid: count(empty, (x) => x.qid),
    byType: by(empty, (x) => x.category),
    regions,
  },
  checks: {
    files: photos.size,
    publicFiles: creditEntries.size,
    municipalFiles: municipal.size,
    pilotDomoFiles: [...pilotPhotos.values()].flat().filter((item) => item.file.startsWith('domophoto/')).length,
    pilotSharedFiles: [...pilotPhotos.values()].flat().filter((item) => item.file.startsWith('municipal/')).length,
    withheld: Object.keys(linked).length,
    withheldRemote: withheld.size,
    csvMatches,
    proofsMatch,
    errors,
    warnings: by(warnings, (x) => x.source),
    sampleSize: sample.length,
  },
};
if (ids)
  report.objects = { pilot: records.filter((x) => !x.direct), national: empty, checkAuthor: warnings };
if (process.argv.includes('--sample')) report.network = await inspect(sample);
console.log(JSON.stringify(report, null, 2));
if (errors.length || !csvMatches || !proofsMatch || report.pilot.countMismatch.length)
  process.exitCode = 1;
