// Run after building both web editions. Intercept every request before it leaves Chromium.
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { atlasRoot, voronezhRoot } from './pages.mjs';

const browser = await chromium.launch(
  process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
);
try {
  const page = await browser.newPage({ serviceWorkers: 'block' });
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.context().grantPermissions(['clipboard-write', 'clipboard-read'], {
    origin: new URL(atlasRoot).origin,
  });
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (!url.href.startsWith(atlasRoot)) return route.abort();
    const local = url.href.startsWith(voronezhRoot);
    const dir = path.resolve(local ? 'dist/voronezh' : 'dist/web');
    const base = new URL(local ? voronezhRoot : atlasRoot);
    let name = url.pathname.slice(base.pathname.length);
    if (!name || name.endsWith('/')) name += 'index.html';
    const file = path.resolve(dir, name);
    if (!file.startsWith(dir + path.sep) || !existsSync(file)) return route.abort();
    return route.fulfill({ path: file });
  });
  await page.goto(atlasRoot);
  await page.waitForSelector('#region.national #rgCanvas');
  await page.click('#regionPicker');
  await page.click('#openVoronezh');
  await page.waitForSelector('#cityOnly');
  assert.equal(page.url(), voronezhRoot);
  await page.click('header .shareLink');
  await page.waitForFunction(
    () => document.querySelector('.shareLink [role=status]').innerText.length > 0
  );
  const shared = new URL(await page.evaluate(() => navigator.clipboard.readText()));
  assert.equal(shared.origin + shared.pathname, voronezhRoot);
  assert.match(shared.hash, /^#vrn=51\.\d+,39\.\d+,\d+(?:\.\d+)?(?:&|$)/);
  await page.goBack();
  await page.waitForSelector('#region.national');
  assert.equal(page.url(), atlasRoot);
  // First link is a same-document navigation; the following links open a new document.
  for (const suffix of [
    '#voronezh',
    '#place=3640042000',
    '#old-voronezh',
    '#old-street=' + encodeURIComponent('малая-дворянская--улица-фридриха-энгельса'),
    shared.hash,
    '#street=prospekt-revolyutsii',
    '?plans=all',
  ]) {
    await page.goto(atlasRoot + suffix, { waitUntil: 'commit' });
    await page.waitForURL(voronezhRoot + (suffix === '#voronezh' ? '' : suffix), {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForSelector('#cityOnly', { state: 'attached' });
    console.log(suffix, page.url());
    if (suffix.startsWith('#old-street=')) await page.waitForSelector('.historicStreet [data-rid]');
    if (suffix.startsWith('#vrn=')) {
      await page.click('header .shareLink');
      await page.waitForFunction(() => document.querySelector('header .shareLink [role=status]').innerText);
      assert.equal(await page.evaluate(() => navigator.clipboard.readText()), shared.href);
    }
    if (suffix.startsWith('#place=')) {
      await page.waitForSelector('dialog[open] .recordSheet');
      await page.keyboard.press('Escape');
      await page.waitForURL(voronezhRoot);
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
