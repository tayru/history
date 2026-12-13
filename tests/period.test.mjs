import { test } from 'node:test';
import assert from 'node:assert/strict';
import { period } from '../src/period.mjs';
test('Не приписываем спорные даты одной эпохе', () => {
  for (const date of [
    '1917 г.',
    '1991 г.',
    '1910-е гг.',
    '1900–1930 гг.',
    'нач. XX в.',
    'XVIII–XIX вв.',
    'II тыс. до н.э.',
    '',
  ])
    assert.equal(period(date), '', date);
  assert.equal(period('1850 г., 1956 г.'), 'Имперский');
  assert.equal(period('кон. XIX в.'), 'Имперский');
  assert.equal(period('1941-1945 гг.'), 'Советский');
});
