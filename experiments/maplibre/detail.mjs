import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  const p = await b.newPage();
  p.on('pageerror', (e) => console.log(e.message.slice(0, 160)));
  p.on('console', (e) => {
    if (e.type() === 'warning') console.log(e.text().slice(0, 130));
  });
  await p.goto('http://127.0.0.1:5186/lab.html');
  await p.waitForFunction(() => ready);
  await p.evaluate(() => map.jumpTo({ center: [131.886, 43.115], zoom: 14.5 }));
  await p.waitForFunction(
    () => map.queryRenderedFeatures({ layers: ['ofm-transportation'] }).length > 0,
    null,
    { timeout: 20000 }
  );
  console.log(
    'Vladivostok',
    await p.evaluate(() => map.queryRenderedFeatures({ layers: ['ofm-transportation'] }).length)
  );
} finally {
  await b.close();
}
