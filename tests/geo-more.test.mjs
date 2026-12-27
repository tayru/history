import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (file) => JSON.parse(readFileSync(new URL('../data/' + file + '.json', import.meta.url)));
const { coordinates, landmarks } = read('research');
const catalog = new Map(read('region').catalog.map((o) => [o.id, o]));

test('Новые точки привязаны к зданиям и памятнику с указанием источника', () => {
  for (const [id, source, address, precision] of [
    ['3600145000', 'way/140486383', 'улица Свободы, 191', 'no'],
    ['3630721000', 'way/116909783', 'Народная улица, 50', 'no'],
    ['3632467000', 'way/130046086', 'Народная улица, 76', 'yes'],
    ['3631212000', 'way/116532086', 'улица Победы, 11', 'yes'],
    ['3631311000', 'way/96910817', 'Привокзальная улица, 9', 'yes'],
    ['3631659000', 'node/8987412492', 'Солдатское', 'no'],
  ]) {
    const record = catalog.get(id);
    const point = coordinates[id];
    assert.equal(record.address || record.town, address, id);
    assert.equal(point.url, 'https://www.openstreetmap.org/' + source, id);
    assert.equal(point.precise, precision, id);
    assert.equal(landmarks[id], undefined, id);
  }
});

test('Купеческий клуб находится южнее кинематографа, могила № 369 у церкви в Солдатском', () => {
  const cinema = catalog.get('3630747000');
  const club = coordinates['3600145000'];
  assert.ok(club.lat < cinema.lat && cinema.lat - club.lat < 0.0004);
  assert.ok(Math.abs(club.lon - cinema.lon) < 0.0002);
  const church = coordinates['3600389000'] || catalog.get('3600389000');
  const grave = coordinates['3631659000'];
  assert.ok(grave.lon < church.lon && church.lon - grave.lon < 0.002);
  assert.ok(Math.abs(grave.lat - church.lat) < 0.0005);
});
