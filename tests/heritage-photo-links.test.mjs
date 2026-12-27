import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { hasPhotoSource } from '../src/photoSources.mjs';

const data = (name) => JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)));
const evidence = data('heritage-photo-links-evidence');
const stories = data('stories');
const cards = new Map([...data('history').catalog, ...data('region').catalog].map((o) => [o.id, o]));

test('Фото в справках ведут на страницы источников, проверка доступности не даёт разрешения на публикацию', () => {
  const seen = new Set();
  for (const [id, proof] of Object.entries(evidence)) {
    const story = stories[id];
    assert.ok(cards.has(id), id);
    if (proof.reg) assert.equal(proof.reg, cards.get(id).reg, id);
    assert.equal(proof.status, 'link-only');
    assert.equal(story.url, proof.source, id);
    assert.equal(story.sourceHasPhoto, true, id);
    assert.ok(hasPhotoSource({ story }), id);
    assert.match(proof.checkedAt, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(proof.sourcePageSha256, /^[a-f0-9]{64}$/);
    assert.match(proof.fileUrlSha256, /^[a-f0-9]{64}$/);
    assert.ok(proof.rights && proof.match && (proof.caption || proof.credit), id);
    assert.equal(proof.head.status, 200);
    assert.ok(proof.head.bytes > 0);
    assert.match(proof.head.type, /^image\/(?:jpeg|webp)$/);
    assert.ok(!seen.has(proof.fileUrlSha256), id);
    seen.add(proof.fileUrlSha256);
    const url = new URL(story.url);
    assert.equal(url.protocol, 'https:');
    if (url.hostname === 'vrn-heritage.ru') {
      assert.equal(url.pathname, '/wp-content/themes/heritage/places_page/mainTemplate.php');
      assert.match(url.search, /^\?q=\d+$/);
      assert.match(url.hash, /^#:~:text=.+/);
    } else {
      assert.equal(url.hostname, 'riavrn.ru');
      assert.match(url.pathname, /^\/districts\/kalacheyevsky\/.+\/$/);
    }
  }
});

test('Одноимённые постройки в общей галерее имеют разные ориентиры', () => {
  const anchor = (id) => decodeURIComponent(new URL(stories[id].url).hash);
  assert.match(anchor('3630331002'), /западный флигель/);
  assert.match(anchor('3630331003'), /восточный флигель/);
  assert.ok(cards.get('3630331002').lon < cards.get('3630331001').lon);
  assert.ok(cards.get('3630331003').lon > cards.get('3630331001').lon);
  assert.match(anchor('3630343003'), /Вход в ледник/);
  assert.match(anchor('3630345000'), /1863/);
  assert.match(anchor('3600000481'), /первой половины ХХ века/);
  assert.match(anchor('3600035000'), /Здание казарм/);
});
