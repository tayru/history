import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

async function mobile(t) {
  const browser = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  const page = await browser.newPage({
    viewport: { width: 320, height: 568 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: 'reduce',
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  t.after(() => assert.deepEqual(errors, []));
  page.setDefaultTimeout(8000);
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://atlas.test') return route.abort();
    return route.fulfill({ path: 'dist/web/' + (url.pathname.slice(1) || 'index.html') });
  });
  await page.goto('https://atlas.test/#voronezh');
  await page.waitForSelector('.placeRow');
  await page.evaluate(() => document.fonts.ready);
  return page;
}

test('На телефоне можно вернуться с полной карты, закрыть фильтры и продолжить с того же результата', async (t) => {
  const page = await mobile(t);
  await page.addStyleTag({ content: '* { -webkit-text-size-adjust: 125% !important }' });
  const region = page.locator('#region');
  const offset = () => region.evaluate((el) => el.scrollTop);
  await page.tap('#atlasOptions');
  await page.waitForSelector('.mobileJump[aria-controls="rgScene"]');
  await page.tap('.filterDone');
  await page.waitForFunction(() => document.querySelector('#region').scrollTop === 0);
  await page.tap('#toggleMap');
  await page.tap('#rgZoomIn');
  await page.waitForSelector('#placesHere:visible');
  await page.tap('#listReturn');
  await page.waitForSelector('.mobileJump[aria-controls="rgScene"]');
  await page.tap('#rgQuery');
  await page.fill('#rgQuery', 'Петровский');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.activeElement.id !== 'rgQuery');
  // Playwright's locator.tap() scrolls a sticky button back to its normal-flow
  // position first. Tap the visible control at its actual screen coordinates.
  const jump = async () => {
    const rect = await page.locator('.mobileJump').boundingBox();
    await page.touchscreen.tap(rect.x + rect.width / 2, rect.y + rect.height / 2);
  };
  const start = await offset();
  assert.ok(start >= (await page.locator('#rgScene').boundingBox()).height);
  await jump();
  await page.waitForSelector('.mobileJump[aria-controls="rgRows"]');
  assert.equal(await offset(), 0);
  assert.equal(await page.inputValue('#rgQuery'), 'Петровский');
  await jump();
  await page.waitForSelector('.mobileJump[aria-controls="rgScene"]');
  assert.ok(Math.abs((await offset()) - start) <= 1);
  await jump();
  await page.tap('#toggleMap');
  await page.tap('#atlasAll');
  await page.tap('#cityOnly');
  await page.tap('#rgZoomIn');
  await page.waitForSelector('#placesHere:visible');
  const visible = (await page.innerText('#placesHere')).split('·').pop().trim();
  await page.tap('#placesHere');
  await page.waitForSelector('.mobileJump[aria-controls="rgScene"]');
  assert.equal(await page.innerText('.selectionRow > span'), 'В начале списка · ' + visible);
});

