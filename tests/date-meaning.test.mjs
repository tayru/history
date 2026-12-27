import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogDescription, dateMeaning, yearOverlap } from '../src/dateMeaning.mjs';
import { attachDetails } from '../src/empireDetails.mjs';
import { period } from '../src/period.mjs';
test('Сверенная дата заменяет дубли из каталога, не затрагивая исторический текст', () => {
  const place = { title: 'Парк', catalogYear: 'нач. XX в.', year: 'кон. XVIII – нач. XIX вв.' };
  const text = 'Парк — Павловка. Датировка по каталогу — начало XX в. Пруды перестроены в 1915 г.';
  assert.equal(catalogDescription(text, place), 'Парк — Павловка. Пруды перестроены в 1915 г.');
  assert.equal(catalogDescription('Парк — Датировка в перечне не указана.', place), 'Парк — ');
  assert.equal(catalogDescription('Чужая карточка — Датировка в перечне не указана.', place),
    'Чужая карточка — Датировка в перечне не указана.');
  const missing = 'Парк — В списке археологических памятников дата не указана.';
  assert.equal(catalogDescription(missing, { ...place, year: '' }), missing);
  assert.equal(catalogDescription(missing, place), 'Парк — ');
});
test('Год события остаётся в исходной записи, в выдачу идёт год открытия', () => {
  const row = ['671510325750006', 'Памятник Софийскому полку, война 1812 г.', '1812 г.', '', [], 'Памятник', 'Федерального значения'];
  const out = attachDetails(row, '67', null, { ref: '67-62228' });
  assert.equal(out[2], '1912 г.');
  assert.equal(out[9].dateInfo.original, row[2]);
  assert.match(out[9].dateInfo.url, /smoladmin/);
  assert.equal(period(dateMeaning('251410017640006').year), 'Советский');
});
test('Совпадение годов не доказывает ошибку, а номер не является датой', () => {
  assert.equal(yearOverlap('№ 18123', '1812 г.'), false);
  assert.equal(dateMeaning('', 'Церковь, 1812 г.', '1812 г.').year, undefined);
  assert.equal(dateMeaning('', 'Памятник участникам войны 1812 г.', ''), undefined);
  assert.equal(dateMeaning('', 'Памятное место, где в 1812 году был бой', '1812 г.').label, 'Событие');
  assert.equal(dateMeaning('', 'Могила Иванова (1812–1880)', '1812–1880 гг.').label, 'По каталогу');
});
