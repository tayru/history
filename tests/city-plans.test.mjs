import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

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

test('Семь карт включаются сразу, полные оригиналы доступны без предварительной загрузки', async (t) => {
  const page = await openAtlas(t);
  await page.setViewportSize({ width: 1280, height: 800 });
  const scans = [];
  page.on('request', (request) => {
    if (request.url().includes('/plan-originals/')) scans.push(request.url());
  });
  const { evidence } = JSON.parse(readFileSync('data/source-audit.json', 'utf8'));
  const years = [1760, 1773, 1774, 1866, 1871, 1910, 1989];
  await page.goto('https://atlas.test/?plans=all');
  await page.waitForSelector('#plans [data-plan]');
  assert.deepEqual(await page.locator('#plans [data-plan]').evaluateAll(
    (rows) => rows.map((button) => Number(button.dataset.plan))
  ), years);
  const selected = page.getByLabel('Год наложения');
  for (const year of years) {
    await page.click('[data-plan="' + year + '"]');
    assert.equal(await selected.inputValue(), String(year));
    assert.equal(await page.locator('.sheetDialog, iframe').count(), 0);
    await page.waitForSelector('#home:enabled');
  }
  assert.deepEqual(scans, []);
  for (const year of years) {
    const row = page.locator('.planRow').filter({ has: page.locator('[data-plan="' + year + '"]') });
    const link = row.locator('a.planDownload[download]');
    assert.match(await link.getAttribute('download'), new RegExp('^voronezh-' + year));
    const file = await link.getAttribute('href');
    assert.match(file, /^(plan-originals\/)?[0-9]{4}\.jpg$/);
    const bytes = readFileSync('dist/web/' + file);
    const proof = evidence.find((item) => item.file === year + '.jpg');
    assert.equal(createHash('sha1').update(bytes).digest('hex'), proof.originalSha1);
  }
});

test('Список карт оставляет место для сравнения и остаётся открыт при смене года', async (t) => {
  const page = await openAtlas(t);
  await page.goto('https://atlas.test/?plans=1871');
  await page.click('#layers');
  for (const width of [320, 390, 880, 1024, 1440]) {
    await page.setViewportSize({ width, height: 620 });
    await page.click(width % 3 ? '[data-plan="1910"]' : '[data-plan="1871"]');
    await page.waitForFunction(() => {
      const menu = document.querySelector('#plans').getBoundingClientRect();
      return menu.height > 0 && menu.bottom < document.querySelector('#timebar').getBoundingClientRect().top;
    });
    assert.equal(await page.locator('#pins img').count(), 0);
    assert.equal(await page.locator('#sheetFull').count(), 0);
  }
  await page.click('#hidePins');
  await page.waitForSelector('#pins img');
  await page.click('#hidePins');
  await page.waitForSelector('.planBar');
});

test('Панель планов закрывается только явно или при выходе из карт', async (t) => {
  const page = await openAtlas(t);
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('https://atlas.test/?plans=1871&blend=split');
  await page.waitForSelector('#home:enabled');
  await page.click('#layers');
  const panel = page.locator('#plans');
  const toggle = page.locator('#layers');
  const stillOpen = async () => {
    assert.equal(await panel.isVisible(), true);
    assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  };
  await page.mouse.move(420, 350);
  await page.mouse.down();
  await page.mouse.move(290, 420, { steps: 6 });
  await page.mouse.up();
  await stillOpen();
  await page.mouse.wheel(0, -120);
  await page.click('#plus');
  await page.click('#home');
  await stillOpen();
  const grip = await page.locator('.curtain span').boundingBox();
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(380, grip.y + grip.height / 2, { steps: 4 });
  await page.mouse.up();
  assert.ok(Number(await page.inputValue('#opacity')) < 40);
  await stillOpen();
  await page.click('#planClose');
  assert.equal(await panel.isVisible(), false);
  await toggle.click();
  await toggle.click();
  assert.equal(await panel.isVisible(), false);
  await toggle.click();
  await page.click('.backAtlas');
  await panel.waitFor({ state: 'hidden' });
});