test('Свайп по снимку сохраняет кадр, при повороте карточка и шкала не закрывают друг друга', async (t) => {
  const page = await mobile(t);
  await page.tap('#atlasStories');
  await page.tap('#card [data-action=expand]');
  const image = await page.locator('.oldReader > img').boundingBox();
  const cdp = await page.context().newCDPSession(page);
  for (let i = 0; i <= 6; i++) {
    await cdp.send('Input.dispatchTouchEvent', {
      type: i === 0 ? 'touchStart' : 'touchMove',
      touchPoints: [{ x: image.x + image.width * (0.8 - i / 10), y: image.y + image.height / 2 }],
    });
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.getByText('2 из 6', { exact: true }).waitFor();
  await page.tap('#dialog .close');
  await page.locator('.oldReader').waitFor({ state: 'detached' });
  assert.match(await page.innerText('#card .storyFrames'), /2\s*\/\s*6/);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.tap('#rail button:last-child');
  for (const [width, height] of [[568, 320], [844, 390], [915, 412], [375, 667], [320, 568]]) {
    await page.setViewportSize({ width, height });
    const fits = await page.evaluate(() => {
      const [card, bar, actions, tools] = ['#card', '#timebar', '.actionBar', '#mapView .tools'].map(
        (id) => document.querySelector(id).getBoundingClientRect()
      );
      return card.height > 100 && card.bottom <= bar.top && bar.bottom <= innerHeight &&
        actions.right <= tools.left && (actions.bottom <= card.top || actions.left >= card.right);
    });
    assert.ok(fits, 'Карта и панель на ширине ' + width);
    await page.waitForFunction(() => {
      const rail = document.querySelector('#rail');
      const highlighted = rail.querySelector('button[aria-pressed=true]').getBoundingClientRect();
      const bounds = rail.getBoundingClientRect();
      return highlighted.left >= bounds.left - 1 && highlighted.right <= bounds.right + 1;
    });
  }
});

test('Панель планов, сравнение и подпись карты помещаются между вырезом и нижней границей', async (t) => {
  const page = await mobile(t);
  await page.setViewportSize({ width: 844, height: 390 });
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setSafeAreaInsetsOverride', {
    insets: { left: 44, right: 44, top: 0, bottom: 21 },
  });
  await page.tap('#atlasPlans');
  await page.tap('[data-plan="1910"]');
  assert.equal(await page.inputValue('.planChoices select'), '1910');
  assert.ok(await page.isVisible('#plans'));
  await page.tap('#planClose');
  await page.selectOption('.planCompare', 'split');
  await page.waitForSelector('.curtain');
  const controls = await page.locator('#timebar').boundingBox();
  const credit = await page.locator('#mapView .credit').boundingBox();
  assert.ok(controls.x >= 44 && controls.x + controls.width <= 844 - 44);
  assert.ok(controls.y + controls.height <= credit.y);
  assert.ok(credit.y + credit.height <= 390 - 21);
  assert.ok((await page.locator('#opacity').boundingBox()).width > 70);
});

test('Фотоархив, карта и поиск открывают расширенный альбом и сохраняют десятилетие', async (t) => {
  const page = await mobile(t);
  await page.tap('nav [data-nav=photos]');
  await page.tap('[data-catalog=places]');
  const total = await page.locator('.tile').count();
  await page.tap('#rail [data-period="1"]');
  const count = await page.locator('.tile').count();
  assert.ok(count > 0 && count < total);
  await page.tap('#storyMap');
  await page.waitForSelector('#rail [data-period="1"][aria-pressed=true]');
  assert.equal(await page.locator('.pin').count(), count);
  await page.tap('#all');
  assert.equal(await page.locator('.pin').count(), total);
  await page.tap('nav [data-nav=photos]');
  await page.tap('[data-read^="record-"]');
  assert.match(await page.innerText('#card h2'), /Митрофановский монастырь/);
  await page.tap('nav [data-nav=photos]');
  await page.tap('[data-catalog=frames]');
  await page.tap('[data-read^="record-"]');
  await page.waitForSelector('.oldReader .photoTerms');
  assert.match(await page.innerText('.oldReader'), /1915/);
  await page.tap('#dialog .close');
  await page.tap('#findAll');
  await page.fill('#fdQuery', 'Митрофановский монастырь');
  await page.locator('.fdRow').filter({ hasText: 'Фотоархив' }).first().tap();
  await page.waitForSelector('.oldReader .photoTerms');
  await page.tap('#dialog .close');
  await page.waitForSelector('#fdQuery');
  assert.equal(await page.inputValue('#fdQuery'), 'Митрофановский монастырь');
});

test('Ошибка архивного снимка сохраняет подпись, выбор кадра и повторную загрузку', async (t) => {
  const page = await mobile(t);
  await page.route('**/10.jpg', route => route.abort());
  await page.tap('#atlasStories');
  await page.tap('#card [data-action=expand]');
  await page.waitForSelector('.oldReader .viewerMessage');
  const credit = await page.innerText('.oldReader .src');
  assert.match(credit, /Начало XX века/);
  await page.unroute('**/10.jpg');
  await page.tap('.oldReader .viewerMessage button');
  await page.waitForFunction(() => document.querySelector('.oldReader img')?.naturalWidth > 0);
  assert.equal(await page.innerText('.oldReader .src'), credit);
  assert.equal(await page.innerText('.oldReaderNav [aria-live]'), '1 из 6');
  await page.tap('.oldReader [aria-label="Следующий вид"]');
  assert.equal(await page.innerText('.oldReaderNav [aria-live]'), '2 из 6');
});
