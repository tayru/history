import { test } from 'node:test';
import assert from 'node:assert/strict';
import groups from '../src/placeGroups.json' with { type: 'json' };
import { splitPlaces } from '../src/sharedHouses.mjs';
import { readFileSync } from 'node:fs';

test('Общие карточки не увеличивают число мест и остаются доступны при фильтрации', () => {
  const cat = ['history', 'region'].flatMap(
    (name) => JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url))).catalog
  );
  const records = new Map(cat.map((o) => [o.id, o]));
  for (const [id, ids] of Object.entries(groups)) {
    const parent = records.get(id);
    assert.ok(parent && ids.length >= 2 && !ids.includes(id));
    const children = ids.map((k) => records.get(k));
    assert.ok(children.every((o) => o && o.district === parent.district));
    const { places, overview } = splitPlaces([parent, ...children]);
    assert.deepEqual(places, children);
    assert.deepEqual(overview, [parent]);
    assert.equal(splitPlaces([parent, children[0]]).places.length, 2);
    assert.equal(splitPlaces(children).places.length, children.length);
  }
});
