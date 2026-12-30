import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addressIndex, historicAddress, oldNamesIndex } from '../src/address.mjs';

const data = (name) => JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)));
const region = data('region');
const city = 'Воронеж';
const places = [
  ...data('history').catalog.map((o) => ({ ...o, area: city })),
  ...region.catalog,
];
const find = addressIndex(places, region.renames, city, oldNamesIndex(data('old-streets')));
const ids = (q, search = find) => [...(search(q) || [])].map((o) => o.id).sort();

test('Съезд находится по обоим написаниям, но только Ильинский считается старым названием', () => {
  const expected = ['3610028000', '3640018000', '3640018001'];
  for (const q of ['Севостьяновский съезд 26', 'Воронеж, ул. Севастьяновский съезд, д. 26',
    'Севастьяновский съезд 26', 'Ильинский съезд 26']) {
    assert.deepEqual(ids(q), expected, q);
    for (const o of find(q)) assert.equal(historicAddress(q, o), q.startsWith('Ильинский'), q);
  }
  assert.deepEqual(ids('Ильинский переулок 26'), []);
  const updated = { id: 'a', area: city, address: 'Севастьяновский съезд, 26' };
  const search = addressIndex([updated], [], city);
  assert.deepEqual(ids('ул. Севостьяновский съезд, 26', search), ['a']);
  assert.match(updated.addressVariants, /севостьяновский съезд/);
  assert.equal(updated.streetAliases, undefined);
});

test('Синонимы 20-летия ВЛКСМ ограничены городом и сохраняют литеры и части усадьбы', () => {
  const expected = ['3630269000', '3630269002'];
  for (const q of ['Воронеж, 20-летия ВЛКСМ, 40Б', 'ул. 20 лет ВЛКСМ 40 Б', 'Поднабережная 40б'])
    assert.deepEqual(ids(q), expected, q);
  assert.deepEqual(ids('Воронеж 20-летия ВЛКСМ 40/2'), []);
  assert.deepEqual(ids('Новая Усмань ул. 20 лет ВЛКСМ, 3а'), ['3631419000']);
  assert.deepEqual(ids('Новая Усмань ул. 20-летия ВЛКСМ, 3а'), []);
  assert.deepEqual(ids('Воронеж, 20 лет ВЛКСМ, 3а'), []);
  assert.equal(places.find((o) => o.id === '3631419000').addressVariants, undefined);
});

test('Современные варианты не присваивают дому номер из примечания или соседнего здания', () => {
  for (const q of ['Мало-Терновая 9', 'Малая Терновая улица 9', 'Мало-Терновская 9'])
    assert.deepEqual(ids(q), ['3630079000'], q);
  assert.deepEqual(ids('Мало-Терновая улица 9/2'), []);
  for (const q of ['Освобождение труда 18', 'Освобождения Труда 18', 'Введенская 18'])
    assert.deepEqual(ids(q), ['3610020000'], q);
  assert.deepEqual(ids('Освобождение труда 20'), []);
  assert.deepEqual(ids('Освобождение труда 20А'), ['3600334000', '3600334001', '3600334002']);
});

test('Крамского в Острогожске — улица и бульвар, но не одноимённый переулок', () => {
  for (const q of ['Острогожск, ул. Крамского 4', 'бульвар Крамского 4', 'Бригадирная 4'])
    assert.deepEqual(ids(q), ['3600222000'], q);
  const other = { id: 'b', town: 'Острогожск', district: 'Острогожский', address: 'переулок Крамского, 4' };
  const updated = { ...other, id: 'a', address: 'улица Крамского, 4 / улица Прохоренко, 11' };
  const search = addressIndex([updated, other, { ...updated, id: 'c', district: 'Другой' },
    { ...updated, id: 'd', town: 'Соседнее' }], region.renames, city);
  assert.deepEqual(ids('бульвар Крамского 4', search), ['a']);
  assert.deepEqual(ids('Крамского переулок 4', search), ['b']);
  assert.deepEqual(ids('Бригадирная 4', search), ['a']);
  assert.deepEqual(ids('бульвар Крамского 11', search), []);
  assert.deepEqual(ids('Соседнее улица Крамского 4', search), ['d']);
});

test('Старый адрес одного села не перехватывает номер в одноимённом селе другого района', () => {
  const a = { id: 'a', town: 'Пески', district: 'Павловский', address: 'Советская улица, 9' };
  const b = { ...a, id: 'b', district: 'Поворинский', address: 'Большая улица, 1' };
  const row = { scope: 'section', area: a.district, place: a.town, only: ['a'], byObject: true,
    before: 'Большая улица, 1', after: a.address };
  assert.deepEqual(ids('Пески Большая 1', addressIndex([a, b], [row], city)), ['a', 'b']);
  assert.equal(b.streetAliases, undefined);
});
