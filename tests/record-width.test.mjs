import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

test('Ширина карточки не зависит от момента создания фотогалереи', async (t) => {
  const browser = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true });
  const css = [
    'style',
    'chronicle',
    'regional',
    'finder',
    'atlas',
    'gallery-links',
    'heritage',
    'adaptive',
    'street',
    'empire',
  ]
    .map((name) => readFileSync(new URL('../src/' + name + '.css', import.meta.url), 'utf8'))
    .join('\n');
  await page.setContent(
    `<style>${css}</style><dialog class="recordDialog" id="dialog"><section class="hdetail recordSheet" data-has-media="true"><div class="recordGrid" data-media="true"><figure class="coverFigure"></figure><div id="recordIntro"><div class="recordArms" style="width:80px;height:95px"></div><h2>Церковь Рождества Богородицы</h2></div></div></section></dialog>`
  );
  await page.locator('dialog').evaluate((d) => d.showModal());
  for (const width of [1440, 1024, 872, 801, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const sizes = await page.evaluate(() => {
      const dialog = document.querySelector('dialog'),
        sheet = dialog.firstElementChild,
        grid = sheet.firstElementChild;
      const w = () => dialog.getBoundingClientRect().width;
      sheet.dataset.hasMedia = 'true';
      const initial = w();
      const media = document.createElement('div');
      media.id = 'recordMedia';
      grid.append(media);
      const photos = w();
      media.remove();
      const back = w();
      const overflow = grid.scrollWidth - grid.clientWidth;
      sheet.dataset.hasMedia = 'false';
      return { initial, photos, back, text: w(), overflow };
    });
    console.log(width, sizes);
    assert.equal(sizes.initial, sizes.photos);
    assert.equal(sizes.initial, sizes.back);
    assert(Math.abs(sizes.initial - (width > 800 ? Math.min(1100, width * 0.95) : width)) < 1);
    assert.equal(sizes.text, width > 800 ? 690 : width);
    assert(sizes.overflow <= 1);
  }
});

test('Адрес, прежние названия и длинные заголовки в карточках атласа', async (t) => {
  const browser = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== 'https://atlas.test') return route.abort();
    return route.fulfill({ path: 'dist/voronezh/' + (url.pathname.slice(1) || 'index.html') });
  });
  const intro = page.locator('#recordIntro');
  async function open(id) {
    await page.goto('https://atlas.test/?card=' + id + '#place=' + id);
    await intro.locator('h2').waitFor();
    await page.evaluate(() => document.fonts.ready);
  }
  await open(3630067000);
  assert.equal(await intro.locator('.recordAddress').innerText(), 'Воронеж, Кольцовская улица, 11');
  const names = intro.locator('.formerNames summary');
  assert.match(await names.innerText(), /Прежнее название улицы\s+Лесных дворов/);
  await names.click();
  await intro.locator('.formerNames[open] .historicFilter').waitFor();
  assert.match(await intro.locator('.formerNames a').first().getAttribute('href'), /^https:/);
  await open(3630179000);
  assert.match(await names.nth(0).innerText(), /Кольцовская\s+Лесных дворов/);
  assert.match(await names.nth(1).innerText(), /Ворошилова\s+Петинский выезд/);
  await open(3630641000);
  const oldTown = intro.locator('.formerNames').filter({ hasText: 'Новопавловск' }).first();
  assert.match(await oldTown.locator('summary').innerText(), /название населённого пункта/);
  assert.match(await oldTown.locator('a').first().getAttribute('href'), /^https:/);
  assert.doesNotMatch(await oldTown.textContent(), /Номера домов/);
  await open(3630045000);
  assert.match(await intro.locator('.recordAddress').innerText(), /Акатово, Батуринская улица/);

  for (const id of [3600022001, 3600022003]) {
    await open(id);
    assert.equal(await intro.locator('.recordArms').count(), 0);
    const rows = intro.locator('.multiEra .datedEra');
    assert.equal(await rows.count(), 2);
    assert.match(await rows.first().innerText(), /Российская Империя.*1820-е–1830-е гг\..*Строительство флигеля/s);
    assert.match(await rows.last().innerText(), /Советская эпоха.*1950-е–1960-е гг\..*Восстановление после войны/s);
    assert.match(await intro.innerText(), /Входит в комплекс зданий губернской земской больницы/);
    assert.match(await intro.locator('.recordEra a').innerText(), /ЕГРОКН/);
    for (const width of [320, 390, 1024, 1440]) {
      await page.setViewportSize({ width, height: 820 });
      const aligned = await rows.evaluateAll((items) => {
        const dates = items.map((item) => item.querySelector('.periodDate').getBoundingClientRect());
        return dates[0].left === dates[1].left && dates[0].bottom <= dates[1].top &&
          items.every((item) => item.scrollWidth <= item.clientWidth + 1);
      });
      assert.ok(aligned, id + ' при ширине ' + width);
    }
  }
  await open(3632370000);
  assert.equal(await intro.locator('.multiEra .datedEra').count(), 5);
  assert.equal(await intro.locator('.periodDate small').count(), 5);
  await open(3630067000);
  assert.equal(await intro.locator('.recordArms').count(), 1);
  assert.equal(await intro.locator('.multiEra').count(), 0);

  for (const id of [3630176000, 3600102000]) {
    await open(id);
    for (const width of [320, 390, 801, 1024, 1440]) {
      await page.setViewportSize({ width, height: 820 });
      const fits = await intro.evaluate((column) => {
        const heading = column.querySelector('h2');
        const arms = column.querySelector('.recordArms img')?.getBoundingClientRect();
        const lines = document.createRange();
        lines.selectNodeContents(heading);
        const dates = column.querySelector('.recordEra').getBoundingClientRect();
        return heading.textContent.length > 150 && column.scrollWidth <= column.clientWidth + 1 &&
          lines.getBoundingClientRect().bottom < dates.top &&
          [...lines.getClientRects()].every((rect) => !arms || rect.top >= arms.bottom || rect.right <= arms.left);
      });
      assert.ok(fits, id + ' при ширине ' + width);
    }
  }
});
