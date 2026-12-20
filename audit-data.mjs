// Offline inventory. Read source archives so coverage can be checked before either build.
import { readDetails } from './catalogue-details.mjs';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { regionalMedia } from './regional-media.mjs';
import { useExternalLinks } from './public-rights.mjs';
import { attachDetails, describe, detailHint } from './src/empireDetails.mjs';
import { mapLink, readRoute } from './src/mapRoute.mjs';

function read(file) {
  const bytes = readFileSync(new URL('./data/' + file, import.meta.url));
  return JSON.parse(file.endsWith('.gz') ? gunzipSync(bytes) : bytes);
}

const pilot = [...read('history.json').catalog, ...read('region.json').catalog];
const research = read('research.json');
const stories = read('stories.json');
const registry = read('registry.json');
const details = readDetails();
const index = read('empire/index.json');
// Use the public build's exclusions and Commons licence checks. As in EmpireGallery,
// context images and links without an eligible picture do not illustrate a card.
const images = read('image-index.json');
const collection = read('collection.json');
useExternalLinks({ photos: read('photos.json'), collection }, pilot, images);
const { main, extra: moreMedia } = regionalMedia(images, read('links-only.json'));
const illustrated = new Set(Object.keys(main));
for (const { id, reg } of pilot) {
  if (
    reg &&
    collection[id]?.some((p) => !p.context && p.file && p.author && p.terms && p.license && p.url)
  )
    illustrated.add(reg);
}
const seen = new Set();
const queue = [];
const filter = process.argv[2];
if (filter && !index.some(([code]) => code === filter)) throw Error('Нет региона ' + filter);

const regions = index.map(([id, name, count]) => {
  const rows = read('empire/' + id + '.gz');
  if (rows.length !== count) throw Error('Счётчик региона ' + id);
  const stats = {
    id,
    name,
    link: mapLink({ id }),
    count,
    mapped: 0,
    photos: 0,
    both: 0,
    approximate: 0,
    withoutAddress: 0,
    wikidata: 0,
    listEntries: 0,
    articles: 0,
    glossary: 0,
  };
  for (const row of rows) {
    const key = row[0];
    if (seen.has(key)) throw Error('Повторный идентификатор ' + key);
    seen.add(key);
    const record = attachDetails(row, id, moreMedia.get(key), details[key]);
    const [, title, , address, pt, , , , , d] = record;
    const link = mapLink({ id, object: key });
    const route = readRoute(link);
    if (route.id !== id || route.object !== key) throw Error('Не открывается ссылка ' + link);
    if (pt.length) stats.mapped++;
    if (record[8] || illustrated.has(key)) {
      stats.photos++;
      if (pt.length) stats.both++;
    }
    if (d.approx) stats.approximate++;
    if (!address || d.locality) stats.withoutAddress++;
    if (d.qid) stats.wikidata++;
    if (d.voyageId) stats.listEntries++;
    if (d.article) stats.articles++;
    const hint = detailHint(d);
    if (hint && describe(record).includes(hint)) stats.glossary++;
    if (id === filter && (!pt.length || d.approx || !address || d.locality)) {
      queue.push({
        key,
        title,
        address,
        link,
        coordinates: !pt.length ? 'missing' : d.approx ? 'approximate' : 'present',
        addressIncomplete: !address || !!d.locality,
        source:
          key === d.qid
            ? 'https://www.wikidata.org/wiki/' + key
            : 'https://ru-monuments.toolforge.org/get_info.php?id=' + key,
      });
    }
  }
  return stats;
});
if (seen.size !== Object.keys(details).length) throw Error('Есть справки без объекта');
const totals = {};
for (const row of regions) {
  for (const [field, n] of Object.entries(row)) {
    if (typeof n === 'number') totals[field] = (totals[field] || 0) + n;
  }
}
const voronezh = {
  count: pilot.length,
  mapped: pilot.filter((p) => Number.isFinite(p.lat) || research.coordinates[p.id]).length,
  stories: Object.keys(stories).length,
  registry: Object.keys(registry).length,
  datesAdded: Object.keys(research.years).length,
  addressesAdded: Object.keys(research.addresses).length,
  sharedIds: new Set(pilot.filter((p) => seen.has(p.reg)).map((p) => p.reg)).size,
};
const result = filter
  ? { region: regions.find((r) => r.id === filter), queue }
  : { totals, voronezh, regions };
console.log(JSON.stringify(result, null, 2));
