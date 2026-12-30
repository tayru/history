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

test('Упразднённые поселения сохраняют район и запрос, одноимённые посёлки не смешиваются', async (t) => {
  const page = await mobile(t);
  await page.tap('nav [data-nav=region]');
  await page.tap('[data-rg=local]');
  await page.selectOption('#rgArea', 'Терновский');
  await page.fill('#rgQuery', 'Утиновка');
  await page.tap('.removedLocalities');
  assert.equal(await page.inputValue('#rgArea'), 'Терновский');
  assert.equal(await page.inputValue('#rgQuery'), 'Утиновка');
  assert.equal(await page.inputValue('#rgKind'), 'Упразднение');
  assert.match(await page.innerText('#rgList'), /2 июля 1997/);
  assert.doesNotMatch(await page.innerText('#rgTitleNote'), /нумерация домов/);
  await page.tap('[data-rg=local]');
  await page.selectOption('#rgArea', 'Таловский');
  await page.waitForSelector('.rglocal');
  assert.match(await page.innerText('#rgList'), /Утиновка/);
  assert.equal(await page.locator('.removedLocalities').count(), 0);
});

test('На первом экране телефона карта занимает всё место до кнопок списка и фильтров', async t => {
  const page = await mobile(t);
  for (const [width, height] of [[320,568], [360,740], [390,844], [430,932], [844,390], [568,320]]) {
    await page.setViewportSize({width,height});
    await page.waitForFunction(() => document.getElementById('region').scrollTop === 0);
    const scene = await page.locator('#rgScene').boundingBox();
    assert.ok(scene.height >= height * 0.63, JSON.stringify({width,height,scene}));
    for (const selector of ['.mobileJump','#atlasOptions']) {
      const rect = await page.locator(selector).boundingBox();
      assert.ok(rect.y >= scene.y + scene.height - 1 && rect.y + rect.height <= height, selector);
    }
    const zoom = await page.locator('#rgScene .rgBtns').boundingBox();
    assert.ok(zoom.y >= scene.y && zoom.y + zoom.height <= scene.y + scene.height);
  }
});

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

test('Схема Чижовки меняет рубежи, сохраняет масштаб и выключается', async (t) => {
  const page = await mobile(t);
  await page.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype;
    const gradient = proto.createRadialGradient;
    const stroke = proto.stroke;
    const text = proto.fillText;
    window.diagram = { lines: [], washes: 0 };
    proto.createRadialGradient = function (...args) {
      if (this.canvas.id === 'canvas') window.diagram.washes++;
      return gradient.apply(this, args);
    };
    proto.stroke = function (...args) {
      if (this.canvas.id === 'canvas' && ['#af3025', '#20538c', '#553c69'].includes(this.strokeStyle))
        window.diagram.lines.push(this.strokeStyle);
      return stroke.apply(this, args);
    };
    proto.fillText = function (label, x, y, ...args) {
      if (label === 'ул. Веры Фигнер') window.diagram.position = [x,y];
      return text.call(this, label, x, y, ...args);
    };
  });
  await page.goto('https://atlas.test/?plans=front&episode=1942-09-15-start');
  await page.waitForFunction(() => window.diagram.washes >= 2);
  for (const key of ['1942-09-15','1942-09-16']) {
    await page.evaluate(() => { window.diagram = { lines: [], washes: 0 }; });
    // The Uryv entry also falls on 16 September. Jump directly to the comparable city front.
    if (key === '1942-09-16') await page.selectOption('.battleJump select', key);
    else await page.tap('.battleDates > button:last-child');
    await page.waitForURL(url => url.searchParams.get('episode') === key);
    await page.waitForFunction(() => window.diagram.lines.length >= 4);
    const state = await page.evaluate(() => window.diagram);
    assert.ok(state.lines.includes('#af3025') && state.lines.includes('#20538c'));
    assert.ok(state.washes >= 2);
  }
  await page.check('.battlePrevious input');
  await page.waitForFunction(() => window.diagram.lines.includes('#553c69'));
  const position = await page.evaluate(() => window.diagram.position);
  await page.evaluate(() => { window.diagram = { lines: [], washes: 0 }; });
  await page.tap('.frontKey');
  await page.waitForFunction(() => window.diagram.position);
  assert.deepEqual(await page.evaluate(() => window.diagram), { lines: [], washes: 0, position });
  await page.tap('.frontKey');
  await page.waitForFunction(() => window.diagram.washes >= 2);
  await page.tap('.battleDates > button:last-child');
  await page.waitForURL(url => url.searchParams.get('episode') === '1942-09-16-storozhevoe-don');
  assert.equal(await page.locator('.frontKey').count(), 0);
});

async function trackMapLabels(page) {
  await page.addInitScript(() => {
    const proto = CanvasRenderingContext2D.prototype;
    const original = proto.fillText;
    window.labels = {};
    proto.fillText = function (label, x, y, ...args) {
      if (this.canvas.id === 'canvas') window.labels[label] = [x, y];
      return original.call(this, label, x, y, ...args);
    };
  });
}

