import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

test('Карта и каталог показывают только полные карточки, сохраняют фильтры и связи со старыми названиями', async (t) => {
  const load = (name) => JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url)));
  const { renames } = load('region');
  const { id, district } = load('history').catalog.find((o) => o.id === '3600047000');
  const kind = 'Промышленность и транспорт';
  // Each record misses one requirement only, after applying catalogue corrections.
  const hidden = {
    coordinates: '3640055001',
    approximate: '3640132000',
    precision: '3640016001',
    date: '3630244003',
    photo: '3630378000',
    story: '3600242000',
  };
  const browser = await chromium.launch(
    process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }
  );
  t.after(() => browser.close());
  const page = await browser.newPage({ offline: true, viewport: { width: 360, height: 760 } });
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.setDefaultTimeout(7500);
  page.setDefaultNavigationTimeout(30000);
  const url = new URL('../dist/Voronezh.html', import.meta.url).href;
  const count = async () => Number((await page.innerText('#rgTotal')).replace(/\s/g, '').match(/\d+/)[0]);
  async function checkDirectory(atlas) {
    assert.equal(await count(), 980);
    const filters = await page.locator('#rgState option').evaluateAll((options) =>
      options.map((o) => o.textContent.split(' · ')[0]));
    assert.deepEqual(filters, [
      'Любые фото', 'Архивные фото и ссылки', 'Тогда и сейчас',
      'Два фото и больше', 'Фото с 2020 года',
    ]);
    await page.selectOption('#rgArea', 'Воронеж');
    const lost = await page.locator('#lostPlaces').textContent();
    await page.click('#lostPlaces');
    assert.equal(await count(), Number(lost.split(' · ')[1]));
    await page.fill('#rgQuery', 'zzzzzzz');
    assert.equal(await page.getAttribute('#lostPlaces', 'aria-pressed'), 'true');
    assert.equal(await count(), 0);
    await page.click('#rgClear');
    assert.equal(await page.locator('.epochPicker button:is([value="uncertain"],[value="undated"])').count(), 0);
    await page.fill('#rgQuery', '3630028000');
    assert.equal(await count(), 1);
    for (const value of ['Дореволюционный', 'С 1917 года']) {
      await page.fill('#rgQuery', '');
      await page.click('.epochPicker button[value="' + value + '"]');
      await page.fill('#rgQuery', '3630028000');
      assert.equal(await count(), 0);
      await page.click('.epochPicker button[value=""]');
    }
    // Burial IDs lead to a single verified location, never to an approximate grave marker.
    for (const burial of ['3600000412', '3610014000', '3610015000']) {
      await page.fill('#rgQuery', burial);
      assert.equal(await count(), 1);
      assert.equal(await page.locator('#rgList [data-rid]').getAttribute('data-rid'), '3600528000');
    }
    for (const [gap, key] of Object.entries(hidden)) {
      await page.fill('#rgQuery', key);
      assert.equal(await count(), 0, gap);
      assert.equal(await page.locator('#rgList [data-rid], .searchFullCatalog').count(), 0, gap);
      if (atlas) assert.equal(await page.innerText('#placeCount'), '0', gap);
    }
    for (const key of [id, '3630695000', '3600105000']) {
      await page.fill('#rgQuery', key);
      assert.equal(await count(), 1, key);
      if (atlas) {
        assert.equal(await page.innerText('#placeCount'), '1');
        assert.ok(await page.isVisible('#rgList [data-showpoint="' + key + '"]'));
      }
      await page.click('#rgList [data-rid="' + key + '"]');
      await page.waitForSelector('dialog [data-showpoint="' + key + '"]');
      assert.equal(new URL(page.url()).hash, '#place=' + key);
      await page.keyboard.press('Escape');
      await page.waitForSelector('dialog[open]', { state: 'detached' });
    }
    await page.click('#rgClear');
  }
  await page.goto(url);
  await page.click('#regionPicker');
  await page.click('#openVoronezh');
  await page.click('#atlasOptions');
  await checkDirectory(true);
  await page.selectOption('#rgArea', district);
  await page.selectOption('#rgKind', kind);
  await page.fill('#rgQuery', id);
  await page.click('nav [data-nav=region]');
  await checkDirectory(false);
  await page.click('nav [data-nav=atlas]');
  assert.equal(await page.inputValue('#rgArea'), district);
  assert.equal(await page.inputValue('#rgKind'), kind);
  assert.equal(await page.inputValue('#rgQuery'), id);
  await page.click('nav [data-nav=region]');
  assert.equal(await page.isVisible('#rgScene'), false);
  await page.click('.directoryMapToggle');
  assert.equal(await page.isVisible('#rgCanvas'), true);
  await page.click('.directoryMapToggle');
  await page.click('.epochPicker button[value="Дореволюционный"]');
  assert.ok(await page.locator('#rgList [data-rid]').count());
  await page.selectOption('#rgArea', district);
  await page.click('[data-rg=local]');
  assert.equal(await page.inputValue('#rgArea'), 'Воронеж');
  await page.click('[data-rg=catalog]');
  assert.equal(await page.inputValue('#rgArea'), district);
  assert.equal(await page.getAttribute('.epochPicker button[aria-pressed=true]', 'value'), 'Дореволюционный');
  await page.click('#rgClear');
  await page.click('[data-rg=renames]');
  const groups = await page.locator('#rgKind option').allTextContents();
  assert.ok(groups.includes('Площади') && !groups.includes('Площадь'));
  let total = 0;
  for (const name of groups.slice(1)) {
    await page.selectOption('#rgKind', name);
    const n = await count();
    assert.ok(n > 0, name);
    if (name === 'Площади') assert.equal(n, renames.filter((r) => /^Площад[ьи]$/.test(r.kind)).length);
    total += n;
  }
  assert.equal(total, renames.length);
  await page.selectOption('#rgKind', '');
  for (const [area, name] of [['Репьёвский','Стебёнки'], ['Павловский','Казанская улица']]) {
    await page.click('[data-rg=renames]');
    await page.selectOption('#rgArea', area);
    await page.fill('#rgQuery', name);
    assert.match(await page.innerText('#rgList'), new RegExp(name));
    assert.equal(await page.locator('[data-former="' + name + '"]').count(), 0);
    await page.click('#rgClear');
  }
  await page.selectOption('#rgArea', 'Борисоглебск');
  await page.fill('#rgQuery', 'Нижнеплощадная улица');
  const street = page.locator('[data-former="Нижнеплощадная улица"]');
  const expectedStreetIds = [
    '3632417000', '3632423000', '3632424000', '3632425000',
    '3630692000', '3632419000', '3632420000', '3630694000', '3630695000',
    '3630696000', '3600000681', '3630698000', '3630699000', '3630700000',
    '3632426000', '3632427000', '3600151000',
  ];
  assert.ok((await street.innerText()).includes('· ' + expectedStreetIds.length + ' →'));
  await street.click();
  await page.waitForSelector('#rgList [data-rid]');
  assert.match(await page.innerText('#rgTitleNote'), /Нижнеплощадная улица/);
  assert.equal(await count(), expectedStreetIds.length);
  const ids = await page.locator('#rgList [data-rid]').evaluateAll((els) => els.map(el => el.dataset.rid));
  assert.deepEqual(ids.sort(), expectedStreetIds.sort());
  assert.match(await page.innerText('#rgList'), /Дубровинская улица, 65/);
  assert.equal(await page.locator('[data-rid="' + '3630028000' + '"]').count(), 0);
  await page.click('#rgClear');
  await page.click('[data-rg=local]');
  await page.selectOption('#rgArea', 'Лискинский');
  await page.fill('#rgQuery', 'Лиски');
  assert.equal(await page.locator('[data-place="Лиски"]').count(), 2);
  assert.match(await page.locator('.rglocal h3').first().innerText(), /^Лиски /);
  await page.locator('[data-place="Лиски"]').first().click();
  assert.match(await page.innerText('#rgTitleNote'), /несколько мест/);
  await page.click('#rgClear');
  await page.click('#rgHelp');
  assert.equal(await page.innerText('dialog h2'), 'Источники и права');
  await page.keyboard.press('Escape');
  await page.click('[data-rg=events]');
  assert.equal(await page.locator('#rgRows .supportFooter').count(), 1);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.click('[data-rg=catalog]');
  assert.equal(await page.isVisible('#rgCanvas'), true);
  assert.equal(await page.isVisible('.directoryMapToggle'), false);
  await page.goto(url + '#place=' + hidden.photo);
  await page.waitForURL(/#voronezh$/);
  assert.equal(await page.locator('dialog[open]').count(), 0);
  assert.deepEqual(errors, []);
});
