import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filterEpoch, epochKeys, epochOptions, filterEpochs, selectedEpoch, recordDates } from '../src/period.mjs';

const eras = {
  Древность: { name: 'Древность' },
  Имперский: { name: 'Российская Империя' },
  Советский: { name: 'Советская эпоха' },
};

test('Дореволюционный фильтр объединяет два периода без потери точной датировки', () => {
  const church = { epochs: ['Царство', 'Имперский'], era: 'Царство' };
  assert.deepEqual(filterEpochs(church), ['Дореволюционный']);
  assert.deepEqual(epochKeys(church), ['Царство', 'Имперский']);
  assert.equal(selectedEpoch(church, 'Дореволюционный'), 'Царство');
  const building = { epochs: ['Имперский', 'Советский'], era: 'Имперский' };
  assert.deepEqual(filterEpochs(building), ['Дореволюционный', 'С 1917 года']);
  assert.equal(selectedEpoch(building, 'С 1917 года'), 'Советский');
  const modern = { epochs: ['Современный'], era: 'Современный' };
  assert.deepEqual(filterEpochs(modern), ['С 1917 года']);
  assert.equal(selectedEpoch(modern, 'С 1917 года'), 'Современный');
  assert.equal(selectedEpoch(building, 'Дореволюционный'), 'Имперский');
});

test('В списке эпох остаются доступные записи и сброс, включая пустую выдачу', () => {
  const counts = { '': 3, Имперский: 2, Древность: 0, uncertain: 1 };
  const keys = (value) => epochOptions(eras, counts, value).map(([key]) => key);
  assert.deepEqual(keys(''), ['', 'Имперский', 'uncertain']);
  assert.deepEqual(keys('Древность'), ['', 'Древность', 'Имперский', 'uncertain']);
  assert.deepEqual(keys('undated'), ['', 'Имперский', 'uncertain', 'undated']);
  assert.deepEqual(epochOptions(eras, { '': 0 }, ''), [['', 'Все эпохи']]);
});

test('Границы эпох и пропуск датировки дают разные варианты в каталоге', () => {
  const keys = (year) => {
    const dates = recordDates(year);
    const epochs = [...new Set(dates.map((item) => item.era).filter(Boolean))];
    return epochKeys({ year, epochs });
  };
  for (const year of ['', '  ', undefined]) assert.deepEqual(keys(year), ['undated']);
  for (const year of ['1547 г.', '1721 г.', '1991 г.', 'нач. XX в.', '1910–1930 гг.'])
    assert.deepEqual(keys(year), ['uncertain']);
  assert.deepEqual(keys('1916 г.'), ['Имперский']);
  assert.deepEqual(keys('кон. XIX – нач. XX вв. (не позднее 1903 г.)'), ['Имперский']);
  assert.deepEqual(keys('кон. XIX – нач. XX вв. (не позднее 1918 г.)'), ['uncertain']);
  assert.deepEqual(keys('1917 г.'), ['Революция']);
  assert.deepEqual(keys('1923 г.'), ['Советский']);
  assert.deepEqual(keys('1992 г.'), ['Современный']);
  assert.deepEqual(keys('1919 г., 1943 г.'), ['Революция', 'Советский']);
  assert.deepEqual(keys('1903 г., 1911 г.'), ['Имперский']);
});

test('Ранние эпохи остаются в карточках, в фильтре Дивногорье учитывается один раз за период', () => {
  const site = { epochs: ['Древность', 'Средневековье', 'Царство', 'Имперский', 'Советский'] };
  for (const legacy of ['Археология', 'Древность', 'Средневековье'])
    assert.equal(filterEpoch(legacy), 'Дореволюционный');
  assert.deepEqual(filterEpochs(site), ['Дореволюционный', 'С 1917 года']);
  assert.equal(selectedEpoch(site, 'Дореволюционный'), 'Древность');
  assert.equal(selectedEpoch(site, 'С 1917 года'), 'Советский');
  assert.equal(selectedEpoch({ epochs: ['Средневековье'] }, 'Дореволюционный'), 'Средневековье');
});

test('Диапазоны до 1917 года не требуют угадывать конкретную эпоху', () => {
  const filters = year => filterEpochs({ dates: recordDates(year) });
  for (const year of ['XVIII в.', 'XVIII–XIX вв.', 'VIII–X вв.'])
    assert.deepEqual(filters(year), ['Дореволюционный']);
  const dates = recordDates('эпоха бронзы (III-II тыс. до н.э.), ранний железный век (VIII в. до н.э. - IV в. н.э.), славянский период и древнерусское время (VIII - XII вв.), 1942-1943 гг.');
  assert.deepEqual(filterEpochs({ dates }), ['Дореволюционный', 'С 1917 года']);
  assert.equal(dates[2].era, '');
  for (const year of ['XVIII–XX вв.', 'XIX–XXI вв.', 'XIX в. (1921 г.)', 'нач. XX в.', 'XIII–XIV вв.?'])
    assert.deepEqual(filters(year), []);
});

test('Спорная датировка исключает объект из обоих фильтров даже при наличии второй даты', () => {
  const dates = recordDates('нач. XX в., 1943 г.');
  assert.deepEqual(filterEpochs({ dates, epochs: ['Советский'] }), []);
});

test('Основные периоды остаются на месте даже при пустом поиске', () => {
  const periods = {
    before: { name: 'До 1917 года', persistent: true },
    after: { name: 'С 1917 года', persistent: true },
  };
  assert.deepEqual(epochOptions(periods, {}, '').map(([key]) => key), ['', 'before', 'after']);
});
