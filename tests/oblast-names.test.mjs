import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addressIndex, historicAddress, localityIndex, oldNamesIndex } from '../src/address.mjs';
import { formerKey } from '../src/voronezhView.mjs';

const data = (name) => JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)));
const { local, catalog, renames, districts } = data('region');
const names = localityIndex(local, renames);
const search = addressIndex(catalog, renames, 'Воронеж');
const ids = (q) => [...search(q)].map((o) => o.id);

test('Поселения Новохопёрского района и названия из справочника различаются по месту', () => {
  for (const [area, town, alias] of [
    ['Новохопёрский', 'Большевик', /Шелковка/],
    ['Новохопёрский', 'Долиновский', /Паника/],
    ['Новоусманский', 'Макарье', /Макарьевская/],
    ['Богучарский', 'Дьяченково', /Дьячкова/],
    ['Каширский', 'Олень-Колодезь', /Оленьи вершины/],
    ['Нижнедевицкий', 'Вязноватовка', /Предтечево/],
  ]) assert.match(names(area, town).search, alias);
  assert.deepEqual(catalog.filter(o => o.streetAliases?.includes('слобода Кочерга')).map(o => o.id), ['3630316000']);
  const street = renames.find(r => r.place === 'Новохопёрский' && r.after === 'Ленинградская улица');
  assert.equal(street.before, 'Октябрьская улица');
  assert.ok(!catalog.some(o => o.town === 'Новохопёрск' && o.former?.includes(street)));
});

test('Местности у Новопостояловки не получают вымышленных дат упразднения', () => {
  const former = name => renames.find(o => o.area === 'Россошанский' && o.before === name && !o.after);
  assert.equal(former('хутор Оборонный').date, '1 июля 1965');
  assert.match(former('хутор Оборонный').locationHint.url, /4837111172$/);
  assert.match(former('хутор Плотницкий').locationHint.precision, /1–2 км/);
  for (const name of ['хутор Висицкий', 'хутор Мулявый', 'хутор Евграфский', 'хутор Плотницкий', 'Ясная Поляна', 'Караешник']) {
    const row = former(name);
    assert.equal(row.kind, 'Исчезнувшее поселение');
    assert.equal(row.date, '');
    assert.ok(row.locationHint && row.sources.length >= 2);
  }
});

test('Богучарская площадь и слобода Землянска не распространяются на одноимённые улицы', () => {
  const square = renames.find(r => r.place === 'Богучар' && r.before === 'площадь Павших Стрелков');
  const sloboda = renames.find(r => r.place === 'Землянск' && r.before === 'Пушкарская слобода');
  assert.ok(square && sloboda);
  const matches = record => catalog.filter(o => o.former?.includes(record));
  assert.equal(matches(square).length, 5);
  assert.ok(matches(square).every(o => o.town === 'Богучар' && /площадь Малаховского/.test(o.address)));
  assert.deepEqual(matches(sloboda).map(o => o.id), ['3600404000']);
});

test('Упразднение Жиляева и Пчёлки сохранено при уточнении местности', () => {
  for (const [before, date, node] of [
    ['хутор Жиляев', '1 июля 1965', 3948756492],
    ['посёлок Пчёлка', '26 апреля 1968', 3478947094],
  ]) {
    const records = renames.filter(r => r.before === before && r.date === date);
    assert.equal(records.length, 1);
    assert.equal(records[0].kind, 'Упразднение');
    assert.equal(records[0].locationHint.url, 'https://www.openstreetmap.org/node/' + node);
    assert.match(records[0].locationHint.precision, /дворов неизвестно/);
  }
});

test('Сигуны и Большие Сагуны относятся только к слободе, без подмены посёлка и хутора', () => {
  const saguny = local.filter(x => x[0] === 'Подгоренский' && x[1] === 'Сагуны');
  const record = renames.find(r => r.before === 'Большие Сагуны');
  assert.ok(record.aliases.includes('Сигуны'));
  assert.deepEqual(saguny.filter(x => x.names.includes(record)).map(x => x[2]), ['слобода']);
  assert.equal(names('Подгоренский', 'Сагуны'), undefined);
  assert.ok(renames.some(r => r.before === 'хутор Сагуны' && !r.after && r.locationHint));
});

