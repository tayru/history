import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { recordDates } from '../src/period.mjs';
import { hasPhotoSource } from '../src/photoSources.mjs';
import { addressIndex } from '../src/address.mjs';

const load = name => JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)));
const region = load('region');
const catalog = new Map([...region.catalog, ...load('history').catalog].map(o => [o.id, o]));
const stories = load('stories');
const dates = load('multi-dates');

test('Бабяково и Рождественская Хава — у соседних зданий разные номера и источники', () => {
  for (const [id, name, address, q] of [
    ['3631428000', 'Бабяково', 'Советская улица, 5/1', '6090'],
    ['3631429000', 'Бабяково', 'Советская улица', '6092'],
    ['3630165000', 'Рождественская Хава', 'Советская улица, 27', '16184'],
    ['3630166000', 'Рождественская Хава', 'Советская улица, 29', '16186'],
    ['3630789000', 'Чигорак', 'Центральная улица, 16', '4287'],
    ['3631445000', 'Маклок', 'дом 36', '6098'],
  ]) {
    const place = catalog.get(id);
    assert.equal(place.town, name);
    assert.equal(place.address, address);
    assert.equal(new URL(stories[id].url).searchParams.get('q'), q);
  }
  assert.equal(catalog.get('3631429000').precise, 'no');
  assert.equal(stories['3631429000'].construction, undefined);
});

test('Завод, госпиталь, училище и памятник сохраняют разные хронологии', () => {
  for (const [id, years, epochs] of [
    ['3630735000', ['1878 г.', '1902 г.'], ['Имперский', 'Имперский']],
    ['3630130001', ['1830-е гг.', '1893–1894 гг.'], ['Имперский', 'Имперский']],
    ['3630130002', ['1912–1913 гг.', '1914–1916 гг.'], ['Имперский', 'Имперский']],
    ['3600000580', ['1910 г.', '1943 г.'], ['Имперский', 'Советский']],
    ['3630260000', ['1976 г.', '2018 г.'], ['Советский', 'Современный']],
  ]) {
    assert.deepEqual(dates[id].dates, years);
    assert.deepEqual(recordDates(catalog.get(id).year, dates[id]).map(x => x.era), epochs);
    assert.equal(dates[id].url, stories[id].url);
  }
  assert.match(dates['3630735000'].note, /1870.+прошению/);
});

test('Ссылки на снимки Чесменки и Хлебного ведут к подписям конкретных объектов', () => {
  for (const [id, q, caption] of [
    ['3610033009', '6006', 'большого манежа'],
    ['3610033010', '6006', 'малых манежей'],
    ['3630169002', '15929', 'Контора'],
    ['3630169003', '15929', 'Конюшни'],
  ]) {
    const story = stories[id];
    const url = new URL(story.url);
    assert.equal(url.hostname, 'vrn-heritage.ru');
    assert.equal(url.searchParams.get('q'), q);
    assert.ok(decodeURIComponent(url.hash).includes(caption));
    assert.equal(hasPhotoSource({ story }), true);
  }
  for (const id of ['3630169005', '3630169006']) {
    assert.ok(stories[id].url);
    assert.equal(hasPhotoSource({ story: stories[id] }), false);
  }
});

test('Городской сад привязан к саду и ограде, год постройки ограды остаётся отдельным', () => {
  const city = load('history').catalog.map(o => ({ ...o, area: 'Воронеж' }));
  addressIndex(city, region.renames, 'Воронеж');
  const ids = city.filter(o => o.former?.some(x => x.before === 'Городской сад')).map(o => o.id);
  assert.deepEqual(ids.sort(), ['3600021000', '3630605000']);
  assert.equal(catalog.get('3630605000').year, '1951 г.');
});

test('Даты зданий отличаются от работы штабов, госпиталя и установки памятника', () => {
  for (const [id, years, epochs] of [
    ['3600135000', ['кон. XIX в.', '1942–1943 гг.'], ['Имперский', 'Советский']],
    ['3600132000', ['кон. XIX в.', '1933–1934 гг.'], ['Имперский', 'Советский']],
    ['3600539000', ['кон. XIX в.', '1942–1943 гг.'], ['Имперский', 'Советский']],
    ['3600189000', ['1776 г.', '1844 г.', '1869 г.'], ['Имперский', 'Имперский', 'Имперский']],
    ['3600197000', ['1942 г.', '1974 г.'], ['Советский', 'Советский']],
  ]) {
    assert.deepEqual(dates[id].dates, years);
    assert.deepEqual(recordDates(catalog.get(id).year, dates[id]).map(x => x.era), epochs);
    assert.equal(dates[id].url, stories[id].url);
  }
  assert.equal(stories['3630747000'].construction.year, '1915 г.');
  assert.equal(stories['3631458000'].construction.year, '1912 г.');
  assert.match(stories['3631457000'].text, /врачебный пункт/);
});

test('Исправленные адреса совпадают в поиске и карточках школы, больницы и БТР', () => {
  const descriptions = load('descriptions');
  for (const [id, address] of [
    ['3631458000', 'улица Спартака, 100А'],
    ['3631457000', 'улица Спартака, 102Б'],
    ['3630255000', 'Ясный проезд, 1а'],
  ]) {
    assert.equal(catalog.get(id).address, address);
    assert.ok(descriptions[id].includes(address + '.'));
  }
  assert.equal(new URL(stories['3630255000'].url).hostname, 'gorduma-voronezh.ru');
});

test('Богучарские учреждения одного квартала ссылаются на разные фото', () => {
  const evidence = load('heritage-photo-links-evidence');
  const files = new Set();
  for (const [id, label] of [
    ['3600117000', 'Управа уездная'],
    ['3600000545', 'Больница'],
    ['3600000550', 'Лавка торговая'],
    ['3600125001', 'Дом арестный'],
    ['3600125002', 'Богадельня'],
    ['3630337004', 'Хозяйственный корпус'],
    ['3630337002', 'Училище'],
    ['3630337003', 'Дом жилой'],
  ]) {
    const url = new URL(stories[id].url);
    assert.equal(url.searchParams.get('q'), '3548');
    assert.ok(decodeURIComponent(url.hash).includes(label));
    files.add(evidence[id].fileUrlSha256);
  }
  assert.equal(files.size, 8);
  assert.ok(!stories['3630440000']?.url.includes('?q=3824'));
});
