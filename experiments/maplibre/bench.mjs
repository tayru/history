import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  for (const width of [1280, 390])
    for (let i = 0; i < 3; i++)
      for (const port of [5190, 5186]) {
        const p = await b.newPage({ viewport: { width, height: 800 } });
        await p.route('https://**/*', (r) => r.abort());

        if (port === 5190)
          await p.addInitScript(() => {
            const f = CanvasRenderingContext2D.prototype.fillText;
            CanvasRenderingContext2D.prototype.fillText = function (t, ...a) {
              if (this.canvas.id === 'rgCanvas' && /^\d+$/.test(t) && Number(t) > 1) window.seen = true;
              return f.call(this, t, ...a);
            };
          });
        await p.goto('http://127.0.0.1:' + port + (port === 5190 ? '/' : '/lab.html'), {
          waitUntil: 'commit',
        });
        await p.waitForFunction(
          () =>
            window.seen ||
            (typeof ready !== 'undefined' &&
              ready &&
              map.queryRenderedFeatures({ layers: ['counts'] }).length),
          null,
          { timeout: 10000 }
        );
        console.log(width, port, await p.evaluate(() => Math.round(performance.now())));
        await p.close();
      }
} finally {
  await b.close();
}
