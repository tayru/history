import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addressIndex, localityIndex } from '../src/address.mjs';

const data = (name) => JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)));
const { local, catalog, renames, districts } = data('region');
const names = localityIndex(local, renames);
const search = addressIndex(catalog, renames, 'Воронеж');
const ids = (q) => [...search(q)].map((o) => o.id);

test('Богучар и Бутурлиновка — частичные названия не распространяются на всю улицу', () => {
  const former = (id) => catalog.find((o) => o.id === id).former?.map((row) => row.before) || [];
  assert.ok(former('3630572000').includes('Никольская улица'));
  assert.ok(former('3600120000').includes('Малая Ильинская улица'));
  assert.ok(former('3600000407').includes('Штанькова улица'));
  const boguchar = catalog.filter((o) => o.town === 'Богучар');
  assert.ok(boguchar.every((o) => !former(o.id).includes('Большая Ильинская улица')));
  const sections = renames.filter((r) => r.place === 'Богучар' && r.before === 'Большая Ильинская улица');
  assert.deepEqual(sections.map((r) => r.after).sort(), ['улица Карла Маркса', 'улица Урицкого']);
  assert.ok(sections.every((r) => r.scope === 'section'));
});

test('Область — источники, территория и тип поселения проверяются для каждой связи', () => {
  const regions = new Set();
  for (const row of renames.filter((r) => r.scope)) {
    assert.ok(row.before && row.after && row.place);
    assert.ok(row.sources.length && row.sources.every(([name, url]) => name && url.startsWith('https://')));
    assert.ok(['locality', 'street', 'section'].includes(row.scope));
    if (row.scope === 'locality') {
      const entries = local.filter((x) => x.names.includes(row));
      assert.equal(entries.length, 1, row.after);
      assert.deepEqual(entries[0].slice(0, 3), [row.area, row.after, row.localType]);
      regions.add(row.area);
    } else if (row.area === 'Воронеж') {
      assert.equal(row.scope, 'section');
      assert.equal(row.place, 'Воронеж');
      assert.ok(row.only.length);
    } else {
      assert.ok(catalog.some((o) => o.district === row.area && o.town === row.place));
      for (const id of row.only || [])
        assert.ok(catalog.find((o) => o.id === id)?.former?.includes(row), id);
    }
  }
  assert.deepEqual(regions, new Set(districts.map((d) => d.name).filter((n) => n !== 'Воронеж')));
});

test('Городские названия относятся к выбранным адресам, а не ко всем одноимённым поселениям', () => {
  const city = data('history').catalog.map((o) => ({ ...o, area: 'Воронеж' }));
  const places = [...city, ...data('region').catalog];
  addressIndex(places, renames, 'Воронеж');
  for (const row of renames.filter((r) => r.area === 'Воронеж' && r.scope === 'section')) {
    const linked = places.filter((o) => o.former?.includes(row)).map((o) => o.id);
    assert.deepEqual(linked.sort(), [...row.only].sort(), row.before);
  }
  assert.match(city.find((o) => o.id === '3630029000').streetAliases, /Репная Поляна/);
  assert.match(city.find((o) => o.id === '3630244000').streetAliases, /Октябрьский проспект/);
  assert.doesNotMatch(city.find((o) => o.id === '3640083000').streetAliases || '', /Октябрьский проспект/);
});

test('Одноимённые сёла и город Лиски не наследуют чужую историю', () => {
  assert.equal(names('Терновский', 'Терновка').former, 'Новосельцево');
  assert.equal(names('Россошанский', 'Терновка'), undefined);
  assert.equal(names('Лискинский', 'Лиски'), undefined);
  const liski = local.filter((x) => x[0] === 'Лискинский' && x[1] === 'Лиски');
  assert.ok(liski.find((x) => x[2] === 'город').names.some((r) => r.before === 'город Георгиу-Деж'));
  assert.deepEqual(liski.find((x) => x[2] === 'село').names.map((r) => r.before), ['Петропавловка']);
  assert.ok(liski.find((x) => x[2] === 'село').names[0].aliases.includes('Петропавловская слобода'));
  assert.ok(!liski.find((x) => x[2] === 'город').names.some((r) => r.aliases?.includes('Петропавловская слобода')));
  assert.match(names('Лискинский', 'Щучье').search, /Переезжая/);
  assert.ok(names('Новоусманский', 'Новая Усмань').search.includes('Усмань Собакина'));
});

