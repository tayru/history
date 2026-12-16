import test from 'node:test';
import assert from 'node:assert/strict';
import { streetNamesFor } from '../src/imperialStreets.mjs';
import { cityName } from '../src/cityNames.mjs';
import { oldNamesIndex } from '../src/address.mjs';
import streets from '../data/imperial-streets.json' with { type: 'json' };
import old from '../data/old-streets.json' with { type: 'json' };
const find = oldNamesIndex(old);
const names = (id, address, pt = []) => streetNamesFor(id, address, pt, find).map((x) => x.before);
test('У каждой пары есть источник и точная привязка к городу', () => {
  for (const [id, city, url, rows] of streets) {
    assert(url.startsWith('https://'));
    for (const [after, before] of rows) {
      assert.deepEqual(names(id, 'г. ' + city + ', ' + after + ', д. 4'), [before]);
      assert.deepEqual(names('00', 'г. ' + city + ', ' + after + ', д. 4'), []);
    }
  }
});
test('Разные города, одноимённые улицы и разные типы адресов', () => {
  assert.deepEqual(names('73', 'г. Ульяновск, ул. Ленина, д. 1'), ['Московская улица']);
  assert.deepEqual(names('73', 'Ульяновск, площадь Ленина'), ['Соборная площадь']);
  assert.deepEqual(names('44', 'Кострома, Ленина ул., 17'), ['Еленинская улица']);
  assert.deepEqual(names('44', 'Костромская область, Нерехта, улица Ленина'), []);
  assert.deepEqual(names('78', 'Санкт-Петербург, г. Пушкин, улица Марата'), []);
  assert.deepEqual(names('66', 'г. Екатеринбург, пос. Горный Щит, ул. 8 Марта'), []);
  assert.deepEqual(
    names('36', 'Воронежская область, г. Воронеж, проспект Революции, 1', [39.2, 51.67]),
    ['Большая Дворянская']
  );
  assert.equal(cityName('47', 'г. Кингисепп, ул. Ленина').former, 'Ямбург');
  assert.equal(cityName('39', 'Калининград, ул. Ленина').former, 'Кёнигсберг');
});
test('Названия с указанием города после имени', () => {
  assert.equal(cityName('63', 'Тольятти г., ул. Мира').former, 'Ставрополь');
  assert.equal(cityName('26', 'Тольятти г.'), undefined);
  assert.deepEqual(names('70', 'Томск г, Карла Маркса ул'), ['Духовская улица']);
  assert.deepEqual(names('70', 'Северск г, Карла Маркса ул'), []);
});