test('Новосёловка и Санино имеют ориентиры без неподтверждённых дат упразднения', () => {
  for (const [area, before] of [['Бутурлиновский', 'Новосёловка'], ['Павловский', 'Санино']]) {
    const records = renames.filter(r => r.area === area && r.before === before && !r.after);
    assert.equal(records.length, 1);
    const [record] = records;
    assert.equal(record.kind, 'Исчезнувшее поселение');
    assert.equal(record.date, '');
    assert.ok(record.locationHint?.precision && record.sources.length >= 2);
  }
});

test('Олень-Колодезянская привязана к вокзалу, Войково получило одну точку без смены статуса', () => {
  const station = renames.find(r => r.before === 'станция Олень-Колодезянская');
  assert.deepEqual(catalog.filter(o => o.former?.includes(station)).map(o => o.id), ['3631286000']);
  const sites = renames.filter(r => r.area === 'Бутурлиновский' && r.before === 'посёлок Войково');
  assert.equal(sites.length, 1);
  assert.equal(sites[0].kind, 'Упразднение');
  assert.equal(sites[0].date, '1 июля 1965');
  assert.match(sites[0].locationHint.url, /nm37-6\.jpg$/);
  assert.match(names('Лискинский', 'Коломыцево').search, /Коломыйцев/);
});

test('Два Должика различаются по месту и основанию, у Артюхова указан год отъезда жителей', () => {
  const former = (area, name) => renames.find(r => !r.after && r.area === area && r.before === name);
  const removed = former('Россошанский', 'хутор Должик');
  const reported = former('Подгоренский', 'Должик');
  assert.equal(removed.kind, 'Упразднение');
  assert.equal(reported.kind, 'Исчезнувшее поселение');
  assert.notEqual(removed.locationHint.url, reported.locationHint.url);
  assert.ok(Math.abs(removed.locationHint.lat - reported.locationHint.lat) > 0.1);
  const artyukhov = former('Петропавловский', 'хутор Артюхов');
  assert.equal(artyukhov.kind, 'Исчезнувшее поселение');
  assert.equal(artyukhov.date, '1979');
});

test('Названия улиц Боброва сочетаются с номером дома, две Дракино различаются по району', () => {
  for (const [q, id] of [
    ['Коммерческая 60', '3630462000'], ['Нагорная 30', '3600108000'],
    ['Расторгуевская 41', '3630509000'], ['Турбиевская 25', '3600107000'],
  ]) assert.deepEqual(ids('Бобров ' + q), [id]);
  assert.ok(names('Лискинский', 'Дракино').names.some(r => r.before === 'Дракина'));
  assert.ok(names('Репьёвский', 'Дракино').names.some(r => r.before === 'Дракин'));
  const joined = renames.find(r => r.before === 'посёлок Стовяновка');
  assert.equal(joined.after, 'посёлок Рубашевка');
  assert.ok(!joined.locationHint && !joined.date);
});

test('Шукавки разделены по районам, Лушниковка ограничена тремя адресами, Ольгинка без точки', () => {
  const upper = names('Верхнехавский', 'Шукавка').search;
  const east = names('Эртильский', 'Шукавка').search;
  assert.match(upper, /Тамбовская Маза/);
  assert.doesNotMatch(upper, /Шукавские Выселки/);
  assert.match(east, /Шукавские Выселки/);
  assert.doesNotMatch(east, /Тамбовская Маза/);
  const suburb = renames.find(r => r.before === 'слобода Лушниковка');
  assert.deepEqual(catalog.filter(o => o.former?.includes(suburb)).map(o => o.id).sort(),
    ['3600000579', '3631516000', '3631535000']);
  const former = (area, before) => renames.find(r => !r.after && r.area === area && r.before === before);
  assert.ok(former('Борисоглебск', 'посёлок Федоркино').locationHint);
  assert.ok(former('Бобровский', 'посёлок Воскресенский').locationHint);
  assert.ok(!former('Бобровский', 'посёлок Ольгинка').locationHint);
});

