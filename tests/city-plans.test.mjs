import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

async function openAtlas(t) {
  const browser = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 320, height: 596 } });
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://atlas.test') return route.abort();
    return route.fulfill({ path: 'dist/web/' + (url.pathname.slice(1) || 'index.html') });
  });
  return page;
}

test('Прямая ссылка на план Воронежа сохраняет сравнение и поддерживает клавиатуру', async (t) => {
  const page = await openAtlas(t);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (url) => (window.copiedPlan = url) },
    });
  });
  await page.goto('https://atlas.test/?plans=1910&blend=split&amount=35');
  await page.waitForSelector('.curtain');
  const slider = page.locator('#opacity');
  const year = page.locator('.planBar .planChoices select');
  assert.equal(await year.inputValue(), '1910');
  assert.equal(await slider.inputValue(), '35');
  await slider.press('ArrowRight');
  assert.equal(await slider.inputValue(), '36');
  const divider = page.getByRole('slider', { name: 'Шторка исторической карты' });
  assert.equal(await divider.inputValue(), '36');
  await divider.press('ArrowLeft');
  assert.equal(await slider.inputValue(), '35');
  const box = await divider.boundingBox();
  await page.mouse.move(box.x + box.width * 0.35, box.y + box.height * 0.32);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.32, { steps: 6 });
  await page.mouse.up();
  assert.ok(Math.abs(Number(await slider.inputValue()) - 60) <= 1);
  await divider.press('End');
  assert.equal(await slider.inputValue(), '100');
  const grip = await page.locator('.curtain span').boundingBox();
  assert.ok(grip.x + grip.width <= box.x + box.width + 1);
  await page.click('.planReset');
  assert.equal(await slider.inputValue(), '50');
  const second = page.getByLabel('План справа');
  await second.selectOption('1871');
  assert.equal(await second.inputValue(), '1871');
  assert.equal(await second.locator('[value="1910"]').count(), 0);
  assert.ok(await page.locator('#timebar').evaluate((node) => node.scrollWidth <= node.clientWidth + 1));
  await page.click('#mapActions .shareLink');
  const pairUrl = await page.evaluate(() => window.copiedPlan);
  assert.equal(pairUrl, 'https://atlas.test/?plans=1910&blend=split&amount=50&right=1871');
  await page.goto(pairUrl);
  await page.waitForSelector('.curtain');
  assert.equal(await second.inputValue(), '1871');
  assert.equal(await year.inputValue(), '1910');
  await page.selectOption('.planCompare', 'fade');
  assert.equal(await slider.inputValue(), '72');
  await slider.fill('45');
  await year.selectOption('1871');
  await page.click('#mapActions .shareLink');
  const copied = await page.evaluate(() => window.copiedPlan);
  assert.equal(copied, 'https://atlas.test/?plans=1871&blend=fade&amount=45');
  await page.goto(copied);
  assert.equal(await year.inputValue(), '1871');
  assert.equal(await slider.inputValue(), '45');
  await page.click('.planReset');
  assert.equal(await slider.inputValue(), '72');
  for (const width of [320, 360, 810, 1280]) {
    await page.setViewportSize({ width, height: 640 });
    assert.ok((await slider.boundingBox()).width >= 100, 'ширина ползунка на экране ' + width);
    assert.ok(await page.locator('.planBar').evaluate((n) => n.scrollWidth <= n.clientWidth));
  }
  await page.click('#layers');
  assert.equal(await page.evaluate(() => document.activeElement.dataset.plan), '1871');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'layers');
});

test('Шторка доступна только для проверенных кадров и сохраняет подписи', async (t) => {
  const page = await openAtlas(t);
  await page.goto('https://atlas.test/#place=3600075000');
  await page.click('.recordNav [data-section=photos]');
  const captions = page.locator('.thenNow figcaption');
  const credits = await captions.allTextContents();
  assert.equal(credits.length, 2);
  await page.click('.photoWipe > button');
  const divider = page.getByRole('slider', { name: 'Граница между снимками' });
  await divider.press('ArrowRight');
  assert.equal(await divider.inputValue(), '51');
  assert.deepEqual(await captions.allTextContents(), credits);
  await page.click('.photoWipe > button');
  assert.equal(await page.locator('.thenNow img').count(), 2);
  await page.goto('https://atlas.test/#place=3600252000');
  await page.click('.recordNav [data-section=photos]');
  await page.waitForSelector('.thenNow');
  assert.equal(await page.locator('.photoWipe').count(), 0);
});
