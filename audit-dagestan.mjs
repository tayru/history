import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import assert from 'node:assert/strict';

const read = (file) =>
  JSON.parse(gunzipSync(readFileSync(new URL('./data/empire/' + file + '.gz', import.meta.url))));
const rows = read('05');
const facts = read('details.json');
const revision = 776844;
const choices = [
  ['052211350760005', '0530017000', 'Q110279861', 'Погосяна', 12, 1906],
  ['052211350800005', '0530019000', 'Q110279863', 'Фигарова', 36, 1914],
];
const api = new URL('https://ru.wikivoyage.org/w/api.php');
api.search = new URLSearchParams({
  action: 'query',
  format: 'json',
  formatversion: 2,
  prop: 'revisions',
  revids: revision,
  rvprop: 'ids|content',
  rvslots: 'main',
});
const response = await fetch(api, {
  headers: { 'User-Agent': 'HistoryAtlas/1.0 (+https://github.com/tayru/history)' },
});
assert.ok(response.ok, 'Wikivoyage ' + response.status);
const [page] = (await response.json()).query.pages;
assert.equal(page.title, 'Культурное наследие России/Дагестан/Дербент (часть 2)');
const [version] = page.revisions;
assert.equal(version.revid, revision);
const entries = version.slots.main.content
  .split(/\{\{\s*monument\s*\|/i)
  .slice(1)
  .map((text) => {
    const parts = text.split(/\s*\|\s*([\w-]+)\s*=/);
    const fields = {};
    for (let i = 1; i < parts.length; i += 2) fields[parts[i]] = parts[i + 1].split('}}')[0].trim();
    return fields;
  });
const result = {};
const occupied = new Set(rows.map(([id, , , , pt]) => (pt.length ? pt : facts[id]?.pt)?.join()));
for (const [id, voyageId, qid, name, house, year] of choices) {
  const relevant = entries.filter((entry) => entry.knid === voyageId);
  assert.equal(relevant.length, 1);
  const [v] = relevant;
  const [, title, date, address, original] = rows.find(([reg]) => reg === id);
  assert.ok(!original.length && !facts[id].pt && facts[id].ref.startsWith('05-'));
  assert.ok(title.includes(name) && v.name.includes(name) && v.wdid === qid);
  assert.ok(date.includes(String(year)) && v.year.includes(String(year)));
  assert.equal(v.municipality, 'Дербент');
  assert.equal(v.address, 'улица Буйнакского, ' + house);
  assert.ok(address.includes('Дербент') && address.replaceAll(' ', '').endsWith('Буйнакского,' + house));
  assert.equal(v.precise, '');
  const pt = [Number(v.long), Number(v.lat)];
  assert.ok(pt[0] > 48.28 && pt[0] < 48.32 && pt[1] > 42.04 && pt[1] < 42.07);
  assert.ok(!occupied.has(pt.join()));
  occupied.add(pt.join());
  result[id] = {
    pt,
    region: '05',
    ref: facts[id].ref,
    checked: '2026-12-19',
    source: 'voyage',
    voyageId,
    revision: 'https://ru.wikivoyage.org/w/index.php?oldid=' + revision + '#' + voyageId,
    match: 'name-address',
    approx: true,
  };
}
console.log(JSON.stringify(result, null, 2));
