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
