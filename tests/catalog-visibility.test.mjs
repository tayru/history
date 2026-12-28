import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publicationGaps } from '../src/catalogVisibility.mjs';

const ready = {
  lat: 51.66, lon: 39.2, precise: 'yes',
  year: '1920 г., 1943 г.',
  dates: [{ date: '1920 г.', era: 'Революция' }, { date: '1943 г.', era: 'Советский' }],
  epochs: ['Революция', 'Советский'],
  hasPicture: true, pictureCount: 1,
  preview: { src: '1.jpg', url: 'https://example.org/photo', credit: ['Автор', 'CC BY 4.0'] },
  story: { text: 'Справка', source: 'Каталог', url: 'https://example.org/1' },
};

test('Для публикации нужны точные координаты, датировка, фото с подписью и справка', () => {
  assert.deepEqual(publicationGaps(ready), []);
  assert.deepEqual(publicationGaps({ ...ready, epochs: [], dates: [{ date: 'нач. XX в.', era: '' }] }), []);
  for (const [patch, reason] of [
    [{ lat: NaN }, 'coordinates'], [{ lon: undefined }, 'coordinates'],
    [{ lat: 0, lon: 0 }, 'coordinates'], [{ lon: -200 }, 'coordinates'],
    [{ precise: '' }, 'precision'], [{ precise: 'no' }, 'approximate'],
    [{ year: ' ' }, 'date'], [{ dates: [] }, 'period'],
    [{ dates: [{ era: 'Имперский' }, { era: null }] }, 'period'],
    [{ story: { ...ready.story, text: '  ' } }, 'story'],
    [{ story: { ...ready.story, url: '' } }, 'story'],
    [{ preview: { ...ready.preview, credit: [] } }, 'credit'],
    [{ preview: { ...ready.preview, url: '' } }, 'credit'],
    [{ preview: undefined, regionUrl: 'https://example.org/', contextPhotos: ['nearby'] }, 'photo'],
  ]) assert.deepEqual(publicationGaps({ ...ready, ...patch }), [reason]);
});

test('Исправление последнего пробела возвращает запись без ручного списка исключений', () => {
  const record = { ...ready, hasPicture: false, precise: 'no', year: '', story: undefined };
  assert.deepEqual(publicationGaps(record), ['approximate', 'date', 'photo', 'story']);
  Object.assign(record, { ...ready, precise: 'no' });
  assert.deepEqual(publicationGaps(record), ['approximate']);
  record.precise = 'yes';
  assert.deepEqual(publicationGaps(record), []);
});
