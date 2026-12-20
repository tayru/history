import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import history from '../data/history.json' with { type: 'json' };
import region from '../data/region.json' with { type: 'json' };
import regions from '../data/empire/index.json' with { type: 'json' };
import walks from '../data/city-walks.json' with { type: 'json' };
import pairs from '../data/city-pairs.json' with { type: 'json' };
import { mapLink, readRoute, regionName } from '../src/mapRoute.mjs';
import { readingPages } from '../pages.mjs';

test('Оглавление ведёт ко всем прогулкам и сравнениям, шапка общая для всех страниц', () => {
  const pages = readingPages({ history, region });
  const directory = pages.get('regions/index.html');
  assert.doesNotMatch(directory, /#voronezh/);
  assert.ok(directory.includes('href="../#region=all&amp;view=walks">Все прогулки</a>'));
  assert.ok(directory.includes('href="../#region=all&amp;view=compare">Тогда и сейчас</a>'));
  for (const [path, html] of pages) {
    if (!path.endsWith('.html')) continue;
    const root = path === 'regions/index.html' ? '../' : '../../';
    assert.ok(
      html.includes('<header><a href="' + root + '">Исторический атлас России</a></header>'),
      path
    );
    assert.doesNotMatch(html, /Исторический атлас Воронежа/);
    if (!path.startsWith('regions/')) assert.ok(html.includes('href="../../#voronezh"'), path);
  }
});

test('У каждого региона есть статическая страница и ссылки на свои объекты', () => {
  const pages = readingPages({ history, region });
  const directory = pages.get('regions/index.html');
  assert.equal(directory.match(/<li>/g).length, regions.length);
  for (const [id, , count] of regions) {
    const html = pages.get('regions/' + id + '/index.html');
    const file = new URL('../data/empire/' + id + '.gz', import.meta.url);
    const rows = new Set(JSON.parse(gunzipSync(readFileSync(file))).map(([key]) => key));
    assert.ok(directory.includes('href="' + id + '/"'));
    assert.ok(html.includes('href="../../' + mapLink({ id }) + '"'));
    assert.ok(html.includes(regionName(id)));
    assert.equal(html.includes('#voronezh'), id === '36');
    const hasView = (view) => html.includes('href="../../#region=' + id + '&amp;view=' + view + '"');
    assert.ok(hasView('photos'), id);
    assert.ok(hasView('timeline'), id);
    assert.equal(
      hasView('walks'),
      walks.some((walk) => walk.region === id),
      id
    );
    assert.equal(hasView('compare'), id === '36' || pairs.some((pair) => pair.region === id), id);
    assert.doesNotMatch(html, /<(img|script|iframe)\b/i);
    const links = [...html.matchAll(/href="\.\.\/\.\.\/(#region=[^"]+)"/g)]
      .map(([, hash]) => readRoute(hash.replaceAll('&amp;', '&')))
      .filter((route) => route.object);
    assert.ok(links.length <= 3 && (links.length > 0 || count === 0));
    for (const link of links) {
      assert.equal(link.id, id);
      assert.ok(rows.has(link.object));
    }
    if (!process.env.ATLAS_PUBLIC_URL) {
      assert.doesNotMatch(html, /rel="canonical"/);
      assert.doesNotMatch(pages.get('sitemap.xml'), /\/regions\//);
    }
  }
});

test('Публичный адрес атласа определяет canonical и sitemap новых страниц', async (t) => {
  const before = process.env.ATLAS_PUBLIC_URL;
  t.after(() => {
    if (before == null) delete process.env.ATLAS_PUBLIC_URL;
    else process.env.ATLAS_PUBLIC_URL = before;
  });
  process.env.ATLAS_PUBLIC_URL = 'https://atlas.example/maps';
  const { readingPages } = await import('../pages.mjs?public');
  const pages = readingPages({ history, region });
  assert.ok(
    pages
      .get('regions/36/index.html')
      .includes('<link rel="canonical" href="https://atlas.example/maps/regions/36/">')
  );
  assert.equal(pages.get('sitemap.xml').match(/\/regions\//g).length, regions.length + 1);
});
