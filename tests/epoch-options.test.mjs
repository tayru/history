import { test } from 'node:test';
import assert from 'node:assert/strict';
import { epochKeys, epochOptions, recordDates } from '../src/period.mjs';

const eras = {
  Древность: { name: 'Древность' },
  Имперский: { name: 'Российская Империя' },
  Советский: { name: 'Советская эпоха' },
};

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
  assert.deepEqual(keys('1917 г.'), ['Революция']);
  assert.deepEqual(keys('1923 г.'), ['Советский']);
  assert.deepEqual(keys('1992 г.'), ['Современный']);
  assert.deepEqual(keys('1919 г., 1943 г.'), ['Революция', 'Советский']);
  assert.deepEqual(keys('1903 г., 1911 г.'), ['Имперский']);
});
