import { mapFiles } from '../mapFiles.mjs';
import { gunzipSync } from 'node:zlib';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { checkCredit, checkWebTree } from '../public-rights.mjs';
import { readingPages } from '../pages.mjs';
import { archiveCredit } from '../src/photoCredits.mjs';
import { permissionsFor } from '../regional-access.mjs';
import { inventory } from '../media-inventory.mjs';

const load = (k) => JSON.parse(readFileSync(new URL('../' + k + '.json', import.meta.url)));
const base = {
  file: 'test.jpg',
  author: 'Автор',
  url: 'https://commons.wikimedia.org/wiki/File:Test.jpg',
  license: 'CC BY-SA 4.0',
  terms: 'https://creativecommons.org/licenses/by-sa/4.0/',
};
test('Для публикации нужны автор, источник и точная версия лицензии', () => {
  assert.doesNotThrow(() => checkCredit(base));
  for (const patch of [
    { author: ' ' },
    { author: 'Автор неизвестен' },
    { license: 'CC BY 4.0' },
    { license: 'CC BY-NC 4.0' },
    { license: 'CC BY-ND 4.0' },
    { terms: base.url },
    { terms: '' },
    { license: 'Attribution', terms: base.url },
    { url: 'https://commons.wikimedia.org.example.org/wiki/File:Test.jpg' },
    { terms: base.terms.replace('4.0', '3.0') },
    { url: 'https://ru.wikivoyage.org/wiki/Файл:Test.jpg' },
    { url: load('data/links-only')['83.jpg'].url },
  ])
    assert.throws(() => checkCredit({ ...base, ...patch }), /Права/);
  assert.deepEqual(archiveCredit([1], { 1: ['Автор', 'by-sa/4.0'] }), [
    base.author,
    base.license,
    base.terms,
  ]);
});
test('Публичная папка содержит только материалы из реестра и используемые карты', () => {
  const { photos, linked } = inventory(load);
  const html = readFileSync(new URL('../dist/web/index.html', import.meta.url), 'utf8');
  const built = JSON.parse(html.split('id="data">')[1].split('</script>')[0]);
  const expected = new Set(['index.html', ...Object.values(built.geo.blocks)]);
  // Only independently reviewed dates may differ from the raw inventory.
  const dates = new Map([
    ['671510325750006', 1912],
    ['671510325810006', 1841],
    ['671410064410006', 1912],
    ['251410017620006', 1913],
    ['251410017630006', 1892],
    ['251410017640006', 1954],
  ]);
  assert.equal(built.empire, undefined);
  const all = [];
  const details = JSON.parse(gunzipSync(readFileSync('data/empire/details.json.gz')));
  for (const [id] of load('data/empire/index')) {
    assert.match(id, /^\d{2}$/);
    const file = 'empire/' + id + '.gz';
    const rows = JSON.parse(gunzipSync(readFileSync('dist/web/' + file)));
    assert.deepEqual(
      rows.map((row) => row.slice(0, 7)),
      JSON.parse(gunzipSync(readFileSync('data/' + file))).map((row, i) => {
        if (dates.has(row[0])) {
          const info = rows[i][9].dateInfo;
          assert.equal(info.original, row[2]);
          assert.ok(info.url.startsWith('https://'));
          row[2] = dates.get(row[0]) + ' г.';
          dates.delete(row[0]);
        }
        const d = details[row[0]];
        row[3] ||= d.address || d.locality || '';
        if (!row[4].length && d.pt) row[4] = d.pt;
        return row;
      })
    );
    assert.ok(rows.every((row) => row[7] === id && row.length === 10 && row[9].ref));
    all.push(...rows);
    expected.add(file);
  }
  assert.equal(dates.size, 0);
  assert.deepEqual(JSON.parse(gunzipSync(readFileSync('dist/web/empire/all.gz'))), all);
  assert.equal(all.filter((row) => row[4].length).length, 34432);
  expected.add('empire/all.gz');
  const pages = readingPages(built);
  assert.ok(pages.has('places/kamenny-most/index.html') && pages.has('sitemap.xml'));
  assert.equal(pages.get('streets/bolshaya-dvoryanskaya/index.html').match(/<li>/g).length, 45);
  for (const [path, content] of pages) {
    assert.doesNotMatch(content, /<(img|script|iframe)\b/i);
    assert.equal(readFileSync('dist/web/' + path, 'utf8'), content);
    expected.add(path);
  }
  const links = new Set([
    ...built.photos.outside.map((row) => row[3]),
    ...[...built.history.catalog, ...built.region.catalog].flatMap(
      (o) => o.externalPhotos?.map((pair) => pair[1]) || []
    ),
  ]);
  for (const [file, item] of photos) {
    if (file.startsWith('embedded/')) continue;
    if (!linked[file]) expected.add(file);
    else {
      assert.equal(existsSync(new URL('../data/' + file, import.meta.url)), false);
      assert.ok(item.url.startsWith('https://commons.wikimedia.org/wiki/File:'));
      assert.ok(links.has(item.url), file);
    }
  }
  assert.equal(Object.keys(built.heritage).length, 908);
  assert.ok(
    Object.values(built.heritage).every((v) => !v.permissions && !v.images && !v.copies && !v.liveCount)
  );
  assert.deepEqual(built.personal, {});
  assert.doesNotMatch(html, /atlas-files\/|VrnHeritage\/|PastVu\//);
  for (const p of built.photos.places) {
    assert.ok(p.frames.length);
    const pair = built.photos.pairs[p.id];
    if (pair) assert.ok(p.frames[pair[0]] && p.frames[pair[1]] && pair[0] !== pair[1]);
  }
  for (const file of expected) assert.ok(existsSync('dist/web/' + file), file);
  if (existsSync(mapFiles['earth.pmtiles'])) {
    for (const [name, source] of Object.entries(mapFiles)) {
      assert.ok(readFileSync('dist/web/' + name).equals(readFileSync(source)), name);
      expected.add(name);
    }
  }
  checkWebTree('dist/web', expected);
  expected.delete('index.html');
  assert.throws(() => checkWebTree('dist/web', expected), /index.html/);
});
test('Допуск к снимку требует точного URL и ссылки на основание без передачи документа в браузер', () => {
  const src = 'https://vrn-heritage.ru/wp-content/uploads/2022/09/1.jpg';
  const grant = { id: 1, src, author: 'Автор', proof: 'проверено' };
  assert.deepEqual(permissionsFor(2, [grant]), []);
  assert.deepEqual(permissionsFor(1, [grant]), [{ src, author: 'Автор' }]);
  for (const change of [
    { proof: '' },
    { author: '' },
    { src: src + '?next' },
    { src: src.replace('/09/', '/../') },
    { src: src.replace('.ru', '.ru.evil') },
  ])
    assert.throws(() => permissionsFor(1, [{ ...grant, ...change }]));
});