test('Угловой дом находится по двум адресам без обмена номерами и без номеров из примечаний', () => {
  const places = data('history').catalog.map(o => ({ ...o, area: 'Воронеж' }));
  const find = addressIndex(places, renames, 'Воронеж', oldNamesIndex(data('old-streets')));
  const matches = q => [...(find(q) || [])].map(o => o.id);
  for (const q of ['Карла Маркса 2', 'Успенский 2', 'Малая Успенская 2', 'Софьи Перовской 9'])
    assert.deepEqual(matches(q), ['3610010000'], q);
  for (const q of ['Успенский 9', 'Софьи Перовской 2', 'Карла Маркса 9'])
    assert.ok(!matches(q).includes('3610010000'), q);
  assert.deepEqual(matches('Кнобинский 12'), ['3600043000']);
  assert.deepEqual(matches('Бобровицкий 46'), ['3640057000']);
  assert.deepEqual(matches('Большая Острогожская 14'), ['3600020000']);
  const original = { address: 'улица Ленина, 16 (по плану, 8)' };
  const index = addressIndex([original], [], 'Воронеж');
  assert.ok(!index('Ленина 8')?.size);
  assert.ok(!index('по плану 8')?.size);
});

test('Одинаковые прежние имена не склеивают деревни и одноимённые хутора', () => {
  for (const name of ['Вериловка', 'Гнездилово'])
    assert.equal(names('Рамонский', name).former, 'Гнездиловка');
  const former = (area, before) => renames.find(r => !r.after && r.area === area && r.before === before);
  assert.equal(former('Воронеж', 'село Шилово').date, '15 июля 1976');
  assert.equal(former('Воронеж', 'деревня Трушкино').kind, 'Исчезнувшее поселение');
  assert.equal(former('Аннинский', 'посёлок Степной').locationHint.url, 'https://www.geonames.org/487577');
  assert.equal(former('Кантемировский', 'хутор Калинин').locationHint.url, 'https://www.geonames.org/12076584');
  assert.equal(former('Аннинский', 'посёлок Ивановка (Хлебородненский сельсовет)').locationHint.url, 'https://www.geonames.org/555498');
  assert.equal(former('Аннинский', 'посёлок Ивановка (Гусевский сельсовет)').locationHint.url, 'https://www.geonames.org/555504');
  assert.equal(former('Аннинский', 'посёлок Ясная Поляна').locationHint.url, 'https://www.geonames.org/807599');
  assert.ok(!former('Аннинский', 'посёлок Попов Лог').locationHint);
  assert.match(names('Россошанский', 'Колбинка').search, /Колбинское/);
  assert.doesNotMatch(names('Репьёвский', 'Колбино').search, /Колбинское/);
});

test('Пятницкого — боковой переулок и основная улица не делят старые названия', () => {
  const places = data('history').catalog.map(o => ({ ...o, area: 'Воронеж' }));
  const older = oldNamesIndex(data('old-streets'));
  const find = addressIndex(places, renames, 'Воронеж', older);
  const matches = q => [...(find(q) || [])].map(o => o.id).sort();
  // The side lane follows https://www.openstreetmap.org/way/289298737
  // and way 28180068. The main street follows ways 28284943 and 148581740.
  const lane = places.filter(o => o.former?.some(x => x.before === 'Сомовский переулок'));
  assert.deepEqual(lane.map(o => o.id).sort(), ['3630106000','3630106001','3630106002','3630106003']);
  assert.deepEqual(matches('Сомовский 69А'), ['3630106002']);
  assert.deepEqual(matches('Неёловский переулок 69'), ['3630106000','3630106001','3630106003']);
  assert.deepEqual(matches('Неёловская 69'), []);
  assert.deepEqual(matches('Сомовский 54'), []);
  assert.deepEqual(matches('2-я Мясницкая 54'), ['3630104000']);
  assert.deepEqual(matches('Неёловская 54'), ['3630104000']);
  assert.deepEqual(older('улица Пятницкого'), []);
});

test('Обе 1-е Острогожские находятся по современному номеру, без подмены старой нумерации', () => {
  const places = data('history').catalog.map(o => ({ ...o, area: 'Воронеж' }));
  const find = addressIndex(places, renames, 'Воронеж', oldNamesIndex(data('old-streets')));
  const matches = q => [...find(q)].map(o => o.id).sort();
  const query = '1-я Острогожская 14';
  assert.deepEqual(matches(query), ['3600020000', '3640078000']);
  for (const o of find(query)) assert.ok(historicAddress(query, o));
  assert.deepEqual(matches('Старых Большевиков 14'), ['3640078000']);
  assert.deepEqual(matches('Пушкинская 14'), ['3600020000']);
  assert.deepEqual(matches('Первая Острогожская 14'), ['3640078000']);
  assert.equal(find('Поляна 14'), null);
  assert.ok(matches('Старых Большевиков 54а').includes('3630301005'));
  assert.deepEqual(matches('Старых Большевиков 2/65'), []);
  assert.deepEqual(matches('Старых Большевиков 27'), []);
});

