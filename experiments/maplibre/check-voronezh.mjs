import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  for (const width of [1280, 390]) {
    const p = await b.newPage({ viewport: { width, height: 840 } });
    p.setDefaultTimeout(6000);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto('http://127.0.0.1:5186/');
    await p.selectOption('#rgArea', '36');
    await p.waitForSelector('#cityOnly');
    const era = p.locator('.epochPicker select');
    const options = await era
      .locator('option')
      .evaluateAll((a) => a.map((x) => [x.value, x.textContent, x.disabled]));
    console.log(width, options.length);
    assert.equal((await p.innerText('#placeCount')).replace(/\s/g, ''), '4218');
    for (const [key, , disabled] of options.slice(1, 9)) {
      assert.ok(!disabled, key);
      await era.selectOption(key);
      await p.waitForSelector('#rgRows .placeDetails');
    }
    await era.selectOption('');
    await p.click('#atlasOptions');
    await p.selectOption('#rgState', 'С фото');
    assert.equal((await p.innerText('#placeCount')).replace(/\s/g, ''), '886');
    await p.click('#rgClear');
    await p.click('nav [data-nav=photos]');
    await p.waitForSelector('.tile');
    assert.equal(await p.locator('.tile').count(), 83);
    await p.click('nav [data-nav=atlas]');
    await p.click('.layerMenu summary');
    await p.click('#atlasWalk');
    await p.click('dialog [data-stop="0"]'); await p.waitForSelector('#walkBar');
    await p.click('.backAtlas');
    await p.locator('.atlasScope button').first().click();
    await p.fill('#rgQuery', 'Воронеж');
    await p.click('.localAtlas');
    await p.click('.layerMenu summary');
    await p.click('#atlasPlans');
    await p.waitForSelector('#plans');
    assert.deepEqual(errors, []);
    await p.close();
  }
} finally {
  await b.close();
}
