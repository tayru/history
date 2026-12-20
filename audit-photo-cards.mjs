// Called by verify-photo-audit.py after it checks the cache and the manifest.
// Use the built local atlas, substituting only the previously verified Commons previews.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const origin = 'http://127.0.0.1:4173';
const rows = JSON.parse(readFileSync(0, 'utf8'));
const cache = process.argv[2];
const registry = Object.assign({}, ...['photo-expansion', 'municipal-photos'].map(name =>
  JSON.parse(readFileSync(new URL('./data/empire/' + name + '.json', import.meta.url), 'utf8'))
));
const files = new Map();
for (const [region, id] of rows) {
  assert.match(id, /^\d{15}$/);
  assert.match(region, /^\d{2}$/);
  const photo = registry[id];
  assert.ok(photo, id);
  if (photo.preview) files.set(decodeURIComponent(photo.preview), id);
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const errors = [];
async function verify(width) {
  const page = await browser.newPage({ viewport: { width, height: 800 } });
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === origin) return route.continue();
    const id = files.get(decodeURIComponent(url.href.split('?')[0]));
    if (!id) return route.abort();
    const body = readFileSync(join(cache, id + '.jpg'));
    return route.fulfill({ contentType: body[0] === 137 ? 'image/png' : 'image/jpeg', body });
  });
  for (const [region, id] of rows) {
    const photo = registry[id];
    const expected = photo.preview || origin + '/municipal/' + id + '.jpg';
    try {
      await page.goto(origin + '/#region=' + region + '&object=' + id, { timeout: 10000 });
      await page.waitForFunction(url => {
        const image = document.querySelector('.recordSheet img');
        return image?.naturalWidth > 0 &&
          decodeURIComponent(image.currentSrc.split('?')[0]) === decodeURIComponent(url);
      }, expected, { timeout: 5000 });
      const sheet = page.locator('.recordSheet').first();
      const button = sheet.locator('.photoTerms button').first();
      if (await button.getAttribute('aria-expanded') === 'false') await button.evaluate(b => b.click());
      await sheet.locator('.photoDisclosure').first().waitFor({ state: 'attached', timeout: 2500 });
      const problems = await sheet.evaluate((card, p) => {
        const clean = text => text.replace(/\s+/g, ' ').trim();
        const text = clean(card.innerText);
        const normalized = url => new URL(url).href.replace(/\/$/, '');
        const hrefs = [...card.querySelectorAll('a')].map(a => normalized(a.href));
        return [
          ...[p.author, p.changes, p.depictedPart].filter(s => s && !text.includes(clean(s))),
          ...[p.source, p.licenseUrl || p.terms].filter(url => !hrefs.includes(normalized(url))),
          ...(card.scrollWidth > card.clientWidth + 2 ? ['horizontal overflow'] : []),
        ];
      }, photo);
      assert.deepEqual(problems, []);
    } catch (e) {
      errors.push(width + 'px ' + id + ' ' + e.message.slice(0, 200));
      if (errors.length >= 10) break;
    }
  }
  await page.close();
}
try {
  await Promise.all([360, 1280].map(verify));
  assert.deepEqual(errors, []);
  console.log('Проверено карточек на каждой ширине —', rows.length);
} finally {
  await browser.close();
}