test('Шторка использует готовую основу до изменения положения карты', async (t) => {
  const page = await openAtlas(t);
  await page.goto('https://atlas.test/?plans=1871&blend=split');
  await page.waitForSelector('#home:enabled');
  // The sheet enables Home before the last base tiles arrive. A tile arrival
  // legitimately invalidates the backdrop, unlike a slider-only change.
  await page.waitForLoadState('networkidle');
  await page.evaluate(() => {
    const ctx = document.querySelector('#canvas').getContext('2d');
    const stroke = ctx.stroke.bind(ctx);
    window.lines = 0;
    ctx.stroke = (...args) => {
      window.lines++;
      return stroke(...args);
    };
  });
  const slider = page.locator('#opacity');
  const paint = () => page.evaluate(() =>
    new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(window.lines))))
  );
  await slider.fill('35');
  assert.ok((await paint()) > 0);
  const first = await page.locator('#canvas').evaluate((cv) => cv.toDataURL());
  await page.evaluate(() => (window.lines = 0));
  await slider.fill('80');
  assert.equal(await paint(), 0);
  assert.ok(await page.locator('#canvas').evaluate((cv, before) => cv.toDataURL() !== before, first));
  // A tile refresh and a slider input can occur before the very same paint.
  // Exercise both callback orders. The next slider-only frame must use the new base.
  for (const refreshFirst of [true, false]) {
    await slider.evaluate((el, first) => {
      window.lines = 0;
      const refresh = () => window.dispatchEvent(new Event('online'));
      if (first) refresh();
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, first ? '42' : '48');
      el.dispatchEvent(new Event('input', { bubbles: true }));
      if (!first) queueMicrotask(refresh);
    }, refreshFirst);
    assert.ok((await paint()) > 0);
    await page.evaluate(() => (window.lines = 0));
    await slider.fill('80');
    assert.equal(await paint(), 0);
  }
  await page.locator('#canvas').press('ArrowRight');
  assert.ok((await paint()) > 0);
  await slider.fill('35');
  await paint();
  assert.ok(await page.locator('#canvas').evaluate((cv, before) => cv.toDataURL() !== before, first));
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

test('Ссылка на электротранспорт сохраняет выбранную сеть, выход убирает только параметры плана', async (t) => {
  const page = await openAtlas(t);
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async url => { window.copiedPlan = url; } },
  }));
  await page.goto('https://atlas.test/?plans=1989&tram=invalid');
  const buttons = page.locator('.tramSwitch button');
  await buttons.first().waitFor();
  assert.equal(await page.locator('.tramSwitch [aria-pressed=true]').count(), 2);
  await buttons.first().click();
  await page.click('#mapActions .shareLink');
  const url = await page.evaluate(() => window.copiedPlan);
  assert.equal(new URL(url).searchParams.get('tram'), 'trolley');
  await page.goto(url + '&from=post');
  await buttons.first().waitFor();
  assert.deepEqual(await page.locator('.tramSwitch [aria-pressed=true]').allTextContents(), ['Троллейбус']);
  await page.click('.backAtlas');
  await page.waitForURL('https://atlas.test/?from=post');
});

test('Выбор фото и десятилетия поверх плана сохраняет наложение', async (t) => {
  const page = await openAtlas(t);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('https://atlas.test/#voronezh');
  await page.click('#atlasStories');
  await page.click('#layers');
  await page.click('[data-plan="1910"]');
  await page.click('#hidePins');
  await page.click('#rail [data-period="1"]');
  await page.waitForSelector('.pin:visible');
  assert.equal(await page.innerText('#planLabel'), 'План 1910');
  assert.ok(await page.isVisible('#plans'));
  await page.click('#hidePins');
  assert.equal(await page.inputValue('.planChoices select'), '1910');
});

test('Зависшая загрузка каталога и повреждённый архив допускают повторный запрос', async (t) => {
  const page = await openAtlas(t);
  await page.addInitScript(() => {
    const schedule = window.setTimeout;
    window.setTimeout = (fn, delay, ...args) =>
      schedule(fn, delay === 45000 && !sessionStorage.failed ? 150 : delay, ...args);
    const load = window.fetch;
    window.fetch = (url, opts) => {
      if (!String(url).includes('voronezh.gz')) return load(url, opts);
      if (!sessionStorage.failed) {
        sessionStorage.failed = 'timeout';
        return new Promise((_, reject) => opts.signal.addEventListener('abort', () => reject(opts.signal.reason)));
      }
      if (sessionStorage.failed === 'timeout') {
        sessionStorage.failed = 'corrupt';
        return Promise.resolve(new Response('{"history":{"catalog":[]},"region":{"catalog":[]},"research":{"dates":{}}}'));
      }
      return load(url, opts);
    };
  });
  await page.goto('https://atlas.test/#voronezh');
  const retry = page.getByRole('button', { name: 'Повторить', exact: true });
  await retry.click();
  await page.waitForFunction(() => sessionStorage.failed === 'corrupt');
  await retry.click();
  await page.waitForSelector('.placeRow');
  assert.equal(await page.locator('.pilotLoading').count(), 0);
});

test('При восстановлении сети атлас повторяет запрос и сохраняет выбранный план', async t => {
  const page = await openAtlas(t);
  await page.addInitScript(() => {
    const load = window.fetch;
    window.catalogueAttempts = 0;
    window.fetch = (url, opts) => {
      if (String(url).includes('voronezh.gz') && ++window.catalogueAttempts === 1) {
        Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
        window.dispatchEvent(new Event('offline'));
        return Promise.reject(new TypeError('offline'));
      }
      return load(url, opts);
    };
  });
  await page.goto('https://atlas.test/?plans=1910');
  await page.getByText('Нет сети.', { exact: false }).waitFor();
  await page.evaluate(() => {
    delete navigator.onLine;
    window.dispatchEvent(new Event('online'));
  });
  const year = page.locator('.planBar .planChoices select');
  assert.equal(await year.inputValue(), '1910');
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  assert.equal(await page.evaluate(() => window.catalogueAttempts), 2);
});
