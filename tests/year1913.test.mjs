import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { datedBy1913, places1913, in1913 } from '../src/year1913.mjs';
import episodes from '../data/in-1913.json' with { type: 'json' };
test('К 1913 году — границы датировки и неоднозначные даты', () => {
  for (const s of ['1913 г.', '1898–1913 гг.', '1900-е гг.', 'конец XIX в.', 'ХVIII век'])
    assert.ok(datedBy1913(s), s);
  for (const s of ['1914', '1910-е гг.', '1905–1915', '1913–1900', '1900, 1920', 'начало XX века', null])
    assert.ok(!datedBy1913(s), s);
  const house = {
    title: 'Дом',
    facts: { types: ['Памятник градостроительства и архитектуры'] },
    year: '1910',
  };
  assert.ok(in1913(house));
  for (const fact of [{ dateInfo: 'событие' }, { lostYear: 1913 }, { types: [] }])
    assert.ok(!in1913({ ...house, facts: { ...house.facts, ...fact } }));
  assert.ok(!in1913({ ...house, title: 'Обелиск 1812 года' }));
});
test('Все рассказы 1913 года связаны с точками и имеют источники', () => {
  const data = JSON.parse(gunzipSync(readFileSync('dist/web/empire/all.gz'))).map(
    ([reg, title, year, , pt, , , code, , facts]) => ({
      reg,
      title,
      year,
      pt,
      code,
      facts,
      episode: episodes[reg],
    })
  );
  const all = places1913(data),
    stories = places1913(data, true);
  assert.deepEqual(all.slice(0, stories.length), stories);
  assert.deepEqual(stories.map((o) => o.reg).sort(), Object.keys(episodes).sort());
  for (const { pt, episode } of stories) {
    assert.ok(pt.length && episode.text && episode.source);
    assert.match(episode.url, /^https?:\/\//);
  }
  console.log(
    all.length,
    all.filter((o) => o.pt.length).length,
    new Set(all.map((o) => o.code)).size,
    stories.length,
    new Set(stories.map((o) => o.code)).size
  );
});

test('Подборка по году плана не переносит дату рассказа на более ранний лист', () => {
  const house = {
    title: 'Дом',
    facts: { types: ['Памятник градостроительства и архитектуры'] },
    year: '1901',
    episode: { text: '1913' },
  };
  assert.ok(!in1913(house, 1859));
  assert.ok(in1913(house, 1904));
  assert.ok(datedBy1913('1850-е гг.', 1859));
  assert.ok(!datedBy1913('1857–1860', 1859));
  assert.ok(!datedBy1913('XIX в.', 1859));
  assert.ok(datedBy1913('XVIII в.', 1859));
  assert.ok(!datedBy1913('1900-е гг.', 1904));
});
