import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { formerType, formerTypes } from '../src/formerMarkers.mjs';
import { formerKey } from '../src/voronezhView.mjs';
import { inventory } from '../media-inventory.mjs';

const read = file => readFileSync(new URL('../' + file, import.meta.url));
const json = file => JSON.parse(read(file + '.json'));
const { renames } = json('data/region');
const mapped = new Map(renames.filter(o => o.locationHint).map(row => [formerKey(row), row]));

test('Каждый статус на карте различим и без цвета, и без текста', () => {
  assert.equal(formerType.size, 3);
  for (const prop of ['body', 'mark', 'color', 'label'])
    assert.equal(new Set(formerTypes.map(o => o[prop])).size, 3);
  for (const row of mapped.values()) assert.ok(formerType.has(row.kind), row.before);
  for (const x of json('docs/voronezh-former-stories26')) {
    const row = mapped.get(formerKey(x));
    assert.equal(row.story, x.story);
    assert.ok(x.sources.some(([,url]) => row.sources.some(r => r[1] === url)));
  }
});

test('Современные снимки ориентиров имеют прямую привязку, атрибуцию и проверенную копию', () => {
  const { photos } = inventory(json);
  const review = json('docs/voronezh-former-photos26');
  const actual = [...mapped.values()].flatMap(r => r.landmarkPhotos || []);
  assert.equal(actual.length, review.matches.length);
  for (const x of review.matches) {
    const row = mapped.get(formerKey(x));
    assert.equal(row.locationHint.url, x.locationUrl);
    assert.equal(row.date, x.eventDate);
    const item = row.landmarkPhotos.find(p => p.id === x.id && p.url === x.url);
    assert.equal(item.caption, x.caption);
    assert.equal(item.date, x.date);
    const photo = photos.get(x.file);
    assert.ok(photo.directIds.has(x.id), x.id);
    assert.equal(photo.mode, 'В атласе');
    for (const field of ['url', 'author', 'license', 'terms']) assert.equal(photo[field], x[field], x.file);
    assert.equal(createHash('sha256').update(read('data/' + x.file)).digest('hex'), x.sha256);
  }
  assert.ok(!mapped.get('Воронеж/посёлок Репное').landmarkPhotos);
  assert.ok(!mapped.get('Воронеж/рабочий посёлок Шилово').landmarkPhotos);
});

test('Ссылки на фото остаются ссылками, карты не считаются фотографиями', () => {
  const rural = json('docs/voronezh-former-rural26');
  for (const x of rural.matches) {
    const row = renames.find(r => formerKey(r) === formerKey(x) && r.kind === x.kind);
    assert.ok(row.photoLinks.some(([t,url]) => t === x.caption && url === x.url));
    assert.ok(!row.landmarkPhotos?.some(p => p.url === x.url));
  }
  for (const x of rural.excluded)
    assert.ok(!mapped.get(formerKey(x))?.photoLinks?.some(([,url]) => url === x.url));
  assert.ok(!mapped.has('Аннинский/хутор Селезнёв'));
});

test('Лискинский район — раздельная проверка вхождения в состав и наличия ориентира', () => {
  const { added, updated } = json('docs/voronezh-liski26');
  const matches = added.map(x => renames.find(o => formerKey(o) === formerKey(x) && o.kind === x.kind));
  assert.ok(matches.every(o => o?.after && !o.date && o.kind === 'Присоединение'));
  assert.deepEqual(matches.filter(o => o.locationHint).map(o => o.before), ['деревня Мигеневка']);
  for (const x of [...matches, ...updated]) {
    const ref = x.sources.find(([,url]) => url.includes('muzey-inzh-dela'));
    assert.match(ref[1], /#page=(6[7-9]|7[0-3])$/);
  }
});

test('Хроника 195-й дивизии использует ориентиры, спорная высота не стала точкой', () => {
  const { records, sources } = json('docs/voronezh-front-1942-43');
  const don = records.filter(r => r.source === 'division195');
  assert.equal(don.length, 8);
  assert.ok(sources.division195.startsWith('https://www.boguchar-pamyat.ru/'));
  assert.equal(new Set(don.map(r => r.anchor)).size, don.length);
  for (const row of don) {
    assert.ok(row.regional && row.closeUp && row.key.startsWith(row.date));
    assert.ok(row.landmarks.every(n => ['verkhnyMamon','krasnoOre','dubovikovka','golyDon'].includes(n)));
  }
  assert.match(records.find(r => r.key === '1942-12-17-pisar').note, /18 декабря/);
  assert.match(don.at(-1).legend, /расходятся/);
});