test('Список 1859 года сохраняет варианты имён в границах нужного района', () => {
  const o = names('Таловский', 'Орловка');
  assert.match(o.search, /Орловское/);
  assert.match(o.search, /Самодуровка/);
  assert.match(names('Подгоренский', 'Самойленко').search, /Мишавка/);
  assert.match(names('Россошанский', 'Подгорное').search, /Мамон/);
  assert.doesNotMatch(names('Воронеж', 'Подгорное')?.search || '', /Мамон/);
  assert.match(names('Каменский', 'Волчанское').search, /Волчий/);
  assert.match(names('Каменский', 'Волчанское').search, /Волчье/);
});

test('Россошанский район · варианты из документов, снятие с учёта и переименования не смешиваются', () => {
  const area = 'Россошанский';
  const removed = renames.filter(x => x.area === area && x.kind === 'Упразднение' && x.date === '28 мая 1999');
  assert.deepEqual(removed.map(x => x.before).sort(),
    ['Новотроицкий', 'хутор Коммуна', 'хутор Красный Пахарь', 'хутор Сагуны'].sort());
  for (const x of removed) {
    assert.ok(x.locationHint && !x.after);
    assert.equal(x.sources[0][1], 'https://docs.cntd.ru/document/432808270');
  }
  assert.match(names(area, 'Нагорное').search, /Нагорное-2-е/);
  assert.ok(names(area, 'Архангельское').names.some(x => x.before === 'Архангельск' && x.documentVariant));
  assert.ok(names(area, 'Анцелович').names.some(x => x.before === 'Анцеловича' && x.documentVariant));
  assert.match(catalog.find(o => o.id === '3632667000').streetAliases, /Кооперативная/);
  assert.match(catalog.find(o => o.id === '3600000568').streetAliases, /Евстратовский посёлок/);
});

test('Снятие с учёта и объединение поселений не становятся переименованиями', () => {
  const gone = renames.filter(row => row.kind === 'Упразднение');
  assert.ok(gone.every(row => !row.after && row.date && row.sources?.length));
  assert.equal(new Set(gone.map(row => [row.area, row.before, row.date].join('/'))).size, gone.length);
  assert.ok(gone.some(row => row.area === 'Терновский' && row.before === 'посёлок Утиновка'));
  assert.ok(!gone.some(row => row.area === 'Таловский' && row.before === 'посёлок Утиновка'));
  assert.ok(renames.some(row => row.before === 'хутор Забочевка' && row.kind === 'Присоединение'));
  assert.doesNotMatch(names('Ольховатский', 'Ясиновка')?.search || '', /Забочевка/);
});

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
      if (!catalog.some((o) => o.district === row.area && o.town === row.place)) {
        // A village may have documented street names before its first heritage card.
        assert.equal(row.scope, 'street');
        assert.equal(row.kind, 'Местное название');
        assert.equal(local.filter(([a, town]) => a === row.area && town === row.place).length, 1, row.place);
        assert.ok(!row.only && !row.byObject && !catalog.some(o => o.former?.includes(row)));
      }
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
  assert.match(aliases(city, '3630011002'), /Константиновская пустынь/);
  assert.match(aliases(city, '3630217000'), /Октябрьский проспект/);
  assert.match(aliases(city, '3630021000'), /Георгиевский переулок/);
  assert.match(aliases(city, '3630021000'), /Привокзальный посёлок/);
  assert.doesNotMatch(aliases(city, '3640016002'), /Георгиевский переулок/);
  assert.match(aliases(city, '3630264000'), /Городок СХИ/);
  assert.match(aliases(city, '3630010000'), /Боровое на реке на Усмони/);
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
  const station = sections.find(r => r.before === 'станция Михайловка');
  const linked = catalog.filter(o => o.former?.some(n => sections.includes(n)));
  assert.deepEqual(linked.map(o => o.id).sort(), [
    '3600000568', '3600000569', '3630364000', '3630364002', '3630364003', '3630364004'
  ]);
  for (const o of linked) {
    assert.deepEqual(o.former.filter(n => sections.includes(n)), [station]);
    assert.match(o.streetAliases, /станция Евстратовка/);
  }
  assert.ok(!search('станция Евстратовка 7')?.size);
  assert.ok(!search('станция Михайловка 3')?.size);
});

