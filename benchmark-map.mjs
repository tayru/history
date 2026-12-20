// Run after npm run preview. This is a relative frame-interval test, not a system FPS counter.
import { chromium } from 'playwright-core';
(async () => {
  const b = await chromium.launch({
    ...(process.env.BROWSER_PATH ? { executablePath: process.env.BROWSER_PATH } : { channel: 'chrome' }),
    args: ['--disable-gpu'],
  });
  try {
    for (let id of ['#region=all', '#region=36', '#region=78', '#voronezh']) {
      let p = await b.newPage({ viewport: { width: 2048, height: 1180 }, deviceScaleFactor: 1.75 });
      p.on('pageerror', (e) => console.log(e.message));
      let session = await p.context().newCDPSession(p);
      await session.send('Emulation.setCPUThrottlingRate', { rate: 3 });
      let url = 'http://127.0.0.1:4173/';
      await p.route('**/*', (r) => (!r.request().url().startsWith(url) ? r.abort() : r.continue()));
      await p.goto(url + id);
      await p.waitForSelector('.placeDetails', { timeout: 28000 });
      await p.waitForTimeout(430);
      let result = await p.evaluate(async () => {
        let cv = document.querySelector('#rgCanvas');
        let f = async (move) => {
          let d = [];
          let last = await new Promise((r) => requestAnimationFrame(r));
          for (let i = 0; i < 36; i++) {
            move(i);
            let now = await new Promise((r) => requestAnimationFrame(r));
            d.push(now - last);
            last = now;
          }
          d.sort((a, b) => a - b);
          return [d[18], d[33], d[35], d.reduce((a, b) => a + b) / d.length].map(Math.round);
        };
        const box = cv.getBoundingClientRect();
        const fire = (type, x) =>
          cv.dispatchEvent(
            new PointerEvent(type, {
              bubbles: true,
              pointerId: 1,
              pointerType: 'mouse',
              clientX: box.left + x,
              clientY: box.top + 220,
            })
          );
        // Synthetic pointers do not carry a native capture ID.
        cv.setPointerCapture = () => {};
        fire('pointerdown', 160);
        let pan = await f((i) => fire('pointermove', 160 + 8 * i));
        fire('pointerup', 440);
        await new Promise((r) => setTimeout(r, 200));
        let zoom = await f((i) =>
          cv.dispatchEvent(
            new WheelEvent('wheel', {
              deltaY: i < 18 ? -19 : 19,
              clientX: box.left + 360,
              clientY: box.top + 220,
              cancelable: true,
              bubbles: true,
            })
          )
        );
        return { pan, zoom };
      });
      console.log(id, '[median, p94, maximum, average] in ms', result);
      await p.close();
    }
  } finally {
    await b.close();
  }
})();