test('Старое название и современный номер дома ищутся в пределах нужного города', () => {
  assert.deepEqual(ids('Новохоперск, Дворянская, 10'), ['3600209000']);
  assert.deepEqual(ids('Павловск Дворянская 10'), ['3600247000']);
  assert.deepEqual(ids('Павловск Большая Красная, 12'), ['3600000523']);
  assert.deepEqual(ids('Острогожск, Бригадирная ул., 2'), ['3630152000']);
  assert.deepEqual(ids('Острогожск, Харьковская, 12а'), ['3631645000']);
  assert.deepEqual(ids('Острогожск Харьковская 2'), []);
  assert.deepEqual(ids('Воронеж Бригадирная 2'), []);
});

test('Поквартальные названия не распространяются на всю улицу', () => {
  assert.deepEqual(ids('Борисоглебск Почтовая 76'), ['3630701000']);
  assert.deepEqual(ids('Борисоглебск Почтовая 105'), []);
  assert.deepEqual(ids('Борисоглебск Гавриловская 105'), ['3632432000']);
  for (const o of catalog) {
    for (const r of o.former || []) {
      assert.equal(o.district, r.area);
      assert.equal(o.town, r.place);
      if (r.scope === 'section') assert.ok(r.only.includes(o.id));
    }
  }
});

test('Борисоглебск — граница Почтовой и Гавриловской проходит у Народной', () => {
  assert.deepEqual(ids('Борисоглебск Гавриловская 84'), ['3630702000']);
  assert.deepEqual(ids('Борисоглебск Почтовая 84'), []);
  assert.deepEqual(ids('Борисоглебск Гавриловская 118'), ['3630705000']);
  assert.deepEqual(ids('Борисоглебск Почтовая 118'), []);
  assert.deepEqual(ids('Борисоглебск Торговая 56'), ['3630724000']);
  assert.deepEqual(ids('Борисоглебск Торговая 38'), []);
  assert.deepEqual(ids('Борисоглебск Конторская 38'), ['3600000556']);
  assert.deepEqual(ids('Борисоглебск Тюковская 58'), ['3630761000']);
  assert.deepEqual(ids('Борисоглебск Дворянская 58'), []);
});

test('Базарная улица и площади разных городов, старые адреса Боброва и Новохопёрска', () => {
  assert.deepEqual(ids('Борисоглебск Базарная 52'), ['3632513000']);
  assert.deepEqual(ids('Богучар Базарная площадь 9'), ['3630581000']);
  assert.deepEqual(ids('Россошь Базарная площадь 9').sort(), ['3632686000', '3632686002']);
  assert.deepEqual(ids('Бобров Большая Московская 128/1'), ['3630331002']);
  assert.deepEqual(ids('Бобров Большая Московская 11'), []);
  assert.deepEqual(ids('Бобров Воронежская 52'), ['3630430000']);
  assert.deepEqual(ids('Новохопёрск Московская 25'), ['3630299000']);
  assert.deepEqual(ids('Новохопёрск Астраханская 21').sort(), ['3630271000', '3630271001']);
});

test('Выкрестово — часть Отрадного, а не прежнее название всего поселения', () => {
  const row = renames.find((r) => r.before === 'Выкрестово' && r.place === 'Отрадное');
  assert.deepEqual(catalog.filter((o) => o.former?.includes(row)).map((o) => o.id).sort(),
    ['3631451000', '3631452000']);
  assert.doesNotMatch(names('Новоусманский', 'Отрадное')?.search || '', /Выкрестово|Гололобово/);
  assert.doesNotMatch(names('Бутурлиновский', 'Отрадное')?.search || '', /Выкрестово|Гололобово/);
  assert.equal(search('Выкрестово 41'), null);
  const other = { id: '3631452000', town: 'Отрадное', district: 'Бутурлиновский' };
  addressIndex([other], [row], 'Воронеж');
  assert.equal(other.former, undefined);
});

test('У пивоварни Клинсмана менялись и название улицы, и номер дома', () => {
  for (const q of ['Набережная 28', 'Набережная ул., 28', 'ул. Набережная 28', 'Печковского 2']) {
    assert.deepEqual(ids('Борисоглебск ' + q), ['3630735000']);
  }
  assert.deepEqual(ids('Борисоглебск Печковского 28'), []);
  assert.deepEqual(ids('Борисоглебск Набережная 2'), []);
});

