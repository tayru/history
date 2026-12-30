import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bankPaths, paintSector } from '../src/battleOverlay.mjs';
import { nekrasovSection } from '../src/battleGeography.mjs';

test('Рубеж 3–4 октября ограничен перекрёстками на современной Некрасова', () => {
  const { labels } = JSON.parse(readFileSync(new URL('../data/geo.json', import.meta.url)));
  assert.deepEqual(nekrasovSection(labels), [[733,8364],[875,8323],[1042,8295],[1066,8287]]);
});

test('Направление улицы не влияет на участок, пропуск или конфликт блокирует сборку', () => {
  const labels = [
    ['Клубная улица', null, [1,1]],
    ['ул. Веры Фигнер', null, [3,3]],
    ['ул. Некрасова', null, [4,4,3,3,2,2,1,1,0,0]],
  ];
  assert.deepEqual(nekrasovSection(labels), [[1,1],[2,2],[3,3]]);
  assert.throws(() => nekrasovSection(labels.slice(1)), /Неоднозначная/);
  assert.throws(() => nekrasovSection([...labels, ['ул. Некрасова', null, [1,1,3,3]]]), /Неоднозначная/);
});

test('Старое русло не переносит позиции 7 августа на другие даты', () => {
  const strokes = [];
  const noop = () => {};
  const ctx = {
    beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop, save: noop, restore: noop,
    setLineDash: noop, fill: noop, stroke() { strokes.push(this.strokeStyle); },
  };
  const river = bankPaths([1,0,0,1,0,0]);
  assert.equal(river.east.length, 20);
  assert.equal(river.water.length, 72);
  paintSector(ctx, river, x => x, y => y, true, false);
  assert.deepEqual(strokes, ['#b3392c50', '#ac2f22']);
  for (const defense of [false, true, false]) {
    strokes.length = 0;
    paintSector(ctx, river, x => x, y => y, defense);
    assert.equal(strokes.length, defense ? 3 : 1);
    assert.equal(strokes[0], '#216379');
  }
});

test('Для сводок сохранены дата выпуска, источник и одинаковый масштаб 15–16 августа', () => {
  const { records, sources } = JSON.parse(readFileSync(new URL('../docs/voronezh-front-1942-43.json', import.meta.url)));
  const reports = records.filter(r => r.landmarks && r.source.endsWith('Reports'));
  const events = records.filter(r => r.landmarks);
  assert.equal(new Set(events.map(r => r.key || r.date)).size, events.length);
  for (const day of ['11','12','14']) {
    const r = events.find(x => x.key === '1942-09-' + day + '-storozhevoe-don');
    assert.equal(r.landmarks[0], 'storozhevoe');
    assert.equal(r.landmarks.at(-1), 'titchikha');
    assert.match(r.note, /Титчих/);
    assert.ok(r.anchor && r.locator);
  }
  const issued = reports.filter(r => !r.reportDate);
  // A single bulletin may cover different sectors on the same day.
  assert.equal(new Set(issued.map(r => r.date + '/' + (r.time || 'Сводка'))).size, issued.length);
  assert.equal(new Set(reports.map(r => r.note)).size, reports.length);
  for (const r of reports) {
    assert.ok(sources[r.source].startsWith('https://'));
    assert.ok(r.locator.includes('08:00 ' + Number((r.reportDate || r.date).slice(-2)) + ' '));
    assert.ok(r.landmarks.length || r.streets?.length);
  }
  const west = reports.filter(r => r.landmarks.includes('figurnaya') && r.date >= '1942-08-12' && r.date <= '1942-08-15');
  assert.deepEqual(west.map(r => r.date), ['1942-08-12', '1942-08-13', '1942-08-14', '1942-08-15']);
  for (const r of west) {
    assert.equal(Date.parse(r.reportDate) - Date.parse(r.date), 86400000);
    assert.deepEqual(r.landmarks, ['podkletnoe', 'figurnaya']);
    assert.deepEqual(r.frame, west[0].frame);
  }
  const pair = issued.filter(r => r.date === '1942-08-15' || r.date === '1942-08-16');
  assert.equal(pair.length, 2);
  assert.ok(pair.every(r => r.river && r.frame?.length === 4));
  assert.deepEqual(pair[0].frame, pair[1].frame);
});
