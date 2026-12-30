import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { digest } from '../media-inventory.mjs';
import { checkCredit } from '../public-rights.mjs';
import { additionalMedia, importPictures } from '../empire-import.mjs';
import { empireMedia } from '../empire-media.mjs';
import { commonsThumbs, tryNextImage } from '../src/commonsThumbs.mjs';

const read = (file) => readFileSync(new URL('../data/' + file, import.meta.url));
const data = (name) => JSON.parse(read(name + '.json'));
const blocked = data('links-only');

test('Каждая локальная копия имеет отдельное свидетельство проверки источника', () => {
  const csv = read('CREDITS.csv').toString().replaceAll('\r\n', '\n');
  const { creditsSha256, evidence } = data('source-audit');
  const files = new Map(evidence.map((entry) => [entry.file, entry]));
  assert.equal(creditsSha256, digest(csv));
  assert.equal(files.size, evidence.length);
  const normalize = (label) => label.replaceAll('-', ' ');
  for (const row of csv.trim().split('\n').slice(1)) {
    const [file, , license, source] = row.slice(1, -1).split('","');
    const entry = files.get(file);
    assert.ok(entry && !blocked[file], file);
    assert.equal(entry.objectWarning, false, file);
    assert.equal(normalize(entry.license), normalize(license), file);
    assert.equal(new URL(entry.revision).origin, new URL(source).origin, file);
    assert.match(entry.originalSha1, /^[a-f0-9]{40}$/);
    assert.match(entry.responseSha256, /^[a-f0-9]{64}$/);
    files.delete(file);
  }
  assert.equal(files.size, 0);
});

test('Подписи новых региональных снимков совпадают с проверенными редакциями Викисклада', () => {
  const archive = JSON.parse(gunzipSync(read('empire/commons.json.gz')));
  const media = additionalMedia(archive, blocked, data('empire/links'));
  const reviewed = data('empire/photo-audit');
  assert.ok(Object.keys(reviewed).length);
  for (const [id, entry] of Object.entries(reviewed)) {
    const [file, author, license, terms, hash, checked, linkedBy] = media.get(id);
    assert.equal(entry.file, file);
    assert.equal(entry.source, 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(file));
    checkCredit({ file, author, license, terms, url: entry.source });
    assert.deepEqual([entry.author, entry.license, entry.terms], [author, license, terms]);
    assert.equal(entry.originalSha1, archive[id][4]);
    assert.equal(entry.checked.slice(0, 10), checked);
    assert.ok(linkedBy && entry.linkedBy === linkedBy);
    assert.match(entry.revision, /^https:\/\/commons\.wikimedia\.org\/w\/index\.php\?oldid=\d+$/);
    assert.equal(
      decodeURIComponent(commonsThumbs(file, hash).remote),
      decodeURIComponent(entry.preview)
    );
  }
  const record = archive.Q2044007;
  assert.throws(() => additionalMedia({ Q4186919: record }, blocked, {}));
});

test('Ограниченную фотографию нельзя вернуть через другое имя или домен Викисклада', () => {
  const url = 'https://commons.wikimedia.org/wiki/File:Pushkin_memorial_in_Voronezh.JPG';
  const credit = ['Алексей Шиянов', 'CC BY-SA 3.0', 'https://creativecommons.org/licenses/by-sa/3.0'];
  assert.deepEqual(empireMedia({ test: [url, ...credit] }, {}, blocked), {});
  const [author, license, terms] = credit;
  assert.throws(() => checkCredit({ file: 'new.jpg', url, author, license, terms }));
});

test('Сетевой сбой не вызывает цикл повторов или запрос к другому источнику', () => {
  const { remote, thumb } = commonsThumbs('Photo.jpg', 'ab');
  const image = { src: remote, getAttribute: () => image.src };
  assert.equal(tryNextImage(image, remote, thumb), true);
  assert.equal(image.src, remote.replace('thumb.wikimedia.org', 'upload.wikimedia.org'));
  assert.equal(tryNextImage(image, remote, thumb), true);
  assert.equal(image.src, thumb);
  assert.equal(tryNextImage(image, remote, thumb), false);
  for (const src of ['collection/1.jpg', 'data:image/jpeg;base64,abc', 'https://example.org/a.jpg']) {
    image.src = src;
    assert.equal(tryNextImage(image, src), false);
  }
});

test('Повторный импорт сохраняет проверенные снимки, исключения работают по имени и SHA-1', () => {
  const archive = JSON.parse(gunzipSync(read('empire/commons.json.gz')));
  const reviewed = data('empire/photo-audit');
  const holds = data('empire/photo-holds');
  const ids = new Set(
    data('empire/index').flatMap(([code]) =>
      JSON.parse(gunzipSync(read('empire/' + code + '.gz'))).map(([id]) => id)
    )
  );
  const links = data('empire/links');
  const first = Object.keys(reviewed)[0];
  const candidate = (reg, file, hash) =>
    JSON.stringify([
      file,
      reg,
      [
        'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(file),
        'Автор',
        'CC BY-SA 4.0',
        'https://creativecommons.org/licenses/by-sa/4.0',
      ],
      hash,
      '2026-12-19',
    ]);
  const candidates = [candidate(first, 'Substitute.jpg', 'a'.repeat(40))];
  for (const { file, originalSha1, record, source } of holds) {
    assert.ok(ids.has(record));
    candidates.push(
      candidate(record, file, 'b'.repeat(40)),
      candidate(record, 'Renamed.jpg', originalSha1)
    );
    assert.ok(!Object.values(archive).some((row) => row[0] === file || row[4] === originalSha1));
    const credit = ['Автор', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0'];
    assert.deepEqual(empireMedia({ [record]: [source, ...credit] }, {}, blocked), {});
    assert.throws(() =>
      additionalMedia({ [record]: ['Renamed.jpg', ...credit, originalSha1, '2026-12-19'] }, blocked, {})
    );
  }
  const result = importPictures(candidates, {}, ids, links, reviewed);
  assert.deepEqual(result, Object.fromEntries(Object.keys(reviewed).map((id) => [id, archive[id]])));
  for (const { reg, after } of data('city-pairs')) {
    if (!reviewed[reg]) continue;
    assert.deepEqual(result[reg].slice(0, 4), [after.file, after.author, after.license, after.terms]);
  }
});

test('Для Берёзовки проверена конкретная авторская загрузка до объединения дублей', () => {
  const file = 'images/3600357000.jpg';
  const proof = data('source-audit').evidence.find(o => o.file === file);
  assert.equal(proof.artist, 'Sparklinn');
  assert.equal(proof.license, 'CC BY-SA 4.0');
  assert.equal(proof.originalSha1, 'fcc86471d023fd418138682070c85d45f5b8c27a');
  assert.match(proof.note, /267640187.*296963630/);
  assert.equal(digest(read(file)), 'f275e85c16309d8cac9bcd39b09ebd3022a00ffe51c6d7092625f49563452f34');
});
