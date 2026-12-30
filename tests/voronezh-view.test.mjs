import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readView, viewHash } from '../src/voronezhView.mjs';

const point = ({ lat, lon }) => [
  (((lon + 180) * 256) / 360 - 155) * 4096,
  ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) * 128 - 83) * 4096,
];
const street = { before: 'Большая Дворянская', after: 'проспект Революции' };
const place = { id: '3600047000', pos: [3611, 7956] };
const options = {
  area: (s) => ['Воронеж', 'Центральный'].includes(s),
  collection: (s) => s === 'gardeniny',
  era: (s) => s === 'Имперский',
  filter: (s) => ['Утраченные', 'Архивные фото'].includes(s),
  kind: (s) => s === 'Архитектура',
  town: (s) => s === 'Воронеж',
  streets: [street],
  places: new Map([[place.id, place]]),
};
const parse = (s) => readView(s, point, options);

test('Ссылка на бывшее село сохраняет выбор после сдвига карты и проверяет район и тип', () => {
  const place = { area: 'Воронеж', before: 'село Шилово', kind: 'Упразднение',
    locationHint: { url: 'https://www.openstreetmap.org/node/3328153160' } };
  const sameSheet = { ...place, before: 'село на том же листе' };
  const read = hash => readView(hash, point, { ...options, formerPlaces: [sameSheet, place] });
  const hash = viewHash({ X: 3500, Y: 8210, S: 0.6, formerSite: 'Воронеж/село Шилово' },
    { former: 'Упразднение', a: 'Воронеж' });
  assert.ok(!hash.includes('openstreetmap'));
  const copy = read(hash);
  assert.equal(copy.view.formerKey, 'Воронеж/село Шилово');
  assert.equal(viewHash(copy.view, copy.state), hash);
  for (const [k,v] of [['site','https://invalid.example'], ['settlements','reported'],
    ['area','Центральный'], ['fit','area']]) {
    const p = new URLSearchParams(hash.slice(1));
    p.set(k,v);
    assert.ok(!read('#' + p).view.formerKey);
  }
});
const view = { X: 3616.123456, Y: 7957.138, S: 18.168, W: 1400, H: 720 };

test('Ссылка сохраняет географический центр с точностью до пикселя при любом размере окна', () => {
  for (const S of [0.001, 0.045, 3, 10.2, 36]) {
    const hash = viewHash({ ...view, S }, {});
    const { view: copy } = parse(hash);
    assert.ok(Math.abs(copy.S - S) < 0.000002);
    assert.ok(Math.hypot(copy.X - view.X, copy.Y - view.Y) * S < 0.1);
    assert.equal(hash, viewHash({ ...copy, W: 380, H: 670 }, {}));
  }
  assert.ok(parse(viewHash({ ...view, S: 0.035, overview: true }, {})).view.overview);
});

test('Старое название восстанавливается по паре улиц с сохранением фильтра и слоя', () => {
  for (const q of ['', street.before]) {
    const state = { street, oldCity: true, a: 'Воронеж', q, epoch: 'Имперский' };
    const hash = viewHash(view, state);
    assert.doesNotMatch(hash, /names=/);
    const copy = parse(hash + '&names=0');
    assert.deepEqual(copy, parse(hash));
    assert.equal(copy.state.street, street);
    assert.deepEqual({ q: '', ...copy.state }, state);
  }
});

test('Режимы карты сохраняют фильтры, но не личную геометку и произвольный поисковый запрос', () => {
  for (const state of [
    { a: 'Воронеж', t: 'Утраченные' },
    { collection: 'gardeniny' },
    { lost: true, t: 'Архивные фото' },
    { a: 'Центральный', k: 'Архитектура', town: 'Воронеж', focus: place },
  ]) {
    const hash = viewHash({ ...view, userPoint: [4200, 8134] }, { ...state, q: 'private' });
    assert.doesNotMatch(hash, /private|userPoint|4200|8134/);
    assert.deepEqual(parse(hash).state, state);
  }
});

test('Некорректные координаты и чужие ссылки не заменяют обычное открытие карты', () => {
  for (const hash of [
    '#region=36',
    '#place=3600047000',
    '#old-street=x',
    '#voronezh',
    '?plans=1910',
    '#vrn=51,39',
    '#vrn=51,39,',
    '#vrn=51,39,1e2',
    '#vrn=NaN,39,12',
    '#vrn=51,39,Infinity',
    '#vrn=51,39,99',
    '#vrn=55,37,12',
    '#vrn=51,39,12,10',
    '#vrn=51,39,12&x=' + 'a'.repeat(4096),
  ])
    assert.equal(parse(hash), null);
  assert.equal(viewHash({ ...view, S: 0 }, {}), '');
  const hash =
    '#vrn=51.6672,39.2072,15&filter=constructor&area=bad&collection=missing&era=bad&focus=bad';
  assert.deepEqual(parse(hash).state, {});
});
