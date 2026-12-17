import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  for (const mode of (process.argv[2] || 'osm,ya,gl').split(',')) {
    const p = await b.newPage({ viewport: { width: 1440, height: 900 } });
    p.setDefaultTimeout(18000);
    p.on('pageerror', (e) => console.log(e.message.slice(0, 100)));
    await p.route('https://tile.openstreetmap.org/**', async (r) => {
      await new Promise((resolve) => setTimeout(resolve, 85));
      await r
        .fulfill({
          contentType: 'image/svg+xml',
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#ddd"/></svg>',
        })
        .catch(() => {});
    });
    await p.addInitScript(() => {
      const f = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function (t, ...a) {
        if (this.canvas.id === 'rgCanvas' && Number(t) > 1) window.seen ??= performance.now();
        return f.call(this, t, ...a);
      };
      const raf = window.requestAnimationFrame.bind(window);
      window.samples = [];
      window.requestAnimationFrame = (fn) =>
        raf((t) => {
          const start = performance.now();
          try {
            return fn(t);
          } finally {
            window.samples.push(performance.now() - start);
          }
        });
    });
    await p.goto('http://127.0.0.1:5186/', { waitUntil: 'commit' });
    await p.waitForFunction(() => window.seen);
    await p.waitForTimeout(500);
    console.log(
      mode,
      await p.evaluate(() => [
        Math.round(window.seen),
        ...['empire/all.gz', 'tile.openstreetmap.org'].map((x) =>
          Math.round(performance.getEntriesByType('resource').find((r) => r.name.includes(x))?.startTime)
        ),
      ])
    );
    if (mode !== 'osm') {
      await p.selectOption('.baseChoice', mode);
      await p.waitForSelector(mode === 'ya' ? '.yaBase' : '.maplibregl-canvas');
      await p.waitForTimeout(1400);
    }
    console.log(
      await p.evaluate(async () => {
        const cv = document.querySelector('#rgCanvas'),
          result = {};
        const frame = () => new Promise((r) => requestAnimationFrame(r));
        for (const stage of ['drag', 'zoom']) {
          window.samples = [];
          const times = [];
          let last = await frame();
          for (let i = 0; i < 60; i++) {
            if (stage === 'drag')
              cv.dispatchEvent(
                new KeyboardEvent('keydown', { key: i % 10 < 5 ? 'ArrowLeft' : 'ArrowRight' })
              );
            else
              cv.dispatchEvent(
                new WheelEvent('wheel', {
                  deltaY: i % 20 < 10 ? -60 : 60,
                  clientX: cv.getBoundingClientRect().left + cv.clientWidth / 2,
                  clientY: cv.getBoundingClientRect().top + cv.clientHeight / 2,
                })
              );
            const now = await frame();
            times.push(now - last);
            last = now;
          }
          result[stage] = [
            Math.round(times.reduce((a, b) => a + b) / 60),
            times.filter((n) => n > 25).length,
            Math.round(window.samples.reduce((a, b) => a + b)),
          ];
        }
        return [result, document.querySelector('.baseChoice').value];
      })
    );
    await p.close();
  }
} finally {
  await b.close();
}