test('Сосновка и Дубовка — разные дачные места в Сомове', () => {
  const city = data('history').catalog.map((o) => ({ ...o, area: 'Воронеж' }));
  addressIndex(city, renames, 'Воронеж');
  const aliases = (id) => city.find((o) => o.id === id).streetAliases || '';
  assert.match(aliases('3640071000'), /Сосновка/);
  assert.doesNotMatch(aliases('3640071000'), /Дубовка/);
  assert.match(aliases('3630222000'), /Дубовка/);
  assert.doesNotMatch(aliases('3630222000'), /Сосновка/);
  assert.doesNotMatch(aliases('3630206000'), /Дубовка|Сосновка/);
  assert.match(aliases('3630012000'), /при станции Графская/);
  assert.doesNotMatch(aliases('3610006000'), /при станции Графская/);
});

test('Одинаковые названия относятся к своему городу и только подтверждённым участкам', () => {
  assert.deepEqual(ids('Калач Воронежская 23'), ['3600178000']);
  assert.deepEqual(ids('Острогожск Воронежская 31'), ['3630150000']);
  assert.deepEqual(ids('Калач Воронежская 31'), []);
  assert.ok(ids('Калач Топиловка 2').includes('3600526000'));
  assert.deepEqual(ids('Бобров Невский проспект 67'), ['3600102000']);
  assert.deepEqual(ids('Бобров Невский проспект 51'), ['3630446000']);
  assert.deepEqual(ids('Бобров Невский проспект 53'), []);
  assert.deepEqual(ids('Бобров Невский проспект 19'), []);
  assert.deepEqual(ids('Борисоглебск Преображенская 6'), ['3630766000']);
  assert.deepEqual(ids('Борисоглебск Преображенская 8'), []);
  assert.equal(search('Богучар Покровская 40')?.size || 0, 0);
});

test('Исторические названия сёл не переносятся между районами', () => {
  assert.equal(names('Павловский', 'Пески').former, 'Лесковский');
  assert.doesNotMatch(names('Поворинский', 'Пески')?.search || '', /Лесковский/);
  assert.equal(names('Хохольский', 'Архангельское').former, 'Голышовка');
  assert.doesNotMatch(names('Аннинский', 'Архангельское')?.search || '', /Голышовка/);
  assert.match(names('Петропавловский', 'Новотроицкое').search, /Галапивка/);
  assert.doesNotMatch(names('Терновский', 'Новотроицкое')?.search || '', /Галапивка/);
});

test('Село Отрожки, станция Отрожка и соседние объекты не наследуют названия друг друга', () => {
  const city = data('history').catalog.map((o) => ({ ...o, area: 'Воронеж' }));
  const lookup = addressIndex(city, renames, 'Воронеж');
  const aliases = (id) => city.find((o) => o.id === id).streetAliases || '';
  assert.match(aliases('3640015000'), /Раздельная/);
  assert.doesNotMatch(aliases('3640015000'), /Отрожки|Трегубов починок/);
  assert.doesNotMatch(aliases('3630246000'), /Раздельная/);
  assert.match(aliases('3640074000'), /Трегубов починок/);
  assert.match(aliases('3600083000'), /Отрожки/);
  assert.doesNotMatch(aliases('3600083000'), /Раздельная/);
  assert.match(aliases('3610016000'), /площадь Солнечных часов/);
  assert.equal(lookup('Раздельная 1'), null);
  assert.equal(lookup('Трегубов починок 3'), null);
});

test('Уточнённые виды комплексов помечены как частичные, архивные фото остаются ссылками', () => {
  const stories = data('stories');
  assert.match(stories['3630106003'].photoReport.label, /часть ограды/);
  const buildings = new Map(data('history').catalog.map(o => [o.id, o]));
  const left = buildings.get('3630267000');
  assert.equal(left.image, buildings.get('3600317000').image);
  assert.match(left.imageCaption, /за деревьями слева от ворот/);
  assert.equal(stories[left.id].photoReport, undefined);
  assert.ok(data('imperial-photos')['3600048000'].some((x) =>
    x.url === 'https://pastvu.com/p/1377555' && x.title.includes('1915')));
});

