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

test('Стрелки фотоисторий остаются под пальцем при смене места и прокрутке текста', async (t) => {
  const page = await mobile(t);
  await page.tap('#atlasStories');
  const frame = page.locator('#card .storyFrames button:last-child');
  const counter = page.locator('#card .foot > span');
  const center = async (control) => {
    const { x, y, width, height } = await control.boundingBox();
    return [x + width / 2, y + height / 2].map(Math.round);
  };
  const total = Number((await counter.innerText()).split(' из ')[1]);
  await page.addStyleTag({ content: '* { -webkit-text-size-adjust: 125% !important }' });
  let position = 1;
  for (const [width, height] of [[1920, 920], [320, 568], [568, 320], [320, 480]]) {
    await page.setViewportSize({ width, height });
    const forward = position === 1;
    const arrow = page.locator(forward ? '#card [data-action=next]' : '#card [data-action=prev]');
    const target = await center(arrow);
    let frameTarget;
    for (let i = 0; i < 13; i++) {
      if (await frame.isVisible()) {
        frameTarget ??= await center(frame);
        assert.deepEqual(await center(frame), frameTarget);
      }
      await page.locator('#card .copy').evaluate(el => { el.scrollTop = el.scrollHeight; });
      assert.deepEqual(await center(arrow), target);
      // A locator click would follow a moving button and mask this regression.
      await page.touchscreen.tap(...target);
      position = (position - 1 + (forward ? 1 : -1) + total) % total + 1;
      assert.match(await counter.innerText(), new RegExp('(?:^| )' + position + ' из ' + total + '$'));
      assert.equal(await page.locator('#card .copy').evaluate(el => el.scrollTop), 0);
    }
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

test('Просмотр фотографий отделяет свайп от масштаба и сохраняет выбранную обложку', async (t) => {
  const page = await mobile(t);
  await page.goto('https://atlas.test/#place=3600047000');
  await page.tap('.recordCover');
  const current = page.locator('.viewerPosition');
  const stage = page.locator('.viewerStage');
  const zoom = page.locator('.viewerZoom');
  const thumbs = page.locator('.viewerThumbs button');
  await page.waitForSelector('.viewerZoom:enabled');
  assert.equal(await thumbs.count(), 5);
  await thumbs.nth(1).tap();
  assert.match(await current.innerText(), /^2 из /);
  await stage.tap();
  assert.equal(await zoom.getAttribute('aria-pressed'), 'false');
  const client = await page.context().newCDPSession(page);
  const swipe = async () => {
    const { x, y, width, height } = await stage.boundingBox();
    for (let i = 0; i <= 6; i++) {
      await client.send('Input.dispatchTouchEvent', {
        type: i === 0 ? 'touchStart' : 'touchMove',
        touchPoints: [{ x: x + width * (0.8 - i / 10), y: y + height / 2 }],
      });
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await swipe();
  await page.waitForFunction(() => document.querySelector('.viewerPosition').innerText.startsWith('3 из'));
  assert.equal(await zoom.getAttribute('aria-pressed'), 'false');
  await zoom.tap();
  await page.waitForFunction(() => document.querySelector('.viewerStage').scrollLeft > 0);
  const start = await stage.evaluate(el => el.scrollLeft);
  await swipe();
  await page.waitForFunction(x => document.querySelector('.viewerStage').scrollLeft > x, start);
  assert.match(await current.innerText(), /^3 из /);
  assert.equal(await zoom.getAttribute('aria-pressed'), 'true');
  await zoom.tap();
  for (const [width, height] of [[320, 568], [375, 740], [844, 390], [568, 320]]) {
    await page.setViewportSize({ width, height });
    const fits = await page.evaluate(() => {
      const dialog = document.querySelector('#photoViewer');
      const controls = [...dialog.querySelectorAll('button')].filter(el => el.offsetHeight > 0);
      return dialog.scrollWidth <= innerWidth && dialog.scrollHeight <= innerHeight + 1 &&
        controls.every(el => {
          const {x, y, right, bottom} = el.getBoundingClientRect();
          return x >= 0 && y >= 0 && right <= innerWidth + 1 && bottom <= innerHeight + 1;
        });
    });
    assert.ok(fits, 'Кнопки за пределами экрана на ширине ' + width);
  }
  await page.tap('.viewerBar [aria-label="К карточке"]');
  await page.waitForSelector('#photoViewer', { state: 'detached' });
  assert.match(await page.innerText('.coverCount'), /^3 из /);
});

test('После повтора восстанавливаются снимок, миниатюра и номер обложки', async (t) => {
  const page = await mobile(t);
  await page.goto('https://atlas.test/#place=3600047000');
  await page.waitForSelector('.coverCount');
  const total = (await page.innerText('.coverCount')).split(' из ')[1];
  const photo = '**/domophoto/240721.jpg';
  await page.route(photo, route => route.abort());
  await page.tap('.recordCover');
  await page.tap('.viewerNext');
  await page.waitForSelector('.viewerMessage button');
  assert.ok(await page.isDisabled('.viewerZoom'));
  await page.waitForSelector('.viewerThumbs [aria-current] span');
  await page.unroute(photo);
  await page.tap('.viewerMessage button');
  await page.waitForSelector('.viewerZoom:enabled');
  await page.waitForFunction(() => document.querySelector('.viewerThumbs [aria-current] img')?.naturalWidth > 0);
  await page.tap('.viewerBar [aria-label="К карточке"]');
  await page.waitForSelector('#photoViewer', { state: 'detached' });
  assert.equal(await page.innerText('.coverCount'), '2 из ' + total);
  assert.match(await page.getAttribute('.recordCover img', 'src'), /240721[.]jpg$/);
});

test('Фотоархив загружает видимые снимки и возвращает к началу, пустой поиск можно исправить', async t => {
  const page = await mobile(t);
  await page.tap('header [data-nav=photos]');
  const gallery = page.locator('#gallery');
  await page.waitForFunction(() => document.querySelector('#grid img')?.naturalWidth > 0);
  assert.equal(await page.locator('#grid img').last().getAttribute('src'), null);
  await page.locator('#grid img').last().scrollIntoViewIfNeeded();
  await page.waitForFunction(() => [...document.querySelectorAll('#grid img')].at(-1)?.naturalWidth > 0);
  await page.tap('.archiveTop');
  assert.equal(await gallery.evaluate(el => el.scrollTop), 0);
  assert.equal(await page.evaluate(() => document.activeElement.id), 'heading');
  await page.tap('header [data-nav=atlas]');
  await page.fill('#rgQuery', 'несуществующееместо');
  await page.tap('.noPlaces button');
  assert.ok(await page.locator('#rgQuery').evaluate(el =>
    el === document.activeElement && !el.selectionStart && el.selectionEnd === el.value.length));
  await page.keyboard.type('3630028000');
  await page.waitForSelector('.placeDetails[data-rid="3630028000"]');
});

test('Метки вне экрана не загружают фото, управление картой не закрывает миниатюры', async t => {
  const page = await mobile(t);
  await page.tap('#atlasStories');
  await page.waitForSelector('.pin[aria-pressed=true] img[src]');
  const check = () => page.evaluate(() => {
    const controls = [...document.querySelectorAll('#mapActions,#mapView .tools,#card,#timebar')]
      .map(el => el.getBoundingClientRect());
    return [...document.querySelectorAll('.pin:not([hidden]):not(.dot) img')].every(img => {
      const r = img.getBoundingClientRect();
      return controls.every(b => r.right <= b.left || r.left >= b.right || r.bottom <= b.top || r.top >= b.bottom);
    });
  });
  assert.equal(await page.locator('.pin[hidden] img[src]').count(), 0);
  assert.ok(await check());
  await page.setViewportSize({ width: 844, height: 390 });
  await page.waitForFunction(() => document.getElementById('canvas').width >= 844);
  assert.ok(await check());
});

test('При возврате из карты фотоархив сохраняет место в ленте и страницу каталога', async t => {
  const page = await mobile(t);
  const photos = 'header [data-nav=photos]';
  await page.tap(photos);
  const gallery = page.locator('#gallery');
  const roundTrip = async () => {
    await gallery.evaluate(el => { el.scrollTop = 1800; });
    await page.tap('header [data-nav=atlas]');
    await page.tap(photos);
    assert.ok(Math.abs((await gallery.evaluate(el => el.scrollTop)) - 1800) <= 1);
    await page.tap('.archiveTop');
  };
  await roundTrip();
  await page.tap('#wikiTab');
  await page.tap('#wikiNext');
  const id = await page.locator('#wikiRows [data-openobj]').first().getAttribute('data-openobj');
  await roundTrip();
  assert.equal(await page.inputValue('#wikiPage'), '30');
  assert.equal(await page.locator('#wikiRows [data-openobj]').first().getAttribute('data-openobj'), id);
  await page.fill('#query', 'Воронеж');
  assert.equal(await page.inputValue('#wikiPage'), '0');
});

test('При повороте сохраняется край фото, стрелки переводят фокус на выбранную миниатюру', async t => {
  const page = await mobile(t);
  const size = (width, height) => page.setViewportSize({ width, height });
  await size(375, 740);
  await page.goto('https://atlas.test/#place=3600047000');
  await page.tap('.recordCover');
  await page.tap('.viewerZoom:enabled');
  const stage = page.locator('.viewerStage');
  await page.waitForFunction(() => document.querySelector('.viewerStage').scrollLeft > 0);
  await stage.evaluate(el => new Promise(resolve => {
    el.addEventListener('scroll', () => resolve(true), { once: true });
    el.scrollLeft = el.scrollWidth;
  }));
  await size(740, 375);
  await page.waitForFunction(() => document.querySelector('.viewerStage').scrollTop > 0);
  await size(375, 740);
  await page.waitForFunction(() => {
    const el = document.querySelector('.viewerStage');
    return el.clientWidth <= 375 && el.scrollLeft > 0 && el.scrollWidth - el.clientWidth - el.scrollLeft <= 1;
  });
  await page.keyboard.press('0');
  await page.locator('.viewerThumbs button').first().focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
  await page.waitForSelector('.viewerThumbs [aria-current]:focus');
  assert.match(await page.innerText('.viewerPosition'), /^7 из /);
  await page.waitForSelector('.viewerZoom:enabled');
  await page.keyboard.press('=');
  await page.waitForSelector('.viewerZoom[aria-pressed=true]:focus');
});

test('Назад и вперёд восстанавливают запрос, архивный снимок и карточку', async t => {
  const page = await mobile(t);
  const query = 'Каменный мост';
  await page.tap('#findAll');
  await page.fill('#fdQuery', query);
  for (const [label, selector] of [['Фотоархив', '#dialog'], ['Объекты', '.recordSheet']]) {
    await page.locator('.fdRow').filter({ hasText: label }).first().tap();
    await page.waitForSelector(selector);
    await page.goBack();
    assert.equal(await page.inputValue('#fdQuery'), query);
    await page.goForward();
    await page.waitForSelector(selector);
    await page.goBack();
    await page.waitForSelector('#fdQuery');
  }
  await page.goBack();
  await page.locator('#finder').waitFor({ state: 'detached' });
  assert.equal(await page.locator('.placeRow').count() > 0, true);
  await page.goForward();
  assert.equal(await page.inputValue('#fdQuery'), query);
  await page.tap('#fdClose');
  await page.locator('#finder').waitFor({ state: 'detached' });
});

test('Загрузка одного снимка не сдвигает длинный заголовок', async t => {
  const page = await mobile(t);
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  await page.route('**/3600102000.jpg', async r => {
    await gate;
    return r.fallback();
  });
  await page.goto('https://atlas.test/#place=3600102000', { waitUntil: 'domcontentloaded' });
  const title = page.locator('#recordIntro h2').first();
  await page.waitForSelector('.recordCover img[data-loading]');
  const y = (await title.boundingBox()).y;
  release();
  await page.waitForFunction(() => document.querySelector('.recordCover img')?.naturalWidth > 0);
  assert.ok(Math.abs((await title.boundingBox()).y - y) < 1);
  for (const width of [320, 375, 430, 740]) {
    await page.setViewportSize({ width, height: width > 500 ? 375 : 640 });
    assert.ok(await title.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  }
});

test('При крупном тексте доступны фильтры, шапка и оба плана на узком экране', async t => {
  const page = await mobile(t);
  await page.addStyleTag({ content: '* { -webkit-text-size-adjust: 135% !important }' });
  await page.waitForFunction(() => document.querySelector('.brand').getBoundingClientRect().top >= 0);
  await page.setViewportSize({ width: 568, height: 320 });
  await page.tap('#atlasOptions');
  assert.equal(await page.locator('#atlasPages').evaluate(el => getComputedStyle(el).position), 'static');
  await page.tap('.filterDone');
  await page.setViewportSize({ width: 320, height: 568 });
  await page.tap('#atlasStories');
  await page.tap('#layers');
  await page.tap('[data-plan="1871"]');
  await page.selectOption('.planCompare', 'split');
  assert.ok(await page.locator('.planChoices').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  for (const selector of ['.planChoices select', '.secondPlan', '.viewSheet', '.leavePlan']) {
    assert.ok(await page.locator(selector).evaluate(el => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }), selector);
  }
  await page.selectOption('.planChoices select', '1910');
  assert.equal(await page.inputValue('.planChoices select'), '1910');
});

test('Шкала фотоархива прокручивается кнопками до обоих концов', async t => {
  const page = await mobile(t);
  await page.tap('[data-nav=photos]');
  for (const id of ['railNext', 'railPrev']) {
    const arrow = page.locator('#' + id);
    for (let i = 0; i < 16 && await arrow.isEnabled(); i++) {
      const before = await page.locator('#rail').evaluate(el => el.scrollLeft);
      await arrow.tap();
      // Scroll position changes before React commits the disabled state at either end.
      await page.waitForFunction(({ before, id }) => {
        const rail = document.querySelector('#rail');
        const edge = id === 'railNext'
          ? rail.scrollLeft + rail.clientWidth >= rail.scrollWidth - 2
          : rail.scrollLeft < 2;
        return rail.scrollLeft !== before && document.getElementById(id).disabled === edge;
      }, { before, id });
    }
    assert.ok(await arrow.isDisabled());
  }
});

test('Назад из увеличенного снимка возвращает к истории и затем в ту же ленту', async t => {
  const page = await mobile(t);
  await page.tap('[data-nav=photos]');
  await page.tap('#grid button');
  await page.tap('.storyDialog .viewer');
  await page.waitForSelector('#dialog.full');
  await page.goBack();
  await page.waitForSelector('.storyDialog .viewer');
  await page.goBack();
  await page.locator('dialog[open]').waitFor({ state: 'detached' });
  assert.equal(await page.locator('#gallery').isVisible(), true);
  await page.goForward();
  await page.waitForSelector('.storyDialog .viewer');
  await page.goForward();
  await page.waitForSelector('#dialog.full');
  await page.tap('#dialog.full .close');
  await page.waitForSelector('.storyDialog .viewer');
  await page.tap('.storyDialog .close');
  await page.locator('dialog[open]').waitFor({ state: 'detached' });
  assert.equal(await page.locator('#gallery').isVisible(), true);
});