test('Хроника сохраняет масштаб соседних дат и разделяет близкие метки', async (t) => {
  const page = await mobile(t);
  await trackMapLabels(page);
  const open = key => page.goto('https://atlas.test/?plans=front&episode=' + key);
  const marker = () => page.evaluate(() => window.labels['Ротонда']);
  await open('1942-08-15');
  const water = page.locator('.battleWater input');
  await water.uncheck();
  await page.tap('.battleDates > button:last-child');
  await page.waitForURL(/episode=1942-08-15-grove$/);
  await page.tap('.battleDates > button:last-child');
  await page.waitForURL(/episode=1942-08-15-korotoyak$/);
  await page.tap('.battleDates > button:last-child');
  await page.waitForURL(/episode=1942-08-16-korotoyak$/);
  assert.equal(await water.count(), 0); // The city river plan does not cover Korotoyak.
  await page.tap('.battleDates > button:last-child');
  await page.waitForURL(/episode=1942-08-16$/);
  assert.equal(await water.isChecked(), false);
  await water.check();
  await open('1942-07-18');
  await page.waitForFunction(() => window.labels['Ротонда']);
  const initial = await marker();
  await page.tap('#plus');
  await page.waitForFunction(y => window.labels['Ротонда'][1] !== y, initial[1]);
  const zoomed = await marker();
  await page.evaluate(() => { window.labels = {}; window.handler = document.querySelector('#canvas').onpointerdown; });
  // Compare city views directly. There is now an intervening episode on the Don.
  await page.getByRole('combobox', { name: 'Выбрать эпизод хроники' }).selectOption('1942-07-19');
  await page.waitForURL(/episode=1942-07-19$/);
  await page.waitForFunction(() => window.labels['Ротонда']);
  assert.deepEqual(await marker(), zoomed);
  assert.ok(await page.evaluate(() => window.handler === document.querySelector('#canvas').onpointerdown));
  await page.tap('#home');
  await page.waitForFunction(y => window.labels['Ротонда'][1] === y, initial[1]);
  await open('1943-01-25-square');
  await page.waitForFunction(() => window.labels['Петровский сквер и ЮВЖД']);
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.waitForFunction(() => window.labels['Петровский сквер'] && window.labels['Управление ЮВЖД']);
});

