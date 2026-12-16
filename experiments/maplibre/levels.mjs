import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const b = await chromium.launch({ channel: 'chrome' });
try {
  for (const width of [390, 1280]) {
    const p = await b.newPage({ viewport: { width, height: 800 } });
    p.setDefaultTimeout(12500);
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    let slow = false;
    await p.route('https://tile.openstreetmap.org/**', async (r) => {
      if (!slow) return r.continue();
      await new Promise((resolve) => setTimeout(resolve, 950));
      if (!p.isClosed()) await r.continue().catch(() => {});
    });
    const snap = async (name) =>
      p.locator('#rgScene').screenshot({ path: 'dist/' + name + width + '.png' });
    const settle = async () => {
      await p.waitForTimeout(500);
      await p.waitForLoadState('networkidle');
      await p.locator('#tileBusy').waitFor({ state: 'hidden' });
    };
    await p.goto('http://127.0.0.1:5186/');
    await p.waitForSelector('#rgRows .placeDetails');
    await settle();
    await snap('overview');
    slow = true;
    await p.fill('#rgQuery', 'Владивосток');
    await p.waitForFunction(() => document.querySelector('#rgRows').innerText.includes('Владивосток'));
    await p.waitForSelector('#tileBusy');
    await snap('slow');
    slow = false;
    await settle();
    await snap('city');
    await p.locator('#rgCanvas').hover();
    for (let i = 0; i < 6; i++) await p.mouse.wheel(0, -120);
    await settle();
    await snap('house');
    await p.click('#openVoronezh');
    await p.waitForSelector('#cityOnly');
    await settle();
    await snap('vrn');
    await p.click('#whole');
    await settle();
    await snap('oblast');
    assert.deepEqual(errors, []);
    console.log(width, 'ok');
    await p.close();
  }
} finally {
  await b.close();
}
