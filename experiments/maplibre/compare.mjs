import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  for (const width of [1280, 390])
    for (let i = 0; i < 3; i++)
      for (const path of i % 2 ? ['', 'maplibre.html'] : ['maplibre.html', '']) {
        const p = await b.newPage({ viewport: { width, height: 800 } });
        p.setDefaultTimeout(12000);
        const errors = [];
        p.on('pageerror', (e) => errors.push(e.message));
        await p.addInitScript(() => {
          const f = CanvasRenderingContext2D.prototype.fillText;
          CanvasRenderingContext2D.prototype.fillText = function (t, ...a) {
            if (this.canvas.id === 'rgCanvas' && /^\d+$/.test(t) && Number(t) > 1)
              window.seen ??= performance.now();
            return f.call(this, t, ...a);
          };
        });
        await p.goto('http://127.0.0.1:5186/' + path, { waitUntil: 'commit' });
        await p.waitForFunction(() => window.seen);
        await p.waitForFunction(() => !document.querySelector('#tileBusy')?.offsetWidth);
        const box = await p.locator('#rgCanvas').boundingBox();
        const x = box.x + box.width * 0.5,
          y = box.y + box.height * 0.55;
        await p.mouse.move(x, y);
        await p.mouse.down();
        const before = Date.now();
        await p.mouse.move(x + 110, y + 30, { steps: 24 });
        await p.mouse.up();
        const drag = Date.now() - before;
        const zoom = await p.evaluate(async () => {
          const t = performance.now();
          for (let i = 0; i < 12; i++) {
            document.querySelector(i % 4 < 2 ? '#rgZoomIn' : '#rgZoomOut').click();
            await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          }
          return Math.round(performance.now() - t);
        });
        const gl = await p.locator('.maplibregl-canvas').count();
        console.log(
          width,
          path || 'classic',
          await p.evaluate(() => Math.round(window.seen)),
          drag,
          zoom,
          gl
        );
        assert.equal(gl, path ? 1 : 0);
        assert.deepEqual(errors, []);
        await p.close();
      }
} finally {
  await b.close();
}
