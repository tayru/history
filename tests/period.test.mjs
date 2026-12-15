import { test } from 'node:test';
import assert from 'node:assert/strict';
import { period } from '../src/period.mjs';
test('Оба конца интервала внутри Российской империи', () => {
  for (const date of ['кон. XVIII — нач. XIX вв.', 'кон. XVIII - XIX вв.'])
    assert.equal(period(date), 'Имперский');
  for (const date of ['XVIII–XIX вв.', 'кон. XIX – нач. XX вв.']) assert.equal(period(date), '');
});
test('Не приписываем спорные даты одной эпохе', () => {
  for (const date of [
    '1721 г.',
    '1547 г.',
    '1991 г.',
    '1910-е гг.',
    '1900–1930 гг.',
    'нач. XX в.',
    'XVIII–XIX вв.',
    'VIII–X вв.',
    'эпоха бронзы — средневековье',
    'кон. XIX – нач. ХХ вв.',
    '1919-1943 гг.',
    '',
  ])
    assert.equal(period(date), '', date);
  assert.equal(period('1850 г., 1956 г.'), 'Имперский');
  assert.equal(period('кон. XIX в.'), 'Имперский');
  assert.equal(period('1941-1945 гг.'), 'Советский');
});

test('Эпохи определяются по первой датировке, без переноса через границы', () => {
  for (const [date, expected] of [
    ['II тыс. до н.э.', 'Археология'],
    ['эпоха бронзы', 'Археология'],
    ['II–III вв.', 'Древность'],
    ['XI–XIII вв.', 'Средневековье'],
    ['1694 г.', 'Царство'],
    ['XVII в.', 'Царство'],
    ['1917 г.', 'Революция'],
    ['1919–1922 гг.', 'Революция'],
    ['1923 г.', 'Советский'],
    ['2003 г.', 'Современный'],
  ])
    assert.equal(period(date), expected, date);
});
