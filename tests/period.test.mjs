import { test } from 'node:test';
import assert from 'node:assert/strict';
import { period, recordDates, primaryPeriod } from '../src/period.mjs';
test('Конец 1920-х отделён от всего десятилетия и дат перехода', () => {
  for (const date of ['кон. 1920-х гг.', 'конец 1920-х годов', 'кон. 1920-х – нач. 1930-х гг.'])
    assert.equal(period(date), 'Советский', date);
  for (const date of ['1920-е гг.', 'нач. 1920-х гг.', '1920–1930 гг.', 'кон. 1920-х — 1992 г.'])
    assert.equal(period(date), '', date);
});
test('Год революции в уточнённой датировке не становится годом постройки', () => {
  for (const range of ['кон. XIX – нач. XX вв.', 'нач. XX в.']) {
    assert.equal(period(range), '');
    assert.equal(period(range + ' (до революции 1917 года)'), 'Имперский');
  }
  assert.equal(period('кон. XX в. (до революции 1917 года)'), '');
  assert.equal(period('1917 г.'), 'Революция');
});
test('Возведение, восстановление и перенос сохраняют свои даты и эпохи', () => {
  for (const [year, eras] of [
    ['1860 г.; 1956 г. (восстановление)', ['Имперский', 'Советский']],
    ['1950 г. (открыт в Вильнюсе); 1993 г. (перенесен в Воронеж)', ['Советский', 'Современный']],
    ['1942 г., памятник установлен в 2000 г.', ['Советский', 'Современный']],
    ['1820-е - 1830-е гг., 1950-е - 1960-е гг.', ['Имперский', 'Советский']],
    ['кон. XIX - нач. XX вв., 1926 г.', ['', 'Советский']],
    ['эпоха бронзы, средневековье (IX-X вв.)', ['Древность', 'Средневековье']],
    ['эпоха бронзы, средневековье (XV-XVII вв.)', ['Древность', '']],
  ]) {
    const dates = recordDates(year);
    assert.deepEqual(dates.map((item) => item.era), eras, year);
    assert.deepEqual(dates.map((item) => item.date), year.split(/[,;] /), year);
  }
  for (const year of [
    '1830-1840-е гг. (либо 1850-е гг., 1902-1908 гг.)',
    'XIX в., год неизвестен',
    '1918–1943 гг.',
  ]) assert.equal(recordDates(year).length, 1, year);
  assert.equal(period('1910 - е гг.'), '');
});
test('Для смешанных комплексов нужны отдельные даты, начало десятилетия отличается от всего интервала', () => {
  for (const date of ['палеолит – кон. XX в.', 'неолит — IX в.', 'бронзовый век – ХХ век',
    '1910-е гг.', '1910-е гг. (после 1912 г.)', 'нач. 1910-х гг. – 1920 г.']) assert.equal(period(date), '', date);
  assert.equal(period('нач. 1910-х гг.'), 'Имперский');
  assert.equal(period('начало 1910-х годов'), 'Имперский');
  assert.equal(period('палеолит'), 'Древность');
});
test('Начало XX века требует подтверждённой границы до 1917 года', () => {
  for (const year of [1901, 1910, 1916])
    assert.equal(period('нач. XX в. (не позднее ' + year + ' г.)'), 'Имперский');
  for (const year of [1900, 1917, 1924])
    assert.equal(period('нач. XX в. (не позднее ' + year + ' г.)'), '');
  for (const date of ['нач. XX в.', 'нач. XX в. (фото 1910 г.)', 'нач. XX в. (не позднее 1910 г.) – 1930 г.'])
    assert.equal(period(date), '');
});
test('Братские могилы двух войн сохраняют обе датировки и отличимы от поздних памятников', () => {
  const record = (year, title = 'Братская могила № 48') => {
    const dates = recordDates(year);
    return { title, year, dates, epochs: dates.map(({ era }) => era) };
  };
  for (const year of ['1918–1920 гг., 1943 г.', '1919 г.; 1942-1943 гг.', '1921 г., 1943 г.']) {
    const grave = record(year);
    assert.deepEqual(grave.epochs, ['Революция', 'Советский']);
    assert.equal(primaryPeriod(grave), 'Советский');
    assert.equal(primaryPeriod(record(year, 'Жилой дом')), 'Революция');
  }
  assert.equal(primaryPeriod(record('1918 г., 1967 г.')), 'Революция');
  assert.equal(primaryPeriod(record('1918–1943 гг.')), '');
  assert.equal(primaryPeriod(record('1919 г.')), 'Революция');
});
test('Оба конца интервала внутри Российской империи', () => {
  for (const date of ['кон. XVIII — нач. XIX вв.', 'кон. XVIII - XIX вв.',
    'конец XVIII – начало XIX вв.', 'конец XVIII — середина XIX в.'])
    assert.equal(period(date), 'Имперский');
  for (const date of ['XVIII–XIX вв.', 'кон. XIX – нач. XX вв.', 'конец XIX – начало XX вв.', 'начало XVIII – начало XIX вв.']) assert.equal(period(date), '');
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
    ['II тыс. до н.э.', 'Древность'],
    ['эпоха бронзы', 'Древность'],
    ['скифское время', 'Древность'],
    ['эпоха ранней бронзы (III тыс. до н.э.) — позднее средневековье (XIV в. н.э.)', ''],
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

test('Середина 1720-х годов позже перехода от царства к империи', () => {
  assert.equal(period('с середины 1720-х гг.'), 'Имперский');
  assert.equal(period('середина 1720-х годов'), 'Имперский');
  for (const date of ['1720-е гг.', 'нач. 1720-х гг.', '1721 г.', 'с середины 1720-х гг. до 1918 г.'])
    assert.equal(period(date), '', date);
});
