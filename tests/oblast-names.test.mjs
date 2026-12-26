import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addressIndex, localityIndex } from '../src/address.mjs';

const data = (name) => JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)));
const { local, catalog, renames, districts } = data('region');
const names = localityIndex(local, renames);
const search = addressIndex(catalog, renames, 'Воронеж');
const ids = (q) => [...search(q)].map((o) => o.id);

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

test('Уточнённые виды комплексов помечены как частичные, архивные фото остаются ссылками', () => {
  const stories = data('stories');
  assert.match(stories['3630106003'].photoReport.label, /часть ограды/);
  assert.match(stories['3630267000'].photoReport.label, /за деревьями/);
  assert.ok(data('imperial-photos')['3600048000'].some((x) =>
    x.url === 'https://pastvu.com/p/1377555' && x.title.includes('1915')));
});
