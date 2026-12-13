import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const data = (k) => JSON.parse(readFileSync(new URL('../data/' + k + '.json', import.meta.url)));
test('Уточнения с источниками не перезаписывают координаты и даты каталога', () => {
  const { years, coordinates, landmarks, ensembles } = data('research');
  const records = new Map([...data('history').catalog, ...data('region').catalog].map((x) => [x.id, x]));
  for (const [id, item] of Object.entries(years)) {
    assert.equal(!!records.get(id).year, false);
    assert.ok(item.note && item.year && item.url.startsWith('https://'));
  }
  for (const [id, item] of Object.entries({ ...coordinates, ...landmarks })) {
    assert.equal(Number.isFinite(records.get(id).lat), false);
    assert.ok(item.note && item.url.startsWith('https://'));
    assert.ok(item.lat > 48 && item.lat < 53 && item.lon > 37 && item.lon < 44);
    if (landmarks[id]) assert.ok(!coordinates[id] && item.precise === 'no');
  }
  const meta = data('supplement').meta;
  for (const [id, parts] of Object.entries(ensembles)) {
    assert.ok(records.has(id));
    for (const part of parts) assert.ok(part.title && meta[records.get(part.id).image]);
  }
});
