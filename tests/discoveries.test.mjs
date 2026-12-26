import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { collections, byCollection, pickPlace } from '../src/discoveries.mjs';
import { oldStreetId, streetPlaces } from '../src/street.mjs';
import { oldNamesIndex } from '../src/address.mjs';

const data = (key) => JSON.parse(readFileSync('data/' + key + '.json', 'utf8'));

test('Подборки ссылаются на городские карточки с упоминанием фамилии', () => {
  const stories = data('stories');
  const city = new Map(data('history').catalog.map((o) => [o.id, o]));
  assert.equal(byCollection.size, collections.length);
  for (const { ids, title } of collections) {
    const stem = title.toLowerCase().split(' ').at(-1).slice(0, -1);
    assert.equal(new Set(ids).size, ids.length);
    for (const id of ids) {
      assert.ok(city.has(id), id);
      assert.ok((city.get(id).title + ' ' + stories[id]?.text).toLowerCase().includes(stem), id);
    }
  }
});

test('Случайное место остаётся в выборке и по возможности не повторяется', () => {
  const a = { id: 'a' },
    b = { id: 'b' };
  assert.equal(pickPlace([]), undefined);
  assert.equal(pickPlace([a], a.id), a);
  assert.equal(
    pickPlace([a, b], a.id, () => 0),
    b
  );
  assert.equal(
    pickPlace([a, b], undefined, () => 0.99),
    b
  );
});

test('Ссылки на старые улицы различают тёзок и части одной современной улицы', () => {
  const rows = data('old-streets');
  assert.equal(new Set(rows.map(oldStreetId)).size, rows.length);
  const former = oldNamesIndex(rows);
  const west = former('улица Социалистическая', 51.68, 39.2094);
  const east = former('улица Социалистическая', 51.68, 39.2096);
  assert.deepEqual(
    west.map((v) => v.before),
    ['Ниновская']
  );
  assert.deepEqual(
    east.map((v) => v.before),
    ['Зинаидинский переулок']
  );
  const houses = [
    { address: 'дом 14', former: west },
    { address: 'дом 3', former: west },
    { address: 'дом 9', former: east },
  ];
  assert.deepEqual(
    streetPlaces(west[0], houses).map((o) => o.address),
    ['дом 3', 'дом 14']
  );
});