test('Одинаковые Попасное и Касьянов различаются по району, прежнее Заречье — по месту', () => {
  assert.equal(names('Кантемировский', 'Попасное').former, 'Попасный');
  assert.equal(names('Калачеевский', 'Попасное').former, 'Попасная');
  assert.equal(names('Кантемировский', 'Касьяновка').former, 'Касьянов');
  assert.equal(names('Репьёвский', 'Дубинина').former, 'Касьянов');
  assert.match(names('Хохольский', 'Еманча 1-я').search, /Михневка/);
  assert.doesNotMatch(names('Хохольский', 'Еманча 2-я')?.search || '', /Михневка/);
  const former = renames.find(r => r.area === 'Хохольский' && r.before === 'хутор Заречье');
  assert.equal(former.locationHint.url, 'https://www.openstreetmap.org/node/1455041945');
  assert.ok(local.some(([a,n]) => a === 'Хохольский' && n === 'Заречье'));
  assert.ok(!names('Хохольский', 'Заречье')?.names.includes(former));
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

test('Синицино относится к двум поселениям, объединения 1968 года отделены от упразднений', () => {
  for (const [town, before] of [['1-го отделения совхоза «Новоусманский»', 'Ивановское'], ['Малые Горки', 'Лукиново']]) {
    const records = names('Новоусманский', town).names.filter(r => r.aliases?.includes('Синицино'));
    assert.deepEqual(records.map(r => r.before), [before]);
  }
  const merged = renames.find(r => r.before === 'село Благовещенка' && r.area === 'Рамонский');
  assert.equal(merged.after, 'село Русская Гвоздёвка');
  assert.equal(merged.kind, 'Присоединение');
  assert.match(merged.locationHint.source, /NM 37-2/);
  const removed = renames.find(r => r.before === 'посёлок Архангельский Первый' && r.area === 'Аннинский');
  assert.equal(removed.kind, 'Упразднение');
  assert.equal(removed.date, '1968');
  assert.match(removed.locationHint.source, /NM 37-3/);
});

test('Упразднённые поселения на карте сохраняют источник и отделены от действующих мест', () => {
  const hints = renames.filter(row => row.locationHint);
  const known = (name) => hints.find(row => row.before === name);
  assert.ok(hints.filter(r => r.kind === 'Упразднение').length >= 26);
  assert.equal(known('хутор Плесцо').date, '1 июля 1965');
  assert.match(known('хутор Плесцо').note, /1957/);
  assert.equal(known('посёлок Подлесный').kind, 'Исчезнувшее поселение');
  assert.equal(known('посёлок Подлесный').date, '');
  assert.equal(known('хутор Солонцы').locationHint.url, 'https://www.geonames.org/490860');
  assert.equal(known('хутор Рогов').locationHint.url, 'https://www.geonames.org/807761');
  assert.equal(new Set(hints.map(formerKey)).size, hints.length);
  const distinctSources = hints.filter(row => !row.locationHint.source.startsWith('Army Map Service'));
  assert.equal(new Set(distinctSources.map(row => row.locationHint.url)).size, distinctSources.length);
  for (const row of hints) {
    const {lat, lon, url, note, source} = row.locationHint;
    assert.ok(lat > 49 && lat < 53 && lon > 38 && lon < 43, row.before);
    assert.ok(!row.pos && !row.lat && row.sources.length, row.before);
    if (row.kind === 'Присоединение') {
      const destinations = {
        Воронеж: row.before === 'село Отрожки' ? 'посёлок Отрожка' : 'город Воронеж',
        Лискинский: row.before === 'деревня Мигеневка' ? 'село Бодеевка' : row.before === 'село Песковатка' ? 'город Лиски' : 'посёлок Свобода',
        Острогожский: 'город Острогожск', Бобровский: 'город Бобров',
        Верхнехавский: 'село Правая Хава', Рамонский: 'село Русская Гвоздёвка',
        Новоусманский: {
          'посёлок Синицыно': 'посёлок Воля', 'посёлок Китаево': 'посёлок Воля',
          'село Выкрестово': 'посёлок Отрадное', 'деревня Гололобово': 'посёлок Отрадное',
          'деревня Пчёлка': 'деревня Парусное', 'посёлок Архангельское': 'село Рыкань',
        }[row.before],
      };
      assert.equal(row.after, destinations[row.area], row.before);
      if (row.before === 'село Азовка') {
        assert.equal(row.date, '10 марта 1977');
        assert.match(row.note, /№ 143/);
      } else if (row.before === 'деревня Мигеневка') {
        assert.equal(row.date, '');
        assert.match(row.locationHint.url, /way\/238507466$/);
        assert.ok(row.sources.some(([,url]) => url.endsWith('#page=68')));
        assert.ok(row.sources.some(([,url]) => url.endsWith('nm37-2.jpg')));
      } else assert.ok(row.date, row.before);
      assert.ok(row.sources.length >= 2 && row.locationHint.precision);
    } else assert.ok(!row.after, row.before);
    assert.ok(['Упразднение','Исчезнувшее поселение','Присоединение'].includes(row.kind));
    assert.ok(note && !note.startsWith('Кандидат.') && source);
    if (source.startsWith('Army Map Service')) {
      assert.match(url, /^https:\/\/maps\.lib\.utexas\.edu\/maps\/ams\/eastern_europe\/txu-oclc-6519747-nm3[78]-\d+\.jpg$/);
    } else if (url === 'https://www.boguchar-pamyat.ru/upload/000/u2/021/dd580344.jpg') {
      assert.equal(row.before, 'посёлок 2-я ферма совхоза № 106');
      assert.ok(row.sources.some(([,s]) => s.startsWith('https://www.boguchar-pamyat.ru/articles/246-')));
      assert.match(row.locationHint.precision, /Ориентир/);
      assert.ok(lat > 49.69 && lat < 49.70 && lon > 40.47 && lon < 40.49);
    } else if (url === 'https://boguchar-pamyat.ru/upload/000/u2/021/0c8a7939.jpg' || url === 'https://boguchar-pamyat.ru/upload/000/u2/021/99df29da.jpg') {
      const first = url.endsWith('0c8a7939.jpg');
      assert.equal(row.before, first ? 'хутор Григорьевка' : 'хутор Солонцы');
      assert.match(row.locationHint.precision, first ? /700 м/ : /1 км/);
      assert.ok(row.sources.some(([,s]) => s.startsWith('https://boguchar-pamyat.ru/articles/246-')));
    } else if (url === 'https://www.boguchar-pamyat.ru/articles/246-ischeznuvshie-hutora-na-karte-genshtaba-za-1941-god.html') {
      assert.equal(row.before, 'хутор Фридрих Энгельс');
      assert.match(row.locationHint.precision, /1 км/);
    } else if (url === 'https://online-anna.ru/anna03/po-reke-berezovka.php') {
      assert.equal(row.before, 'посёлок Троевский');
      assert.match(row.locationHint.precision, /1 км/);
    } else assert.match(url, /^https:\/\/www\.(openstreetmap|geonames|gramota)\.(org|net)\//);
    if (url.includes('geonames')) assert.match(source, /CC BY 4\.0/);
  }
});

test('Исторические названия из разных губерний и участки улиц связаны с конкретными записями', () => {
  assert.match(names('Каширский', 'Коломенское').search, /Коломенский/);
  const aleshki = renames.find(r => r.before === 'Восемь Деревень');
  assert.match(names(aleshki.area, aleshki.after).search, /Восемь Деревень/);
  assert.ok(ids('Воронежская 74').includes('3630434000'));
  assert.ok(ids('Первый Советский 7').includes('3630763000'));
  assert.ok(!ids('Набережная 2').includes('3630763000'));
});

test('Бывшие поселения — исчезновение, снятие с учёта и присоединение разделены', () => {
  const hints = renames.filter(row => row.locationHint);
  const former = (area, before) => hints.find(row => row.area === area && row.before === before);
  const anna = hints.filter(x => x.area === 'Аннинский');
  assert.equal(former('Таловский', 'посёлок Верхний Колпак').date, '1 июля 1965');
  assert.equal(former('Таловский', 'посёлок Нижний Колпак').kind, 'Исчезнувшее поселение');
  assert.equal(former('Таловский', 'посёлок Нижний Колпак').date, '');
  assert.match(former('Эртильский','посёлок Александровка').note, /Первомайский/);
  assert.equal(former('Эртильский','посёлок Андреевка'), undefined);
  assert.ok(anna.filter(r => r.kind === 'Исчезнувшее поселение').length >= 12);
  assert.equal(former('Аннинский','посёлок Скляднев').date, '27 марта 1987');
  assert.equal(former('Аннинский','посёлок Свободный').kind, 'Исчезнувшее поселение');
  assert.ok(!former('Аннинский','хутор Селезнёв'));
  assert.ok(former('Воробьёвский','хутор Ломы').sources.length >= 2);
  assert.equal(new Set(hints.map(row => [row.locationHint.lat,row.locationHint.lon].join(','))).size, hints.length);
});

test('Одинаковые названия бывших посёлков не переносят координаты из соседнего района', () => {
  const former = (area, before) => renames.find(r => !r.after && r.area === area && r.before === before);
  const dawn = area => former(area, 'посёлок Заря').locationHint;
  assert.equal(dawn('Панинский').url, 'https://www.geonames.org/808414');
  assert.equal(dawn('Новохопёрский').url, 'https://www.openstreetmap.org/node/1386487280');
  assert.match(dawn('Таловский').url, /nm37-3\.jpg$/);
  assert.match(dawn('Таловский').note, /Бобровского/);
  assert.match(former('Борисоглебск', 'посёлок Ясное утро').locationHint.url, /nm38-1\.jpg$/);
  const double = former('Таловский', 'посёлок Двойной');
  assert.match(double.locationHint.note, /Восточный указаны отдельно/);
  assert.ok(!double.aliases.includes('Восточный'));
  assert.equal(former('Аннинский', 'посёлок Деевка').locationHint.url, 'https://www.geonames.org/566274');
  assert.ok(!former('Аннинский', 'посёлок Слава').locationHint);
  const baptist = former('Таловский', 'посёлок Добрый баптист');
  assert.equal(baptist.locationHint.url, 'https://www.geonames.org/806630');
  assert.match(baptist.locationHint.note, /NM 37-3.*Dobro Baptist/);
  assert.equal(former('Панинский', 'посёлок Степановка').locationHint.url, 'https://www.geonames.org/12553297');
  const old = former('Новохопёрский', 'село Берёзовка');
  assert.equal(old.locationHint.url, 'https://www.geonames.org/577103');
  assert.ok(local.some(([area, name, type]) => area === old.area && name === 'Берёзовка' && type === 'посёлок'));
  assert.ok(!names(old.area, 'Берёзовка')?.names.includes(old));
  const novo = name => former('Новохопёрский', 'посёлок ' + name);
  assert.equal(novo('Новокутковский').date, '');
  assert.equal(novo('Новокутковский').kind, 'Исчезнувшее поселение');
  assert.equal(novo('Московский 1-й').locationHint.url, 'https://www.geonames.org/510688');
  assert.ok(!novo('Московский 2-й'));
  assert.ok(!novo('Ильменского откормсовхоза').locationHint);
  assert.equal(novo('Конопляновка').date, '23 ноября 2005');
});

test('Листы AMS различают тёзок и не подменяют собой сведения о снятии с учёта', () => {
  const rows = renames.filter(x => x.locationHint?.note.includes('Подпись на листе NM '));
  assert.ok(rows.length >= 40);
  for (const {locationHint: h, sources, before} of rows) {
    const sheet = h.note.match(/NM (3[78]-\d+)/)[1];
    const sheetUrl = 'https://maps.lib.utexas.edu/maps/ams/eastern_europe/txu-oclc-6519747-nm' + sheet + '.jpg';
    assert.ok(h.url === sheetUrl || sources.some(([,url]) => url === sheetUrl), before);
    const i = Number(sheet.split('-')[1])-1;
    const west = (sheet.startsWith('37') ? 36 : 42) + (i % 3)*2;
    const north = 52 - Math.floor(i/3);
    assert.ok(h.lon >= west && h.lon <= west+2 && h.lat <= north && h.lat >= north-1, before);
  }
  const match = name => rows.find(x => x.before === name);
  assert.equal(match('посёлок Утиновка').locationHint.url, 'https://www.geonames.org/807722');
  assert.equal(match('хутор Должик').locationHint.url, 'https://www.geonames.org/11764193');
  assert.equal(match('село Колодеевка').area, 'Таловский');
  assert.equal(match('посёлок Локтев').date, '');
  const pine = rows.find(x => x.before === 'посёлок Сосновка' && x.area === 'Аннинский');
  assert.equal(pine.locationHint.url, 'https://www.geonames.org/807232');
  assert.ok(pine.sources.some(([,url]) => url.endsWith('/po-reke-berezovka.php')));
  assert.ok(pine.aliases.includes('Сосновский'));
});

test('Исторические улицы Воронежа и части Рамони не распространяются на весь населённый пункт', () => {
  const places = data('history').catalog.map(o => ({ ...o, area: 'Воронеж' }));
  const find = addressIndex(places, renames, 'Воронеж');
  assert.deepEqual([...find('2-я Крещенская 7')].map(o => o.id), ['3630062000']);
  assert.equal(find('2-я Крещенская 8').size, 0);
  const r = renames.find(r => r.before === 'Заболотная' && r.place === 'Рамонь');
  assert.ok(r.byObject && r.only.length === 3);
  assert.doesNotMatch(names('Рамонский','Рамонь')?.search || '', /Заболотная/);
  assert.match(names('Терновский','Бабино').search, /Терновка/);
});

test('Исторические названия различают районы и не расширяют адрес дома на всю улицу', () => {
  assert.match(names('Рамонский', 'Рамонь').search, /Солманово/);
  assert.match(names('Лискинский', 'Тресоруково').search, /Трушкино/);
  assert.deepEqual(ids('Тршебическая 20'), ['3631732000']);
  assert.ok(!search('Тршебическая 21')?.size);
});

test('Боровое и Турово сохраняют привязку к своим объектам и населённым пунктам', () => {
  const places = data('history').catalog.map(o => ({...o, area:'Воронеж'}));
  addressIndex(places, renames, 'Воронеж');
  const school = places.find(o => o.reg === '361711019050005');
  assert.equal(school.address, 'Боровое, улица Героев России, 35');
  assert.match(data('descriptions')[school.id], /Героев России, 35\./);
  assert.ok(school.former.some(x => x.before === 'улица Гагарина в Боровом'));
  for (const town of ['Верхнее Турово', 'Нижнее Турово']) {
    assert.equal(names('Нижнедевицкий', town).former, 'Турово');
  }
});

test('Варианты названий поселений находятся по району', () => {
  assert.match(names('Хохольский','Парничный').search, /Парнишный/);
  assert.match(names('Хохольский','Семидесятное').search, /Семидесятское/);
  assert.doesNotMatch(names('Лискинский','Тресоруково').search, /Добрино/);
  assert.match(names('Лискинский','Тресоруково').search, /Трушкино/);
  assert.match(names('Лискинский','Екатериновка').search, /Крестики/);
  assert.match(names('Павловский','Варваровка').search, /Рига/);
});

test('Петропавловка — старое название части улицы связано только со своим районом', () => {
  const aliases = catalog.filter(o => o.town === 'Петропавловка' && o.streetAliases?.includes('50 лет Октября'));
  assert.deepEqual(aliases.map(o => o.id).sort(), ['3600393000', '3631881000']);
  assert.ok(!search('Петропавловка 50 лет Октября 20')?.size);
});

test('Отметки исчезнувших хуторов Калачеевского района имеют разные основания', () => {
  const former = name => renames.find(r => r.area === 'Калачеевский' && r.before === 'хутор ' + name && !r.after);
  assert.match(former('Арнаутов').locationHint.precision, /урочища/);
  for (const name of ['Дружба', 'Коммуна', 'Куприянов', 'Лужки', 'Плоский']) {
    assert.match(former(name).locationHint.precision, /памятный знак/);
    assert.equal(former(name).date, '');
  }
});

test('Задонская слобода на Дону относится к Петропавловке напротив Коротояка', () => {
  assert.match(names('Острогожский','Петропавловка').search, /Задонская слобода/);
  for (const area of ['Лискинский','Петропавловский','Новоусманский','Подгоренский'])
    assert.doesNotMatch(names(area,'Петропавловка')?.search || '', /Задонская/);
});
