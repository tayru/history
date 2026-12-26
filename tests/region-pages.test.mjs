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
import { readingPages, voronezhRoot } from '../pages.mjs';
import { normalizeRegionalRoute } from '../src/edition.mjs';

test('Воронежская сборка сохраняет местные страницы и не публикует другие регионы', () => {
  const pages = readingPages({ history, region }, { voronezhOnly: true });
  assert.ok(pages.has('places/kamenny-most/index.html'));
  assert.ok(pages.has('streets/bolshaya-dvoryanskaya/index.html'));
  for (const [path, content] of pages) {
    assert.ok(!path.startsWith('regions/'));
    assert.doesNotMatch(content, /#region=|\/regions\/|Исторический атлас России/);
    assert.doesNotMatch(content, /#voronezh/);
    if (path.endsWith('.html')) {
      assert.match(content, /Воронеж и область · Исторический атлас/);
      assert.ok(content.includes('<link rel="canonical" href="' + voronezhRoot + path.slice(0, -10) + '">'));
    }
    if (path === 'sitemap.xml') {
      const urls = Array.from(content.matchAll(/<loc>(.*?)<\/loc>/g), (m) => m[1]);
      assert.ok(urls.includes(voronezhRoot));
      assert.ok(urls.every((url) => url.startsWith(voronezhRoot)));
    }
  }
});

test('У Воронежа отдельный адрес, старый хеш убирается без лишнего шага назад', () => {
  for (const suffix of ['#voronezh', '?source=qr#voronezh', '#region=all', '#region=77&view=photos', '#region=36']) {
    const url = new URL(voronezhRoot + suffix);
    const before = url.pathname + url.search;
    normalizeRegionalRoute(url, { replaceState: (_, __, target) => { url.href = new URL(target, url).href; } });
    assert.equal(url.pathname + url.search + url.hash, before);
  }
  for (const suffix of ['', '?source=qr', '#place=3600047000', '#old-voronezh', '#about', '#rights', '?plans=all', '?plans=1871']) {
    normalizeRegionalRoute(new URL(voronezhRoot + suffix), { replaceState: assert.fail });
  }
});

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
  const local = readingPages({ history, region }, { voronezhOnly: true });
  assert.ok(local.get('sitemap.xml').includes('<loc>https://atlas.example/maps/voronezh/</loc>'));
  const pages = readingPages({ history, region });
  assert.ok(
    pages
      .get('regions/36/index.html')
      .includes('<link rel="canonical" href="https://atlas.example/maps/regions/36/">')
  );
  assert.equal(pages.get('sitemap.xml').match(/\/regions\//g).length, regions.length + 1);
});