test('Одинаковые названия сёл и две Хворостани различаются по месту', () => {
  assert.equal(names('Хохольский', 'Костёнки').former, 'Костёнск');
  assert.equal(names('Новоусманский', 'Орлово').former, 'Орлов');
  assert.equal(names('Новоусманский', 'Рыкань').former, 'Малая Усмань');
  assert.equal(names('Лискинский', 'Давыдовка').former, 'Новая Хворостань');
  assert.equal(names('Лискинский', 'Старая Хворостань').former, 'Избыльская');
  assert.match(names('Семилукский', 'Девица').search, /Каменная Девица/);
  assert.doesNotMatch(names('Острогожский', 'Девица')?.search || '', /Каменная Девица/);
  assert.match(names('Семилукский', 'Нижняя Ведуга').search, /Киевка/);
  assert.doesNotMatch(names('Таловский', 'Нижняя Ведуга')?.search || '', /Киевка/);
  assert.equal(names('Павловский', 'Лосево').former, 'Битюцкая слобода');
  assert.doesNotMatch(names('Семилукский', 'Лосево')?.search || '', /Битюцкая/);
});

test('Названия слобод и некрополя привязаны к памятникам без выдуманных номеров домов', () => {
  const city = data('history').catalog.map((o) => ({ ...o, area: 'Воронеж' }));
  const lookup = addressIndex(city, renames, 'Воронеж');
  const aliases = (list, id) => list.find((o) => o.id === id).streetAliases || '';
  assert.match(aliases(city, '3630234006'), /Романовская слободка/);
  assert.doesNotMatch(aliases(city, '3640059000'), /Романовская слободка/);
  assert.match(aliases(city, '3610014000'), /Митрофановское кладбище/);
  assert.doesNotMatch(aliases(city, '3630060000'), /Митрофановское кладбище/);
  assert.match(aliases(city, '3630011000'), /Константиновская пустынь/);
  assert.match(aliases(catalog, '3631498000'), /Новая Сотня/);
  assert.doesNotMatch(aliases(catalog, '3631527000'), /Новая Сотня/);
  assert.match(aliases(catalog, '3631527000'), /слобода Пески/);
  assert.match(aliases(catalog, '3600000494'), /Азовская слобода/);
  assert.equal(lookup('Романовская слободка 111'), null);
  assert.equal(search('Острогожск Новая Сотня 6'), null);
});

test('Загребайловка ведёт к Луговому в Богучарском районе', () => {
  const town = names('Богучарский', 'Луговое');
  assert.equal(town.former, 'Загребайловка');
  assert.equal(town.names[0].date, '1959');
  assert.ok(!names('Новоусманский', 'Луговое'));
  assert.ok(catalog.some(o => o.id === '3600000673' && o.town === town.city));
});

test('Старые названия селений и одного участка переулка не переходят на соседей', () => {
  assert.equal(names('Острогожский', 'Рыбное').former, 'Рибенсдорф');
  assert.equal(names('Аннинский', 'Анна').former, 'Анненск');
  assert.equal(names('Павловский', 'Елизаветовка').former, 'Гаврильская слобода');
  assert.notEqual(names('Острогожский', 'Елизаветовка')?.former, 'Гаврильская слобода');
  const lane = catalog.filter((o) => o.streetAliases?.includes('переулок Кащенко') ||
    o.former?.some((item) => item.before === 'переулок Кащенко'));
  assert.deepEqual(lane.map((o) => o.id), ['3630341002']);
  for (const before of ['слобода Песковатка', 'слобода Лысогорка', 'Казацкая слобода']) {
    assert.ok(renames.some((r) => r.before === before && r.scope === 'section'));
    assert.ok(!catalog.some((o) => o.former?.some((item) => item.before === before)));
  }
});

test('Бывшие площади Борисоглебска ограничены подтверждёнными адресами', () => {
  for (const before of ['Новособорная площадь', 'Хлебная площадь']) {
    const place = renames.find((r) => r.before === before && r.place === 'Борисоглебск');
    const linked = catalog.filter((o) => o.former?.some((r) => r.before === before && r.place === place.place));
    assert.deepEqual(linked.map((o) => o.id).sort(), [...place.only].sort());
    assert.ok(!place.only.includes('3630709000'));
  }
});

test('Старые имена городов и местные названия Россоши не подменяют современные адреса', () => {
  const town = names('Острогожский', 'Острогожск');
  assert.match(town.search, /Новый Черкасский город/);
  assert.match(town.search, /Рыбный/);
  assert.doesNotMatch(names('Острогожский', 'Рыбное').search, /Рыбный/);
  assert.equal(names('Бобровский', 'Бобров').former, 'Бобровская слобода');
  assert.notEqual(names('Нижнедевицкий', 'Бобров')?.former, 'Бобровская слобода');
  assert.equal(names('Борисоглебск', 'Селома').former, 'Селама');
  assert.equal(names('Борисоглебск', 'Богана').former, 'Боганы');
  assert.ok(!names('Борисоглебск', 'Калинино'));
  const sections = renames.filter((r) => r.place === 'Россошь' && r.scope === 'section');
  assert.ok(sections.some((r) => r.before === 'Калитва'));
  assert.ok(!catalog.some((o) => o.former?.some((n) => sections.includes(n))));
});

