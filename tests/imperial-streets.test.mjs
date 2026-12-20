import test from 'node:test';
import assert from 'node:assert/strict';
import { streetNamesFor, streetQueryTerms } from '../src/imperialStreets.mjs';
import { cityName } from '../src/cityNames.mjs';
import { oldNamesIndex } from '../src/address.mjs';
import streets from '../data/imperial-streets.json' with { type: 'json' };
import old from '../data/old-streets.json' with { type: 'json' };
const find = oldNamesIndex(old);
const names = (id, address, pt = []) => streetNamesFor(id, address, pt, find).map((x) => x.before);
test('Отдельное название улицы имеет свою датировку, участки в Ярославле не смешиваются', () => {
  const street = 'г. Ярославль, Советская ул.';
  assert.deepEqual(names('76', street, [39.892077, 57.62851]), ['Ильинская улица']);
  assert.deepEqual(names('76', street, [39.882582, 57.634787]), ['Лесная улица']);
  assert.deepEqual(names('76', street, [39.885774, 57.631681]), []);
  assert.deepEqual(names('76', street), []);
  assert.deepEqual(names('76', 'г. Ростов, Советская ул.', [39.882582, 57.634787]), []);
  const [road] = streetNamesFor('77', 'г. Москва, ул. Солянка, д. 5', [], find);
  assert.equal(road.before, 'Яузская улица');
  assert.match(road.note, /XVII века/);
  assert.deepEqual(names('47', 'г. Гатчина, проспект 25 Октября'), ['Большой проспект']);
});
test('У каждой пары есть источник и точная привязка к городу', () => {
  for (const [id, city, url, rows] of streets) {
    assert(url.startsWith('https://'));
    for (const [after, before, , section] of rows) {
      assert.deepEqual(
        names(
          id,
          'г. ' + city + ', ' + after + ', д. 4',
          section ? [section.minLon ?? 30.32, section.minLat ?? 55.167] : []
        ),
        [before]
      );
      assert.deepEqual(names('00', 'г. ' + city + ', ' + after + ', д. 4'), []);
    }
  }
});
test('Разные города, одноимённые улицы и разные типы адресов', () => {
  assert.deepEqual(names('73', 'г. Ульяновск, ул. Ленина, д. 1'), ['Московская улица']);
  assert.deepEqual(names('73', 'Ульяновск, площадь Ленина'), ['Соборная площадь']);
  assert.deepEqual(names('44', 'Кострома, Ленина ул., 17'), ['Еленинская улица']);
  assert.deepEqual(names('44', 'Костромская область, Нерехта, улица Ленина'), ['Суздальская улица']);
  assert.deepEqual(names('44', 'Костромская область, Нерехта, площадь Ленина'), []);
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
test('Привязка по району не затрагивает пригороды и одноимённые города', () => {
  assert.equal(cityName('78', 'Центральный район, улица Пестеля, 4').former, 'Петроград');
  assert.deepEqual(names('78', 'Центральный район, улица Пестеля, 4'), ['Пантелеймоновская улица']);
  assert.deepEqual(names('78', 'Пушкинский район, Пушкин, улица Пестеля'), []);
  assert.deepEqual(names('78', 'Центральный район, город Павловск, улица Пестеля'), []);
  assert.equal(cityName('43', 'г. Киров, ул. Ленина').former, 'Вятка');
  assert.equal(cityName('40', 'г. Киров, ул. Ленина').former, 'Песочня');
  assert.equal(cityName('39', 'г. Советск').former, 'Тильзит');
  assert.equal(cityName('43', 'г. Советск').former, 'Кукарка');
});
test('Адресные варианты реестра, перекрёстки и составные улицы', () => {
  assert.deepEqual(names('64', 'г. о. город Саратов, г. Саратов, ул. им. Кутякова И.С., 11'), [
    'Цыганская улица',
  ]);
  assert.deepEqual(names('64', 'г. Саратов, ул. им. Кутякова А.С., 11'), []);
  assert.deepEqual(names('69', 'Тверь, ул. Володарского, 2'), ['Скорбященская улица']);
  assert.deepEqual(names('52', 'Нижний Новгород, ул. Короленко / ул. Славянская, 2/1'), [
    'Канатная улица',
    'Немецкая улица',
  ]);
  assert.deepEqual(names('52', 'Нижний Новгород, ул. Пискунова, 2'), []);
});

test('Границы участков и пригородов', () => {
  const avenue = 'Санкт-Петербург, Московский проспект';
  assert.deepEqual(names('78', avenue), []);
  assert.deepEqual(names('78', avenue, [30.32, 59.86]), []);
  assert.deepEqual(names('78', avenue, [30.32, 59.9]), ['Забалканский проспект']);
  assert.deepEqual(names('78', 'Санкт-Петербург, г. Кронштадт, проспект Ленина'), [
    'Николаевский проспект',
  ]);
  assert.deepEqual(names('78', 'Кронштадт, улица Пестеля'), []);
  assert.equal(cityName('33', 'Гусь-Хрустальный, улица Ленина').former, 'Гусь');
  assert.equal(cityName('61', 'Аксай, ул. Ленина').former, 'Аксайская');
  assert.deepEqual(names('72', 'Тюмень, ул. Хохрякова'), ['Успенская улица']);
  assert.deepEqual(names('72', 'Тобольск, ул. Хохрякова'), ['Малая Пятницкая улица']);
});

test('Городской округ не подменяет населённый пункт', () => {
  assert.deepEqual(names('76', 'город Ярославль г.о., г. Ярославль, Ушинского ул, д. 16'), [
    'Стрелецкая улица',
  ]);
  assert.deepEqual(names('76', 'город Ярославль г.о., село Новое, Ушинского ул'), []);
});

test('Одна современная улица соответствует разным участкам Суздаля', () => {
  const addr = 'г. Суздаль, ул. Ленина';
  assert.deepEqual(names('33', addr, [40.44, 56.423]), ['Большая Владимирская улица']);
  assert.deepEqual(names('33', addr, [40.44, 56.43]), ['Большая Ярославская улица']);
  for (const pt of [[], [40.44, 56.425], [40.44, 56.44], [40.44, 56.41]])
    assert.deepEqual(names('33', addr, pt), []);
});

test('Граница улиц по долготе', () => {
  const addr = 'Челябинск, ул. Труда';
  assert.deepEqual(names('74', addr, [61.3982, 55.167]), ['Ивановская улица']);
  assert.deepEqual(names('74', addr, [61.4052, 55.167]), ['Сибирская улица']);
  assert.deepEqual(names('74', addr, [61.4004, 55.167]), []);
});

test('Торговая слобода Кяхты не получает название соседнего города', () => {
  const city = 'г. Кяхта, ';
  assert.equal(cityName('03', city + 'ул. Сухэ-Батора, 1', [106.45, 50.32759]), undefined);
  assert.equal(cityName('03', city + 'ул. Ленина, 48', [106.451807, 50.357249]).former, 'Троицкосавск');
});

test('Слова из двух разных полей не заменяют название улицы', () => {
  const terms = streetQueryTerms((s) => s.toLowerCase());
  assert.deepEqual(terms('Большая Владимирская Суздаль'), ['большая владимирская', 'суздаль']);
  assert.deepEqual(terms('Суздаль Большая Ярославская'), ['большая ярославская', 'суздаль']);
  assert.deepEqual(terms('Суздаль Владимирская'), ['суздаль', 'владимирская']);
  assert.deepEqual(terms(''), []);
});

test('Слободы и сёла требуют точного района и типа населённого пункта', () => {
  assert.equal(
    cityName('33', 'Вязниковский район, п. Мстера, ул. Гоголя').former,
    'Богоявленская слобода'
  );
  assert.equal(cityName('33', 'Вязниковский район, станция Мстёра'), undefined);
  assert.equal(cityName('33', 'Другой район, пос. Мстёра'), undefined);
  assert.equal(cityName('72', 'Тюменский район, село Ембаево').former, 'Ембаевские Юрты');
});

test('Три участка томского проспекта и тёзка в другом городе', () => {
  const addr = 'г. Томск, Ленина проспект';
  for (const [lat, street] of [
    [56.467678, 'Садовая'],
    [56.482394, 'Почтамтская'],
    [56.490932, 'Миллионная'],
  ]) {
    assert.deepEqual(names('70', addr, [84.949, lat]), [street + ' улица']);
  }
  assert.deepEqual(names('70', addr, [84.949, 56.487]), []);
  assert.deepEqual(names('70', 'г. Северск, проспект Ленина', [84.949, 56.482394]), []);
});

test('Городской округ сам по себе не определяет город', () => {
  const district = 'Московская область, г. о. Подольск, ';
  assert.deepEqual(names('50', district + 'г. Подольск, ул. Февральская'), ['Думная улица']);
  assert.deepEqual(names('50', district + 'с. Покров, ул. Февральская'), []);
});
test('Датированные названия различают город, регион и участок улицы', async () => {
  const { verifiedTowns, verifiedStreets } = await import('../src/verifiedNames.mjs');
  assert.ok(verifiedTowns.has('54/' + cityName('54', 'г. Новосибирск, ул. Октябрьская, 9').former));
  assert.ok(!verifiedTowns.has('53/Ново-Николаевск'));
  assert.deepEqual(names('48', 'г. Лебедянь, ул. Советская, 1'), ['Дворянская улица']);
  assert.ok(verifiedStreets.has('Лебедянь/Дворянская улица'));
  assert.ok(!verifiedStreets.has('Самара/Соборная улица'));
  assert.ok(verifiedStreets.has('Воронеж/Большая Садовая'));
  assert.deepEqual(names('74', 'Касли, ул. Советская, 28'), ['Базарная улица']);
  assert.deepEqual(names('44', 'Кострома, улица Козуева, 18'), ['Ново-Троицкая улица']);
  assert.deepEqual(names('44', 'Кострома, улица Ерохова'), []);
  assert.deepEqual(names('61', 'г. Таганрог, ул. Чехова, 69', [38.93131, 47.20695]), [
    'Полицейская улица',
  ]);
  assert.deepEqual(names('61', 'г. Таганрог, ул. Чехова'), []);
  assert.deepEqual(names('61', 'г. Таганрог, ул. Чехова', [38.876, 47.229]), []);
});

test('Прежние названия учитывают район, тип поселения, границы и время', async () => {
  const { verifiedStreets, verifiedTowns } = await import('../src/verifiedNames.mjs');
  for (const prefix of ['пгт.', 'п.г.т.', 'поселок городского типа']) {
    assert.equal(cityName('86', 'Берёзовский район, ' + prefix + ' Березово').former, 'Берёзов');
    assert.equal(cityName('86', 'Другой район, ' + prefix + ' Березово'), undefined);
  }
  assert.equal(cityName('19', 'Бейский район, с. Бондарево').former, 'Иудина');
  assert.equal(cityName('19', 'Бейский район, д. Бондарево'), undefined);
  assert.equal(cityName('83', 'МО "Канинский сельсовет", д. Нижняя Мгла').former, 'Верхняя Мгла');
  assert.equal(cityName('90', 'Запорожье, остров Хортица'), undefined);
  assert.equal(cityName('90', 'Запорожье').former, 'Александровск');
  assert.deepEqual(names('14', 'г. Якутск, ул. Ярославского, 32'), ['Полицейская улица']);
  assert.ok(verifiedStreets.has('Якутск/Полицейская улица'));
  assert.deepEqual(names('49', 'г. Магадан, проспект Ленина, 4'), ['Колымское шоссе']);
  assert.ok(!verifiedStreets.has('Магадан/Колымское шоссе'));
  assert.ok(!verifiedTowns.has('08/Степной'));
});

test('Дореволюционные названия различают Ливны, Болхов и Мариинск', () => {
  const addr = 'ул. Ленина, д. 11';
  assert.deepEqual(names('57', 'Ливны, ' + addr), ['Соборная улица']);
  assert.deepEqual(names('42', 'Мариинск, ' + addr), ['Большая Московская улица']);
  const bolkhov = 'Орловская область, г. Болхов, ' + addr;
  assert.deepEqual(names('57', bolkhov, [36.004682, 53.443848]), ['Никольская улица']);
  assert.deepEqual(names('57', 'Болхов, ул.Ленина, д. 115', [35.999512, 53.454691]), ['Мостовая улица']);
  for (const pt of [[], [36.006044, 53.449799], [35.98, 53.46]])
    assert.deepEqual(names('57', bolkhov, pt), []);
});

test('Исторические улицы и площади в региональных адресах', async () => {
  const { verifiedStreets } = await import('../src/verifiedNames.mjs');
  assert.deepEqual(names('53', 'Сольцы, пр. Советский, д. 3'), ['Большая Псковская улица']);
  assert.deepEqual(names('53', 'Валдай, пл.Свободы, 20'), ['Троицкая площадь']);
  assert.deepEqual(names('53', 'Валдай, пр. Советский, д. 3'), []);
  assert.deepEqual(names('22', 'г. Бийск, пр. Сергея Кирова, 7'), ['Барнаульская улица']);
  assert.deepEqual(names('22', 'г. Бийск, ул. Кирова, 7'), []);
  assert.deepEqual(names('75', 'г. Нерчинск, Советская ул., 32'), ['Большая улица']);
  assert.deepEqual(names('64', 'г. Хвалынск, Советская ул., 32'), ['Московская улица']);
  assert.deepEqual(names('02', 'Уфа, ул. Октябрьской Революции, 10'), ['Большая Казанская улица']);
  assert.ok(verifiedStreets.has('Уфа/Большая Казанская улица'));
  assert.ok(!verifiedStreets.has('Бийск/Барнаульская улица'));
});

test('Прежние названия Солигалича ограничены городом', () => {
  assert.deepEqual(names('44', 'г. Солигалич, ул. Советская, 26'), ['Горошная улица']);
  assert.deepEqual(names('44', 'г. Солигалич, ул. К.Либкнехта, 31'), ['Пятницкая улица']);
  assert.deepEqual(names('44', 'Солигаличский район, с. Лосево, ул. Советская, 26'), []);
});

test('Галич и Судиславль различают одноимённые улицы Костромской области', () => {
  assert.deepEqual(names('44', 'Галич, ул. Советская, 1'), ['Благовещенская улица']);
  assert.deepEqual(names('44', 'Судиславский район, Судиславль, Советская улица, 36'), ['Богословская улица']);
  assert.deepEqual(names('44', 'Чухлома, ул. Советская, 14'), []);
  assert.deepEqual(names('44', 'Буй, ул. Карла Маркса, 5'), ['Костромская улица']);
});