test('Сводка и карточка Ротонды сохраняют контекст хроники', async (t) => {
  const page = await mobile(t);
  await page.goto('https://atlas.test/?plans=front&episode=1942-07-18');
  const source = await page.getAttribute('.battleBar article a', 'href');
  assert.match(decodeURIComponent(source), /#:~:text=На 08 ч 00 мин 18 июля 1942 г$/);
  await page.tap('.battlePlace');
  await page.waitForSelector('#dialog .close');
  assert.match(await page.innerText('#dialog'), /Ротонда/);
  await page.tap('#dialog .close');
  await page.waitForSelector('#dialog', { state: 'hidden' });
  assert.equal(await page.innerText('.battleBar h3'), 'От больницы до станции');
  assert.equal(new URL(page.url()).searchParams.get('episode'), '1942-07-18');
});

test('Хроника связывает бывшие поселения с картой и разделяет дату боя и выпуска сводки', async (t) => {
  const page = await mobile(t);
  await trackMapLabels(page);
  await page.goto('https://atlas.test/?plans=front&episode=1942-08-12');
  await page.waitForFunction(() => window.labels['Подклетное ≈'] && window.labels['Роща Фигурная ≈']);
  assert.match(await page.innerText('.battleBar article strong'), /12 августа 1942/);
  assert.match(decodeURIComponent(await page.getAttribute('.battleBar article a', 'href')), /13 августа 1942 г$/);
  await page.goto('https://atlas.test/?plans=front&episode=1942-07-04');
  await page.waitForFunction(() => window.labels['Кременчуг ≈']);
  await page.tap('.battlePlace');
  assert.equal(await page.innerText('dialog h2'), 'село Кременчуг');
  await page.tap('dialog .formerLocation button');
  await page.waitForSelector('.formerAtlas');
  assert.match(await page.innerText('#rgLegend'), /Кременчуг/);
});

test('Северные ориентиры 232-й дивизии помещаются над лентой и ведут к Стублищу', async (t) => {
  const page = await mobile(t);
  await page.setViewportSize({width: 320, height: 568});
  await trackMapLabels(page);
  await page.goto('https://atlas.test/?plans=front&episode=1942-10-11');
  for (const [key, labels] of [
    ['1942-07-03-don', ['Новоживотинное ≈', 'Малышево']],
    ['1942-07-05-don', ['Трушкино ≈', 'Старое Шилово']],
    ['1942-07-19-pontoons', ['Хвощеватка ≈', 'Панская Гвоздёвка ≈', 'Благовещенка ≈']],
    ['1942-07-31-don', ['Новоживотинное ≈', 'Ямное ≈', 'Новоподклетное ≈']],
    ['1942-08-12-gubarevo', ['Губарёво ≈']],
    ['1942-08-13-veduga', ['Губарёво ≈', 'Устье Ведуги ≈']],
    ['1942-11-04', ['Устье Ведуги ≈', 'Благовещенка ≈']],
    ['1942-11-06', ['Панская Гвоздёвка ≈']],
    ['1942-09-02-don', ['Айдарово ≈']],
    ['1942-09-13-don', ['Хвощеватка ≈']],
    ['1942-09-19-don', ['Губарёво ≈', 'Устье Ведуги ≈']],
    ['1942-10-11', ['Новоживотинное ≈', 'Моховатка ≈']],
    ['1942-10-11-don', ['Устье Ведуги ≈', 'Старые Семилуки ≈', 'Новоподклетное ≈']],
    ['1942-10-11-centre', ['Медовка ≈']],
    ['1942-10-11-reserve', ['Кулешовка ≈', 'Панская Гвоздёвка ≈', 'Устье Ведуги ≈']],
    ['1942-12-16-positions', ['Хвощеватка ≈', 'Панская Гвоздёвка ≈', 'Губарёво ≈']],
    ['1942-12-01', ['Стублище ≈', 'Ямное ≈', 'Новоподклетное ≈']],
  ]) {
    await page.selectOption('.battleJump select', key);
    await page.waitForFunction(names => {
      const top = document.querySelector('#canvas').getBoundingClientRect().top;
      const bottom = document.querySelector('.battleBar').getBoundingClientRect().top;
      return names.every(name => window.labels[name] && window.labels[name][1] > 12 && window.labels[name][1] + top + 13 <= bottom);
    }, labels);
    assert.match(await page.getAttribute('.battleBar article a', 'href'), /sibvo1941-1945\.ru.*#:~:text=/);
    if (key === '1942-09-19-don') assert.match(await page.innerText('.battlePlace'), /Братская могила в Губарёве/);
    if (key === '1942-10-11') assert.match(await page.innerText('.battlePlace'), /Усадьба Веневитиновых/);
  }
  await page.tap('.battlePlace');
  assert.equal(await page.innerText('dialog h2'), 'деревня Стублище');
  assert.match(await page.innerText('dialog'), /Струблище/);
});

test('Хроника у устья Воронежа отделяет бывший посёлок от места переправы', async (t) => {
  const page = await mobile(t);
  await trackMapLabels(page);
  for (const day of ['07','11']) {
    await page.goto('https://atlas.test/?plans=front&episode=1942-07-' + day + '-estuary');
    const item = page.locator('.battleBar article');
    await item.waitFor();
    assert.match(await item.innerText(), day === '07' ? /Яковлевки/ : /точное место неизвестно/);
    const names = day === '07' ? ['Семилуки ≈', 'Яковлевка ≈'] : ['Семилуки ≈'];
    await page.waitForFunction(names => {
      const top = document.querySelector('#canvas').getBoundingClientRect().top;
      const bottom = document.querySelector('.battleBar').getBoundingClientRect().top;
      return names.every(name => window.labels[name] && window.labels[name][1] + top + 13 <= bottom);
    }, names);
    assert.equal(await item.locator('a[href*="nashahistory.ru/node/5081"]').count(), 1);
    assert.equal(await item.locator('a[href$="nm37-2.jpg"]').count(), 1);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  }
});

test('Хроника переходит по месяцу и различает село, станцию и бывший посёлок Семилуки', async (t) => {
  const page = await mobile(t);
  await trackMapLabels(page);
  await page.goto('https://atlas.test/?plans=front&episode=1942-07-04');
  const jump = page.getByRole('combobox', { name: 'Выбрать эпизод хроники' });
  await jump.waitFor();
  assert.equal(await jump.locator('optgroup').count(), 7);
  assert.equal(await jump.locator('option').count(), await page.locator('.battleRail button').count());
  const active = page.locator('.battleRail button[tabindex="0"]');
  await page.tap('.battlePlay');
  for (const [key, label] of [['1942-07-20-don','Старые Семилуки ≈'], ['1942-09-04-rail','Ст. Семилуки ≈'], ['1942-07-07-estuary','Семилуки ≈']]) {
    await page.evaluate(() => { window.labels = {}; });
    await jump.selectOption(key);
    await page.waitForFunction(label => !!window.labels[label], label);
    assert.equal(new URL(page.url()).searchParams.get('episode'), key);
    assert.equal(await page.getAttribute('.battlePlay', 'aria-label'), 'Воспроизвести хронику');
    assert.equal(await active.getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('.battleBar article').evaluate(el => el.scrollTop), 0);
  }
  await active.press('End');
  assert.equal(await jump.inputValue(), '1943-01-25-flag');
  await active.press('Home');
  assert.equal(await jump.inputValue(), '1942-07-03-don');
  await active.press('ArrowRight');
  assert.equal(await jump.inputValue(), '1942-07-04-don');
  await active.press('ArrowRight');
  assert.equal(await jump.inputValue(), '1942-07-04');
  await active.press('ArrowRight');
  assert.equal(await jump.inputValue(), '1942-07-05');
});

test('Хроника различает станцию Воронеж-II, СХИ и два эпизода 4 января', async (t) => {
  const page = await mobile(t);
  await trackMapLabels(page);
  await page.goto('https://atlas.test/?plans=front&episode=1942-12-17');
  await page.waitForFunction(() => window.labels['Воронеж-II'] && window.labels['СХИ']);
  const jump = page.locator('.battleJump select');
  const title = page.locator('.battleBar h3');
  assert.match(await title.innerText(), /Воронеж-II/);
  await jump.selectOption('1943-01-04');
  assert.match(await title.innerText(), /бронепоездов/);
  await page.tap('.battleDates > button:last-child');
  assert.equal(await jump.inputValue(), '1943-01-04-plant');
  assert.match(await title.innerText(), /восстановления завода/);
  assert.equal(new URL(page.url()).searchParams.get('episode'), '1943-01-04-plant');
});

test('Хроника различает эпизоды одного дня и возвращает из карточки ориентира', async (t) => {
  const page = await mobile(t);
  const open = key => page.goto('https://atlas.test/?plans=front&episode=' + key);
  await open('1942-08-07-north');
  await page.waitForSelector('.battleRail');
  const dates = await page.locator('.battleRail button').evaluateAll(buttons => buttons.map(b => b.ariaLabel));
  assert.equal(new Set(dates).size, dates.length);
  assert.equal(await page.innerText('.battleBar h3'), 'Оборона северной окраины');
  for (const suffix of ['-storozhevoe', '-selyavnoe', '-korotoyak', '']) {
    await page.tap('.battleDates > button:last-child');
    await page.waitForURL(url => url.searchParams.get('episode') === '1942-08-07' + suffix);
  }
  assert.equal(await page.innerText('.battleBar h3'), 'Оборона левого берега');
  for (const [key, title] of [['1942-07-07', /Колокольня/], ['1942-12-14', /сельскохозяйственного института/i]]) {
    await open(key);
    await page.tap('.battlePlace');
    await page.waitForSelector('#dialog .close');
    assert.match(await page.innerText('#dialog'), title);
    await page.tap('#dialog .close');
    await page.waitForSelector('#dialog', { state: 'hidden' });
    assert.equal(new URL(page.url()).searchParams.get('episode'), key);
  }
});

test('«Малый Сатурн» сохраняет ориентиры при переходах по югу области', async t => {
  const page = await mobile(t);
  await trackMapLabels(page);
  await page.goto('https://atlas.test/?plans=front&episode=1942-12-12-don');
  await page.waitForFunction(() => window.labels['Дерезовка ≈']);
  assert.match(await page.innerText('.battleBar'), /12–14 декабря/);
  for (const [key, labels] of [
    ['1942-12-03-mamon', ['Верхний Мамон ≈']],
    ['1942-12-11-bezim', ['Красно-Ореховое ≈']],
    ['1942-12-16-saturn', ['Осетровка ≈']],
    ['1942-12-18-dubovikovka-goly', ['Дубовиковка ≈', 'хутор Голый ≈']],
    ['1942-12-17-filonovo', ['Гадючье ≈', 'Филоново ≈']],
    ['1942-12-17-pisar', ['Писаревка ≈', 'Твердохлебовка ≈']],
    ['1942-12-18-taly', ['Писаревка ≈', 'Талы ≈']],
    ['1942-12-18-shur', ['Шуриновка ≈', 'Радченское ≈']],
    ['1942-12-18-bog', ['Богучар ≈']],
    ['1942-12-19-bog', ['Дядин ≈', 'Богучар ≈', 'Дьяченково ≈']],
    ['1942-12-19-kalitva', ['Новая Калитва ≈', 'Кантемировка ≈']],
    ['1942-12-19-rail', ['Рудаевка ≈', 'Кантемировка ≈']],
    ['1942-12-19-road', ['Красногоровка ≈', 'Монастырщина ≈']],
    ['1942-12-19-columns', ['Абросимово ≈', 'Мёдово ≈', 'Каразеево ≈']],
    ['1942-12-19-krinitsa', ['Криница ≈', 'Хлебный ≈']],
    ['1942-12-20-khlebny', ['Хлебный ≈']],
  ]) {
    await page.selectOption('.battleJump select', key);
    await page.waitForFunction(names => {
      const top = document.querySelector('#canvas').getBoundingClientRect().top;
      const bottom = document.querySelector('.battleBar').getBoundingClientRect().top;
      return names.every(name => window.labels[name] && window.labels[name][1] > 12 && window.labels[name][1] + top + 13 <= bottom);
    }, labels);
    assert.equal(new URL(page.url()).searchParams.get('episode'), key);
  }
  await page.tap('.battlePlace');
  await page.waitForSelector('#dialog .close');
  assert.match(await page.innerText('#dialog'), /Хлебный/);
  await page.tap('#dialog .close');
  await page.selectOption('.battleJump select', '1942-12-19-rail');
  await page.tap('.battlePlace');
  await page.waitForSelector('#dialog .close');
  assert.match(await page.innerText('#dialog'), /Т-34/);
});

test('Бои на Дону привязаны к Петропавловке напротив Коротояка', async t => {
  const page = await mobile(t);
  await trackMapLabels(page);
  await page.goto('https://atlas.test/?plans=front&episode=1942-07-10-korotoyak');
  await page.waitForFunction(() => window.labels['Петропавловка ≈'] && window.labels['Коротояк ≈']);
  assert.match(await page.innerText('.battleBar article'), /Острогожского района/);
  await page.locator('.battleJump select').selectOption('1942-07-17-korotoyak');
  assert.match(await page.innerText('.battleBar article'), /сроки выполнения задачи/);
});

test('Январская хроника переключает область и город без потери ориентиров', async t => {
  const page = await mobile(t);
  await trackMapLabels(page);
  await page.goto('https://atlas.test/?plans=front&episode=1943-01-11');
  await page.waitForFunction(() => window.labels['Сторожевое Первое ≈']);
  const jump = page.locator('.battleJump select');
  for (const [key, labels] of [
    ['1943-01-11-staff', ['Бобров ≈']],
    ['1943-01-12', ['Селявное ≈', 'Урыв-Покровка ≈']],
    ['1943-01-13', ['Чижовка', 'Подгорное']],
    ['1943-01-13-bold', ['Урыв-Покровка ≈', 'Болдыревка ≈']],
    ['1943-01-13-devitsa', ['Девица ≈']],
    ['1943-01-14', ['Кантемировка ≈', 'Россошь ≈']],
    ['1943-01-14-rail', ['Пухово ≈']],
    ['1943-01-14-mastyugino', ['Сторожевое Первое ≈', 'Мастюгино ≈']],
    ['1943-01-14-potud', ['Солдатское ≈']],
    ['1943-01-15-yabl', ['Маслов Лог ≈', 'Яблочное ≈']],
    ['1943-01-15-rep', ['Скорицкое ≈', 'Фабрицкое ≈', 'Комсомолец ≈']],
    ['1943-01-18-ring', ['Костёнки ≈', 'Россошка ≈', 'Истобное ≈']],
    ['1943-01-19-west', ['Острогожск ≈']],
    ['1943-01-19-ski6', ['Бобров ≈', 'Давыдовка ≈']],
    ['1943-01-19-rail', ['Евдаково ≈', 'Вокзал']],
    ['1943-01-19-novo', ['Новопостояловка ≈']],
    ['1943-01-20-ski4', ['Коршево ≈', 'Верхний Икорец ≈']],
    ['1943-01-14-north', ['Сторожевое Первое ≈', 'Архангельское ≈', 'Костёнки ≈']],
    ['1943-01-23-hamlets', ['Парничный ≈', 'Перерывный ≈', 'Прокудино ≈']],
    ['1943-01-25-prokudino', ['Прокудино ≈']],
    ['1943-01-25-two', ['Перерывный ≈', 'Парничный ≈']],
    ['1943-01-20-counter', ['Прокудино ≈', 'Россошка ≈']],
    ['1943-01-19-rossoshka', ['Россошка ≈', 'Прокудино ≈', 'Кочетовка ≈']],
    ['1943-01-21-plan', ['Кулешовка ≈', 'Нижняя Ведуга ≈', 'Гремячье ≈']],
    ['1943-01-23-grove', ['Прокудино ≈']],
    ['1943-01-25-tanks', ['Кочетовка ≈', 'Семидесятное ≈']],
    ['1943-01-20-ski8', ['Дмитриевка ≈', 'Тресоруково ≈']],
    ['1943-01-15-night', ['Шрамовка ≈', 'пос. Копёнкина ≈']],
    ['1943-01-15-kalitva', ['Чёрная Калитва ≈']],
    ['1943-01-15-road', ['Автошкола ≈', 'Октябрьская площадь ≈']],
    ['1943-01-15-hq', ['Октябрьская площадь, 20']],
    ['1943-01-15-school', ['Школа № 3 ≈']],
    ['1943-01-15-river', ['Сухая Россошь ≈']],
    ['1943-01-15-station', ['Февральская улица ≈', 'Вокзал']],
    ['1943-01-15-airfield', ['Вокзал', 'Красный Пахарь ≈']],
    ['1943-01-16', ['Колокольня']],
    ['1943-01-20', ['Острогожск ≈']],
    ['1943-01-17', ['Станция Отрожка']],
  ]) {
    await page.evaluate(() => { window.labels = {}; });
    await jump.selectOption(key);
    await page.waitForFunction(names => {
      const top = document.querySelector('#canvas').getBoundingClientRect().top;
      const bottom = document.querySelector('.battleBar').getBoundingClientRect().top;
      return names.every(name => window.labels[name] && window.labels[name][1] > 12 && window.labels[name][1] + top + 13 <= bottom);
    }, labels);
    assert.match(await page.innerText('.battleJump strong'), /января 1943/);
    assert.equal(new URL(page.url()).searchParams.get('episode'), key);
    assert.ok(await page.isHidden('#cityRetry'));
    if (key === '1943-01-20-counter') {
      // Both labels must be outside the arrow from the northern hamlet.
      const distance = await page.evaluate(() => window.labels['Россошка ≈'][1] - window.labels['Прокудино ≈'][1]);
      assert.ok(distance > 95);
    }
    if (key === '1943-01-23-grove') {
      assert.deepEqual(await jump.locator('option[value^="1943-01-23"]').evaluateAll(list => list.map(o => o.value)),
        ['1943-01-23', '1943-01-23-hamlets', '1943-01-23-flanks', '1943-01-23-grove', '1943-01-23-shi']);
      await page.getByRole('button', { name: /хутор Прокудино/ }).tap();
      assert.equal(await page.innerText('dialog h2'), 'хутор Прокудино');
      await page.keyboard.press('Escape');
      await page.waitForSelector('dialog[open]', { state: 'hidden' });
    }
    if (key === '1943-01-15-airfield') {
      await page.getByRole('button', { name: /хутор Красный Пахарь/ }).tap();
      assert.equal(await page.innerText('dialog h2'), 'хутор Красный Пахарь');
      assert.match(await page.innerText('dialog'), /700 м/);
      await page.keyboard.press('Escape');
      await page.waitForSelector('dialog[open]', { state: 'hidden' });
    }
    if (key === '1943-01-15-station' || key === '1943-01-16') {
      await page.tap('.battlePlace');
      await page.waitForSelector('#dialog .close');
      assert.match(await page.innerText('#dialog'), key.endsWith('station') ? /Вокзал/ : /Александра Невского/);
      await page.tap('#dialog .close');
      await page.waitForSelector('#dialog', { state: 'hidden' });
      assert.equal(new URL(page.url()).searchParams.get('episode'), key);
    }
  }
});

test('Хроника открывает выбранный эпизод и сохраняет следующий после перезагрузки', async (t) => {
  const page = await mobile(t);
  await page.goto('https://atlas.test/?plans=front&episode=1942-10-03');
  assert.equal(await page.innerText('.battleBar h3'), 'Рубеж на улице Некрасова');
  await page.locator('.battleBar article a').last().scrollIntoViewIfNeeded();
  await page.tap('.battleDates > button:last-child');
  await page.waitForURL(/episode=1942-10-05/);
  await page.tap('.battleDates > button:last-child');
  await page.waitForURL(/episode=1942-10-06/);
  const title = await page.innerText('.battleBar h3');
  await page.reload();
  assert.equal(await page.innerText('.battleBar h3'), title);
  await page.tap('#layers');
  await page.waitForURL(url => !url.searchParams.has('episode'));
  assert.ok(await page.isVisible('#plans'));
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
  await page.tap('.battleEntry');
  const episodeCount = await page.locator('.battleRail button').count();
  assert.ok(episodeCount >= 95);
  await page.tap('.battlePlay');
  assert.equal(await page.getAttribute('.battlePlay', 'aria-label'), 'Пауза');
  await page.tap('#canvas', {position: {x: 400, y: 120}});
  assert.equal(await page.getAttribute('.battlePlay', 'aria-label'), 'Воспроизвести хронику');
  for (let i = 0; i < episodeCount; i++) {
    if (i) await page.tap('.battleDates > button:last-child');
    assert.equal(await page.locator('.battleDates [aria-pressed=true]').count(), 1);
    const active = page.locator('.battleDates [aria-pressed=true]');
    assert.ok(await active.evaluate(el => {
      const rail = el.parentElement.getBoundingClientRect();
      const bounds = el.getBoundingClientRect();
      return bounds.left >= rail.left - 1 && bounds.right <= rail.right + 1;
    }));
    assert.ok(await active.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight));
    const date = await active.getAttribute('aria-label');
    assert.ok((await page.innerText('.battleBar article')).includes(date));
    assert.ok(await page.locator('.battleBar').evaluate(el => el.scrollHeight <= el.clientHeight));
  }
  await page.tap('#layers');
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

test('Упразднённые поселения открываются на основной карте по выборке и по отдельной записи', async (t) => {
  const page = await mobile(t);
  await page.tap('nav [data-nav=region]');
  await page.tap('[data-rg=local]');
  await page.tap('.removedLocalities');
  await page.check('.mappedLocalities input');
  await page.fill('#rgQuery', 'Бочаров');
  assert.equal(await page.locator('.formerLocation').count(), 1);
  await page.tap('.formerOverview');
  await page.waitForSelector('.formerAtlas');
  assert.equal(await page.innerText('#placeCount'), '1');
  assert.equal(await page.innerText('.formerModes [aria-pressed=true]'), 'Сняты с учёта');
  await page.waitForTimeout(100);
  await page.tap('#rgCanvas');
  assert.match(await page.innerText('dialog h2'), /Бочаров/);
  assert.match(await page.innerText('dialog'), /примерное место/i);
  await page.keyboard.press('Escape');
  await page.tap('#leaveFormer');
  await page.waitForSelector('.placeRow');
  await page.tap('#atlasOptions');
  await page.tap('#formerMap');
  await page.waitForSelector('.formerAtlas');
  assert.ok(Number(await page.innerText('#placeCount')) >= 31);
  await page.fill('#rgQuery', 'Деев');
  await page.waitForFunction(() => document.querySelector('#rgList h3')?.textContent === 'хутор Деев');
  assert.match(await page.innerText('#rgList'), /Колодеевка/);
  await page.fill('#rgQuery', '');
  await page.getByRole('button', {name:'Исчезли',exact:true}).tap();
  assert.ok(Number(await page.innerText('#placeCount')) >= 5);
  await page.fill('#rgQuery', 'Подлесный');
  await page.locator('.formerLocation button').first().tap();
  await page.tap('#rgCanvas');
  assert.match(await page.innerText('dialog h2'), /Подлесный/);
  assert.match(await page.innerText('dialog'), /CC BY 4.0/);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  await page.keyboard.press('Escape');
  await page.tap('#leaveFormer');
  await page.waitForSelector('.epochPicker');
  assert.equal(await page.locator('.formerAtlas').count(), 0);
});

test('Упразднённые поселения — переход из справочника центрирует конкретную точку даже в группе', async (t) => {
  const page = await mobile(t);
  await page.tap('nav [data-nav=region]');
  await page.tap('[data-rg=local]');
  await page.tap('.removedLocalities');
  await page.fill('#rgQuery', 'Плесцо');
  await page.locator('.formerLocation button').first().tap();
  await page.waitForSelector('.formerAtlas');
  await page.waitForFunction(() => document.querySelector('#rgLegend').textContent.includes('Плесцо'));
  await page.tap('#rgCanvas');
  assert.match(await page.innerText('dialog h2'), /Плесцо/);
  await page.keyboard.press('Escape');
  await page.tap('#rgFit');
  await page.waitForFunction(() => document.querySelector('#rgLegend').textContent.includes('Примерные места'));
  await page.goto('https://atlas.test/#vrn=51.3,40.5,6.1&fit=area&settlements=removed');
  await page.waitForSelector('.formerModes button:nth-child(2)[aria-pressed=true]');
  assert.equal(await page.locator('#rgList .renameEntry').filter({ hasText: 'Подлесный' }).count(), 0);
});

test('Упразднённые поселения на общем листе карты открываются каждое по своей ссылке', async (t) => {
  const page = await mobile(t);
  for (const [name, point] of [['деревня Стублище', '51.825,39.209'], ['деревня Рядное', '51.801,39.202']]) {
    const site = encodeURIComponent('Семилукский/' + name);
    await page.goto('https://atlas.test/#vrn=' + point + ',11.75&settlements=removed&site=' + site);
    await page.waitForFunction(t => document.getElementById('rgLegend')?.textContent.includes(t), name);
    await page.tap('#rgCanvas');
    assert.equal(await page.innerText('dialog h2'), name);
    assert.match(await page.innerText('dialog'), /500 м/);
    await page.keyboard.press('Escape');
  }
});

test('Присоединённые поселения отделены от исчезнувших, оба Репных доступны на телефоне', async (t) => {
  const page = await mobile(t);
  await page.goto('https://atlas.test/#vrn=51.67,39.2,10&fit=area&settlements=joined');
  await page.waitForSelector('.formerModes button:nth-child(4)[aria-pressed=true]');
  assert.equal(await page.innerText('#placeCount'), '50');
  await page.fill('#rgQuery', 'Лушниковка');
  assert.equal(await page.innerText('#rgList h3'), 'слобода Лушниковка → город Острогожск');
  assert.ok(await page.locator('.formerModes').evaluate(el => el.scrollWidth <= el.clientWidth));
  await page.fill('#rgQuery', 'Репное');
  assert.deepEqual((await page.locator('#rgList h3').allTextContents()).sort(), [
    'посёлок Репное → город Воронеж', 'село Репное → город Воронеж'
  ]);
  await page.locator('.formerLocation button').first().tap();
  await page.waitForFunction(() => document.querySelector('#rgLegend').textContent.includes('Репное'));
  await page.tap('#rgCanvas');
  assert.match(await page.innerText('dialog'), /Присоединение/);
  assert.doesNotMatch(await page.innerText('dialog'), /Исчезнувшее поселение/);
});

test('Упразднённые поселения — поиск по вариантам названия исключает совпадения с газетой и соседями', async (t) => {
  const page = await mobile(t);
  await page.goto('https://atlas.test/#vrn=51.3,40.5,6.1&fit=area&settlements=all');
  await page.waitForSelector('.formerAtlas');
  await page.fill('#rgQuery', 'Заря');
  assert.deepEqual(await page.locator('#rgList h3').allTextContents(), Array(3).fill('посёлок Заря'));
  for (const area of ['Панинский', 'Новохопёрский', 'Таловский']) {
    await page.fill('#rgQuery', 'Заря ' + area);
    assert.equal(await page.innerText('#placeCount'), '1');
    assert.ok((await page.innerText('#rgList')).includes(area));
  }
  await page.fill('#rgQuery', 'Восточный');
  assert.equal(await page.innerText('#placeCount'), '0');
  await page.fill('#rgQuery', 'Двойное');
  assert.equal(await page.innerText('#rgList h3'), 'посёлок Двойной');
  await page.locator('.formerLocation button').tap();
  await page.tap('#rgCanvas');
  assert.equal(await page.innerText('dialog h2'), 'посёлок Двойной');
  assert.match(await page.innerText('dialog'), /Другие названия · Двойное/);
  assert.match(await page.innerText('dialog'), /Восточный указаны отдельно/);
});

test('Упразднённые поселения и рассказы краеведов доступны из каталога раздельно', async (t) => {
  const page = await mobile(t);
  await page.tap('nav [data-nav=region]');
  await page.tap('[data-rg=local]');
  await page.selectOption('#rgArea','Аннинский');
  await page.tap('.reportedLocalities');
  assert.equal(await page.inputValue('#rgKind'),'Исчезнувшее поселение');
  assert.equal(await page.inputValue('#rgArea'),'Аннинский');
  await page.fill('#rgQuery','Селезнёв');
  assert.match(await page.innerText('#rgList'),/Селезнёв/);
  assert.equal(await page.locator('.formerOverview').count(),0);
  await page.fill('#rgQuery','');
  await page.check('.mappedLocalities input');
  assert.doesNotMatch(await page.innerText('#rgList'),/Селезнёв/);
  // The map includes all matching entries, even beyond the first directory page.
  while (await page.isVisible('#rgNext')) {
    const before = await page.locator('.formerLocation').count();
    await page.tap('#rgNext');
    assert.ok(await page.locator('.formerLocation').count() > before);
  }
  const count = await page.locator('.formerLocation').count();
  assert.match(await page.innerText('.formerOverview'), new RegExp('· ' + count + ' →'));
  assert.ok(count >= 12);
  await page.tap('.formerOverview');
  await page.waitForSelector('.formerAtlas');
  assert.equal(await page.innerText('.formerModes [aria-pressed=true]'),'Исчезли');
  assert.equal(Number(await page.innerText('#placeCount')),count);
  await page.getByRole('button',{name:'Сняты с учёта'}).tap();
  assert.match(await page.innerText('#rgList'),/Скляднев/);
  assert.doesNotMatch(await page.innerText('#rgList'),/Селезнёв/);
});

test('На карте бывшие поселения можно включить напрямую и отфильтровать без панели', async t => {
  const page = await mobile(t);
  const control = page.locator('#settlementFilter');
  await control.tap();
  assert.deepEqual(await page.locator('#settlementChoices b').allTextContents(), ['266', '108', '108', '50']);
  await page.keyboard.press('Escape');
  assert.equal(await control.getAttribute('aria-expanded'), 'false');
  for (const [i, expected] of [[4, '50'], [2, '108'], [3, '108'], [1, '266']]) {
    await control.tap();
    await page.tap('#settlementChoices button:nth-child(' + i + ')');
    await page.waitForSelector('.formerAtlas');
    assert.equal(await page.innerText('#placeCount'), expected);
    assert.equal(await page.locator('.formerModes button:nth-child(' + i + ')').getAttribute('aria-pressed'), 'true');
    assert.equal(await control.getAttribute('aria-expanded'), 'false');
  }
  await page.fill('#rgQuery', 'Мигеневка');
  assert.match(await page.innerText('#rgList'), /Бодеевка/);
  await page.locator('.formerLocation button').first().tap();
  await page.tap('#rgCanvas');
  assert.match(await page.innerText('dialog'), /сотен метров/);
  await page.keyboard.press('Escape');
  await page.tap('#leaveFormer');
  await page.waitForSelector('.epochPicker');
});

test('Шилово — современный снимок и лицензия относятся к селу, а не к одноимённому посёлку', async t => {
  const page = await mobile(t);
  await page.goto('https://atlas.test/#vrn=51.5582005,39.153903,11.75&settlements=removed&site=' +
    encodeURIComponent('Воронеж/село Шилово'));
  await page.waitForFunction(() => document.getElementById('rgLegend').textContent.includes('Шилово'));
  await page.tap('#rgCanvas');
  const media = page.locator('dialog .formerMedia');
  await media.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector('dialog .formerMedia img')?.naturalWidth > 0);
  assert.match(await media.innerText(), /2010.*CC BY-SA 3\.0/);
  assert.match(await media.locator('img').getAttribute('src'), /21739878/);
  await media.locator('.photoTerms button').tap();
  assert.match(await media.innerText(), /Первоисточник/);
  assert.equal(await page.locator('dialog').evaluate(el => el.scrollWidth <= el.clientWidth), true);
  await page.keyboard.press('Escape');
  await page.tap('.formerModes button:nth-child(4)');
  await page.fill('#rgQuery', 'Шилово');
  assert.match(await page.innerText('#rgList'), /рабочий посёлок Шилово/);
  assert.equal(await page.locator('#rgList .formerGallery').count(), 0);
});