test('Богучар — второй адрес дома Бондаревских сохраняет свой номер', () => {
  assert.ok(ids('Шолохова, 6').includes('3630583000'));
  assert.ok(ids('Дворянская, 6').includes('3630583000'));
  assert.ok(ids('Павших Стрелков, 11').includes('3630583000'));
  assert.ok(!ids('Дворянская, 11').includes('3630583000'));
});

test('Воронеж — номера гимназий по адрес-календарю 1917 года', () => {
  const places = data('history').catalog.map((o) => ({ ...o, area: 'Воронеж' }));
  const find = addressIndex(places, renames, 'Воронеж');
  const matches = (s) => [...find(s)].map((o) => o.id);
  assert.deepEqual(matches('Малая Дворянская, 15'), ['3600091000']);
  assert.ok(matches('Фридриха Энгельса, 15').includes('3630131000'));
  assert.ok(matches('Тулиновская, 1').includes('3630071000'));
});

test('Воронеж — старые номера учебных заведений не подменяют современные', () => {
  const places = data('history').catalog.map((o) => ({ ...o, area: 'Воронеж' }));
  const find = addressIndex(places, renames, 'Воронеж');
  for (const [number, id] of [[3, '3610023000'], [4, '3600532000'], [8, '3600531000'],
    [14, '3600073000'], [15, '3600026000'], [32, 'vrn-gymnasium-2']]) {
    assert.deepEqual([...find('Большая Дворянская, ' + number)].map((o) => o.id), [id]);
  }
  assert.ok([...find('Грузовая, 30')].some((o) => o.id === '3630121000'));
});

test('Воронеж — банки, больница и управа по справочнику 1917 года', () => {
  const places = data('history').catalog.map((o) => ({ ...o, area: 'Воронеж' }));
  const find = addressIndex(places, renames, 'Воронеж');
  for (const [q, id] of [
    ['Большая Дворянская, 2', '3600022000'],
    ['Мясницкая, 6', '3600045000'],
    ['Большая Московская, 43', '3630094000'],
    ['Большая Девиченская, 43', '3630110000'],
  ]) assert.deepEqual([...find(q)].map((o) => o.id), [id]);
  const pharmacy = places.find((o) => o.id === '3600029000');
  assert.match(pharmacy.streetAliases, /Вольная Дворянская аптека/);
  assert.match(pharmacy.streetAliases, /Первая советская аптека/);
});

test('Адрес-календарь 1917 года — две школы на Грузовой, почта и полиция', () => {
  const places = data('history').catalog.map((o) => ({ ...o, area: 'Воронеж' }));
  const find = addressIndex(places, renames, 'Воронеж');
  for (const [q, id] of [
    ['Грузовая, 14', '3640052000'], ['Грузовая, 30', '3630121000'],
    ['Большая Дворянская, 11', '3630025000'], ['Попов рынок, 9', '3630112000'],
  ]) assert.deepEqual([...find(q)].map((o) => o.id), [id]);
});

test('Воронеж — адреса из справочника 1917 года с исторической нумерацией', () => {
  const places = data('history').catalog.map((o) => ({ ...o, area: 'Воронеж' }));
  const find = addressIndex(places, renames, 'Воронеж');
  for (const [q, id] of [
    ['Большая Дворянская, 7', '3610024000'], ['Большая Дворянская, 9', '3600071000'],
    ['Большая Дворянская, 21', '3600027000'], ['Большая Московская, 28', '3600335000'],
    ['Большая Садовая, 15', '3600050000'], ['Малая Дворянская, 16', '3632369000'],
    ['Малая Дворянская, 8', '3630002000'], ['Мещанская, 15', '3630053000'],
    ['Большая Девицкая, 13', '3630130000'],
  ]) assert.deepEqual([...find(q)].map((o) => o.id), [id], q);
  assert.ok(![...(find('Большая Дворянская, 28') || [])].some((o) => o.id === '3600024000'));
});
