import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nationalLayer } from '../src/nationalLayer.mjs';
import { inflateRawSync } from 'node:zlib';
import { readFileSync } from 'node:fs';

function setup(t) {
  const imgs = [],
    draws = [],
    statuses = [],
    cache = new Map();
  const original = globalThis.Image;
  globalThis.Image = class {
    constructor() {
      imgs.push(this);
    }
    removeAttribute() {
      this.stopped = true;
    }
    succeed() {
      this.naturalWidth = 256;
      this.onload();
    }
  };
  const layer = nationalLayer(
    () => {},
    (s) => statuses.push(s),
    () => draws.push('local'),
    cache
  );
  const ctx = { drawImage: (...args) => draws.push(args) };
  function paint(z = 8, x = 2048, y = 2048, w = 100, h = 100) {
    draws.length = 0;
    layer.paint(ctx, w, h, x, y, 2 ** z / 4096);
  }
  t.after(() => {
    layer.destroy();
    globalThis.Image = original;
  });
  return { imgs, draws, statuses, layer, paint, cache, ctx };
}
test('Cold start, zoom in/out and parent projection', async (t) => {
  const { paint, imgs, draws, statuses } = setup(t);
  paint();
  assert.deepEqual(draws, ['local']);
  assert.equal(imgs.length, 1);
  imgs[0].succeed();
  paint();
  assert.deepEqual(draws[0].slice(1), [-78, -78, 256.5, 256.5]);
  assert.equal(statuses.at(-1).loading, false);
  paint(9);
  assert.equal(draws.length, 1);
  assert.equal(draws[0][0], imgs[0]);
  assert.deepEqual(draws[0].slice(1), [-206, -206, 512.5, 512.5]);
  paint(8);
  paint(7);
  assert.ok(draws.some((d) => d[0] === imgs[0]));
  await new Promise((resolve) => setTimeout(resolve, 135));
  paint(7);
  assert.ok(imgs.length > 1);
});
test('Timeout and retry, stale callbacks and disposal', (t) => {
  const { paint, imgs, statuses, layer } = setup(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  paint();
  const stale = imgs[0].onload;
  t.mock.timers.tick(12001);
  paint();
  assert.equal(statuses.at(-1).failed, true);
  assert.equal(imgs[0].stopped, true);
  layer.retry();
  paint();
  assert.equal(imgs.length, 2);
  stale();
  paint();
  assert.equal(statuses.at(-1).loading, true);
  imgs[1].onerror();
  paint();
  assert.equal(statuses.at(-1).failed, true);
  layer.retry();
  paint();
  imgs[2].succeed();
  paint();
  assert.deepEqual(statuses.at(-1), { failed: false, loading: false });
});
test('Fast panning limits concurrent requests and cancels obsolete loads', (t) => {
  const { paint, imgs, layer } = setup(t);
  paint(9, 2048, 2048, 1322, 833);
  assert.equal(imgs.length, 6);
  paint(12, 18000, 18000);
  assert.ok(imgs.every((img) => img.stopped));
  layer.destroy();
});
test('Overview contains land, water, rivers and localised city coordinates', () => {
  const [paths, labels] = JSON.parse(
    inflateRawSync(Buffer.from(JSON.parse(readFileSync('src/natural-earth.json')), 'base64'))
  );
  assert.equal(paths.length, 4);
  assert.ok(paths.every((path) => /^M[0-9 -]+l/.test(path) && !path.includes('NaN')));
  const [x, y] = labels.find((c) => c[2] === 'Воронеж');
  assert.ok(Math.abs(x - 155 * 4096 - 3616) < 110 && Math.abs(y - 83 * 4096 - 7957) < 110);
});
test('Pan starts visible requests immediately and drains the queue between frames', (t) => {
  const { paint, imgs } = setup(t);
  paint();
  imgs[0].succeed();
  paint(8, 32000, 2048, 1200, 800);
  assert.equal(imgs.length, 7);
  imgs[1].succeed();
  assert.equal(imgs.length, 8);
});
test('Zoom keeps a visible loading parent without blocking detail requests', (t) => {
  const { paint, imgs, draws } = setup(t);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  paint();
  paint(9);
  assert.ok(!imgs[0].stopped);
  t.mock.timers.tick(60);
  paint(9);
  assert.ok(imgs.length > 1);
  imgs[0].succeed();
  paint(9);
  assert.equal(draws.length, 1);
  assert.equal(draws[0][0], imgs[0]);
});
test('Failed visible tile is retried on reconnect and listeners are removed on destroy', (t) => {
  const events = new EventTarget();
  const prior = [globalThis.addEventListener, globalThis.removeEventListener];
  globalThis.addEventListener = events.addEventListener.bind(events);
  globalThis.removeEventListener = events.removeEventListener.bind(events);
  t.after(() => {
    [globalThis.addEventListener, globalThis.removeEventListener] = prior;
  });
  const { paint, imgs, layer, statuses } = setup(t);
  paint();
  imgs[0].onerror();
  paint();
  assert.equal(statuses.at(-1).failed, true);
  events.dispatchEvent(new Event('online'));
  paint();
  assert.equal(imgs.length, 2);
  imgs[1].succeed();
  paint();
  assert.deepEqual(statuses.at(-1), { loading: false, failed: false });
  layer.destroy();
  events.dispatchEvent(new Event('online'));
  assert.equal(imgs.length, 2);
});

test('Direct jumps request detail immediately and retain centre priority', (t) => {
  const { paint, imgs, layer, ctx } = setup(t);
  paint();
  imgs[0].succeed();
  layer.paint(ctx, 800, 600, 2048, 2048, 4, true);
  assert.equal(imgs.length, 7);
  assert.ok(imgs.slice(1).every((img) => img.src.includes('/14/')));
});
