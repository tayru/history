import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cityName } from '../src/cityNames.mjs';
test('Старое название относится к населённому пункту и не переносится на область', () => {
  for (const [region, city, former] of [
    ['16', 'Елабуга', 'Трёхсвятское'],
    ['16', 'Чистополь', 'Чистое Поле'],
    ['27', 'Хабаровск', 'Хабаровка'],
    ['29', 'Архангельск', 'Новохолмогоры'],
    ['62', 'Рязань', 'Переяславль-Рязанский'],
  ]) {
    const place = cityName(region, 'г. ' + city + ', ул. Ленина');
    assert.equal(place.former, former);
    assert.ok(place.period);
    assert.match(place.url, /^https:\/\//);
    assert.equal(cityName('00', 'г. ' + city), undefined);
  }
  assert.equal(cityName('62', 'Рязанская область, с. Старая Рязань'), undefined);
  assert.equal(cityName('16', 'Елабужский район, с. Свиногорье'), undefined);
  assert.equal(cityName('29', 'г. Архангельск, пос. Лесной'), undefined);
});
test('Город определяется по региону и адресу, независимо от названия улицы', () => {
  assert.equal(cityName('43', 'Кировская область, г. Киров, ул. Ленина').former, 'Вятка');
  assert.equal(cityName('40', 'Калужская область, г. Киров').former, 'Песочня');
  assert.equal(cityName('41', 'г. Киров'), undefined);
  assert.equal(cityName('03', 'г.Кяхта'), undefined);
  assert.equal(cityName('43', 'Кировская область, г. Слободской, улица Кирова'), undefined);
  assert.equal(cityName('34', 'Волгоградская область, г. Дубовка'), undefined);
  assert.equal(cityName('54', 'Новосибирская область, город Куйбышев').former, 'Каинск');
  assert.equal(cityName('64', 'г.Пугачев').former, 'Николаевск');
});
test('Адрес в отдельном городе Петербурга имеет приоритет', () => {
  assert.equal(cityName('78', 'Санкт-Петербург, Литейный проспект').former, 'Петроград');
  assert.equal(
    cityName('78', 'г. Санкт-Петербург, город Пушкин, Павловское шоссе').former,
    'Царское Село'
  );
  assert.equal(cityName('78', 'Санкт-Петербург, город Ломоносов').former, 'Ораниенбаум');
  assert.equal(cityName('78', 'Санкт-Петербург, город Павловск'), undefined);
  assert.equal(cityName('78', 'Санкт-Петербург, пос. Тярлево'), undefined);
});
