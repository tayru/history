import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { checkCredit } from '../public-rights.mjs';
import { heldPhoto } from '../empire-media.mjs';
import { commonsThumbs } from '../src/commonsThumbs.mjs';

const read = (file) => readFileSync(new URL('../' + file, import.meta.url));
const archive = (name) => JSON.parse(gunzipSync(read('data/empire/' + name + '.gz')));
const pairs = JSON.parse(read('data/city-pairs.json'));
const reviews = read('docs/CITY-PAIRS.md').toString().split(/^### /m).slice(1);

function required(record, keys) {
  for (const key of keys) {
    assert.equal(typeof record[key], 'string', key);
    assert.ok(record[key].trim(), key);
  }
}

test('У каждой пары есть уникальная ссылка и карточка с координатами в выбранном регионе', () => {
  assert.ok(Array.isArray(pairs) && pairs.length);
  const details = archive('details.json');
  const regions = new Map();
  const ids = new Set();
  const objects = new Set();
  for (const pair of pairs) {
    required(pair, ['id', 'region', 'reg', 'city', 'title', 'note']);
    const { id, region, reg } = pair;
    assert.match(id, /^[a-z][a-z0-9-]*-\d+$/);
    assert.match(region, /^\d{2}$/);
    assert.match(reg, /^\d{15}$/);
    assert.ok(!ids.has(id) && !objects.has(reg), id);
    ids.add(id);
    objects.add(reg);
    // A register number can start with a different region code. Use the actual archive.
    if (!regions.has(region)) regions.set(region, new Map(archive(region).map((row) => [row[0], row])));
    const record = regions.get(region).get(reg);
    assert.ok(record, id);
    const point = record[4]?.length ? record[4] : details[reg]?.pt;
    assert.ok(Array.isArray(point) && point.length === 2 && point.every(Number.isFinite), id);
    assert.ok(Math.abs(point[0]) <= 180 && Math.abs(point[1]) <= 90 && point.some(Boolean), id);
    const year = (frame) => Number(frame.year.match(/\d{4}/g)?.at(-1));
    assert.ok(year(pair.before) < year(pair.after), id);
  }
});

test('Оба кадра есть в журнале, адреса Викисклада согласованы и снимки не исключены из показа', () => {
  const files = new Set();
  const revisions = new Set();
  for (const { city, reg, before, after } of pairs) {
    const review = reviews.find((section) => section.includes(reg));
    assert.ok(review?.includes(city), reg);
    for (const frame of [before, after]) {
      required(frame, ['file', 'hash', 'year', 'author', 'license', 'terms', 'url', 'revision']);
      const { file, hash, year, license, terms, url, revision, original } = frame;
      assert.match(file, /^[^\s/\\?#]+\.(?:jpe?g|png)$/i);
      assert.match(year, /\d{4}/);
      assert.equal(hash, createHash('md5').update(file).digest('hex').slice(0, 2));
      assert.equal(url, 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(file));
      assert.match(terms, /^https:\/\//);
      assert.match(revision, /^https:\/\/commons\.wikimedia\.org\/w\/index\.php\?oldid=\d+$/);
      assert.ok(!files.has(file) && !revisions.has(revision), file);
      files.add(file);
      revisions.add(revision);
      checkCredit(frame);
      if (license === 'Public domain') {
        assert.match(terms, /^https:\/\/creativecommons\.org\/publicdomain\/mark\/1\.0\/?$/);
        assert.match(review, /PD-[a-zA-Z0-9-]+/);
      }
      const audit = review.split('\n').find((line) => line.includes(revision));
      assert.ok(audit?.includes(url) && audit.includes(terms) && audit.includes(frame.author), file);
      assert.ok(audit.includes('[' + year + ']') && audit.includes('[' + license + ']'), file);
      const digest = audit.match(/SHA-1 `([a-f0-9]{40})`/)?.[1];
      assert.ok(digest, file);
      assert.equal(heldPhoto(file, digest), false, file);
      const path = hash[0] + '/' + hash + '/' + encodeURIComponent(file);
      const { remote, thumb } = commonsThumbs(file, hash);
      const prefix = 'https://thumb.wikimedia.org/wikipedia/commons/thumb/' + path + '/';
      assert.ok(remote.startsWith(prefix + '960px-') && thumb.startsWith(prefix + '250px-'), file);
      if (original !== undefined) {
        assert.equal(
          decodeURIComponent(original),
          decodeURIComponent('https://upload.wikimedia.org/wikipedia/commons/' + path)
        );
      }
    }
  }
});
