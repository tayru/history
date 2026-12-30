import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';

const live = process.argv.includes('--live');
const checkCache = process.argv.includes('--cache');
if (checkCache && !live) throw Error('Для проверки кэша укажите --live --cache');
const root = readFileSync('dist/regional-site-path.txt', 'utf8').trim();
const url = 'https://denisbrudanin.ru/history/voronezh/';
const html = readFileSync(resolve(root, 'index.html'), 'utf8');
const archive = JSON.parse(html.split('id="data">')[1].split('</script>')[0]).archive;
const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const width of [1440, 360]) {
    const mobile = width === 360;
    const page = await browser.newPage({
      viewport: { width, height: mobile ? 740 : 900 },
      hasTouch: mobile, serviceWorkers: 'block',
    });
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    if (!live) await page.route('**/*', (route) => {
      const href = route.request().url();
      if (!href.startsWith(url)) return route.abort();
      const path = resolve(root, decodeURIComponent(href.slice(url.length).split('?')[0]) || 'index.html');
      if (!path.startsWith(root + sep)) return route.abort();
      return route.fulfill({ path }).catch(() => route.abort());
    });
    const response = await page.goto(live ? new URL('../', url).href : url, { waitUntil: 'domcontentloaded' });
    assert.equal(response.url(), url);
    assert.ok((await response.text()) === html, 'Unexpected published HTML');
    if (checkCache) {
      // Real HTTP requests only. Playwright routing disables the browser cache.
      for (const address of [url, url + 'index.html']) {
        const head = await page.request.head(address);
        assert.equal(head.status(), 200);
        const { etag, 'cache-control': policy } = head.headers();
        assert.match(policy || '', /(?:^|,)\s*no-cache\s*(?:,|$)/i, address);
        assert.ok(etag, 'Missing ETag for ' + address);
        const conditional = value => page.request.head(address, { headers: { 'If-None-Match': value } });
        assert.equal((await conditional('"stale-atlas-version"')).status(), 200);
        assert.equal((await conditional(etag)).status(), 304);
      }
    }
    if (live && !mobile) {
      const data = await page.request.get(new URL(archive, url).href);
      assert.ok(data.ok() && (await data.body()).equals(readFileSync(resolve(root, 'voronezh.gz'))));
    }
    const hit = (selector) => mobile ? page.tap(selector) : page.click(selector);
    await page.waitForSelector('#atlasPlans');
    assert.ok(await page.isVisible('#mapKey'));
    assert.equal(await page.locator('#streetNames, .layerMenu').count(), 0);
    await hit('#atlasPlans');
    for (const year of [1910, 1871]) {
      const choice = '#plans [data-plan="' + year + '"]';
      await hit(choice);
      assert.ok(await page.isVisible('#plans'));
      assert.equal(await page.getAttribute(choice, 'aria-pressed'), 'true');
    }
    if (!mobile) {
      await page.waitForSelector('#home:enabled');
      await page.mouse.move(550, 350);
      await page.mouse.down();
      await page.mouse.move(420, 400, { steps: 6 });
      await page.mouse.up();
      assert.ok(await page.isVisible('#plans'));
      await hit('#plus');
      assert.ok(await page.isVisible('#plans'));
    }
    await hit('#planClose');
    assert.ok(!(await page.isVisible('#plans')));
    assert.deepEqual(errors, []);
    console.log(live ? 'live' : 'local', width, archive, 'OK');
    await page.close();
  }
} finally {
  await browser.close();
}
